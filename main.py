from datetime import date, datetime, timedelta, timezone
import base64
import binascii
import hashlib
import hmac
import json
import os
import secrets
import time
import unicodedata
from urllib.parse import quote as url_quote
from typing import Any, Literal, Optional

from fastapi import Depends, FastAPI, HTTPException, Query, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field, StrictInt, StrictStr
from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    LargeBinary,
    String,
    Text,
    UniqueConstraint,
    create_engine,
    func,
    inspect,
    text,
)
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, declarative_base, sessionmaker

# =====================================================================
# Configuration
# =====================================================================
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./smart_classroom.db")
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql+psycopg2://", 1)
elif DATABASE_URL.startswith("postgresql://") and "+psycopg2" not in DATABASE_URL:
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+psycopg2://", 1)

AUTH_SECRET = os.getenv("AUTH_SECRET", "").strip()
if not AUTH_SECRET or AUTH_SECRET == "change-me-in-production":
    # القيمة الافتراضية القديمة معروفة لأي حد شاف الكود وممكن يزوّر بيها تسجيل دخول
    if DATABASE_URL.startswith("sqlite"):
        # رابط SQLite مكتوب في الكود، فمينفعش نشتق منه مفتاح
        AUTH_SECRET = secrets.token_hex(32)
    else:
        AUTH_SECRET = hashlib.sha256(f"auth:{DATABASE_URL}".encode("utf-8")).hexdigest()
    print("[AUTH] AUTH_SECRET is not set. Set it in Railway Variables.")
if DATABASE_URL.startswith("sqlite"):
    print(
        "[STARTUP] WARNING: using a local SQLite file. On Railway it is erased on every restart or redeploy, "
        "so exams, accounts and attendance will be lost. Set DATABASE_URL to the Postgres service."
    )
AUTH_DEBUG = os.getenv("AUTH_DEBUG", "1").strip().lower() in {"1", "true", "yes", "on"}
PBKDF2_ITERATIONS = 100_000
PERIOD_NUMBERS = {1, 2, 3, 4, 5, 6, 7, 8}
STAFF_ROLES = {"owner", "admin", "teacher"}
MAX_ATTENDANCE_BATCH_RECORDS = 400

DEFAULT_ORIGINS = [
    "https://mohammedjabber511-afk.github.io",
    "http://localhost:3000",
    "http://localhost:5500",
    "http://127.0.0.1:5500",
]
env_origins = [
    o.strip().rstrip("/")
    for o in os.getenv("ALLOWED_ORIGINS", "").split(",")
    if o.strip() and o.strip() != "*"
]
ALLOWED_ORIGINS = list(dict.fromkeys(DEFAULT_ORIGINS + env_origins))
ALLOWED_ORIGIN_REGEX = os.getenv(
    "ALLOWED_ORIGIN_REGEX",
    r"^https://([a-zA-Z0-9-]+\.)*vercel\.app$",
)

DEFAULT_SUBJECTS = [
    "لغة عربية",
    "لغة إنجليزية",
    "علوم متكاملة",
    "فلسفة ومنطق",
    "لغة فرنسية",
    "لغة ألمانية",
    "رياضيات",
    "تاريخ",
    "برمجة",
    "تربية دينية إسلامية",
    "تربية دينية مسيحية",
    "أنشطة",
]

DEFAULT_STUDENTS = [
    (1, "ابراهيم روماني خليفه غبريال ميخائيل"),
    (2, "ادم كريم محمد اسماعيل محمد"),
    (3, "احمد ربيعي خلف فتحي حماد"),
    (4, "احمد محمود حسن محمد"),
    (5, "بدر عبد الفتاح محمد عبد الفتاح محمد"),
    (6, "جورج فادي شكري بدروس عطيه"),
    (7, "حلمي احمد الدسوقي عزام"),
    (8, "حمزه مصطفي عدلي سيد لملوم"),
    (9, "روبير سمير ادوارد يوسف اسحق"),
    (10, "زياد احمد عبد المجيد عبد المجيد"),
    (11, "زياد احمد فهمي موسي موسي"),
    (12, "زياد محمد صلاح الشربيني المرسي 👑"),
    (13, "عبد الرحمن احمد عبد التواب"),
    (14, "عبد الرحمن محمد عبد الرحمن احمد"),
    (15, "عبد الله اسماعيل عبد الله اسماعيل البربري"),
    (16, "عمار شريف السيد"),
    (17, "عمر عبد الرحمن احمد عبد الرحمن احمد زيدان طاحون"),
    (18, "عماد الدين عصام سالم عبد المجيد"),
    (19, "لؤي ايهاب محمد عبد الحميد"),
    (20, "مازن احمد محمد عبد الراضي محمد"),
    (21, "محمد احمد كمال عرابي"),
    (22, "محمد جابر عبد الله عبد المطلب 👑"),
    (23, "محمد محمود محمد عبد العظيم 👑"),
    (24, "محمود احمد رجب محمود عبد النبي"),
    (25, "مصطفى عبد الرزاق"),
    (26, "مصطفي درويش محمد درويش"),
    (27, "مصطفي صبري عبد الرحيم ابراهيم"),
    (28, "معاذ عمرو محروس حسن سعد"),
    (29, "مينا ملاك عادل فخري اسكروس"),
    (30, "ياسين احمد خلف ابو الفضل"),
    (31, "ياسين عماد عبد عبد الفتاح"),
    (32, "يحيى محمود محمد كامل 👑"),
    (33, "يوسف صبري دسوقي حسن"),
    (34, "يوسف محسن شعبان محمد"),
]

engine_kwargs: dict[str, Any] = {"pool_pre_ping": True}
if DATABASE_URL.startswith("sqlite"):
    engine_kwargs["connect_args"] = {"check_same_thread": False}

engine = create_engine(DATABASE_URL, **engine_kwargs)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

# =====================================================================
# Database Models
# =====================================================================
class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(150), nullable=False)
    email = Column(String(200), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(32), default="student", nullable=False)
    token_version = Column(Integer, nullable=True)  # بيزيد مع الخروج عشان التوكنات القديمة تبطل
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


class StudentRecord(Base):
    __tablename__ = "students"
    id = Column(Integer, primary_key=True, index=True)
    seat_number = Column(Integer, unique=True, index=True, nullable=False)
    full_name = Column(String(200), nullable=False)
    email = Column(String(200), nullable=True)
    is_present = Column(Boolean, default=True, nullable=False)


class DailyAttendance(Base):
    __tablename__ = "daily_attendance"
    __table_args__ = (
        UniqueConstraint("attendance_date", "seat_number", "period_number", name="uq_day_seat_period"),
    )
    id = Column(Integer, primary_key=True, index=True)
    attendance_date = Column(Date, index=True, nullable=False)
    seat_number = Column(Integer, index=True, nullable=False)
    period_number = Column(Integer, default=1, nullable=False)
    is_present = Column(Boolean, default=True, nullable=False)
    updated_by = Column(String(150), nullable=True)
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


class RoomState(Base):
    __tablename__ = "room_state"
    id = Column(Integer, primary_key=True, index=True)
    temperature = Column(Integer, default=26, nullable=False)
    brightness = Column(Integer, default=320, nullable=False)
    attendance_count = Column(Integer, default=34, nullable=False)
    total_students = Column(Integer, default=34, nullable=False)
    fan_mode = Column(String(16), default="auto", nullable=False)
    light_mode = Column(String(16), default="auto", nullable=False)


class ForumQuestion(Base):
    __tablename__ = "forum_questions"
    id = Column(Integer, primary_key=True, index=True)
    subject = Column(String(100), index=True, nullable=False)
    author = Column(String(150), nullable=False)
    title = Column(String(250), nullable=False)
    body = Column(Text, default="", nullable=False)
    image_data = Column(Text, nullable=True)
    audio_data = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


class ForumReply(Base):
    __tablename__ = "forum_replies"
    id = Column(Integer, primary_key=True, index=True)
    question_id = Column(Integer, ForeignKey("forum_questions.id", ondelete="CASCADE"), nullable=False)
    author = Column(String(150), nullable=False)
    is_teacher = Column(Boolean, default=False, nullable=False)
    text = Column(Text, default="", nullable=False)
    image_data = Column(Text, nullable=True)
    audio_data = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


