import asyncio
import json
import os
import random
import re
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path
import httpx
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import JWTError, jwt
from pydantic import BaseModel
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from config import get_settings
from database import get_db
from models import Class, Lesson, Task, Teacher

settings = get_settings()
_bearer = HTTPBearer(auto_error=False)


def _atkey():
    return (getattr(settings, "AITUNNEL_API_KEY", "") or "").strip()


def _debug_env():
    here = Path(__file__).parent
    return {
        "cwd": os.getcwd(), "config_dir": str(here), "env_exists": (here / ".env").exists(),
        "aitunnel_key_len": len(_atkey()),
        "aitunnel_model": getattr(settings, "AITUNNEL_MODEL", ""),
        "reasoning_effort": getattr(settings, "AITUNNEL_REASONING_EFFORT", ""),
    }


def _parse(text):
    text = re.sub(r"^```(?:json)?\s*", "", text.strip())
    text = re.sub(r"\s*```$", "", text)
    try:
        return json.loads(text)
    except Exception:
        pass
    for op in ("[", "{"):
        i = text.find(op)
        if i >= 0:
            try:
                return json.JSONDecoder().raw_decode(text[i:])[0]
            except Exception:
                continue
    i_brace, i_sq = text.find("{"), text.find("[")
    if i_brace >= 0 or i_sq >= 0:
        start = min(x for x in (i_brace, i_sq) if x >= 0)
        src = text[start:]
        stack, in_str, esc = [], False, False
        for ch in src:
            if esc:
                esc = False
                continue
            if ch == "\\":
                esc = True
                continue
            if ch == '"':
                in_str = not in_str
                continue
            if in_str:
                continue
            if ch in ("{", "["):
                stack.append(ch)
            elif ch == "}" and stack and stack[-1] == "{":
                stack.pop()
            elif ch == "]" and stack and stack[-1] == "[":
                stack.pop()
        if stack:
            close = "".join("}" if s == "{" else "]" for s in reversed(stack))
            fixed = src.rstrip()
            cut = max(fixed.rfind(","), fixed.rfind("{"), fixed.rfind("["))
            if cut > 0:
                fixed = fixed[:cut]
            try:
                return json.JSONDecoder().raw_decode(fixed.rstrip() + close)[0]
            except Exception:
                pass
    raise RuntimeError("модель вернула не-JSON: " + text[:160])


# ═══ CHATGPT через AITunnel ═══
async def _aitunnel(prompt, temp, json_mode, model_override=None):
    key = _atkey()
    if not key:
        raise RuntimeError("AITUNNEL_API_KEY не задан")
    base = (getattr(settings, "AITUNNEL_BASE_URL", "") or "").rstrip("/")
    model = model_override or getattr(settings, "AITUNNEL_MODEL", "gpt-4o-mini")
    print(f"[AI] запрос к AITunnel, модель={model}", flush=True)
    eff = (getattr(settings, "AITUNNEL_REASONING_EFFORT", "") or "").strip()

    body = {"model": model, "messages": [{"role": "user", "content": prompt}], "temperature": temp, "max_tokens": 4096}
    if eff and "mini" not in model:
        body["reasoning_effort"] = eff
    if json_mode:
        body["response_format"] = {"type": "json_object"}

    headers = {"Authorization": "Bearer " + key, "Content-Type": "application/json"}
    timeout = float(getattr(settings, "AITUNNEL_TIMEOUT", 60))

    async with httpx.AsyncClient(timeout=timeout) as c:
        r = await c.post(base + "/chat/completions", headers=headers, json=body)
        if r.status_code == 400 and "reasoning_effort" in r.text and "reasoning_effort" in body:
            body.pop("reasoning_effort", None)
            r = await c.post(base + "/chat/completions", headers=headers, json=body)
        if r.status_code != 200:
            msg = r.text[:200]
            try:
                msg = r.json().get("error", {}).get("message", msg)
            except Exception:
                pass
            raise RuntimeError("AITunnel HTTP " + str(r.status_code) + " (model=" + model + "): " + msg)
        text = r.json()["choices"][0]["message"]["content"] or ""
        if not text.strip():
            raise RuntimeError("AITunnel пустой ответ")
        return text, "aitunnel:" + model


