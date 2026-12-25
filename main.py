import json
import os
import time
from collections import defaultdict
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Literal, Optional

from fastapi import Depends, FastAPI, Header, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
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
    DailyAttendance,
    ForumQuestion,
    ForumReply,
    RoomState,
    SessionLocal,
    StudentRecord,
    User,
    get_db,
    init_db,
)

app = FastAPI(title="Smart Classroom API", version="3.8.0")

ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "ALLOWED_ORIGINS",
        "https://mohammedjabber511-afk.github.io,http://localhost:5500,http://127.0.0.1:5500",
    ).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- Cybersecurity: Rate Limiting & Security Headers ---
rate_limit_store: dict[str, list[float]] = defaultdict(list)
HARDWARE_SECRET_KEY = os.getenv("HARDWARE_SECRET_KEY", "SMART_CLASS_ESP32_SECRET_2026")


def check_rate_limit(bucket_key: str, limit: int = 60, window_seconds: int = 60) -> bool:
    now = time.time()
    timestamps = [t for t in rate_limit_store[bucket_key] if now - t < window_seconds]
    if len(timestamps) >= limit:
        rate_limit_store[bucket_key] = timestamps
        return False
    timestamps.append(now)
    rate_limit_store[bucket_key] = timestamps
    return True


def get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


@app.middleware("http")
async def security_middleware(request: Request, call_next):
    if request.method != "OPTIONS":
        client_ip = get_client_ip(request)
        path = request.url.path

        if path in {"/api/auth/login", "/api/auth/register"}:
            if not check_rate_limit(f"auth:{client_ip}", limit=8, window_seconds=60):
                return JSONResponse(
                    status_code=429,
                    content={"detail": "محاولات كثيرة جداً. يرجى الانتظار دقيقة ثم المحاولة مرة أخرى."},
                )
        else:
            if not check_rate_limit(f"api:{client_ip}", limit=120, window_seconds=60):
                return JSONResponse(
                    status_code=429,
                    content={"detail": "تم تجاوز الحد المسموح من الطلبات."},
                )

    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["X-XSS-Protection"] = "1; mode=block"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "geolocation=(), camera=()"
    return response


BASE_DIR = Path(__file__).parent
LEGACY_JSON_PATH = BASE_DIR / "classroom_data.json"
EXAMS_JSON_PATH = BASE_DIR / "exams_data.json"
GRADES_JSON_PATH = BASE_DIR / "grades_data.json"
LOGS_CONFIG_PATH = BASE_DIR / "logs_config.json"
ACTIVITY_LOGS_PATH = BASE_DIR / "activity_logs.json"

RoleType = Literal["owner", "admin", "teacher", "student"]

MAX_MEDIA_DATA_LENGTH = 4_500_000

PERIOD_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8]

DEFAULT_TEACHER_VISIBLE_SUBTABS = {
    "attendance": False,
    "exams_store": True,
    "students_roles": False,
    "activity": False,
}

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
    "أنشطة",
]

DEFAULT_ROSTER_STUDENTS = [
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

BOOTSTRAP_OWNER_EMAIL = os.getenv("BOOTSTRAP_OWNER_EMAIL", "temp.owner@smartclassroom.com")
BOOTSTRAP_OWNER_PASSWORD = os.getenv("BOOTSTRAP_OWNER_PASSWORD", "TempOwner#2026")


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)


class RoleUpdateRequest(BaseModel):
    role: RoleType
    subject: Optional[str] = Field(default=None, max_length=100)


class RoomUpdate(BaseModel):
    temperature: Optional[int] = Field(default=None, ge=-20, le=80)
    brightness: Optional[int] = Field(default=None, ge=0, le=10000)
    attendance_count: Optional[int] = Field(default=None, ge=0, le=100)
    fan_mode: Optional[str] = None
    light_mode: Optional[str] = None


class QuestionCreate(BaseModel):
    subject: str = Field(..., min_length=1, max_length=100)
    author: Optional[str] = Field(default=None, max_length=120)
    title: str = Field(..., min_length=1, max_length=255)
    body: Optional[str] = Field(default="", max_length=5000)
    image_data: Optional[str] = None
    audio_data: Optional[str] = None


