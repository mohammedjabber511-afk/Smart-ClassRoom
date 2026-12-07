import json
import os
from pathlib import Path
from typing import Literal, Optional

from fastapi import Depends, FastAPI, Header, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session

from auth import (
    _extract_bearer_token,
    create_session_token,
    get_current_user,
    get_optional_user,
    hash_password,
    require_roles,
    verify_password,
)
from database import (
    AuthSession,
    ForumQuestion,
    ForumReply,
    RoomState,
    SessionLocal,
    StudentRecord,
    User,
    get_db,
    init_db,
)

app = FastAPI(title="Smart Classroom API", version="2.6.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

LEGACY_JSON_PATH = Path(__file__).parent / "classroom_data.json"

RoleType = Literal["owner", "admin", "teacher", "student"]

DEFAULT_SUBJECT_NAMES = [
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
]

BOOTSTRAP_OWNER_EMAIL = os.getenv("BOOTSTRAP_OWNER_EMAIL", "temp.owner@smartclassroom.com")
BOOTSTRAP_OWNER_PASSWORD = os.getenv("BOOTSTRAP_OWNER_PASSWORD", "TempOwner#2026")


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1)


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)


class RoleUpdateRequest(BaseModel):
    role: RoleType
    subject: Optional[str] = None


class RoomUpdate(BaseModel):
    temperature: Optional[int] = None
    brightness: Optional[int] = None
    attendance_count: Optional[int] = None
    fan_mode: Optional[str] = None
    light_mode: Optional[str] = None


class QuestionCreate(BaseModel):
    subject: str
    author: Optional[str] = None
    title: str = Field(..., min_length=1)
    body: str = Field(..., min_length=1)


class ReplyCreate(BaseModel):
    subject: str
    question_index: int
    author: Optional[str] = None
    is_teacher: Optional[bool] = None
    text: str = Field(..., min_length=1)


class StudentCreate(BaseModel):
    seat_number: int = Field(..., ge=1)
    full_name: str = Field(..., min_length=2, max_length=150)
    email: Optional[str] = None
    is_present: bool = True


def serialize_user(user: User) -> dict:
    return {
        "id": user.id,
        "full_name": user.full_name,
        "email": user.email,
        "role": user.role,
        "subject": user.subject,
    }


def ensure_temp_owner(db: Session):
    existing_owner = db.query(User).filter(User.role == "owner").first()
    if existing_owner:
        return

    normalized_email = BOOTSTRAP_OWNER_EMAIL.strip().lower()
    existing_user = db.query(User).filter(User.email == normalized_email).first()
    if existing_user:
        existing_user.role = "owner"
        existing_user.is_active = True
        db.commit()
        return

    temp_owner = User(
        full_name="Temporary Owner",
        email=normalized_email,
        password_hash=hash_password(BOOTSTRAP_OWNER_PASSWORD),
        role="owner",
        subject=None,
        is_active=True,
    )
    db.add(temp_owner)
    db.commit()


def seed_initial_data():
    init_db()
    db = SessionLocal()
    try:
        ensure_temp_owner(db)

        legacy_data = {}
        if LEGACY_JSON_PATH.exists():
            try:
                legacy_data = json.loads(LEGACY_JSON_PATH.read_text(encoding="utf-8"))
            except Exception:
                legacy_data = {}

        room_info = legacy_data.get("room", {})
        default_temp = room_info.get("temperature", 24)
        default_brightness = room_info.get("brightness", 80)
        default_attendance = room_info.get("attendance_count", 34)
        default_total = room_info.get("total_students", 34)
        default_fan = room_info.get("fan_mode", "auto")
        default_light = room_info.get("light_mode", "auto")

        existing_room = db.query(RoomState).first()
        if not existing_room:
            db.add(
                RoomState(
                    temperature=default_temp,
                    brightness=default_brightness,
                    attendance_count=default_attendance,
                    total_students=default_total,
                    fan_mode=default_fan,
                    light_mode=default_light,
                )
            )
        else:
            existing_room.attendance_count = default_attendance
            existing_room.total_students = default_total

        if not db.query(ForumQuestion).first():
            legacy_forum = legacy_data.get("forum", {})
            for subj, questions_list in legacy_forum.items():
                if isinstance(questions_list, list):
                    for q in questions_list:
                        new_q = ForumQuestion(
                            subject=subj,
                            author=q.get("author", "طالب"),
                            title=q.get("title", "سؤال"),
                            body=q.get("body", ""),
                        )
                        db.add(new_q)
                        db.flush()

                        for r in q.get("replies", []):
                            db.add(
                                ForumReply(
                                    question_id=new_q.id,
                                    author=r.get("author", "مستخدم"),
                                    is_teacher=bool(r.get("isTeacher", False)),
                                    text=r.get("text", ""),
                                )
                            )

        db.commit()
    finally:
        db.close()


