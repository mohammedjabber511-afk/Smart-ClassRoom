import os
from datetime import datetime, timezone
from sqlalchemy import (
    create_engine,
    Column,
    Integer,
    String,
    Boolean,
    Text,
    Date,
    DateTime,
    ForeignKey,
    UniqueConstraint,
    text,
)
from sqlalchemy.orm import declarative_base, sessionmaker, relationship

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./smart_classroom.db").strip()

for prefix in ("postgresql+psycopg2://", "postgresql+psycopg://", "postgresql://", "postgres://"):
    if DATABASE_URL.startswith(prefix):
        DATABASE_URL = "postgresql+psycopg2://" + DATABASE_URL[len(prefix):]
        break

connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}

engine = create_engine(
    DATABASE_URL,
    connect_args=connect_args,
    pool_pre_ping=True,
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(120), nullable=False)
    email = Column(String(150), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    # owner | admin | teacher | student
    role = Column(String(20), default="student", nullable=False)
    subject = Column(String(100), nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)

    sessions = relationship("AuthSession", back_populates="user", cascade="all, delete-orphan")


class AuthSession(Base):
    __tablename__ = "auth_sessions"

    id = Column(Integer, primary_key=True, index=True)
    token = Column(String(128), unique=True, index=True, nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    expires_at = Column(DateTime, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)

    user = relationship("User", back_populates="sessions")


class StudentRecord(Base):
    __tablename__ = "students"

    id = Column(Integer, primary_key=True, index=True)
    seat_number = Column(Integer, unique=True, nullable=False)
    full_name = Column(String(150), nullable=False)
    email = Column(String(150), nullable=True)
    is_present = Column(Boolean, default=True, nullable=False)


class DailyAttendance(Base):
    __tablename__ = "daily_attendance"
    __table_args__ = (
        UniqueConstraint("attendance_date", "seat_number", "period_number", name="uq_daily_attendance_date_seat_period"),
    )

    id = Column(Integer, primary_key=True, index=True)
    attendance_date = Column(Date, index=True, nullable=False)
    seat_number = Column(Integer, index=True, nullable=False)
    period_number = Column(Integer, index=True, default=1, nullable=False)
    is_present = Column(Boolean, default=True, nullable=False)
    updated_by = Column(String(120), nullable=True)
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)


class RoomState(Base):
    __tablename__ = "room_state"

    id = Column(Integer, primary_key=True, index=True)
    temperature = Column(Integer, default=24)
    brightness = Column(Integer, default=80)
    attendance_count = Column(Integer, default=31)
    total_students = Column(Integer, default=34)
    fan_mode = Column(String(20), default="auto")      # auto | on | off
    light_mode = Column(String(20), default="auto")    # auto | on | off


class Curriculum(Base):
    __tablename__ = "curriculum"

    id = Column(Integer, primary_key=True, index=True)
    subject = Column(String(100), unique=True, index=True, nullable=False)
    teacher = Column(String(100), nullable=False)
    current_lesson = Column(String(255), nullable=False)


class ForumQuestion(Base):
    __tablename__ = "forum_questions"

    id = Column(Integer, primary_key=True, index=True)
    subject = Column(String(100), index=True, nullable=False)
    author = Column(String(100), nullable=False)
    title = Column(String(255), nullable=False)
    body = Column(Text, nullable=False)
    image_data = Column(Text, nullable=True)
    audio_data = Column(Text, nullable=True)

    replies = relationship("ForumReply", back_populates="question", cascade="all, delete-orphan")


class ForumReply(Base):
    __tablename__ = "forum_replies"

    id = Column(Integer, primary_key=True, index=True)
    question_id = Column(Integer, ForeignKey("forum_questions.id"), nullable=False)
    author = Column(String(100), nullable=False)
    is_teacher = Column(Boolean, default=False)
    text = Column(Text, nullable=False)
    image_data = Column(Text, nullable=True)
    audio_data = Column(Text, nullable=True)

    question = relationship("ForumQuestion", back_populates="replies")


def _ensure_forum_media_columns():
    alter_statements = [
        "ALTER TABLE forum_questions ADD COLUMN image_data TEXT",
        "ALTER TABLE forum_questions ADD COLUMN audio_data TEXT",
        "ALTER TABLE forum_replies ADD COLUMN image_data TEXT",
        "ALTER TABLE forum_replies ADD COLUMN audio_data TEXT",
        "ALTER TABLE daily_attendance ADD COLUMN period_number INTEGER NOT NULL DEFAULT 1",
    ]
    for stmt in alter_statements:
        try:
            with engine.begin() as conn:
                conn.execute(text(stmt))
        except Exception:
            pass


def init_db():
    Base.metadata.create_all(bind=engine)
    _ensure_forum_media_columns()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