class ReplyCreate(BaseModel):
    subject: str = Field(..., min_length=1, max_length=100)
    question_index: int = Field(..., ge=0)
    author: Optional[str] = Field(default=None, max_length=120)
    is_teacher: Optional[bool] = None
    text: Optional[str] = Field(default="", max_length=5000)
    image_data: Optional[str] = None
    audio_data: Optional[str] = None


class ExamQuestionInput(BaseModel):
    question_text: str = Field(..., min_length=1, max_length=1000)
    options: list[str] = Field(..., min_length=2, max_length=6)
    correct_index: int = Field(default=0, ge=0)
    explanation: Optional[str] = Field(default="", max_length=2000)


class ExamCreateRequest(BaseModel):
    subject: str = Field(..., min_length=1, max_length=100)
    title: str = Field(..., min_length=1, max_length=200)
    description: Optional[str] = Field(default="", max_length=1000)
    duration_minutes: int = Field(default=30, ge=1, le=600)
    questions: list[ExamQuestionInput] = Field(..., min_length=1, max_length=50)


class GradeSubmitRequest(BaseModel):
    exam_id: int
    exam_title: str = Field(..., min_length=1, max_length=200)
    subject: str = Field(..., min_length=1, max_length=100)
    student_name: Optional[str] = Field(default=None, max_length=150)
    score: int = Field(..., ge=0)
    total: int = Field(..., ge=1)


class LogsSubtabsUpdateRequest(BaseModel):
    teacher_visible: dict[str, bool]


class StudentCreate(BaseModel):
    seat_number: int = Field(..., ge=1)
    full_name: str = Field(..., min_length=2, max_length=150)
    email: Optional[str] = Field(default=None, max_length=150)
    is_present: bool = True


class AttendanceUpdateRequest(BaseModel):
    is_present: bool
    period_number: Optional[int] = Field(default=None, ge=1, le=8)


class DailyAttendanceItemUpdate(BaseModel):
    seat_number: int = Field(..., ge=1)
    period_number: int = Field(default=1, ge=1, le=8)
    is_present: bool


class DailyAttendanceBatchUpdate(BaseModel):
    attendance_date: date
    period_number: Optional[int] = Field(default=None, ge=1, le=8)
    records: list[DailyAttendanceItemUpdate] = Field(..., min_length=1)


def _load_json_list(path: Path) -> list[dict]:
    if not path.exists():
        return []
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except Exception:
        return []


