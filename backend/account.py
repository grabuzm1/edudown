"""Единый вход, кабинет ученика (оценки, журнал, память, тренировка) и оценки учителя в конце урока."""
import random
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials
from jose import JWTError, jwt
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from auth import create_access_token, get_current_teacher, security, verify_password
from config import get_settings
from database import get_db
from models import (ClassStudent, Class, Grade, Lesson, LearningEvent, StudentAccount, StudentSession,
                    Task, Teacher, TrainingTask)

settings = get_settings()

auth_router = APIRouter(prefix="/api/auth", tags=["auth"])
account_router = APIRouter(prefix="/api/account", tags=["account"])
teacher_grades_router = APIRouter(prefix="/api/teacher", tags=["teacher-grades"])

# Темы для тренировки, если по ученику ещё нет данных
FALLBACK_TOPICS = [
    "линейные уравнения", "дроби", "проценты", "степени",
    "площадь и периметр", "выражения со скобками",
]


# ═══════════════ ВХОД ═══════════════

class LoginIn(BaseModel):
    login: str
    password: str


def create_student_token(account_id: str) -> str:
    payload = {"sub": account_id, "type": "student",
               "exp": datetime.utcnow() + timedelta(minutes=getattr(settings, "ACCESS_TOKEN_EXPIRE_MINUTES", 1440))}
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=getattr(settings, "ALGORITHM", "HS256"))


@auth_router.post("/login")
async def unified_login(data: LoginIn, db: AsyncSession = Depends(get_db)):
    """Один вход для учителя и ученика: сервер сам определяет роль по аккаунту."""
    login = data.login.strip().lower()
    if not login or not data.password:
        raise HTTPException(400, "Введи логин и пароль")

    t = (await db.execute(select(Teacher).where(Teacher.login == login))).scalar_one_or_none()
    if not t:
        t = (await db.execute(select(Teacher).where(Teacher.email == login))).scalar_one_or_none()
    if t and verify_password(data.password, t.password_hash):
        return {"role": "teacher", "token": create_access_token({"sub": t.id, "type": "teacher"}),
                "name": t.full_name, "is_admin": bool(t.is_admin)}

    acc = (await db.execute(select(StudentAccount).where(StudentAccount.login == login))).scalar_one_or_none()
    if acc and acc.password_hash != "downid" and verify_password(data.password, acc.password_hash):
        return {"role": "student", "token": create_student_token(acc.id),
                "name": f"{acc.surname} {acc.name}".strip(), "is_admin": False}

    raise HTTPException(401, "Неверный логин или пароль")


async def get_current_account(credentials: HTTPAuthorizationCredentials | None = Depends(security),
                              db: AsyncSession = Depends(get_db)) -> StudentAccount:
    if credentials is None:
        raise HTTPException(401, "Войди в аккаунт ученика")
    try:
        payload = jwt.decode(credentials.credentials, settings.SECRET_KEY,
                             algorithms=[getattr(settings, "ALGORITHM", "HS256")])
    except JWTError:
        raise HTTPException(401, "Сессия истекла. Войди снова.")
    if payload.get("type") != "student" or not payload.get("sub"):
        raise HTTPException(401, "Это не аккаунт ученика")
    acc = (await db.execute(select(StudentAccount).where(StudentAccount.id == payload["sub"]))).scalar_one_or_none()
    if not acc:
        raise HTTPException(401, "Аккаунт не найден")
    return acc


# ═══════════════ ПАМЯТЬ И ОЦЕНКИ ═══════════════

def journal_grade(plus: int, total: int) -> int | None:
    # та же шкала, что в main.py
    if total <= 0:
        return None
    r = plus / total
    if r >= 0.9: return 5
    if r >= 0.7: return 4
    if r >= 0.5: return 3
    return 2


async def topic_stats(account_id: str, db: AsyncSession) -> list[dict]:
    rows = (await db.execute(
        select(LearningEvent.topic, func.count(LearningEvent.id), func.sum(LearningEvent.correct))
        .where(LearningEvent.account_id == account_id)
        .group_by(LearningEvent.topic)
    )).all()
    out = []
    for topic, total, correct in rows:
        total, correct = int(total or 0), int(correct or 0)
        out.append({"topic": topic, "total": total, "correct": correct,
                    "percent": round(100 * correct / total) if total else 0})
    out.sort(key=lambda x: (x["percent"], -x["total"]))  # слабые темы — первыми
    return out


def _weak_topics(stats: list[dict]) -> list[str]:
    return [s["topic"] for s in stats if s["total"] >= 2 and s["percent"] < 70]


