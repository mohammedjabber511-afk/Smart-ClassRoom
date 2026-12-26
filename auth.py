import base64
import hashlib
import hmac
import os
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import Depends, HTTPException, Header, status
from sqlalchemy.orm import Session

from database import AuthSession, User, get_db

TOKEN_EXPIRE_HOURS = int(os.getenv("TOKEN_EXPIRE_HOURS", "72"))
PBKDF2_ITERATIONS = int(os.getenv("PBKDF2_ITERATIONS", "120000"))
AUTH_DEBUG = os.getenv("AUTH_DEBUG", "1").strip().lower() in {"1", "true", "yes"}


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt.encode("utf-8"),
        PBKDF2_ITERATIONS,
    ).hex()
    return f"{salt}${digest}"


def _verify_pbkdf2_variant(plain_password: str, stored: str) -> bool:
    if stored.startswith("pbkdf2:"):
        try:
            header, salt, digest = stored.split("$", 2)
            parts = header.split(":")
            algo = parts[1] if len(parts) > 1 else "sha256"
            iters = int(parts[2]) if len(parts) > 2 else PBKDF2_ITERATIONS
            computed = hashlib.pbkdf2_hmac(
                algo,
                plain_password.encode("utf-8"),
                salt.encode("utf-8"),
                iters,
            ).hex()
            return hmac.compare_digest(computed, digest)
        except Exception:
            return False

    if "$" in stored:
        try:
            salt, digest = stored.split("$", 1)
            candidate_iters = (
                PBKDF2_ITERATIONS,
                100_000,
                120_000,
                260_000,
                390_000,
                600_000,
                10_000,
            )
            seen: set[int] = set()
            for iters in candidate_iters:
                if iters in seen:
                    continue
                seen.add(iters)
                computed = hashlib.pbkdf2_hmac(
                    "sha256",
                    plain_password.encode("utf-8"),
                    salt.encode("utf-8"),
                    iters,
                ).hex()
                if hmac.compare_digest(computed, digest):
                    return True

            try:
                digest_bytes = base64.b64decode(digest + "=" * (-len(digest) % 4), validate=False)
                computed_raw = hashlib.pbkdf2_hmac(
                    "sha256",
                    plain_password.encode("utf-8"),
                    salt.encode("utf-8"),
                    PBKDF2_ITERATIONS,
                )
                if hmac.compare_digest(computed_raw, digest_bytes):
                    return True
            except Exception:
                pass
        except Exception:
            return False

    return False


def verify_password(plain_password: str, stored_hash: str) -> bool:
    if not stored_hash:
        return False

    stored = stored_hash.strip()

    if _verify_pbkdf2_variant(plain_password, stored):
        return True

    if stored.startswith(("$2a$", "$2b$", "$2y$")):
        try:
            import bcrypt  # type: ignore

            return bcrypt.checkpw(plain_password.encode("utf-8"), stored.encode("utf-8"))
        except Exception:
            return False

    if stored.startswith("scrypt:"):
        try:
            header, salt, digest = stored.split("$", 2)
            _, n_s, r_s, p_s = header.split(":")
            computed = hashlib.scrypt(
                plain_password.encode("utf-8"),
                salt=salt.encode("utf-8"),
                n=int(n_s),
                r=int(r_s),
                p=int(p_s),
            ).hex()
            return hmac.compare_digest(computed, digest)
        except Exception:
            return False

    sha_hex = hashlib.sha256(plain_password.encode("utf-8")).hexdigest()
    if len(stored) == 64 and all(c in "0123456789abcdefABCDEF" for c in stored):
        return hmac.compare_digest(sha_hex, stored.lower())

    if AUTH_DEBUG:
        prefix = stored.split("$", 1)[0][:18] if "$" in stored else stored[:12]
        print(f"[AUTH] unrecognized hash format (has_sep={'$' in stored}, len={len(stored)}, prefix={prefix})")

    return False


def create_session_token(db: Session, user: User) -> AuthSession:
    now = datetime.now(timezone.utc)
    token = secrets.token_urlsafe(32)
    session = AuthSession(
        token=token,
        user_id=user.id,
        expires_at=now + timedelta(hours=TOKEN_EXPIRE_HOURS),
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return session


def _extract_bearer_token(authorization: Optional[str]) -> Optional[str]:
    if not authorization:
        return None
    parts = authorization.strip().split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer":
        return None
    return parts[1].strip()


def get_current_user(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
) -> User:
    token = _extract_bearer_token(authorization)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="يجب تسجيل الدخول أولاً (Bearer Token مفقود)",
        )

    session = db.query(AuthSession).filter(AuthSession.token == token).first()
    if not session:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="جلسة الدخول غير صالحة أو تم تسجيل الخروج",
        )

    now = datetime.now(timezone.utc)
    expires_at = session.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if expires_at <= now:
        db.delete(session)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً",
        )

    user = db.query(User).filter(User.id == session.user_id, User.is_active.is_(True)).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="الحساب غير موجود أو غير مفعل",
        )

    return user


def get_optional_user(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
) -> Optional[User]:
    token = _extract_bearer_token(authorization)
    if not token:
        return None
    try:
        return get_current_user(authorization=authorization, db=db)
    except HTTPException:
        return None


def require_roles(*allowed_roles: str):
    normalized_allowed = {r.strip().lower() for r in allowed_roles}

    def role_checker(current_user: User = Depends(get_current_user)) -> User:
        user_role = (current_user.role or "").strip().lower()
        if user_role not in normalized_allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="ليس لديك صلاحية تنفيذ هذا الإجراء",
            )
        return current_user

    return role_checker