@app.on_event("startup")
def on_startup():
    seed_initial_data()


def serialize_forum_for_subject(db: Session, subject: str):
    questions = (
        db.query(ForumQuestion)
        .filter(ForumQuestion.subject == subject)
        .order_by(ForumQuestion.id.asc())
        .all()
    )
    return [
        {
            "id": q.id,
            "author": q.author,
            "title": q.title,
            "body": q.body,
            "replies": [
                {
                    "id": r.id,
                    "author": r.author,
                    "isTeacher": r.is_teacher,
                    "text": r.text,
                }
                for r in q.replies
            ],
        }
        for q in questions
    ]


@app.post("/api/auth/register", status_code=status.HTTP_201_CREATED)
def register_student(payload: RegisterRequest, db: Session = Depends(get_db)):
    normalized_email = payload.email.strip().lower()
    existing = db.query(User).filter(User.email == normalized_email).first()
    if existing:
        raise HTTPException(status_code=400, detail="البريد الإلكتروني مسجل بالفعل")

    user = User(
        full_name=payload.full_name.strip(),
        email=normalized_email,
        password_hash=hash_password(payload.password),
        role="student",
        subject=None,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    session = create_session_token(db, user)
    return {
        "ok": True,
        "access_token": session.token,
        "token_type": "bearer",
        "user": serialize_user(user),
    }


@app.post("/api/auth/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    normalized_email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == normalized_email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="البريد الإلكتروني أو كلمة المرور غير صحيحة",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="هذا الحساب موقوف حالياً",
        )

    session = create_session_token(db, user)
    return {
        "ok": True,
        "access_token": session.token,
        "token_type": "bearer",
        "user": serialize_user(user),
    }


@app.get("/api/auth/me")
def get_me(current_user: User = Depends(get_current_user)):
    return {"ok": True, "user": serialize_user(current_user)}


@app.post("/api/auth/logout")
def logout(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    token = _extract_bearer_token(authorization)
    if token:
        session = db.query(AuthSession).filter(AuthSession.token == token).first()
        if session:
            db.delete(session)
            db.commit()
    return {"ok": True, "message": "تم تسجيل الخروج"}


@app.get("/api/students")
def list_students_owner_only(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("owner")),
):
    students = db.query(StudentRecord).order_by(StudentRecord.seat_number.asc()).all()
    return {
        "ok": True,
        "count": len(students),
        "students": [
            {
                "id": s.id,
                "seat_number": s.seat_number,
                "full_name": s.full_name,
                "email": s.email,
                "is_present": s.is_present,
            }
            for s in students
        ],
    }


@app.post("/api/students", status_code=status.HTTP_201_CREATED)
def add_student_owner_only(
    payload: StudentCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("owner")),
):
    existing_seat = (
        db.query(StudentRecord).filter(StudentRecord.seat_number == payload.seat_number).first()
    )
    if existing_seat:
        raise HTTPException(status_code=400, detail="رقم الجلوس/الكشف مستخدم بالفعل")

    student = StudentRecord(
        seat_number=payload.seat_number,
        full_name=payload.full_name.strip(),
        email=payload.email.strip().lower() if payload.email else None,
        is_present=payload.is_present,
    )
    db.add(student)
    db.commit()
    db.refresh(student)
    return {
        "ok": True,
        "student": {
            "id": student.id,
            "seat_number": student.seat_number,
            "full_name": student.full_name,
            "email": student.email,
            "is_present": student.is_present,
        },
    }


@app.get("/api/owner/users")
def list_users_owner_only(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("owner")),
):
    users = db.query(User).order_by(User.id.asc()).all()
    return {
        "ok": True,
        "users": [serialize_user(u) for u in users],
    }