async def _class_grade(account_id: str, db: AsyncSession) -> int:
    row = (await db.execute(
        select(Class.number).join(ClassStudent, ClassStudent.class_id == Class.id)
        .where(ClassStudent.account_id == account_id))).first()
    return int(row[0]) if row and 1 <= int(row[0]) <= 11 else 7


def _norm(value: str) -> str:
    v = (value or "").strip().lower().replace(" ", "").replace(",", ".")
    if v.startswith("x="):
        v = v[2:]
    return v


def _is_same_answer(user: str, correct: str) -> bool:
    a, b = _norm(user), _norm(correct)
    if a == b:
        return True
    try:
        return abs(float(a) - float(b)) < 1e-9
    except ValueError:
        return False


@account_router.get("/me")
async def me(acc: StudentAccount = Depends(get_current_account)):
    return {"id": acc.id, "name": f"{acc.surname} {acc.name}".strip(), "login": acc.login}


@account_router.get("/grades")
async def my_grades(acc: StudentAccount = Depends(get_current_account), db: AsyncSession = Depends(get_db)):
    """Только оценки, которые учитель подтвердил."""
    rows = (await db.execute(
        select(Grade, StudentSession, Lesson)
        .join(StudentSession, StudentSession.id == Grade.session_id)
        .join(Lesson, Lesson.id == StudentSession.lesson_id)
        .where(StudentSession.account_id == acc.id, Grade.status == "published")
        .order_by(Grade.updated_at.desc())
    )).all()
    return [{
        "lesson_title": lesson.title,
        "grade": g.teacher_grade if g.teacher_grade is not None else g.ai_grade,
        "comment": g.teacher_comment or "",
        "date": (g.updated_at or datetime.utcnow()).isoformat(),
    } for g, _s, lesson in rows]


@account_router.get("/journal")
async def my_journal(acc: StudentAccount = Depends(get_current_account), db: AsyncSession = Depends(get_db)):
    """Личный журнал: все уроки, в которых ученик участвовал, и статус оценки."""
    rows = (await db.execute(
        select(StudentSession, Lesson, Grade)
        .join(Lesson, Lesson.id == StudentSession.lesson_id)
        .outerjoin(Grade, Grade.session_id == StudentSession.id)
        .where(StudentSession.account_id == acc.id)
        .order_by(StudentSession.created_at.desc())
    )).all()
    out = []
    for sess, lesson, g in rows:
        total = (await db.execute(select(func.count(Task.id)).where(Task.lesson_id == lesson.id))).scalar() or 0
        plus = (g.ai_final_score or 0) if g else 0
        published = bool(g and g.status == "published")
        if published:
            grade = g.teacher_grade if g.teacher_grade is not None else g.ai_grade
            comment = g.teacher_comment or ""
        else:
            grade, comment = None, ""
        if published:
            status = "published"
        elif g and g.status == "suggested":
            status = "suggested"
        else:
            status = "in_progress"
        out.append({
            "lesson_title": lesson.title,
            "date": sess.created_at.isoformat() if sess.created_at else None,
            "plus": plus, "total": total,
            "status": status, "grade": grade, "comment": comment,
        })
    return out


@account_router.get("/memory")
async def my_memory(acc: StudentAccount = Depends(get_current_account), db: AsyncSession = Depends(get_db)):
    """Что ИИ запомнила про ученика: успехи и слабые темы."""
    stats = await topic_stats(acc.id, db)
    weak = _weak_topics(stats)
    strong = [s["topic"] for s in stats if s["total"] >= 2 and s["percent"] >= 85]
    return {"topics": stats, "weak": weak, "strong": strong}


class TrainingIn(BaseModel):
    count: int = 3


@account_router.post("/training")
async def make_training(data: TrainingIn, acc: StudentAccount = Depends(get_current_account),
                        db: AsyncSession = Depends(get_db)):
    """Генерирует задания под слабые темы ученика."""
    from ai_checker import generate_math_task

    count = max(1, min(5, data.count))
    stats = await topic_stats(acc.id, db)
    weak = _weak_topics(stats)
    topics = weak[:]
    for t in random.sample(FALLBACK_TOPICS, len(FALLBACK_TOPICS)):
        if t not in topics:
            topics.append(t)
    grade = await _class_grade(acc.id, db)

    created = []
    for i in range(count):
        topic = topics[i % len(topics)]
        try:
            t = await generate_math_task(grade, topic)
        except Exception as e:
            raise HTTPException(502, f"Не удалось создать задание: {e}")
        row = TrainingTask(account_id=acc.id, topic=topic, title=t["title"], description=t["description"],
                           answer=t["ai_criteria"] or "")
        db.add(row)
        await db.flush()
        created.append(row)
    await db.commit()
    return {"tasks": [_training_view(r) for r in created], "weak_topics": weak}