class Exam(Base):
    __tablename__ = "exams"
    id = Column(Integer, primary_key=True, index=True)
    subject = Column(String(100), index=True, nullable=False)
    title = Column(String(250), nullable=False)
    description = Column(Text, nullable=True)
    questions_json = Column(Text, nullable=False)
    duration_minutes = Column(Integer, nullable=True)
    created_by = Column(String(150), nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


class GradeRecord(Base):
    __tablename__ = "grades"
    id = Column(Integer, primary_key=True, index=True)
    exam_id = Column(Integer, nullable=False)
    exam_title = Column(String(250), nullable=False)
    subject = Column(String(100), nullable=False)
    student_name = Column(String(150), nullable=False)
    user_id = Column(Integer, nullable=True, index=True)
    score = Column(Integer, nullable=False)
    total = Column(Integer, nullable=False)
    # إجابات الأسئلة المقالية ودرجاتها (awarded = null لحد ما المدرس يصحح)
    essays_json = Column(Text, nullable=True)
    submitted_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


class Summary(Base):
    # ملخصات الطلاب: الملف نفسه جوه قاعدة البيانات عشان ميتمسحش مع كل Deploy
    __tablename__ = "summaries"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, nullable=False, index=True)
    author = Column(String(150), nullable=False)
    subject = Column(String(100), nullable=False)
    title = Column(String(200), nullable=False)
    filename = Column(String(200), nullable=False)
    content_type = Column(String(50), nullable=False)
    size = Column(Integer, nullable=False)
    data = Column(LargeBinary, nullable=False)  # فاضي لو الملف في الـ Bucket
    storage_key = Column(String(300), nullable=True)
    pending = Column(Boolean, nullable=True)  # True لحد ما الرفع على الـ Bucket يتأكد
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


class ExamDraft(Base):
    # محاولة امتحان الطالب أجّلها عشان يكملها بعدين
    __tablename__ = "exam_drafts"
    user_id = Column(Integer, primary_key=True, autoincrement=False)
    exam_id = Column(Integer, primary_key=True, autoincrement=False)
    answers_json = Column(Text, nullable=False)
    current_index = Column(Integer, nullable=False, default=0)
    seconds_left = Column(Integer, nullable=True)
    updated_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )


class AppSetting(Base):
    __tablename__ = "app_settings"
    key = Column(String(100), primary_key=True)
    value_json = Column(Text, nullable=False)


class ActivityLog(Base):
    __tablename__ = "activity_logs"
    id = Column(Integer, primary_key=True, index=True)
    actor = Column(String(150), nullable=False)
    action = Column(String(150), nullable=False)
    details = Column(Text, default="", nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


Base.metadata.create_all(bind=engine)


def _sync_legacy_schema() -> None:
    """
    create_all() بيعمل الجداول الناقصة بس، ومش بيعدّل جدول موجود قبل كده.
    الدالة دي بتوفّق الجداول القديمة مع الموديلات الحالية من غير ما تمسح أي بيانات:
      1) تضيف أي عمود ناقص (زي forum_questions.created_at).
      2) تشيل شرط NOT NULL من أي عمود قديم مش موجود في الموديلات (زي users.is_active).
    """
    is_postgres = engine.dialect.name == "postgresql"
    quote = engine.dialect.identifier_preparer.quote

    with engine.begin() as conn:
        inspector = inspect(conn)
        existing_tables = set(inspector.get_table_names())

        for table in Base.metadata.sorted_tables:
            if table.name not in existing_tables:
                continue

            db_columns = {c["name"]: c for c in inspector.get_columns(table.name)}
            pk_columns = set(inspector.get_pk_constraint(table.name)["constrained_columns"])

            for column in table.columns:
                if column.name not in db_columns:
                    column_type = column.type.compile(dialect=engine.dialect)
                    conn.execute(text(
                        f"ALTER TABLE {quote(table.name)} "
                        f"ADD COLUMN {'IF NOT EXISTS ' if is_postgres else ''}{quote(column.name)} {column_type}"
                    ))
                    print(f"[MIGRATE] added column {table.name}.{column.name}")

            if not is_postgres:
                continue

            if table.name == "daily_attendance":
                # قيد قديم من قبل نظام الحصص: بيمنع حفظ أكتر من حصة للطالب في نفس اليوم
                for constraint in inspector.get_unique_constraints(table.name):
                    if set(constraint["column_names"]) == {"attendance_date", "seat_number"}:
                        conn.execute(text(
                            f"ALTER TABLE {quote(table.name)} DROP CONSTRAINT {quote(constraint['name'])}"
                        ))
                        print(f"[MIGRATE] dropped old constraint {constraint['name']}")

            for name, info in db_columns.items():
                if name in table.columns.keys() or name in pk_columns:
                    continue
                if not info["nullable"] and info.get("default") is None:
                    conn.execute(text(
                        f"ALTER TABLE {quote(table.name)} ALTER COLUMN {quote(name)} DROP NOT NULL"
                    ))
                    print(f"[MIGRATE] dropped NOT NULL from {table.name}.{name}")


try:
    _sync_legacy_schema()
except Exception as _migrate_exc:
    print(f"[STARTUP] migration error: {type(_migrate_exc).__name__}: {_migrate_exc}")

# =====================================================================
# Auth & DB Helpers
# =====================================================================
security = HTTPBearer(auto_error=False)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _normalize_password(password: str) -> str:
    return unicodedata.normalize("NFKC", password or "")


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    pw = _normalize_password(password).encode("utf-8")
    digest = hashlib.pbkdf2_hmac("sha256", pw, salt.encode("utf-8"), PBKDF2_ITERATIONS).hex()
    return f"{salt}${digest}"


def verify_password(password: str, stored_hash: str) -> bool:
    if not stored_hash:
        return False
    stored = stored_hash.strip()
    candidates = [
        (password or "").encode("utf-8"),
        _normalize_password(password).encode("utf-8"),
    ]

    if "$" in stored:
        salt, expected = stored.split("$", 1)
        for iters in (PBKDF2_ITERATIONS, 120_000, 260_000, 600_000):
            for pw in candidates:
                computed = hashlib.pbkdf2_hmac("sha256", pw, salt.encode("utf-8"), iters).hex()
                if hmac.compare_digest(computed, expected):
                    return True
        return False

    if stored.startswith(("$2a$", "$2b$", "$2y$")):
        try:
            import bcrypt  # type: ignore

            return any(bcrypt.checkpw(pw, stored.encode("utf-8")) for pw in candidates)
        except Exception:
            return False

    if len(stored) == 64 and all(c in "0123456789abcdefABCDEF" for c in stored):
        return any(
            hmac.compare_digest(hashlib.sha256(pw).hexdigest(), stored.lower())
            for pw in candidates
        )

    return False


def _sync_users_sequence(db: Session) -> None:
    if not DATABASE_URL.startswith("postgresql"):
        return
    try:
        db.execute(
            text(
                "SELECT setval("
                "pg_get_serial_sequence('users', 'id'), "
                "COALESCE((SELECT MAX(id) FROM users), 0) + 1, "
                "false"
                ")"
            )
        )
        db.commit()
    except Exception as exc:
        db.rollback()
        print(f"[AUTH] sequence sync skipped: {exc}")


def create_access_token(user_id: int, role: str, version: int = 0) -> str:
    exp = int(datetime.now(timezone.utc).timestamp()) + 60 * 60 * 24 * 7
    payload = json.dumps({"sub": user_id, "role": role, "exp": exp, "ver": version}, separators=(",", ":")).encode("utf-8")
    sig = hmac.new(AUTH_SECRET.encode("utf-8"), payload, hashlib.sha256).hexdigest()
    return f"{payload.hex()}.{sig}"


def decode_access_token(token: str) -> Optional[dict[str, Any]]:
    try:
        payload_hex, sig = token.split(".", 1)
        payload_bytes = bytes.fromhex(payload_hex)
        expected_sig = hmac.new(AUTH_SECRET.encode("utf-8"), payload_bytes, hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, expected_sig):
            return None
        data = json.loads(payload_bytes.decode("utf-8"))
        if int(data.get("exp", 0)) < int(datetime.now(timezone.utc).timestamp()):
            return None
        return data
    except Exception:
        return None


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
    db: Session = Depends(get_db),
) -> User:
    if not credentials or not credentials.credentials:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="يجب تسجيل الدخول")
    claims = decode_access_token(credentials.credentials)
    if not claims:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="الجلسة غير صالحة أو منتهية")
    user = db.query(User).filter(User.id == int(claims["sub"])).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="المستخدم غير موجود")
    if int(claims.get("ver", 0)) != (user.token_version or 0):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="الجلسة انتهت، سجّل الدخول تاني")
    return user


def require_roles(*allowed_roles: str):
    allowed = {r.lower() for r in allowed_roles}

    def dependency(current_user: User = Depends(get_current_user)) -> User:
        if (current_user.role or "").lower() not in allowed:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="لا تملك صلاحية تنفيذ هذا الإجراء")
        return current_user

    return dependency


def serialize_user(user: User) -> dict[str, Any]:
    return {
        "id": user.id,
        "full_name": user.full_name,
        "email": user.email,
        "role": user.role,
    }


def _user_role(user: User) -> str:
    return (user.role or "").strip().lower()


def _check_media(value: Optional[str], kind: str, max_chars: int) -> Optional[str]:
    if not value:
        return None
    if not value.startswith(f"data:{kind}/") or len(value) > max_chars:
        label = "الصورة" if kind == "image" else "الملف الصوتي"
        raise HTTPException(status_code=400, detail=f"{label}: صيغة غير صالحة أو الحجم كبير جداً")
    return value