@app.patch("/api/owner/users/{user_id}/role")
def update_user_role_owner_only(
    user_id: int,
    payload: RoleUpdateRequest,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("owner")),
):
    target_user = db.query(User).filter(User.id == user_id).first()
    if not target_user:
        raise HTTPException(status_code=404, detail="المستخدم غير موجود")

    target_user.role = payload.role
    if payload.subject is not None:
        target_user.subject = payload.subject.strip() or None
    elif payload.role != "teacher":
        target_user.subject = None

    db.commit()
    db.refresh(target_user)
    return {
        "ok": True,
        "user": serialize_user(target_user),
    }


@app.get("/")
def root():
    return {
        "status": "ok",
        "project": "Smart Classroom API",
        "version": "2.6.0",
        "database": "SQLAlchemy + SQLite",
        "auth": "enabled",
    }


@app.get("/api/state")
def get_state(db: Session = Depends(get_db)):
    room = db.query(RoomState).first()
    all_questions = db.query(ForumQuestion).order_by(ForumQuestion.id.asc()).all()

    forum_dict = {subj: [] for subj in DEFAULT_SUBJECT_NAMES}
    for q in all_questions:
        forum_dict.setdefault(q.subject, []).append(
            {
                "id": q.id,
                "author": q.author,
                "title": q.title,
                "body": q.body,
                "replies": [
                    {
                        "id": r.id,
                        "author": r.author,
                        "isTeacher": r.is_teacher,
                        "text": r.text,
                    }
                    for r in q.replies
                ],
            }
        )

    return {
        "room": {
            "temperature": room.temperature if room else 24,
            "brightness": room.brightness if room else 80,
            "attendance_count": room.attendance_count if room else 34,
            "total_students": room.total_students if room else 34,
            "fan_mode": room.fan_mode if room else "auto",
            "light_mode": room.light_mode if room else "auto",
        },
        "forum": forum_dict,
    }


@app.post("/api/room")
def update_room(
    payload: RoomUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("owner", "admin")),
):
    room = db.query(RoomState).first()
    if payload.temperature is not None:
        room.temperature = payload.temperature
    if payload.brightness is not None:
        room.brightness = payload.brightness
    if payload.attendance_count is not None:
        room.attendance_count = payload.attendance_count
    if payload.fan_mode in {"auto", "on", "off"}:
        room.fan_mode = payload.fan_mode
    if payload.light_mode in {"auto", "on", "off"}:
        room.light_mode = payload.light_mode

    db.commit()
    db.refresh(room)
    return {
        "ok": True,
        "room": {
            "temperature": room.temperature,
            "brightness": room.brightness,
            "attendance_count": room.attendance_count,
            "total_students": room.total_students,
            "fan_mode": room.fan_mode,
            "light_mode": room.light_mode,
        },
    }


@app.post("/api/forum/questions")
def add_question(
    item: QuestionCreate,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
):
    author_name = (
        current_user.full_name
        if current_user
        else ((item.author or "").strip() or "طالب")
    )
    new_q = ForumQuestion(
        subject=item.subject.strip(),
        author=author_name,
        title=item.title.strip(),
        body=item.body.strip(),
    )
    db.add(new_q)
    db.commit()
    return {"ok": True, "questions": serialize_forum_for_subject(db, new_q.subject)}


@app.post("/api/forum/replies")
def add_reply(
    item: ReplyCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("owner", "admin", "teacher")),
):
    questions = (
        db.query(ForumQuestion)
        .filter(ForumQuestion.subject == item.subject)
        .order_by(ForumQuestion.id.asc())
        .all()
    )
    if item.question_index < 0 or item.question_index >= len(questions):
        raise HTTPException(status_code=404, detail="السؤال غير موجود")

    target_question = questions[item.question_index]
    author_name = current_user.full_name
    is_teacher_flag = current_user.role in {"owner", "admin", "teacher"}

    new_reply = ForumReply(
        question_id=target_question.id,
        author=author_name,
        is_teacher=is_teacher_flag,
        text=item.text.strip(),
    )
    db.add(new_reply)
    db.commit()
    return {"ok": True, "questions": serialize_forum_for_subject(db, item.subject)}