async def ask(prompt, temp=0.4, json_mode=True, tier="free", model_override=None):
    order = [_aitunnel]
    errs = []
    for fn in order:
        try:
            return await fn(prompt, temp, json_mode, model_override)
        except Exception as e:
            errs.append(str(e))
    raise RuntimeError(" | ".join(errs))


# ═══ ПРОВЕРКА РЕШЕНИЯ (PYTHON) ═══
_CHECK_JSON = '{"is_correct": true/false, "score": 0-100, "feedback": "текст", "reasoning": "текст"}'


async def check_with_ai(task_description, task_criteria, ai_system_prompt, student_code, stdout, stderr, tier="free"):
    persona = (
                          ai_system_prompt or "").strip() or "Ты строгий, но справедливый учитель информатики. Пиши по-русски на «ты»."
    prompt = (
            persona + "\n\nТВОЯ ЕДИНСТВЕННАЯ ЗАДАЧА: проверить, выполнил ли ученик задание.\n\n"
                      "ЗАДАНИЕ:\n" + (task_description or "") + "\n\n"
                                                                "КРИТЕРИИ:\n" + (
                        task_criteria or "Программа должна работать без ошибок и выполнять условие.") + "\n\n"
                                                                                                        "КОД УЧЕНИКА:\n" + (
                        student_code or "") + "\n\n"
                                              "stdout:\n" + (stdout or "(пусто)") + "\n\nstderr:\n" + (
                        stderr or "(нет)") + "\n\n"
                                             "ПРАВИЛА:\n"
                                             "1. Если stdout соответствует заданию — ВЕРНО.\n"
                                             "2. Если требуется число — обязателен int(input()). Строковая склейка (2+2=22) — НЕВЕРНО.\n"
                                             "3. stderr не пустой — НЕВЕРНО.\n"
                                             "4. Шкала: 100 верно; 80-90 мелкие недочеты; 60-70 частично; 0-50 неверно/упало.\n"
                                             "5. Не снижай балл за стиль, если вывод верный.\n\n"
                                             "ВЕРНИ СТРОГО JSON:\n" + _CHECK_JSON
    )
    try:
        text, provider = await ask(prompt, 0.1, True)
        v = _parse(text)
        if not isinstance(v, dict):
            raise RuntimeError("AI вернул не объект")
        return {
            "is_correct": bool(v.get("is_correct", False)),
            "score": max(0, min(100, int(v.get("score", 0)))),
            "feedback": str(v.get("feedback", "")),
            "reasoning": (str(v.get("reasoning", "")) + " [" + provider + "]").strip(),
        }
    except Exception as e:
        return {
            "is_correct": False, "score": 0,
            "feedback": "Нейросеть временно недоступна. Учитель проверит вручную.",
            "reasoning": "AI недоступен: " + type(e).__name__ + ": " + str(e),
        }