def _append_activity_log(actor: str, action: str, details: str = "", db: Optional[Session] = None) -> None:
    own_session = db is None
    session = db or SessionLocal()
    try:
        session.add(ActivityLog(actor=actor, action=action, details=details))
        session.commit()
    except Exception as exc:
        session.rollback()
        print(f"[LOG] activity log skipped: {type(exc).__name__}: {exc}")
    finally:
        if own_session:
            session.close()


def _get_teacher_visible_subtabs(db: Session) -> dict[str, bool]:
    default_map = {
        "attendance": False,
        "exams_store": True,
        "students_roles": False,
        "activity": False,
    }
    row = db.query(AppSetting).filter(AppSetting.key == "teacher_visible_subtabs").first()
    if not row:
        return default_map
    try:
        parsed = json.loads(row.value_json)
        if isinstance(parsed, dict):
            return {**default_map, **{k: bool(v) for k, v in parsed.items() if k in default_map}}
    except Exception:
        pass
    return default_map


def ensure_seed_data(db: Session) -> None:
    existing_seats = {r[0] for r in db.query(StudentRecord.seat_number).all()}
    for seat_num, name in DEFAULT_STUDENTS:
        if seat_num not in existing_seats:
            db.add(StudentRecord(seat_number=seat_num, full_name=name, is_present=True))

    room = db.query(RoomState).first()
    if not room:
        room = RoomState(
            temperature=26,
            brightness=320,
            attendance_count=len(DEFAULT_STUDENTS),
            total_students=len(DEFAULT_STUDENTS),
            fan_mode="auto",
            light_mode="auto",
        )
        db.add(room)

    if not db.query(AppSetting).filter(AppSetting.key == "teacher_visible_subtabs").first():
        db.add(
            AppSetting(
                key="teacher_visible_subtabs",
                value_json=json.dumps({"attendance": False, "exams_store": True, "students_roles": False, "activity": False}),
            )
        )

    db.commit()


with SessionLocal() as _seed_db:
    try:
        ensure_seed_data(_seed_db)
    except Exception as _seed_exc:
        _seed_db.rollback()
        print(f"[STARTUP] seed error: {type(_seed_exc).__name__}: {_seed_exc}")


def recalculate_room_attendance(db: Session, target_date: date) -> RoomState:
    ensure_seed_data(db)
    room = db.query(RoomState).first()
    if not room:
        room = RoomState(
            temperature=26,
            brightness=320,
            attendance_count=len(DEFAULT_STUDENTS),
            total_students=len(DEFAULT_STUDENTS),
            fan_mode="auto",
            light_mode="auto",
        )
        db.add(room)
        db.flush()

    students = db.query(StudentRecord).order_by(StudentRecord.seat_number.asc()).all()
    total = len(students)

    rows = db.query(DailyAttendance).filter(DailyAttendance.attendance_date == target_date).all()
    grid: dict[int, dict[int, bool]] = {p: {st.seat_number: True for st in students} for p in PERIOD_NUMBERS}
    for r in rows:
        p = int(r.period_number or 1)
        if p in grid and r.seat_number in grid[p]:
            grid[p][r.seat_number] = bool(r.is_present)

    present_students = 0
    for st in students:
        if all(grid[p].get(st.seat_number, True) for p in PERIOD_NUMBERS):
            present_students += 1

    room.total_students = total
    room.attendance_count = present_students
    return room


def _build_period_summary(students: list[StudentRecord], period_rows: list[DailyAttendance]) -> dict[str, Any]:
    present_map = {st.seat_number: True for st in students}
    for r in period_rows:
        present_map[r.seat_number] = bool(r.is_present)

    absent_students = []
    present_count = 0
    for st in students:
        if present_map.get(st.seat_number, True):
            present_count += 1
        else:
            absent_students.append({"seat_number": st.seat_number, "full_name": st.full_name})

    return {
        "total_students": len(students),
        "present_count": present_count,
        "absent_count": len(absent_students),
        "absent_students": absent_students,
    }


def _build_daily_attendance_payload(db: Session, target_date: date, period_number: int = 1) -> dict[str, Any]:
    students = db.query(StudentRecord).order_by(StudentRecord.seat_number.asc()).all()
    rows = db.query(DailyAttendance).filter(DailyAttendance.attendance_date == target_date).all()

    by_period: dict[int, list[DailyAttendance]] = {p: [] for p in PERIOD_NUMBERS}
    for r in rows:
        by_period.setdefault(int(r.period_number or 1), []).append(r)

    periods_payload = {
        str(p): _build_period_summary(students, by_period.get(p, []))
        for p in PERIOD_NUMBERS
    }

    p_clean = period_number if period_number in PERIOD_NUMBERS else 1
    p_rows = by_period.get(p_clean, [])
    p_map = {r.seat_number: bool(r.is_present) for r in p_rows}
    students_attendance = [
        {
            "seat_number": st.seat_number,
            "full_name": st.full_name,
            "is_present": p_map.get(st.seat_number, True),
        }
        for st in students
    ]

    return {
        "date": target_date.isoformat(),
        "period_number": p_clean,
        "periods_attendance": periods_payload,
        "students_attendance": students_attendance,
    }


def _build_attendance_days_history(db: Session, only_date: Optional[date] = None) -> list[dict[str, Any]]:
    students = db.query(StudentRecord).order_by(StudentRecord.seat_number.asc()).all()
    query = db.query(DailyAttendance)
    if only_date:
        query = query.filter(DailyAttendance.attendance_date == only_date)
    all_rows = query.order_by(DailyAttendance.attendance_date.desc()).all()

    by_date: dict[date, list[DailyAttendance]] = {}
    for r in all_rows:
        if r.attendance_date is not None:
            by_date.setdefault(r.attendance_date, []).append(r)

    history = []
    for d_key in sorted(by_date.keys(), reverse=True):
        rows = by_date[d_key]
        by_period: dict[int, dict[int, bool]] = {p: {st.seat_number: True for st in students} for p in PERIOD_NUMBERS}
        for r in rows:
            p = int(r.period_number or 1)
            if p in by_period:
                by_period[p][r.seat_number] = bool(r.is_present)

        absent_by_seat: dict[int, dict[str, Any]] = {}
        escaped_by_seat: dict[int, dict[str, Any]] = {}

        for st in students:
            was_present_before = False
            for p in sorted(PERIOD_NUMBERS):
                is_present = by_period[p].get(st.seat_number, True)
                if is_present:
                    was_present_before = True
                elif was_present_before:
                    entry = escaped_by_seat.setdefault(
                        st.seat_number, {"seat_number": st.seat_number, "full_name": st.full_name, "periods": []}
                    )
                    entry["periods"].append(p)
                else:
                    entry = absent_by_seat.setdefault(
                        st.seat_number, {"seat_number": st.seat_number, "full_name": st.full_name, "periods": []}
                    )
                    entry["periods"].append(p)

        absent_students = sorted(absent_by_seat.values(), key=lambda x: x["seat_number"])
        escaped_students = sorted(escaped_by_seat.values(), key=lambda x: x["seat_number"])

        history.append(
            {
                "date": d_key.isoformat(),
                "total_students": len(students),
                "absent_count": len(absent_students),
                "escaped_count": len(escaped_students),
                "absent_names": [x["full_name"] for x in absent_students],
                "escaped_names": [x["full_name"] for x in escaped_students],
                "absent_students": absent_students,
                "escaped_students": escaped_students,
            }
        )
    return history


def _build_forum_payload(db: Session) -> dict[str, list[dict[str, Any]]]:
    data: dict[str, list[dict[str, Any]]] = {subj: [] for subj in DEFAULT_SUBJECTS}
    questions = db.query(ForumQuestion).order_by(ForumQuestion.id.asc()).all()
    replies_by_q: dict[int, list[ForumReply]] = {}
    for rep in db.query(ForumReply).order_by(ForumReply.id.asc()).all():
        replies_by_q.setdefault(rep.question_id, []).append(rep)

    for q in questions:
        bucket = data.setdefault(q.subject, [])
        bucket.append(
            {
                "id": q.id,
                "author": q.author,
                "title": q.title,
                "body": q.body,
                "imageData": q.image_data,
                "audioData": q.audio_data,
                "replies": [
                    {
                        "id": r.id,
                        "author": r.author,
                        "isTeacher": bool(r.is_teacher),
                        "text": r.text,
                        "imageData": r.image_data,
                        "audioData": r.audio_data,
                    }
                    for r in replies_by_q.get(q.id, [])
                ],
            }
        )
    return data


MAX_ESSAY_ANSWER = 5000


def _is_essay(question: dict[str, Any]) -> bool:
    return question.get("type") == "essay"


def _essays_of(record: "GradeRecord") -> list[dict[str, Any]]:
    try:
        return json.loads(record.essays_json) if record.essays_json else []
    except Exception:
        return []


def _is_pending(record: "GradeRecord") -> bool:
    return any(e.get("awarded") is None for e in _essays_of(record))