def _save_json_list(path: Path, items: list[dict]):
    path.write_text(
        json.dumps(items, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )


def _load_exams_list() -> list[dict]:
    return _load_json_list(EXAMS_JSON_PATH)


def _save_exams_list(exams_list: list[dict]):
    _save_json_list(EXAMS_JSON_PATH, exams_list)


def _load_grades_list() -> list[dict]:
    return _load_json_list(GRADES_JSON_PATH)


def _save_grades_list(grades_list: list[dict]):
    _save_json_list(GRADES_JSON_PATH, grades_list)


def _load_teacher_visible_subtabs() -> dict[str, bool]:
    merged = dict(DEFAULT_TEACHER_VISIBLE_SUBTABS)
    if not LOGS_CONFIG_PATH.exists():
        return merged
    try:
        raw = json.loads(LOGS_CONFIG_PATH.read_text(encoding="utf-8"))
        tv = raw.get("teacher_visible", raw) if isinstance(raw, dict) else {}
        for key in DEFAULT_TEACHER_VISIBLE_SUBTABS:
            if key in tv:
                merged[key] = bool(tv[key])
    except Exception:
        pass
    return merged


def _save_teacher_visible_subtabs(teacher_visible: dict[str, bool]) -> dict[str, bool]:
    clean = {
        key: bool(teacher_visible.get(key, DEFAULT_TEACHER_VISIBLE_SUBTABS[key]))
        for key in DEFAULT_TEACHER_VISIBLE_SUBTABS
    }
    LOGS_CONFIG_PATH.write_text(
        json.dumps({"teacher_visible": clean}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    return clean


def _load_activity_logs() -> list[dict]:
    return _load_json_list(ACTIVITY_LOGS_PATH)


def _append_activity_log(actor: str, action: str, details: str):
    logs = _load_activity_logs()
    next_id = max([int(item.get("id", 0)) for item in logs], default=0) + 1
    logs.insert(
        0,
        {
            "id": next_id,
            "actor": actor,
            "action": action,
            "details": details,
            "created_at": datetime.now(timezone.utc).isoformat(),
        },
    )
    _save_json_list(ACTIVITY_LOGS_PATH, logs[:300])


def _validate_media_data(value: Optional[str], expected_prefix: str, label: str) -> Optional[str]:
    if not value:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    if not cleaned.startswith(expected_prefix):
        raise HTTPException(status_code=400, detail=f"صيغة {label} غير مدعومة")
    if len(cleaned) > MAX_MEDIA_DATA_LENGTH:
        raise HTTPException(status_code=400, detail=f"حجم {label} كبير جداً")
    return cleaned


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


def ensure_default_roster(db: Session):
    existing_students = {
        row.seat_number: row for row in db.query(StudentRecord).all()
    }
    changed = False
    for seat_num, student_name in DEFAULT_ROSTER_STUDENTS:
        if seat_num not in existing_students:
            db.add(
                StudentRecord(
                    seat_number=seat_num,
                    full_name=student_name,
                    email=None,
                    is_present=True,
                )
            )
            changed = True
        elif seat_num == 32 and existing_students[seat_num].full_name != student_name:
            existing_students[seat_num].full_name = student_name
            changed = True
    if changed:
        db.commit()


def recalculate_room_attendance(db: Session, target_date: Optional[date] = None) -> RoomState:
    room = db.query(RoomState).first()
    roster_students = db.query(StudentRecord).order_by(StudentRecord.seat_number.asc()).all()
    total_count = max(len(roster_students), len(DEFAULT_ROSTER_STUDENTS))

    check_date = target_date or datetime.now(timezone.utc).date()
    daily_rows = (
        db.query(DailyAttendance)
        .filter(DailyAttendance.attendance_date == check_date)
        .all()
    )
    if daily_rows:
        absent_seats_any_period = {
            row.seat_number for row in daily_rows if not row.is_present
        }
        present_count = sum(
            1
            for s in roster_students
            if s.seat_number not in absent_seats_any_period
        )
    else:
        present_count = sum(1 for s in roster_students if s.is_present)

    if not room:
        room = RoomState(
            temperature=24,
            brightness=80,
            attendance_count=present_count,
            total_students=total_count,
            fan_mode="auto",
            light_mode="auto",
        )
        db.add(room)
    else:
        room.attendance_count = present_count
        room.total_students = total_count

    return room


def seed_initial_data():
    init_db()
    db = SessionLocal()
    try:
        ensure_temp_owner(db)
        ensure_default_roster(db)

        legacy_data = {}
        if LEGACY_JSON_PATH.exists():
            try:
                legacy_data = json.loads(LEGACY_JSON_PATH.read_text(encoding="utf-8"))
            except Exception:
                legacy_data = {}

        room_info = legacy_data.get("room", {})
        default_temp = room_info.get("temperature", 24)
        default_brightness = room_info.get("brightness", 80)
        default_fan = room_info.get("fan_mode", "auto")
        default_light = room_info.get("light_mode", "auto")

        present_count = sum(1 for s in db.query(StudentRecord).all() if s.is_present)
        default_total = max(len(DEFAULT_ROSTER_STUDENTS), room_info.get("total_students", 34))

        existing_room = db.query(RoomState).first()
        if not existing_room:
            db.add(
                RoomState(
                    temperature=default_temp,
                    brightness=default_brightness,
                    attendance_count=present_count,
                    total_students=default_total,
                    fan_mode=default_fan,
                    light_mode=default_light,
                )
            )
        else:
            existing_room.attendance_count = present_count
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
                            image_data=q.get("imageData"),
                            audio_data=q.get("audioData"),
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
                                    image_data=r.get("imageData"),
                                    audio_data=r.get("audioData"),
                                )
                            )

        db.commit()
    finally:
        db.close()


@app.on_event("startup")
def on_startup():
    seed_initial_data()


def serialize_forum_question(q: ForumQuestion) -> dict:
    return {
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
                "isTeacher": r.is_teacher,
                "text": r.text,
                "imageData": r.image_data,
                "audioData": r.audio_data,
            }
            for r in q.replies
        ],
    }