# ═══ ПРОГРАММА КЛАССОВ (PYTHON) — РАСШИРЕННАЯ ═══
def curriculum_hint(grade):
    if not grade:
        return ""
    g = max(1, min(11, int(grade)))

    # Пул тем для рандомизации
    if g <= 2:
        prog = "только print, переменные, арифметика (+, -, *, /), строки, input. Без циклов и условий."
        topics = [
            "Подсчет предметов (динозаврики, планеты, куски пиццы, роботы, машины)",
            "Арифметика с возрастом или годом рождения",
            "Вычисление площади прямоугольной комнаты/бассейна/экрана",
            "Конвертация единиц (метры в сантиметры, рубли в копейки, кг в граммы)",
            "Формирование приветствия по имени и фамилии",
            "Расчет сдачи в магазине (цена товара, купюра)"
        ]
        forb = "циклы (for/while), if, def, списки, словари."
    elif g <= 4:
        prog = "print, переменные, арифметика, строки, input, f-строки. Можно простые списки."
        topics = [
            "Калькулятор периметра забора или рамки картины",
            "Генератор случайных комплиментов или названий команд",
            "Подсчет гласных букв в предложении (через count или простой цикл)",
            "Таблица умножения для одного числа (вывести столбик)",
            "Конвертер температур (C -> F) или валют",
            "Игра 'Угадай число' (загадано число, пользователь вводит, программа говорит больше/меньше - без цикла, просто if)"
        ]
        forb = "сложные циклы, вложенные структуры, ООП, файлы."
    elif g <= 6:
        prog = "if/elif/else, for по range, while, input, списки, методы строк."
        topics = [
            "Проверка числа на четность, делимость на 3 или 5 (FizzBuzz упрощенный)",
            "Сумма цифр трехзначного числа",
            "Фильтрация списка чисел (оставить только положительные или четные)",
            "Генерация пароля из букв и цифр (случайная выборка)",
            "Подсчет количества слов в предложении (split)",
            "Рисование прямоугольника или треугольника из символов (*, #) в консоли"
        ]
        forb = "def (функции), словари, множества, ООП, рекурсия."
    elif g <= 8:
        prog = "def с return, списки и методы, словари, строковые методы, вложенные циклы, срезы."
        topics = [
            "Функция для проверки простоты числа",
            "Частотный словарь: подсчет сколько раз встречается каждое слово в тексте",
            "Обратная строка или список без использования срезов [::-1] (через цикл)",
            "Поиск максимума и минимума в списке вручную (без max/min)",
            "Генерация матрицы NxM и вывод её построчно",
            "Шифр Цезаря: сдвиг каждой буквы в слове на N позиций"
        ]
        forb = "ООП, классы, рекурсия, генераторы, декораторы."
    elif g == 9:
        prog = "ОГЭ: последовательности, строки/файлы, try/except, перебор, делимость, функции."
        topics = [
            "Сумма элементов списка, удовлетворяющих условию (например, кратные 3 и четные)",
            "Поиск второго по величине элемента в списке",
            "Обработка текста: замена всех пробелов на подчеркивания, удаление знаков препинания",
            "Валидация данных: проверка корректности email или номера телефона (через строковые методы)",
            "Перебор вариантов: сколько способов набрать сумму N монетами номиналом 1, 2, 5 (упрощенно)",
            "Статистика по списку оценок: среднее значение, мода (самая частая оценка)"
        ]
        forb = "сложное ДП, теория игр, продвинутые алгоритмы сортировки."
    elif g == 10:
        prog = "ЕГЭ база: двумерные массивы, сортировки, рекурсия basics, комбинаторика, обработка строк."
        topics = [
            "Сортировка списка студентов по баллам (bubble sort или sorted с key)",
            "Работа с двумерным массивом: найти сумму главной диагонали, транспонировать матрицу",
            "Рекурсивная функция: факториал или числа Фибоначчи",
            "Комбинаторика: генерация всех перестановок или размещений (itertools или рекурсия)",
            "Обработка большого текста: поиск самой длинной подстроки без пробелов",
            "Симуляция броска кубиков: статистика выпадения сумм за N попыток"
        ]
        forb = "сложное ДП, теория игр, графы."
    else:  # 11 класс
        prog = "ЕГЭ профиль: ООП class, рекурсия, ДП basics, теория игр (19-21), обработка строк/файлов (24-27)."
        topics = [
            "ООП: Класс Vector с методами сложения и вычисления длины",
            "ООП: Класс BankAccount с методами deposit/withdraw и проверкой баланса",
            "Динамическое программирование: задача о кузнечике или рюкзаке (1D)",
            "Теория игр: анализ выигрышных стратегий для игры с кучами камней (задача 19-21 ЕГЭ)",
            "Обработка файлов/строк: поиск IP-адресов в логах через регулярные выражения (re)",
            "Алгоритмы на графах: поиск в ширину (BFS) для лабиринта или соцсети (простой)"
        ]
        forb = "задачи уровня 1-8 класса (выведи 7, сложи 2+2) КАТЕГОРИЧЕСКИ ЗАПРЕЩЕНЫ."

    topics_str = "\n".join(f"- {t}" for t in topics)
    return (
        f"\n\nСТРОГО ПО ПРОГРАММЕ {g} КЛАССА:\n"
        f"Разрешенные конструкции: {prog}\n"
        f"ЗАПРЕЩЕНО использовать: {forb}\n\n"
        f"СПИСОК ТЕМ (выбери ОДНУ случайную тему из списка ниже для каждой задачи, НЕ ПОВТОРЯЙСЯ):\n{topics_str}\n\n"
        f"КОНТЕКСТ ЗАДАЧ: Меняй сюжеты! Используй: космос, видеоигры, спорт, кулинарию, животных, технику, школу, путешествия. "
        f"НИКОГДА не используй банальные 'карандаши', 'яблоки', 'груши'. "
        f"Для 11 класса даже 'начинающий' уровень — это задача 11 класса (ООП/ДП/ЕГЭ), а не 5-го."
    )