def _training_view(r: TrainingTask) -> dict:
    return {"id": r.id, "topic": r.topic, "title": r.title, "description": r.description,
            "solved": bool(r.solved), "correct": r.correct}


@account_router.get("/training")
async def list_training(acc: StudentAccount = Depends(get_current_account), db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(TrainingTask).where(TrainingTask.account_id == acc.id)
                             .order_by(TrainingTask.created_at.desc()).limit(30))).scalars().all()
    return [_training_view(r) for r in rows]


class AnswerIn(BaseModel):
    answer: str


@account_router.post("/training/{task_id}/answer")
async def answer_training(task_id: str, data: AnswerIn, acc: StudentAccount = Depends(get_current_account),
                          db: AsyncSession = Depends(get_db)):
    r = (await db.execute(select(TrainingTask).where(TrainingTask.id == task_id,
                                                     TrainingTask.account_id == acc.id))).scalar_one_or_none()
    if not r:
        raise HTTPException(404, "Задание не найдено")
    if r.solved:
        raise HTTPException(400, "Это задание уже решено")
    ok = _is_same_answer(data.answer, r.answer)
    r.solved = True
    r.correct = ok
    db.add(LearningEvent(account_id=acc.id, topic=r.topic, correct=ok, source="training"))
    await db.commit()
    return {"correct": ok,
            "feedback": "Верно! Так держать." if ok else "Пока не совпадает. Разбери решение и попробуй похожее задание.",
            "correct_answer": None if ok else r.answer}


# ═══════════════ УЧИТЕЛЬ: ОЦЕНКИ В КОНЦЕ УРОКА ═══════════════

async def _own_lesson_or_404(lesson_id: str, teacher: Teacher, db: AsyncSession) -> Lesson:
    l = (await db.execute(select(Lesson).where(Lesson.id == lesson_id))).scalar_one_or_none()
    if not l or l.teacher_id != teacher.id:
        raise HTTPException(404, "Урок не найден")
    return l


@teacher_grades_router.post("/lessons/{lesson_id}/finish")
async def finish_lesson(lesson_id: str, teacher: Teacher = Depends(get_current_teacher),
                        db: AsyncSession = Depends(get_db)):
    """Конец урока: ИИ предлагает оценку каждому ученику. Ученик её пока не видит."""
    lesson = await _own_lesson_or_404(lesson_id, teacher, db)
    total = (await db.execute(select(func.count(Task.id)).where(Task.lesson_id == lesson.id))).scalar() or 0
    sessions = (await db.execute(select(StudentSession).where(StudentSession.lesson_id == lesson.id))).scalars().all()
    suggested = 0
    for s in sessions:
        g = (await db.execute(select(Grade).where(Grade.session_id == s.id))).scalar_one_or_none()
        if not g:
            g = Grade(session_id=s.id)
            db.add(g)
        g.ai_grade = journal_grade(g.ai_final_score or 0, total)
        if g.status != "published":
            g.status = "suggested"
        g.updated_at = datetime.utcnow()
        suggested += 1
    await db.commit()
    return {"ok": True, "suggested": suggested}


class PublishIn(BaseModel):
    overrides: dict[str, int] = {}  # session_id -> оценка, если учитель меняет ИИ-оценку


@teacher_grades_router.post("/lessons/{lesson_id}/publish-grades")
async def publish_grades(lesson_id: str, data: PublishIn, teacher: Teacher = Depends(get_current_teacher),
                         db: AsyncSession = Depends(get_db)):
    """Учитель подтверждает оценки: после этого ученик их видит в кабинете."""
    await _own_lesson_or_404(lesson_id, teacher, db)
    sessions = (await db.execute(select(StudentSession).where(StudentSession.lesson_id == lesson_id))).scalars().all()
    published = 0
    for s in sessions:
        g = (await db.execute(select(Grade).where(Grade.session_id == s.id))).scalar_one_or_none()
        if not g or g.status != "suggested":
            continue
        if s.id in data.overrides:
            if not 2 <= data.overrides[s.id] <= 5:
                raise HTTPException(400, "Оценка должна быть от 2 до 5")
            g.teacher_grade = data.overrides[s.id]
        g.status = "published"
        g.updated_at = datetime.utcnow()
        published += 1
    await db.commit()
    return {"ok": True, "published": published}