def serialize_forum_for_subject(db: Session, subject: str):
    questions = (
        db.query(ForumQuestion)
        .filter(ForumQuestion.subject == subject)
        .order_by(ForumQuestion.id.asc())
        .all()
    )
    return [serialize_forum_question(q) for q in questions]


def _parse_attendance_date(raw_date: Optional[str]) -> date:
    if not raw_date:
        return datetime.now(timezone.utc).date()
    try:
        return date.fromisoformat(raw_date.strip())
    except ValueError:
        raise HTTPException(status_code=400, detail="صيغة التاريخ غير صحيحة (استخدم YYYY-MM-DD)")


def _compute_student_period_statuses(
    seat_number: int, grid_map: dict[int, dict[int, bool]]
) -> dict[int, str]:
    statuses: dict[int, str] = {}
    was_present_before = False
    for p_num in PERIOD_NUMBERS:
        is_present = grid_map[p_num].get(seat_number, True)
        if is_present:
            statuses[p_num] = "present"
            was_present_before = True
        else:
            statuses[p_num] = "escaped" if was_present_before else "absent"
    return statuses


def _build_periods_map_for_date(db: Session, students: list[StudentRecord], target_date: date) -> dict[str, dict]:
    daily_rows = (
        db.query(DailyAttendance)
        .filter(DailyAttendance.attendance_date == target_date)
        .all()
    )
    grid_map: dict[int, dict[int, bool]] = {p: {} for p in PERIOD_NUMBERS}
    for row in daily_rows:
        p_num = int(row.period_number or 1)
        if p_num in grid_map:
            grid_map[p_num][row.seat_number] = bool(row.is_present)

    statuses_by_seat: dict[int, dict[int, str]] = {
        st.seat_number: _compute_student_period_statuses(st.seat_number, grid_map)
        for st in students
    }

    periods_payload: dict[str, dict] = {}
    for p_num in PERIOD_NUMBERS:
        absent_students = []
        escaped_students = []
        present_count = 0

        for st in students:
            status_val = statuses_by_seat[st.seat_number][p_num]
            if status_val == "present":
                present_count += 1
            elif status_val == "escaped":
                escaped_students.append(
                    {
                        "seat_number": st.seat_number,
                        "full_name": st.full_name,
                    }
                )
            else:
                absent_students.append(
                    {
                        "seat_number": st.seat_number,
                        "full_name": st.full_name,
                    }
                )

        periods_payload[str(p_num)] = {
            "period_number": p_num,
            "total_students": len(students),
            "present_count": present_count,
            "absent_count": len(absent_students),
            "escaped_count": len(escaped_students),
            "absent_names": [s["full_name"] for s in absent_students],
            "escaped_names": [s["full_name"] for s in escaped_students],
            "absent_students": absent_students,
            "escaped_students": escaped_students,
        }

    return periods_payload


def _build_daily_attendance_payload(db: Session, target_date: date, period_number: int = 1) -> dict:
    students = db.query(StudentRecord).order_by(StudentRecord.seat_number.asc()).all()
    if not students:
        students = [
            StudentRecord(seat_number=seat, full_name=name, is_present=True)
            for seat, name in DEFAULT_ROSTER_STUDENTS
        ]

    periods_map = _build_periods_map_for_date(db, students, target_date)
    selected_period = periods_map.get(str(period_number), periods_map["1"])

    daily_rows = (
        db.query(DailyAttendance)
        .filter(
            DailyAttendance.attendance_date == target_date,
            DailyAttendance.period_number == period_number,
        )
        .all()
    )
    period_seat_map = {row.seat_number: bool(row.is_present) for row in daily_rows}

    items = []
    for st in students:
        items.append(
            {
                "seat_number": st.seat_number,
                "full_name": st.full_name,
                "period_number": period_number,
                "is_present": period_seat_map.get(st.seat_number, True),
            }
        )

    return {
        "ok": True,
        "date": target_date.isoformat(),
        "period_number": period_number,
        "total_students": len(items),
        "present_count": selected_period["present_count"],
        "absent_count": selected_period["absent_count"],
        "escaped_count": selected_period["escaped_count"],
        "absent_names": selected_period["absent_names"],
        "escaped_names": selected_period["escaped_names"],
        "absent_students": selected_period["absent_students"],
        "escaped_students": selected_period["escaped_students"],
        "periods": periods_map,
        "records": items,
    }