# ═══ ПРОМПТ ДЛЯ ГЕНЕРАЦИИ PYTHON ═══
_GEN_JSON = """{
  "tasks": [
    {
      "title": "Краткое название (до 50 символов)",
      "description": "Что нужно сделать (1-2 предложения). Обязательно укажи пример: 'Ввод: 5 -> Вывод: 25'.",
      "starter_code": "Код-заготовка (только если нужно, иначе пустая строка)",
      "ai_criteria": "Конкретные факты для проверки (например: 'вывод=25; print; input')"
    }
  ]
}"""


# Сюжеты для разнообразия: при каждом запросе случайно берём несколько,
# чтобы модель не возвращала одни и те же задачи.
THEMES = [
    "спорт и тренировки", "космос и ракеты", "видеоигры и турниры", "кулинария и рецепты",
    "погода и климат", "транспорт и велосипеды", "музыка и концерты", "школьные олимпиады",
    "животные и зоопарк", "строительство и ремонт", "карманные деньги и покупки",
    "путешествия и карты", "медицина и здоровье", "экология и переработка мусора",
    "фотография и видео", "мобильные приложения", "заводы и производство",
    "древние цивилизации", "океан и рыбалка", "мультфильмы и комиксы",
]


def _random_themes(n=3):
    return ", ".join(random.sample(THEMES, n))


async def generate_tasks(brief, count=3, level="начинающий", class_number=None, grade=None, tier="free"):
    count = max(1, min(6, int(count)))
    hint = curriculum_hint(grade or class_number)

    prompt = (
            "Ты — креативный методист по Python. Твоя цель: создать РАЗНЫЕ и ИНТЕРЕСНЫЕ задания.\n\n"
            "🔥 КРИТИЧЕСКОЕ ПРАВИЛО: ЗАПРЕЩЕНО генерировать одинаковые задачи. "
            "Если ты уже использовал тему 'карандаши' или 'логарифмы' — ВЫБЕРИ ДРУГУЮ. "
            "Каждая задача должна быть из РАЗНОЙ сюжетной области (спорт, игры, наука, быт).\n\n"
            "ОГРАНИЧЕНИЯ КЛАССА (ЖЕСТКО):\n" + hint + "\n"
                                                      "Если в запросе учителя есть противоречие с программой класса — ИГНОРИРУЙ запрос и делай по программе класса.\n\n"
                                                      "ФОРМАТ ОТВЕТА:\n"
                                                      "Верни СТРОГО валидный JSON-объект без markdown-разметки.\n"
                                                      "Схема:\n" + _GEN_JSON + "\n\n"
                                                                               "ЖЕСТКИЕ ПРАВИЛА:\n"
                                                                               f"1. Ровно {count} заданий.\n"
                                                                               "2. В description НЕЛЬЗЯ писать код. Только текст условия.\n"
                                                                               "3. В ai_criteria пиши только проверяемые факты (stdout, конструкции).\n"
                                                                               "4. Не пиши решения в задании.\n"
                                                                               "5. Для классов 1-7 слово 'функция' и 'def' ЗАПРЕЩЕНО. Пиши 'Напиши программу'.\n"
                                                                               "6. СЮЖЕТЫ: Должны быть разнообразными. Никаких 'У Васи 5 яблок'. Придумай что-то современное.\n\n"
                                                                               f"7. Для этого запроса возьми сюжеты из областей: {_random_themes(count)}. Каждое задание — из своей области.\n\n"
                                                                               f"ЗАПРОС УЧИТЕЛЯ: «{brief}». Уровень: {level}."
    )

    text, _ = await ask(prompt, 0.95, True, model_override="gpt-6-luna")

    data = _parse(text)
    arr = None
    if isinstance(data, list):
        arr = data
    elif isinstance(data, dict):
        if isinstance(data.get("tasks"), list):
            arr = data["tasks"]
        else:
            for v in data.values():
                if isinstance(v, list) and v and isinstance(v[0], dict):
                    arr = v
                    break
    if arr is None and "title" in data:
        arr = [data]
    if not arr:
        raise RuntimeError("модель не вернула список заданий")

    out = []
    for i, it in enumerate(arr[:count], 1):
        if isinstance(it, dict):
            out.append({
                "title": str(it.get("title", "Задание " + str(i)))[:120],
                "description": str(it.get("description", "")),
                "starter_code": str(it.get("starter_code", "")),
                "ai_criteria": str(it.get("ai_criteria", "")),
                "order_index": i,
            })
    if not out:
        raise RuntimeError("модель вернула пустые задания")
    return out