def _build_exams_payload(db: Session, include_answers: bool = True) -> list[dict[str, Any]]:
    exams = db.query(Exam).order_by(Exam.id.desc()).all()
    result = []
    for ex in exams:
        try:
            questions = json.loads(ex.questions_json)
        except Exception:
            questions = []
        if not include_answers:
            questions = [{k: v for k, v in q.items() if k not in ("correct_index", "model_answer")} for q in questions]
        result.append(
            {
                "id": ex.id,
                "subject": ex.subject,
                "title": ex.title,
                "description": ex.description,
                "questions": questions,
                "duration_minutes": ex.duration_minutes,
                "created_by": ex.created_by,
                "created_at": ex.created_at.isoformat() if ex.created_at else None,
            }
        )
    return result


# =====================================================================
# Schemas
# =====================================================================
class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=150)
    email: str = Field(..., min_length=4, max_length=200)
    password: str = Field(..., min_length=4, max_length=200)


class LoginRequest(BaseModel):
    email: str
    password: str


class ResetPasswordRequest(BaseModel):
    email: str
    new_password: str = Field(..., min_length=4, max_length=200)


class RoleUpdateRequest(BaseModel):
    role: Literal["student", "teacher", "admin", "owner"]


class StudentCreateRequest(BaseModel):
    seat_number: int = Field(..., ge=1)
    full_name: str = Field(..., min_length=2, max_length=200)
    email: Optional[str] = None
    is_present: bool = True


class AttendanceRecordItem(BaseModel):
    seat_number: int = Field(..., ge=1)
    period_number: int = Field(default=1, ge=1, le=8)
    is_present: bool


class DailyAttendanceBatchUpdate(BaseModel):
    attendance_date: date
    period_number: Optional[int] = Field(default=1, ge=1, le=8)
    records: list[AttendanceRecordItem] = Field(default_factory=list)


class RoomUpdateRequest(BaseModel):
    temperature: Optional[int] = None
    brightness: Optional[int] = None
    fan_mode: Optional[Literal["auto", "on", "off"]] = None
    light_mode: Optional[Literal["auto", "on", "off"]] = None


class ForumQuestionCreate(BaseModel):
    subject: str
    author: str
    title: str
    body: str = ""
    image_data: Optional[str] = None
    audio_data: Optional[str] = None


class ForumReplyCreate(BaseModel):
    subject: str
    question_id: Optional[int] = None
    question_index: Optional[int] = Field(default=None, ge=0)
    author: str = ""
    is_teacher: bool = False
    text: str = ""
    image_data: Optional[str] = None
    audio_data: Optional[str] = None


class ExamQuestionItem(BaseModel):
    question_text: str
    type: Literal["mcq", "essay"] = "mcq"
    options: list[str] = Field(default_factory=list)
    correct_index: int = 0
    points: int = Field(default=1, ge=1, le=100)  # للمقالي بس
    model_answer: Optional[str] = None


class ExamCreateRequest(BaseModel):
    subject: str
    title: str
    description: Optional[str] = None
    questions: list[ExamQuestionItem]
    duration_minutes: Optional[int] = Field(default=None, ge=1, le=600)


class GradeCreateRequest(BaseModel):
    exam_id: int
    answers: list[StrictInt | StrictStr | None]


class EssayGradeRequest(BaseModel):
    marks: list[int]


class ExamDraftRequest(BaseModel):
    answers: list[StrictInt | StrictStr | None]
    current_index: int = 0
    seconds_left: Optional[int] = None


class SummaryCreateRequest(BaseModel):
    subject: str
    title: str
    filename: str
    data: str = Field(max_length=7_100_000)


class SummaryUploadRequest(BaseModel):
    subject: str
    title: str
    filename: str
    content_type: str
    size: int


class LogsSubtabsUpdateRequest(BaseModel):
    teacher_visible: dict[str, bool]


# =====================================================================
# FastAPI App
# =====================================================================
app = FastAPI(title="Smart Classroom API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_origin_regex=ALLOWED_ORIGIN_REGEX,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _cors_headers_for_request(request: Request) -> dict[str, str]:
    origin = (request.headers.get("origin") or "").rstrip("/")
    if origin in ALLOWED_ORIGINS:
        return {
            "Access-Control-Allow-Origin": origin,
            "Access-Control-Allow-Methods": "*",
            "Access-Control-Allow-Headers": "*",
            "Vary": "Origin",
        }
    return {}


# ===================== الحماية =====================
MIN_PASSWORD_LENGTH = 8
LOGIN_WINDOW_SECONDS = 15 * 60
# (أقصى محاولات غلط في ربع ساعة): لنفس الإيميل من نفس الجهاز، للإيميل من أي جهاز، وللجهاز على أي إيميل
MAX_FAILS_PAIR, MAX_FAILS_EMAIL, MAX_FAILS_IP = 5, 20, 60
_login_fails: dict[str, list[float]] = {}


def _client_ip(request: Request) -> str:
    # Railway بيحط عنوان الجهاز الحقيقي في X-Real-IP
    return request.headers.get("x-real-ip") or (request.client.host if request.client else "?")


def _login_limits(request: Request, email: str) -> list[tuple[str, int]]:
    ip = _client_ip(request)
    return [(f"pair:{ip}:{email}", MAX_FAILS_PAIR), (f"email:{email}", MAX_FAILS_EMAIL), (f"ip:{ip}", MAX_FAILS_IP)]


def _recent_fails(key: str) -> list[float]:
    limit = time.time() - LOGIN_WINDOW_SECONDS
    recent = [t for t in _login_fails.get(key, []) if t > limit]
    if recent:
        _login_fails[key] = recent
    else:
        _login_fails.pop(key, None)
    return recent


def _require_strong_password(password: str) -> None:
    if len(password) < MIN_PASSWORD_LENGTH:
        raise HTTPException(status_code=400, detail=f"كلمة المرور لازم تكون {MIN_PASSWORD_LENGTH} حروف أو أرقام على الأقل")


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    response.headers.setdefault("Strict-Transport-Security", "max-age=31536000")
    response.headers.setdefault("Cache-Control", "no-store")
    return response


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    print(f"[UNHANDLED] {request.method} {request.url.path} -> {type(exc).__name__}: {exc}")
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": f"خطأ داخلي في الخادم: {type(exc).__name__}"},
        headers=_cors_headers_for_request(request),
    )


@app.get("/health")
def health_check():
    # database لازم تكون postgresql على Railway، لو sqlite البيانات بتتمسح مع كل إعادة تشغيل
    return {"status": "ok", "database": engine.dialect.name}


# Auth Routes
@app.post("/api/auth/register")
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    _require_strong_password(payload.password)
    email_clean = payload.email.strip().lower()
    if db.query(User).filter(func.lower(func.trim(User.email)) == email_clean).first():
        raise HTTPException(status_code=400, detail="البريد الإلكتروني مسجل بالفعل")

    role = "owner" if db.query(User).count() == 0 else "student"
    user = User(
        full_name=payload.full_name.strip(),
        email=email_clean,
        password_hash=hash_password(payload.password),
        role=role,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        print(f"[AUTH] register IntegrityError for {email_clean}: {exc}")
        if db.query(User).filter(func.lower(func.trim(User.email)) == email_clean).first():
            raise HTTPException(status_code=400, detail="البريد الإلكتروني مسجل بالفعل")
        _sync_users_sequence(db)
        retry_user = User(
            full_name=payload.full_name.strip(),
            email=email_clean,
            password_hash=hash_password(payload.password),
            role=role,
        )
        db.add(retry_user)
        try:
            db.commit()
            user = retry_user
        except IntegrityError:
            db.rollback()
            raise HTTPException(status_code=409, detail="تعارض في قاعدة البيانات أثناء إنشاء الحساب")

    db.refresh(user)

    token = create_access_token(user.id, user.role, user.token_version or 0)
    _append_activity_log(user.full_name, "إنشاء حساب", f"الدور: {user.role}", db)
    return {"access_token": token, "user": serialize_user(user)}


@app.post("/api/auth/login")
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    email_clean = (payload.email or "").strip().lower()
    limits = _login_limits(request, email_clean[:200])
    if any(len(_recent_fails(key)) >= maximum for key, maximum in limits):
        raise HTTPException(status_code=429, detail="محاولات دخول كتير غلط. استنى ربع ساعة وحاول تاني")

    def failed() -> None:
        for key, _ in limits:
            _login_fails.setdefault(key, []).append(time.time())

    user = db.query(User).filter(func.lower(func.trim(User.email)) == email_clean).first()
    if not user:
        if AUTH_DEBUG:
            print(f"[AUTH] login failed: user not found ({email_clean})")
        failed()
        raise HTTPException(status_code=401, detail="البريد الإلكتروني أو كلمة المرور غير صحيحة")
    if not verify_password(payload.password, user.password_hash):
        if AUTH_DEBUG:
            print(f"[AUTH] login failed: bad password for {email_clean}")
        failed()
        raise HTTPException(status_code=401, detail="البريد الإلكتروني أو كلمة المرور غير صحيحة")

    _login_fails.pop(limits[0][0], None)
    token = create_access_token(user.id, user.role, user.token_version or 0)
    return {"access_token": token, "user": serialize_user(user)}


@app.post("/api/auth/reset-password")
def reset_password_for_owner(
    payload: ResetPasswordRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("owner")),
):
    email_clean = payload.email.strip().lower()
    target = db.query(User).filter(func.lower(func.trim(User.email)) == email_clean).first()
    if not target:
        raise HTTPException(status_code=404, detail="المستخدم غير موجود")
    _require_strong_password(payload.new_password)
    target.password_hash = hash_password(payload.new_password)
    target.token_version = (target.token_version or 0) + 1
    db.commit()
    _append_activity_log(current_user.full_name, "إعادة تعيين كلمة مرور", target.email, db)
    return {"ok": True}