def _build_attendance_days_history(db: Session) -> list[dict]:
    students = db.query(StudentRecord).order_by(StudentRecord.seat_number.asc()).all()
    if not students:
        students = [
            StudentRecord(seat_number=seat, full_name=name, is_present=True)
            for seat, name in DEFAULT_ROSTER_STUDENTS
        ]

    all_rows = (
        db.query(DailyAttendance)
        .order_by(DailyAttendance.attendance_date.desc(), DailyAttendance.seat_number.asc())
        .all()
    )

    distinct_dates = sorted({row.attendance_date for row in all_rows}, reverse=True)
    days_list = []

    for day_key in distinct_dates:
        periods_map = _build_periods_map_for_date(db, students, day_key)
        absent_by_seat: dict[int, dict] = {}
        escaped_by_seat: dict[int, dict] = {}

        for p_num in PERIOD_NUMBERS:
            p_info = periods_map[str(p_num)]
            for abs_st in p_info["absent_students"]:
                seat = abs_st["seat_number"]
                if seat not in absent_by_seat:
                    absent_by_seat[seat] = {
                        "seat_number": seat,
                        "full_name": abs_st["full_name"],
                        "periods": [p_num],
                    }
                else:
                    absent_by_seat[seat]["periods"].append(p_num)

            for esc_st in p_info["escaped_students"]:
                seat = esc_st["seat_number"]
                if seat not in escaped_by_seat:
                    escaped_by_seat[seat] = {
                        "seat_number": seat,
                        "full_name": esc_st["full_name"],
                        "periods": [p_num],
                    }
                else:
                    escaped_by_seat[seat]["periods"].append(p_num)

        absent_students = sorted(absent_by_seat.values(), key=lambda x: x["seat_number"])
        escaped_students = sorted(escaped_by_seat.values(), key=lambda x: x["seat_number"])
        all_non_present_seats = set(absent_by_seat.keys()) | set(escaped_by_seat.keys())
        present_count = max(0, len(students) - len(all_non_present_seats))

        days_list.append(
            {
                "date": day_key.isoformat(),
                "total_students": len(students),
                "present_count": present_count,
                "absent_count": len(absent_students),
                "escaped_count": len(escaped_students),
                "absent_names": [s["full_name"] for s in absent_students],
                "escaped_names": [s["full_name"] for s in escaped_students],
                "absent_students": absent_students,
                "escaped_students": escaped_students,
                "periods": periods_map,
            }
        )

    return days_list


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
    current_user: User = Depends(require_roles("owner")),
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
    recalculate_room_attendance(db)
    db.commit()
    db.refresh(student)
    _append_activity_log(
        actor=current_user.full_name,
        action="إضافة طالب",
        details=f"تمت إضافة الطالب #{student.seat_number} ({student.full_name})",
    )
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