async def practice_generate(grade, level, custom, prompt_text, count=3, tier="free"):
    count = max(1, min(6, int(count)))
    brief = prompt_text.strip() if (custom and prompt_text.strip()) else (
            "Подбери разнообразные тренировочные задачи по программе " + str(
        grade) + " класса, уровень " + level + ". Избегай повторов."
    )
    return await generate_tasks(brief, count, level, grade=grade, tier=tier)


async def practice_check(description, criteria, code, stdout, stderr, tier="free"):
    v = await check_with_ai(description, criteria, "", code, stdout, stderr, tier)
    return {"is_correct": bool(v.get("is_correct")), "feedback": str(v.get("feedback", ""))}


# ═══ МАТЕМАТИКА: ГЕНЕРАЦИЯ (ФИКС ПОВТОРОВ И ОТВЕТОВ) ═══
async def generate_math_task(grade: int, topic: str):
    # Жёсткий промпт для разнообразия и правильного формата ответа
    prompt = f"""Ты — репетитор по математике. Сгенерируй ОДНУ задачу по теме "{topic}" для {grade} класса.
    Сюжет для этой задачи: {_random_themes(1)}. Придумай конкретную ситуацию в этой области, не банальную.

    🔥 КРИТИЧЕСКИЕ ПРАВИЛА:
    1. РАЗНООБРАЗИЕ: Не используй стандартные числа (3, 5, 10). Используй случайные числа (17, 42, 156).
    2. СЮЖЕТ: Задача должна быть интересной (не "купили яблоки", а "расчет топлива для ракеты", "статистика в игре", "скорость робота").
    3. ФОРМАТ ОТВЕТА: В поле "answer" пиши ТОЛЬКО конечное числовое значение или простое выражение (например, "5", "12.5", "x=5"). 
       НЕ пиши промежуточные шаги (например, "3x=15" — это НЕ ответ, если спрашивали x).
       Если ответ — уравнение, пиши его в виде "x=5".

    Верни СТРОГО JSON:
    {{
      "title": "Короткое название",
      "description": "Условие задачи без решения. В конце обязательно напиши: 'Ответ: ...'",
      "answer": "Правильный ответ (только число или x=число)"
    }}
    Пиши только текст задачи, никакого кода и Python. Только математика.
    """
    # Высокая температура для креативности
    text, _ = await ask(prompt, 1.0, True, model_override="gpt-6-luna")
    v = _parse(text)
    if isinstance(v, list):
        v = v[0]
    return {
        "title": str(v.get("title", "Задача")),
        "description": str(v.get("description", "")),
        "starter_code": "",
        "ai_criteria": str(v.get("answer", ""))
    }