@app.get("/api/auth/me")
def me(current_user: User = Depends(get_current_user)):
    return {"user": serialize_user(current_user)}


@app.post("/api/auth/logout")
def logout(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    current_user.token_version = (current_user.token_version or 0) + 1
    db.commit()
    return {"ok": True, "user_id": current_user.id}


# State & Room Routes
def _can_see_attendance(db: Session, user: User) -> bool:
    # أسماء الغياب للإدارة، وللمدرس لو تبويب الغياب ظاهر له
    role = _user_role(user)
    return role in ("owner", "admin") or (role == "teacher" and _get_teacher_visible_subtabs(db)["attendance"])


@app.get("/api/state")
def get_state(
    target_date: Optional[date] = Query(default=None),
    period_number: int = Query(default=1, ge=1, le=8),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    d_clean = target_date or date.today()
    role = _user_role(current_user)
    can_see_attendance = _can_see_attendance(db, current_user)
    room = None
    try:
        room = recalculate_room_attendance(db, d_clean)
        db.commit()
    except Exception as exc:
        db.rollback()
        print(f"[STATE] recalculate error: {type(exc).__name__}: {exc}")
        try:
            room = db.query(RoomState).first()
        except Exception:
            room = None

    attendance_payload = {"periods_attendance": {}, "students_attendance": []}
    attendance_days = []
    if can_see_attendance:
        try:
            attendance_payload = _build_daily_attendance_payload(db, d_clean, period_number)
        except Exception as exc:
            db.rollback()
            print(f"[STATE] attendance payload error: {type(exc).__name__}: {exc}")
            attendance_payload = {
                "date": d_clean.isoformat(),
                "period_number": period_number,
                "periods_attendance": {},
                "students_attendance": [],
            }

        try:
            attendance_days = _build_attendance_days_history(db)
        except Exception as exc:
            db.rollback()
            print(f"[STATE] attendance history error: {type(exc).__name__}: {exc}")
            attendance_days = []

    try:
        forum_payload = _build_forum_payload(db)
    except Exception as exc:
        db.rollback()
        print(f"[STATE] forum error: {type(exc).__name__}: {exc}")
        forum_payload = {subj: [] for subj in DEFAULT_SUBJECTS}

    try:
        exams_payload = _build_exams_payload(db, include_answers=role in STAFF_ROLES)
    except Exception as exc:
        db.rollback()
        print(f"[STATE] exams error: {type(exc).__name__}: {exc}")
        exams_payload = []

    try:
        paused_exam_ids = [
            row.exam_id
            for row in db.query(ExamDraft.exam_id).filter(ExamDraft.user_id == current_user.id).all()
        ]
    except Exception as exc:
        db.rollback()
        print(f"[STATE] exam drafts error: {type(exc).__name__}: {exc}")
        paused_exam_ids = []

    # آخر درجة للطالب في كل امتحان، عشان تفضل ظاهرة بعد ما يقفل الموقع ويرجع
    my_scores: dict[str, dict[str, Any]] = {}
    try:
        rows = db.query(GradeRecord).filter(GradeRecord.user_id == current_user.id).order_by(GradeRecord.id.asc())
        for g in rows.all():
            my_scores[str(g.exam_id)] = {"score": g.score, "total": g.total, "pending": _is_pending(g)}
    except Exception as exc:
        db.rollback()
        print(f"[STATE] scores error: {type(exc).__name__}: {exc}")

    return {
        "user": serialize_user(current_user),
        "room": {
            "temperature": room.temperature if room else 26,
            "brightness": room.brightness if room else 320,
            "attendance_count": room.attendance_count if room else len(DEFAULT_STUDENTS),
            "total_students": room.total_students if room else len(DEFAULT_STUDENTS),
            "fan_mode": room.fan_mode if room else "auto",
            "light_mode": room.light_mode if room else "auto",
        },
        "periods_attendance": attendance_payload["periods_attendance"],
        "students_attendance": attendance_payload["students_attendance"],
        "attendance_days": attendance_days,
        "students": [
            {"seat_number": st.seat_number, "full_name": st.full_name}
            for st in db.query(StudentRecord).order_by(StudentRecord.seat_number.asc()).all()
        ],
        "forum": forum_payload,
        "exams": exams_payload,
        "paused_exam_ids": paused_exam_ids,
        "my_scores": my_scores,
    }


@app.post("/api/room")
def update_room(
    payload: RoomUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("owner", "admin")),
):
    room = db.query(RoomState).first() or RoomState()
    if payload.temperature is not None:
        room.temperature = payload.temperature
    if payload.brightness is not None:
        room.brightness = payload.brightness
    if payload.fan_mode is not None:
        room.fan_mode = payload.fan_mode
    if payload.light_mode is not None:
        room.light_mode = payload.light_mode
    db.add(room)
    db.commit()
    db.refresh(room)
    _append_activity_log(current_user.full_name, "تحديث حالة الفصل", json.dumps(payload.model_dump(exclude_none=True)), db)
    return {"ok": True, "room": {"temperature": room.temperature, "brightness": room.brightness, "fan_mode": room.fan_mode, "light_mode": room.light_mode}}


# Attendance Routes
@app.put("/api/attendance/daily")
def save_daily_attendance(
    payload: DailyAttendanceBatchUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("owner", "admin")),
):
    if len(payload.records) > MAX_ATTENDANCE_BATCH_RECORDS:
        raise HTTPException(
            status_code=400,
            detail=f"عدد السجلات في الطلب الواحد يتجاوز الحد المسموح ({MAX_ATTENDANCE_BATCH_RECORDS})",
        )

    target_date = payload.attendance_date
    default_period = payload.period_number if payload.period_number in PERIOD_NUMBERS else None

    existing_rows = (
        db.query(DailyAttendance)
        .filter(DailyAttendance.attendance_date == target_date)
        .all()
    )
    existing_map = {
        (row.seat_number, int(row.period_number or 1)): row
        for row in existing_rows
    }
    student_map = {
        st.seat_number: st
        for st in db.query(StudentRecord).all()
    }

    touched_periods: set[int] = set()

    for item in payload.records:
        p_num = item.period_number if item.period_number in PERIOD_NUMBERS else (default_period or 1)
        touched_periods.add(p_num)
        key = (item.seat_number, p_num)

        if key in existing_map:
            row = existing_map[key]
            row.is_present = item.is_present
            row.updated_by = current_user.full_name
            row.updated_at = datetime.now(timezone.utc)
        else:
            new_row = DailyAttendance(
                attendance_date=target_date,
                seat_number=item.seat_number,
                period_number=p_num,
                is_present=item.is_present,
                updated_by=current_user.full_name,
                updated_at=datetime.now(timezone.utc),
            )
            db.add(new_row)
            existing_map[key] = new_row

        if item.seat_number in student_map:
            student_map[item.seat_number].is_present = item.is_present

    room = recalculate_room_attendance(db, target_date)
    db.commit()
    db.refresh(room)

    _append_activity_log(
        actor=current_user.full_name,
        action="حفظ غياب يومي",
        details=f"تم حفظ غياب يوم {target_date.isoformat()} ({len(payload.records)} سجل)",
        db=db,
    )

    active_period = default_period or (sorted(touched_periods)[0] if touched_periods else 1)
    result = _build_daily_attendance_payload(db, target_date, active_period)
    result["days"] = _build_attendance_days_history(db)
    result["room"] = {
        "temperature": room.temperature,
        "brightness": room.brightness,
        "attendance_count": room.attendance_count,
        "total_students": room.total_students,
        "fan_mode": room.fan_mode,
        "light_mode": room.light_mode,
    }
    return result