@app.patch("/api/students/{seat_number}/attendance")
def update_student_attendance(
    seat_number: int,
    payload: AttendanceUpdateRequest,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("owner", "admin")),
):
    student = (
        db.query(StudentRecord).filter(StudentRecord.seat_number == seat_number).first()
    )
    if not student:
        roster_map = dict(DEFAULT_ROSTER_STUDENTS)
        default_name = roster_map.get(seat_number)
        if not default_name:
            raise HTTPException(status_code=404, detail="الطالب غير موجود")
        student = StudentRecord(
            seat_number=seat_number,
            full_name=default_name,
            email=None,
            is_present=payload.is_present,
        )
        db.add(student)
    else:
        student.is_present = payload.is_present

    period_num = payload.period_number or 1
    today_val = datetime.now(timezone.utc).date()
    daily_row = (
        db.query(DailyAttendance)
        .filter(
            DailyAttendance.attendance_date == today_val,
            DailyAttendance.seat_number == seat_number,
            DailyAttendance.period_number == period_num,
        )
        .first()
    )
    if daily_row:
        daily_row.is_present = payload.is_present
        daily_row.updated_at = datetime.now(timezone.utc)
    else:
        db.add(
            DailyAttendance(
                attendance_date=today_val,
                seat_number=seat_number,
                period_number=period_num,
                is_present=payload.is_present,
                updated_at=datetime.now(timezone.utc),
            )
        )

    room = recalculate_room_attendance(db, today_val)
    db.commit()
    db.refresh(student)
    db.refresh(room)

    return {
        "ok": True,
        "student": {
            "id": student.id,
            "seat_number": student.seat_number,
            "full_name": student.full_name,
            "is_present": student.is_present,
        },
        "room": {
            "temperature": room.temperature,
            "brightness": room.brightness,
            "attendance_count": room.attendance_count,
            "total_students": room.total_students,
            "fan_mode": room.fan_mode,
            "light_mode": room.light_mode,
        },
        "attendance_days": _build_attendance_days_history(db),
    }


@app.get("/api/attendance/daily")
def get_daily_attendance(
    target_date: Optional[str] = None,
    period_number: int = 1,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    parsed_date = _parse_attendance_date(target_date)
    clean_period = period_number if period_number in PERIOD_NUMBERS else 1
    payload = _build_daily_attendance_payload(db, parsed_date, clean_period)
    payload["days"] = _build_attendance_days_history(db)
    return payload


@app.put("/api/attendance/daily")
def save_daily_attendance(
    payload: DailyAttendanceBatchUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("owner", "admin")),
):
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
        details=f"تم حفظ غياب يوم {target_date.isoformat()}",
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
    current_user: User = Depends(require_roles("owner")),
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
    _append_activity_log(
        actor=current_user.full_name,
        action="تغيير رتبة مستخدم",
        details=f"تم تعيين رتبة {target_user.role} للمستخدم {target_user.full_name}",
    )
    return {
        "ok": True,
        "user": serialize_user(target_user),
    }


@app.get("/")
def root():
    return {
        "status": "ok",
        "project": "Smart Classroom API",
        "version": "3.8.0",
        "database": "SQLAlchemy + PostgreSQL/SQLite",
        "auth": "enabled",
    }