# ═══ МАТЕМАТИКА: ПРОВЕРКА ДОСКИ (VISION) — ФИКС ПРОВЕРКИ ОТВЕТА ═══
async def check_math_board(image_base64: str, task_text: str, task_answer: str) -> dict:
    if "," in image_base64:
        image_base64 = image_base64.split(",")[1]

    # Промпт для проверки: явно указываем, что x=5 и 5 — это одно и то же
    prompt = f"""Ты — учитель математики. Проверь решение ученика.
ЗАДАНИЕ: {task_text}
ПРАВИЛЬНЫЙ ОТВЕТ: {task_answer}

НА КАРТИНКЕ рукописное решение ученика.
ИНСТРУКЦИЯ ПО ПРОВЕРКЕ:
1. Распознай, что написано в конце решения (ответ).
2. Сравни с правильным ответом ({task_answer}).
3. ВАЖНО: Если правильный ответ "5", а ученик написал "x=5" или "Ответ: 5" — это ВЕРНО.
   Если правильный ответ "x=5", а ученик написал "5" — это ВЕРНО.
   Если правильный ответ "5", а ученик написал "3x=15" — это НЕВЕРНО (это промежуточный шаг).
4. Если число совпадает (с учётом знака и формата) — is_correct=true, score=100.
5. Если не совпадает — is_correct=false, score=0.

Верни СТРОГО JSON:
{{ "is_correct": true/false, "score": 0-100, "feedback": "текст", "reasoning": "что написано" }}
"""
    try:
        key = _atkey()
        base = (getattr(settings, "AITUNNEL_BASE_URL", "") or "").rstrip("/")
        model = "gemini-3.1-flash-lite"
        print(f"[AI] проверка доски, модель={model}", flush=True)
        body = {
            "model": model,
            "messages": [{
                "role": "user",
                "content": [
                    {"type": "text", "text": prompt},
                    {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{image_base64}"}}
                ]
            }],
            "max_tokens": 1000,
            "response_format": {"type": "json_object"}
        }
        async with httpx.AsyncClient(timeout=60.0) as c:
            r = await c.post(base + "/chat/completions",
                             headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
                             json=body)
            if r.status_code != 200:
                raise RuntimeError(f"Vision API {r.status_code}: {r.text[:200]}")
            text = r.json()["choices"][0]["message"]["content"]
            v = _parse(text)
            return {
                "is_correct": bool(v.get("is_correct", False)),
                "score": int(v.get("score", 0)),
                "feedback": str(v.get("feedback", "")),
                "reasoning": str(v.get("reasoning", ""))
            }
    except Exception as e:
        return {"is_correct": False, "score": 0, "feedback": f"Ошибка проверки: {e}", "reasoning": ""}


_cache = {"ts": 0.0, "ok": False, "provider": None, "error": None}


async def status(tier="free"):
    now = time.time()
    debug = _debug_env()
    if now - _cache["ts"] < 5:
        return {
            "configured": bool(_atkey()),
            "ok": _cache["ok"], "provider": _cache["provider"],
            "error": _cache["error"], "debug": debug,
        }
    ok, provider, error = False, None, None
    try:
        _t, provider = await ask("Ответь одним словом: OK", 0.0, False)
        ok = True
    except Exception as e:
        error = str(e)
    _cache.update(ts=now, ok=ok, provider=provider, error=error)
    return {"configured": bool(_atkey()), "ok": ok, "provider": provider, "error": error, "debug": debug}


class AiIn(BaseModel):
    brief: str
    count: int = 3
    level: str = "начинающий"
    class_number: int | None = None
    grade: int | None = None


class SelfTestIn(BaseModel):
    task_id: str = ""
    code: str = "print('Привет, мир!')"


async def _teacher(cr: HTTPAuthorizationCredentials | None = Depends(_bearer),
                   db: AsyncSession = Depends(get_db)) -> Teacher:
    if cr is None:
        raise HTTPException(401, "Требуется авторизация учителя")
    try:
        p = jwt.decode(cr.credentials, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        tid = p.get("sub")
        if not tid or p.get("type") != "teacher":
            raise HTTPException(401, "Невалидный токен")
    except JWTError:
        raise HTTPException(401, "Невалидный токен")
    t = (await db.execute(select(Teacher).where(Teacher.id == tid))).scalar_one_or_none()
    if not t:
        raise HTTPException(401, "Учитель не найден")
    return t


router = APIRouter(prefix="/api/teacher", tags=["teacher-ai"])


@router.get("/ai-status")
async def ai_status(t: Teacher = Depends(_teacher)):
    return await status()


@router.get("/ai-models")
async def ai_models(t: Teacher = Depends(_teacher)):
    key = _atkey()
    if not key:
        return {"models": [], "error": "AITUNNEL_API_KEY не задан"}
    base = (getattr(settings, "AITUNNEL_BASE_URL", "") or "").rstrip("/")
    async with httpx.AsyncClient(timeout=20) as c:
        r = await c.get(base + "/models", headers={"Authorization": "Bearer " + key})
        if r.status_code != 200:
            return {"models": [], "error": "HTTP " + str(r.status_code)}
        return {
            "models": [m.get("id") for m in r.json().get("data", [])],
            "current": getattr(settings, "AITUNNEL_MODEL", ""),
        }


@router.post("/ai-selftest")
async def ai_selftest(d: SelfTestIn, t: Teacher = Depends(_teacher), db: AsyncSession = Depends(get_db)):
    task = (await db.execute(select(Task).where(Task.id == d.task_id))).scalar_one_or_none() if d.task_id else None
    desc = task.description if task else "Выведи на экран строку: Привет, мир!"
    crit = task.ai_criteria if task else "Привет, мир!; print"
    try:
        p = subprocess.run([sys.executable, "-I", "-c", d.code], capture_output=True, text=True,
                           timeout=settings.SANDBOX_TIMEOUT, errors="replace")
        out, err = p.stdout or "", p.stderr or ""
    except Exception as e:
        out, err = "", str(e)
    verdict = await check_with_ai(desc, crit, task.ai_system_prompt if task else "", d.code, out, err)
    return {"stdout": out, "stderr": err, "verdict": verdict, "status": await status()}


@router.post("/ai-preview")
async def ai_preview(d: AiIn, t: Teacher = Depends(_teacher)):
    if not d.brief.strip():
        raise HTTPException(400, "Опиши, какие задания нужны")
    try:
        return {"tasks": await generate_tasks(d.brief, d.count, d.level, d.class_number, d.grade)}
    except Exception as e:
        raise HTTPException(502, "AI не смог сгенерировать задания: " + str(e))


@router.post("/lessons/{lid}/ai-tasks")
async def ai_tasks(lid: str, d: AiIn, t: Teacher = Depends(_teacher), db: AsyncSession = Depends(get_db)):
    l = (await db.execute(select(Lesson).where(Lesson.id == lid))).scalar_one_or_none()
    if not l or l.teacher_id != t.id:
        raise HTTPException(404, "Урок не найден")
    if not d.brief.strip():
        raise HTTPException(400, "Опиши, какие задания нужны")
    grade = d.grade
    if grade is None and l.class_id:
        c = (await db.execute(select(Class).where(Class.id == l.class_id))).scalar_one_or_none()
        if c:
            grade = c.number
    try:
        drafts = await generate_tasks(d.brief, d.count, d.level, d.class_number, grade)
    except Exception as e:
        raise HTTPException(502, "AI не смог сгенерировать задания: " + str(e))
    mx = (await db.execute(select(func.max(Task.order_index)).where(Task.lesson_id == l.id))).scalar() or 0
    created = []
    for i, dr in enumerate(drafts, 1):
        tk = Task(lesson_id=l.id, order_index=mx + i, title=dr["title"], description=dr["description"],
                  starter_code=dr["starter_code"], ai_criteria=dr["ai_criteria"])
        db.add(tk)
        await db.flush()
        created.append({
            "id": tk.id, "order_index": tk.order_index, "title": tk.title,
            "description": tk.description, "starter_code": tk.starter_code, "ai_criteria": tk.ai_criteria,
        })
    return {"tasks": created}