# Students & Owner Routes
@app.get("/api/attendance/day")
def get_attendance_day(
    day: date = Query(..., alias="date"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # للعرض بس: من غير أي تعديل على قاعدة البيانات
    if not _can_see_attendance(db, current_user):
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية لعرض الغياب")
    history = _build_attendance_days_history(db, only_date=day)
    if not history:
        raise HTTPException(status_code=404, detail="لم يتم حفظ غياب هذا اليوم بعد")
    students = db.query(StudentRecord).order_by(StudentRecord.seat_number.asc()).all()
    return {
        **history[0],
        "students": [{"seat_number": s.seat_number, "full_name": s.full_name} for s in students],
    }


@app.get("/api/students")
def list_students(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("owner")),
):
    students = db.query(StudentRecord).order_by(StudentRecord.seat_number.asc()).all()
    return {
        "students": [
            {"id": s.id, "seat_number": s.seat_number, "full_name": s.full_name, "email": s.email, "is_present": s.is_present}
            for s in students
        ]
    }


@app.post("/api/students")
def create_student(
    payload: StudentCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("owner")),
):
    if db.query(StudentRecord).filter(StudentRecord.seat_number == payload.seat_number).first():
        raise HTTPException(status_code=400, detail="رقم الجلوس مسجل بالفعل")
    student = StudentRecord(
        seat_number=payload.seat_number,
        full_name=payload.full_name.strip(),
        email=payload.email.strip() if payload.email else None,
        is_present=payload.is_present,
    )
    db.add(student)
    db.commit()
    db.refresh(student)
    _append_activity_log(current_user.full_name, "إضافة طالب", f"#{student.seat_number} - {student.full_name}", db)
    return {"ok": True, "student": {"id": student.id, "seat_number": student.seat_number, "full_name": student.full_name}}


@app.get("/api/owner/users")
def list_users_for_owner(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("owner")),
):
    users = db.query(User).order_by(User.id.asc()).all()
    return {"users": [serialize_user(u) for u in users]}


@app.patch("/api/owner/users/{user_id}/role")
def update_user_role(
    user_id: int,
    payload: RoleUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("owner")),
):
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="المستخدم غير موجود")
    if _user_role(target) == "owner" and payload.role != "owner":
        if db.query(User).filter(func.lower(User.role) == "owner").count() <= 1:
            raise HTTPException(status_code=400, detail="لا يمكن تغيير دور المالك الوحيد للنظام")
    target.role = payload.role
    db.commit()
    db.refresh(target)
    _append_activity_log(current_user.full_name, "تغيير دور مستخدم", f"{target.email} -> {target.role}", db)
    return {"ok": True, "user": serialize_user(target)}


# Forum Routes
@app.post("/api/forum/questions")
def create_forum_question(
    payload: ForumQuestionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = ForumQuestion(
        subject=payload.subject.strip(),
        author=current_user.full_name,
        title=payload.title.strip(),
        body=payload.body.strip(),
        image_data=_check_media(payload.image_data, "image", 3_000_000),
        audio_data=_check_media(payload.audio_data, "audio", 4_500_000),
    )
    db.add(q)
    db.commit()
    forum = _build_forum_payload(db)
    return {"ok": True, "questions": forum.get(q.subject, [])}


@app.post("/api/forum/replies")
def create_forum_reply(
    payload: ForumReplyCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("owner", "admin", "teacher")),
):
    target_q = None
    if payload.question_id is not None:
        target_q = db.query(ForumQuestion).filter(ForumQuestion.id == payload.question_id).first()
    elif payload.question_index is not None:
        questions = (
            db.query(ForumQuestion)
            .filter(ForumQuestion.subject == payload.subject)
            .order_by(ForumQuestion.id.asc())
            .all()
        )
        if payload.question_index < len(questions):
            target_q = questions[payload.question_index]
    if not target_q:
        raise HTTPException(status_code=404, detail="السؤال غير موجود")
    subject = target_q.subject
    reply = ForumReply(
        question_id=target_q.id,
        author=current_user.full_name,
        is_teacher=True,
        text=payload.text.strip(),
        image_data=_check_media(payload.image_data, "image", 3_000_000),
        audio_data=_check_media(payload.audio_data, "audio", 4_500_000),
    )
    db.add(reply)
    db.commit()
    forum = _build_forum_payload(db)
    return {"ok": True, "questions": forum.get(subject, [])}


@app.delete("/api/forum/questions/{question_id}")
def delete_forum_question(
    question_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("owner", "admin", "teacher")),
):
    q = db.query(ForumQuestion).filter(ForumQuestion.id == question_id).first()
    if not q:
        raise HTTPException(status_code=404, detail="السؤال غير موجود")
    subject = q.subject
    db.query(ForumReply).filter(ForumReply.question_id == q.id).delete()
    db.delete(q)
    db.commit()
    forum = _build_forum_payload(db)
    return {"ok": True, "questions": forum.get(subject, [])}


@app.delete("/api/forum/replies/{reply_id}")
def delete_forum_reply(
    reply_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("owner", "admin", "teacher")),
):
    rep = db.query(ForumReply).filter(ForumReply.id == reply_id).first()
    if not rep:
        raise HTTPException(status_code=404, detail="الرد غير موجود")
    q = db.query(ForumQuestion).filter(ForumQuestion.id == rep.question_id).first()
    subject = q.subject if q else ""
    db.delete(rep)
    db.commit()
    forum = _build_forum_payload(db)
    return {"ok": True, "questions": forum.get(subject, [])}


# Exams & Grades Routes
@app.post("/api/exams")
def create_exam(
    payload: ExamCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("owner", "teacher")),
):
    if not payload.title.strip() or not payload.questions:
        raise HTTPException(status_code=400, detail="اكتب عنوان الامتحان وسؤالاً واحداً على الأقل")
    for number, q in enumerate(payload.questions, start=1):
        if not q.question_text.strip() or (q.type == "mcq" and (
                len(q.options) < 2
                or not all(o.strip() for o in q.options)
                or not 0 <= q.correct_index < len(q.options))):
            raise HTTPException(status_code=400, detail=f"بيانات السؤال رقم {number} غير مكتملة")
    exam = Exam(
        duration_minutes=payload.duration_minutes,
        subject=payload.subject.strip(),
        title=payload.title.strip(),
        description=payload.description.strip() if payload.description else None,
        questions_json=json.dumps([q.model_dump() for q in payload.questions], ensure_ascii=False),
        created_by=current_user.full_name,
    )
    db.add(exam)
    db.commit()
    _append_activity_log(current_user.full_name, "نشر امتحان", f"{exam.subject} - {exam.title}", db)
    return {"ok": True, "exams": _build_exams_payload(db)}


@app.delete("/api/exams/{exam_id}")
def delete_exam(
    exam_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("owner", "teacher")),
):
    exam = db.query(Exam).filter(Exam.id == exam_id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="الامتحان غير موجود")
    db.query(ExamDraft).filter(ExamDraft.exam_id == exam_id).delete(synchronize_session=False)
    db.delete(exam)
    db.commit()
    return {"ok": True, "exams": _build_exams_payload(db)}