@app.get("/api/state")
def get_state(
    target_date: Optional[str] = None,
    period_number: int = 1,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    room = db.query(RoomState).first()
    all_questions = db.query(ForumQuestion).order_by(ForumQuestion.id.asc()).all()
    roster_students = db.query(StudentRecord).order_by(StudentRecord.seat_number.asc()).all()

    parsed_date = _parse_attendance_date(target_date) if target_date else datetime.now(timezone.utc).date()
    clean_period = period_number if period_number in PERIOD_NUMBERS else 1

    daily_rows = (
        db.query(DailyAttendance)
        .filter(DailyAttendance.attendance_date == parsed_date)
        .all()
    )
    period_rows = [r for r in daily_rows if int(r.period_number or 1) == clean_period]
    period_map = {row.seat_number: bool(row.is_present) for row in period_rows}

    forum_dict = {subj: [] for subj in DEFAULT_SUBJECT_NAMES}
    for q in all_questions:
        forum_dict.setdefault(q.subject, []).append(serialize_forum_question(q))

    students_attendance = [
        {
            "seat_number": s.seat_number,
            "full_name": s.full_name,
            "period_number": clean_period,
            "is_present": period_map.get(s.seat_number, True) if period_rows else s.is_present,
        }
        for s in roster_students
    ]

    present_count = sum(1 for item in students_attendance if item["is_present"])
    total_count = room.total_students if room else len(students_attendance)

    return {
        "room": {
            "temperature": room.temperature if room else 24,
            "brightness": room.brightness if room else 80,
            "attendance_count": present_count if period_rows or target_date else (room.attendance_count if room else 34),
            "total_students": total_count,
            "fan_mode": room.fan_mode if room else "auto",
            "light_mode": room.light_mode if room else "auto",
        },
        "students_attendance": students_attendance,
        "periods_attendance": _build_periods_map_for_date(db, roster_students, parsed_date),
        "attendance_days": _build_attendance_days_history(db),
        "forum": forum_dict,
        "exams": _load_exams_list(),
    }


@app.get("/api/exams")
def get_exams(_: User = Depends(get_current_user)):
    return {"ok": True, "exams": _load_exams_list()}


@app.post("/api/exams", status_code=status.HTTP_201_CREATED)
def create_exam(
    payload: ExamCreateRequest,
    current_user: User = Depends(require_roles("owner", "teacher")),
):
    clean_questions = []
    for q in payload.questions:
        clean_opts = [opt.strip() for opt in q.options if opt and opt.strip()]
        if len(clean_opts) < 2:
            raise HTTPException(status_code=400, detail="كل سؤال يجب أن يحتوي على اختيارين على الأقل")
        safe_idx = q.correct_index if 0 <= q.correct_index < len(clean_opts) else 0
        clean_questions.append(
            {
                "question_text": q.question_text.strip(),
                "options": clean_opts,
                "correct_index": safe_idx,
                "explanation": (q.explanation or "").strip(),
            }
        )

    exams_list = _load_exams_list()
    next_id = max([int(item.get("id", 0)) for item in exams_list], default=0) + 1
    new_exam = {
        "id": next_id,
        "subject": payload.subject.strip(),
        "title": payload.title.strip(),
        "description": (payload.description or "").strip(),
        "duration_minutes": payload.duration_minutes,
        "created_by": current_user.full_name,
        "created_by_role": current_user.role,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "questions": clean_questions,
    }
    exams_list.insert(0, new_exam)
    _save_exams_list(exams_list)
    _append_activity_log(
        actor=current_user.full_name,
        action="نشر امتحان",
        details=f"تم نشر امتحان «{new_exam['title']}» في مادة {new_exam['subject']}",
    )
    return {"ok": True, "exam": new_exam, "exams": exams_list}


@app.delete("/api/exams/{exam_id}")
def delete_exam(
    exam_id: int,
    current_user: User = Depends(require_roles("owner", "teacher")),
):
    exams_list = _load_exams_list()
    target = next((item for item in exams_list if int(item.get("id", -1)) == exam_id), None)
    filtered = [item for item in exams_list if int(item.get("id", -1)) != exam_id]
    if len(filtered) == len(exams_list):
        raise HTTPException(status_code=404, detail="الامتحان غير موجود")
    _save_exams_list(filtered)
    _append_activity_log(
        actor=current_user.full_name,
        action="حذف امتحان",
        details=f"تم حذف الامتحان «{(target or {}).get('title', exam_id)}»",
    )
    return {"ok": True, "exams": filtered}


@app.post("/api/grades", status_code=status.HTTP_201_CREATED)
def submit_grade(
    payload: GradeSubmitRequest,
    current_user: User = Depends(get_current_user),
):
    clean_student = current_user.full_name
    safe_score = min(payload.score, payload.total)
    grades_list = _load_grades_list()
    next_id = max([int(item.get("id", 0)) for item in grades_list], default=0) + 1

    record = {
        "id": next_id,
        "exam_id": payload.exam_id,
        "exam_title": payload.exam_title.strip(),
        "subject": payload.subject.strip(),
        "student_name": clean_student,
        "score": safe_score,
        "total": payload.total,
        "submitted_at": datetime.now(timezone.utc).isoformat(),
    }
    grades_list.insert(0, record)
    _save_grades_list(grades_list)
    _append_activity_log(
        actor=clean_student,
        action="تسليم اختبار",
        details=f"حصل على {safe_score}/{payload.total} في امتحان «{record['exam_title']}» ({record['subject']})",
    )
    return {"ok": True, "grade": record, "grades": grades_list}


@app.get("/api/logs")
def get_logs_overview(
    current_user: User = Depends(require_roles("owner", "admin", "teacher")),
):
    teacher_visible = _load_teacher_visible_subtabs()
    if current_user.role == "teacher":
        if not any(teacher_visible.values()):
            raise HTTPException(status_code=403, detail="غير مصرح لك بعرض سجلات Logs حالياً")
        show_store = bool(teacher_visible.get("exams_store"))
        show_activity = bool(teacher_visible.get("activity"))
        return {
            "ok": True,
            "teacher_visible": teacher_visible,
            "grades": _load_grades_list() if show_store else [],
            "exams": _load_exams_list() if show_store else [],
            "logs": _load_activity_logs() if show_activity else [],
        }

    return {
        "ok": True,
        "teacher_visible": teacher_visible,
        "grades": _load_grades_list(),
        "exams": _load_exams_list(),
        "logs": _load_activity_logs(),
    }


@app.put("/api/logs/subtabs")
def update_logs_subtabs_visibility(
    payload: LogsSubtabsUpdateRequest,
    current_user: User = Depends(require_roles("owner", "admin")),
):
    saved = _save_teacher_visible_subtabs(payload.teacher_visible)
    _append_activity_log(
        actor=current_user.full_name,
        action="تحديث صلاحيات Logs",
        details=f"حالة الظهور للمدرسين: {saved}",
    )
    return {"ok": True, "teacher_visible": saved}


@app.post("/api/room")
def update_room(
    payload: RoomUpdate,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
    x_device_key: Optional[str] = Header(default=None),
):
    is_valid_device = bool(x_device_key and x_device_key == HARDWARE_SECRET_KEY)
    is_staff = bool(current_user and current_user.role in {"owner", "admin"})

    if not is_valid_device and not is_staff:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="غير مصرح بتحديث حالة الفصل",
        )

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
    current_user: User = Depends(get_current_user),
):
    clean_body = (item.body or "").strip()
    clean_image = _validate_media_data(item.image_data, "data:image/", "الصورة")
    clean_audio = _validate_media_data(item.audio_data, "data:audio/", "التسجيل الصوتي")

    if not clean_body and not clean_image and not clean_audio:
        raise HTTPException(
            status_code=400,
            detail="يجب كتابة نص السؤال أو إرفاق صورة أو تسجيل صوتي",
        )

    new_q = ForumQuestion(
        subject=item.subject.strip(),
        author=current_user.full_name,
        title=item.title.strip(),
        body=clean_body,
        image_data=clean_image,
        audio_data=clean_audio,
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
    clean_text = (item.text or "").strip()
    clean_image = _validate_media_data(item.image_data, "data:image/", "الصورة")
    clean_audio = _validate_media_data(item.audio_data, "data:audio/", "التسجيل الصوتي")

    if not clean_text and not clean_image and not clean_audio:
        raise HTTPException(
            status_code=400,
            detail="يجب كتابة رد أو إرفاق صورة أو تسجيل صوتي",
        )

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
        text=clean_text,
        image_data=clean_image,
        audio_data=clean_audio,
    )
    db.add(new_reply)
    db.commit()
    return {"ok": True, "questions": serialize_forum_for_subject(db, item.subject)}


@app.delete("/api/forum/questions/{question_id}")
def delete_question(
    question_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("owner", "admin", "teacher")),
):
    question = db.query(ForumQuestion).filter(ForumQuestion.id == question_id).first()
    if not question:
        raise HTTPException(status_code=404, detail="السؤال غير موجود")

    subject = question.subject
    db.delete(question)
    db.commit()
    return {"ok": True, "questions": serialize_forum_for_subject(db, subject)}


@app.delete("/api/forum/replies/{reply_id}")
def delete_reply(
    reply_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("owner", "admin", "teacher")),
):
    reply = db.query(ForumReply).filter(ForumReply.id == reply_id).first()
    if not reply:
        raise HTTPException(status_code=404, detail="الرد غير موجود")

    parent_question = (
        db.query(ForumQuestion).filter(ForumQuestion.id == reply.question_id).first()
    )
    subject = parent_question.subject if parent_question else ""

    db.delete(reply)
    db.commit()
    return {"ok": True, "questions": serialize_forum_for_subject(db, subject)}