@app.get("/api/exams/{exam_id}/draft")
def get_exam_draft(
    exam_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    draft = db.get(ExamDraft, (current_user.id, exam_id))
    if not draft:
        return {"ok": True, "draft": None}
    return {
        "ok": True,
        "draft": {
            "answers": json.loads(draft.answers_json),
            "current_index": draft.current_index,
            "seconds_left": draft.seconds_left,
        },
    }


@app.put("/api/exams/{exam_id}/draft")
def save_exam_draft(
    exam_id: int,
    payload: ExamDraftRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    exam = db.query(Exam).filter(Exam.id == exam_id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="الامتحان غير موجود")
    questions = json.loads(exam.questions_json)
    def fits(answer, q) -> bool:
        if answer is None:
            return True
        if _is_essay(q):
            return isinstance(answer, str) and len(answer) <= MAX_ESSAY_ANSWER
        return isinstance(answer, int) and 0 <= answer < len(q.get("options", []))

    if len(payload.answers) != len(questions) or not all(map(fits, payload.answers, questions)):
        raise HTTPException(status_code=400, detail="الإجابات غير متوافقة مع الامتحان")

    seconds_left = None
    if exam.duration_minutes:
        full = exam.duration_minutes * 60
        seconds_left = full if payload.seconds_left is None else max(0, min(payload.seconds_left, full))

    draft = db.get(ExamDraft, (current_user.id, exam.id))
    if not draft:
        draft = ExamDraft(user_id=current_user.id, exam_id=exam.id)
        db.add(draft)
    draft.answers_json = json.dumps(payload.answers)
    draft.current_index = max(0, min(payload.current_index, len(questions) - 1))
    draft.seconds_left = seconds_left
    db.commit()
    return {"ok": True}


@app.delete("/api/exams/{exam_id}/draft")
def discard_exam_draft(
    exam_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    db.query(ExamDraft).filter(
        ExamDraft.user_id == current_user.id, ExamDraft.exam_id == exam_id
    ).delete(synchronize_session=False)
    db.commit()
    return {"ok": True}


@app.post("/api/grades")
def create_grade(
    payload: GradeCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    exam = db.query(Exam).filter(Exam.id == payload.exam_id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="الامتحان غير موجود")
    # التصحيح هنا، عشان محدش يقدر يبعت درجة أو اسم من عنده
    questions = json.loads(exam.questions_json)
    correct = [-1 if _is_essay(q) else int(q.get("correct_index", 0)) for q in questions]
    answers = list(payload.answers) + [None] * (len(questions) - len(payload.answers))
    score = 0
    total = 0
    essays = []
    for index, (q, answer) in enumerate(zip(questions, answers)):
        if not _is_essay(q):
            total += 1
            score += int(answer == correct[index])
            continue
        written = answer.strip()[:MAX_ESSAY_ANSWER] if isinstance(answer, str) else ""
        points = int(q.get("points", 1))
        total += points
        essays.append({
            "question": q["question_text"],
            "model_answer": q.get("model_answer") or "",
            "answer": written,
            "points": points,
            # السؤال المتساب فاضي مش محتاج تصحيح
            "awarded": None if written else 0,
        })
    db.add(
        GradeRecord(
            exam_id=exam.id,
            exam_title=exam.title,
            subject=exam.subject,
            student_name=current_user.full_name,
            user_id=current_user.id,
            score=score,
            total=total,
            essays_json=json.dumps(essays, ensure_ascii=False) if essays else None,
        )
    )
    # المحاولة اتسلمت، فمفيش حاجة متعلقة تتكمل
    db.query(ExamDraft).filter(
        ExamDraft.user_id == current_user.id, ExamDraft.exam_id == exam.id
    ).delete(synchronize_session=False)
    db.commit()
    return {
        "ok": True,
        "score": score,
        "total": total,
        "pending": any(e["awarded"] is None for e in essays),
        "correct_indexes": correct,
    }


@app.put("/api/grades/{grade_id}/essays")
def grade_essays(
    grade_id: int,
    payload: EssayGradeRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("owner", "teacher")),
):
    if _user_role(current_user) == "teacher" and not _get_teacher_visible_subtabs(db)["exams_store"]:
        raise HTTPException(status_code=403, detail="مخزن الدرجات غير متاح للمدرسين حالياً")
    record = db.query(GradeRecord).filter(GradeRecord.id == grade_id).with_for_update().first()
    if not record:
        raise HTTPException(status_code=404, detail="النتيجة غير موجودة")
    essays = _essays_of(record)
    if not essays or len(payload.marks) != len(essays) or any(
        not 0 <= mark <= essay["points"] for mark, essay in zip(payload.marks, essays)
    ):
        raise HTTPException(status_code=400, detail="الدرجات غير صحيحة")
    # score فيه درجة الاختياري + أي درجات مقالي اتحطت قبل كده
    score = record.score - sum(e["awarded"] or 0 for e in essays)
    for essay, mark in zip(essays, payload.marks):
        essay["awarded"] = mark
        score += mark
    record.score = score
    record.essays_json = json.dumps(essays, ensure_ascii=False)
    db.commit()
    _append_activity_log(
        current_user.full_name, "تصحيح مقالي", f"{record.student_name} - {record.exam_title}", db
    )
    return {"ok": True, "score": record.score, "total": record.total}


# Summaries Routes
MAX_SUMMARY_BYTES = 5 * 1024 * 1024          # من غير Bucket (التخزين في قاعدة البيانات)
MAX_BUCKET_BYTES = 50 * 1024 * 1024
MAX_BUCKET_BYTES_PER_USER = 500 * 1024 * 1024
UPLOAD_LINK_SECONDS = 900
SUMMARY_TYPES = ("application/pdf", "image/png", "image/jpeg", "image/gif", "image/webp")
MAX_SUMMARIES_PER_USER = 40
SUMMARY_LINK_SECONDS = 600


def _detect_summary_type(data: bytes) -> Optional[str]:
    # بنحدد النوع من محتوى الملف نفسه، مش من اسمه
    if data.startswith(b"%PDF-"):
        return "application/pdf"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith((b"GIF87a", b"GIF89a")):
        return "image/gif"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


def _env(*names: str) -> str:
    return next((os.getenv(n, "").strip() for n in names if os.getenv(n, "").strip()), "")


BUCKET_NAME = _env("BUCKET", "AWS_S3_BUCKET_NAME", "S3_BUCKET")
_s3 = None
if BUCKET_NAME:
    try:
        import boto3
        from botocore.config import Config as BotoConfig

        _s3 = boto3.client(
            "s3",
            endpoint_url=_env("ENDPOINT", "AWS_ENDPOINT_URL_S3", "AWS_ENDPOINT_URL") or None,
            aws_access_key_id=_env("ACCESS_KEY_ID", "AWS_ACCESS_KEY_ID"),
            aws_secret_access_key=_env("SECRET_ACCESS_KEY", "AWS_SECRET_ACCESS_KEY"),
            region_name=_env("REGION", "AWS_DEFAULT_REGION") or "auto",
            config=BotoConfig(
                signature_version="s3v4",
                s3={"addressing_style": _env("S3_ADDRESSING_STYLE") or "virtual"},
            ),
        )
        print("[STORAGE] summaries are stored in the bucket (up to 50 MB)")
    except Exception as exc:
        print(f"[STORAGE] bucket setup failed: {type(exc).__name__}: {exc}")
else:
    print("[STORAGE] BUCKET is not set: summaries are stored in the database (up to 5 MB)")


def _allow_browser_uploads() -> None:
    # من غير القاعدة دي المتصفح بيرفض يرفع من الموقع على الـ Bucket
    if not _s3:
        return
    try:
        _s3.put_bucket_cors(
            Bucket=BUCKET_NAME,
            CORSConfiguration={"CORSRules": [{
                "AllowedOrigins": list(ALLOWED_ORIGINS),
                "AllowedMethods": ["GET", "HEAD", "POST", "PUT"],
                "AllowedHeaders": ["*"],
                "MaxAgeSeconds": 3000,
            }]},
        )
        print(f"[STORAGE] bucket CORS set for: {', '.join(ALLOWED_ORIGINS)}")
    except Exception as exc:
        print(f"[STORAGE] could not set bucket CORS: {type(exc).__name__}: {exc}")


_allow_browser_uploads()


def _remove_object(key: Optional[str]) -> None:
    if not key or not _s3:
        return
    try:
        _s3.delete_object(Bucket=BUCKET_NAME, Key=key)
    except Exception as exc:
        print(f"[STORAGE] could not delete {key}: {type(exc).__name__}: {exc}")


def _drop_stale_uploads(db: Session, user_id: int) -> None:
    # رفعات بدأت ومكملتش
    limit = datetime.now(timezone.utc) - timedelta(seconds=UPLOAD_LINK_SECONDS * 2)
    rows = db.query(Summary.id, Summary.storage_key).filter(
        Summary.user_id == user_id, Summary.pending.is_(True), Summary.created_at < limit
    ).all()
    for row in rows:
        _remove_object(row.storage_key)
        db.query(Summary).filter(Summary.id == row.id).delete(synchronize_session=False)
    db.commit()


def _summaries_payload(db: Session, current_user: User) -> list[dict[str, Any]]:
    is_staff = _user_role(current_user) in STAFF_ROLES
    rows = db.query(
        Summary.id, Summary.user_id, Summary.author, Summary.subject, Summary.title,
        Summary.filename, Summary.content_type, Summary.size, Summary.created_at,
    ).filter(Summary.pending.isnot(True)).order_by(Summary.id.desc()).all()
    return [
        {
            "id": r.id,
            "author": r.author,
            "subject": r.subject,
            "title": r.title,
            "filename": r.filename,
            "content_type": r.content_type,
            "size": r.size,
            "created_at": r.created_at.isoformat() if r.created_at else None,
            "can_delete": is_staff or r.user_id == current_user.id,
        }
        for r in rows
    ]


def _summary_signature(summary_id: int, expires: int) -> str:
    message = f"summary:{summary_id}:{expires}".encode("utf-8")
    return hmac.new(AUTH_SECRET.encode("utf-8"), message, hashlib.sha256).hexdigest()


@app.get("/api/summaries")
def list_summaries(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return {
        "ok": True,
        "summaries": _summaries_payload(db, current_user),
        "direct_upload": bool(_s3),
        "max_bytes": MAX_BUCKET_BYTES if _s3 else MAX_SUMMARY_BYTES,
    }


@app.post("/api/summaries/upload")
def start_summary_upload(
    payload: SummaryUploadRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not _s3:
        raise HTTPException(status_code=503, detail="تخزين الملفات الكبيرة غير مفعّل")
    title = payload.title.strip()
    subject = payload.subject.strip()
    if not title or not subject:
        raise HTTPException(status_code=400, detail="اكتب عنوان الملخص واختر المادة")
    if payload.content_type not in SUMMARY_TYPES:
        raise HTTPException(status_code=400, detail="مسموح بالصور وملفات PDF فقط")
    if not 0 < payload.size <= MAX_BUCKET_BYTES:
        raise HTTPException(status_code=400, detail="حجم الملف أكبر من 50 ميجابايت")

    _drop_stale_uploads(db, current_user.id)
    count, used = db.query(func.count(Summary.id), func.coalesce(func.sum(Summary.size), 0)).filter(
        Summary.user_id == current_user.id
    ).one()
    if count >= MAX_SUMMARIES_PER_USER:
        raise HTTPException(status_code=400, detail=f"وصلت للحد الأقصى ({MAX_SUMMARIES_PER_USER} ملف). احذف ملف قديم الأول")
    if used + payload.size > MAX_BUCKET_BYTES_PER_USER:
        raise HTTPException(status_code=400, detail="مساحتك (500 ميجابايت) خلصت. احذف ملف قديم الأول")

    key = f"summaries/{current_user.id}/{secrets.token_hex(16)}"
    row = Summary(
        user_id=current_user.id,
        author=current_user.full_name,
        subject=subject[:100],
        title=title[:200],
        filename=payload.filename.strip()[-200:] or "summary",
        content_type=payload.content_type,
        size=payload.size,
        data=b"",
        storage_key=key,
        pending=True,
    )
    db.add(row)
    db.commit()
    # التوقيع بيحدد المكان والنوع وأقصى حجم، فمحدش يقدر يرفع غير اللي اتوافق عليه
    post = _s3.generate_presigned_post(
        BUCKET_NAME,
        key,
        Fields={"Content-Type": payload.content_type},
        Conditions=[{"Content-Type": payload.content_type}, ["content-length-range", 1, payload.size]],
        ExpiresIn=UPLOAD_LINK_SECONDS,
    )
    return {"ok": True, "id": row.id, "url": post["url"], "fields": post["fields"]}


@app.post("/api/summaries/{summary_id}/complete")
def finish_summary_upload(
    summary_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    row = db.query(Summary).filter(Summary.id == summary_id, Summary.user_id == current_user.id).first()
    if not row or not row.storage_key or not _s3:
        raise HTTPException(status_code=404, detail="الملف غير موجود")
    if row.pending:
        try:
            head = _s3.get_object(Bucket=BUCKET_NAME, Key=row.storage_key, Range="bytes=0-15")
            first_bytes = head["Body"].read()
            size = int(head["ContentRange"].rsplit("/", 1)[1])
        except Exception as exc:
            print(f"[STORAGE] upload check failed: {type(exc).__name__}: {exc}")
            raise HTTPException(status_code=400, detail="الملف موصلش للتخزين. حاول ترفعه تاني")
        if size > MAX_BUCKET_BYTES or _detect_summary_type(first_bytes) != row.content_type:
            _remove_object(row.storage_key)
            db.delete(row)
            db.commit()
            raise HTTPException(status_code=400, detail="محتوى الملف مش صورة ولا PDF سليم")
        row.size = size
        row.pending = False
        db.commit()
        _append_activity_log(current_user.full_name, "رفع ملخص", f"{row.subject} - {row.title}", db)
    return {"ok": True, "summaries": _summaries_payload(db, current_user)}


@app.post("/api/summaries")
def create_summary(
    payload: SummaryCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    title = payload.title.strip()
    subject = payload.subject.strip()
    if not title or not subject:
        raise HTTPException(status_code=400, detail="اكتب عنوان الملخص واختر المادة")
    try:
        data = base64.b64decode(payload.data.split(",", 1)[-1], validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(status_code=400, detail="الملف تالف")
    if len(data) > MAX_SUMMARY_BYTES:
        raise HTTPException(status_code=400, detail="حجم الملف أكبر من 5 ميجابايت")
    content_type = _detect_summary_type(data)
    if not content_type:
        raise HTTPException(status_code=400, detail="مسموح بالصور وملفات PDF فقط")
    if db.query(Summary.id).filter(Summary.user_id == current_user.id).count() >= MAX_SUMMARIES_PER_USER:
        raise HTTPException(status_code=400, detail=f"وصلت للحد الأقصى ({MAX_SUMMARIES_PER_USER} ملف). احذف ملف قديم الأول")
    db.add(Summary(
        user_id=current_user.id,
        author=current_user.full_name,
        subject=subject[:100],
        title=title[:200],
        filename=payload.filename.strip()[-200:] or "summary",
        content_type=content_type,
        size=len(data),
        data=data,
    ))
    db.commit()
    _append_activity_log(current_user.full_name, "رفع ملخص", f"{subject} - {title}", db)
    return {"ok": True, "summaries": _summaries_payload(db, current_user)}


@app.post("/api/summaries/{summary_id}/link")
def summary_link(
    summary_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    row = db.query(Summary.storage_key, Summary.filename, Summary.content_type).filter(
        Summary.id == summary_id, Summary.pending.isnot(True)
    ).first()
    if not row:
        raise HTTPException(status_code=404, detail="الملف غير موجود")
    if row.storage_key:
        if not _s3:
            raise HTTPException(status_code=503, detail="تخزين الملفات غير متاح حالياً")
        url = _s3.generate_presigned_url(
            "get_object",
            Params={
                "Bucket": BUCKET_NAME,
                "Key": row.storage_key,
                "ResponseContentType": row.content_type,
                "ResponseContentDisposition": f"inline; filename*=UTF-8''{url_quote(row.filename, safe='')}",
            },
            ExpiresIn=SUMMARY_LINK_SECONDS,
        )
        return {"ok": True, "url": url}
    # رابط مؤقت عشان الملف يفتح في تاب جديدة من غير ما التوكن يظهر في العنوان
    expires = int(datetime.now(timezone.utc).timestamp()) + SUMMARY_LINK_SECONDS
    signature = _summary_signature(summary_id, expires)
    return {"ok": True, "path": f"/api/summaries/{summary_id}/file?expires={expires}&signature={signature}"}


@app.get("/api/summaries/{summary_id}/file")
def summary_file(summary_id: int, expires: int, signature: str, db: Session = Depends(get_db)):
    if (expires < int(datetime.now(timezone.utc).timestamp())
            or not hmac.compare_digest(signature.encode("utf-8"), _summary_signature(summary_id, expires).encode("utf-8"))):
        raise HTTPException(status_code=403, detail="الرابط انتهى. افتح الملف من الموقع مرة أخرى")
    row = db.get(Summary, summary_id)
    if not row:
        raise HTTPException(status_code=404, detail="الملف غير موجود")
    return Response(
        content=bytes(row.data),
        media_type=row.content_type,
        headers={
            "Content-Disposition": f"inline; filename*=UTF-8''{url_quote(row.filename, safe='')}",
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, max-age=600",
        },
    )


@app.delete("/api/summaries/{summary_id}")
def delete_summary(
    summary_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    row = db.query(Summary.user_id, Summary.title, Summary.storage_key).filter(Summary.id == summary_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="الملف غير موجود")
    if row.user_id != current_user.id and _user_role(current_user) not in STAFF_ROLES:
        raise HTTPException(status_code=403, detail="تقدر تحذف ملخصاتك أنت بس")
    _remove_object(row.storage_key)
    db.query(Summary).filter(Summary.id == summary_id).delete(synchronize_session=False)
    db.commit()
    _append_activity_log(current_user.full_name, "حذف ملخص", row.title, db)
    return {"ok": True, "summaries": _summaries_payload(db, current_user)}


# Logs Routes
@app.get("/api/logs")
def get_logs(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("owner", "admin", "teacher")),
):
    teacher_visible = _get_teacher_visible_subtabs(db)
    is_teacher = _user_role(current_user) == "teacher"
    grades = []
    if not is_teacher or teacher_visible["exams_store"]:
        grades = db.query(GradeRecord).order_by(GradeRecord.id.desc()).all()
    logs = []
    if not is_teacher or teacher_visible["activity"]:
        logs = db.query(ActivityLog).order_by(ActivityLog.id.desc()).limit(200).all()

    return {
        "teacher_visible": teacher_visible,
        "exams": _build_exams_payload(db),
        "grades": [
            {
                "id": g.id,
                "exam_id": g.exam_id,
                "exam_title": g.exam_title,
                "subject": g.subject,
                "student_name": g.student_name,
                "score": g.score,
                "total": g.total,
                "essays": _essays_of(g),
                "pending": _is_pending(g),
                "submitted_at": g.submitted_at.isoformat() if g.submitted_at else None,
            }
            for g in grades
        ],
        "logs": [
            {
                "id": l.id,
                "actor": l.actor,
                "action": l.action,
                "details": l.details,
                "created_at": l.created_at.isoformat() if l.created_at else None,
            }
            for l in logs
        ],
    }


@app.put("/api/logs/subtabs")
def update_logs_subtabs(
    payload: LogsSubtabsUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("owner", "admin")),
):
    current = _get_teacher_visible_subtabs(db)
    for k, v in payload.teacher_visible.items():
        if k in current:
            current[k] = bool(v)

    row = db.query(AppSetting).filter(AppSetting.key == "teacher_visible_subtabs").first()
    if not row:
        row = AppSetting(key="teacher_visible_subtabs", value_json=json.dumps(current))
        db.add(row)
    else:
        row.value_json = json.dumps(current)
    db.commit()
    return {"ok": True, "teacher_visible": current}