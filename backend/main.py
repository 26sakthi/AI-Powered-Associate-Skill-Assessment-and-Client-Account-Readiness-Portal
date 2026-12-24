import json
import logging
import os
import sqlite3
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated

from fastapi import FastAPI, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from groq import Groq
from pydantic import UUID4
from redis import Redis

import database
import scoring
from interview_chat import chat_store, load_chat, update_chat
from revision import revision_tips
from schemas import (
    Account, AccountInput, Assessment, AssessmentInput, Associate, AssociateInput,
    ChatAnswer, ChatReview, Gap, Id, Interview, InterviewChat, InterviewInput,
    Question, Readiness, RevisionTips, skill_key,
)

log = logging.getLogger(__name__)
DEFAULT_DATA = Path(__file__).resolve().parent.parent / "data"
Limit = Annotated[int, Query(ge=1, le=100)]
AfterId = Annotated[int, Query(ge=0, le=2**63 - 1)]


@asynccontextmanager
async def lifespan(app):
    data = Path(os.getenv("PORTAL_DATA_DIR", DEFAULT_DATA))
    app.state.db_path = Path(os.getenv("PORTAL_DB_PATH", data / "portal.db"))
    database.initialize(app.state.db_path, data / "seed.json")
    key = os.getenv("GROQ_API_KEY", "").strip()
    app.state.groq = Groq(api_key=key, timeout=3, max_retries=0) if key else None
    app.state.groq_model = os.getenv("GROQ_MODEL") or "openai/gpt-oss-20b"
    redis_url = os.getenv("REDIS_URL")
    app.state.redis = Redis.from_url(
        redis_url, socket_connect_timeout=2, socket_timeout=2, max_connections=32
    ) if redis_url else None
    try:
        yield
    finally:
        if app.state.groq:
            app.state.groq.close()
        if app.state.redis is not None:
            app.state.redis.close()


app = FastAPI(title="Prep & Deploy Portal", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:8080", "http://127.0.0.1:8080", "http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


@app.exception_handler(sqlite3.OperationalError)
async def sqlite_error(_request, error):
    primary_code = getattr(error, "sqlite_errorcode", 0) & 0xFF
    if primary_code in (sqlite3.SQLITE_BUSY, sqlite3.SQLITE_LOCKED):
        return JSONResponse({"detail": {"code": "database_busy"}}, 503, headers={"Retry-After": "1"})
    log.error("SQLite operation failed", exc_info=error)
    return JSONResponse({"detail": {"code": "database_error"}}, 500)


def account_for(db, account_id):
    row = db.execute("SELECT * FROM accounts WHERE id = ?", (account_id,)).fetchone()
    if row is None:
        raise HTTPException(404, {"code": "account_not_found"})
    return database.decoded(row, "required_skills")


def profile_for(db, associate_id, account_id):
    account = account_for(db, account_id)
    row = db.execute("SELECT * FROM associates WHERE id = ?", (associate_id,)).fetchone()
    if row is None:
        raise HTTPException(404, {"code": "associate_not_found"})
    if row["selected_account_id"] != account_id:
        raise HTTPException(409, {"code": "account_mismatch"})
    return account, json.loads(row["current_skills"])


def question_sample(db, skills):
    groups = database.questions_for(db, skills)
    uncovered = [skill for skill in skills if not groups[skill_key(skill)]]
    if uncovered:
        raise HTTPException(409, {"code": "question_coverage_missing", "uncovered_topics": uncovered})
    return [
        {**question, "skill": skill}
        for skill in skills
        for question in groups[skill_key(skill)]
    ]


def replay(db, table, request_id, payload, response):
    row = db.execute(f"SELECT * FROM {table} WHERE request_id = ?", (request_id,)).fetchone()
    if row is not None:
        if json.loads(row["payload"]) != payload:
            raise HTTPException(409, {"code": "request_id_conflict"})
        response.status_code = 200
    return row


def interview_result(row):
    return {"id": row["id"], "created_at": row["created_at"], **json.loads(row["payload"])}


def latest_evidence(db, table, associate_id, account_id):
    return db.execute(
        f"SELECT * FROM {table} WHERE associate_id = ? AND account_id = ? ORDER BY id DESC LIMIT 1",
        (associate_id, account_id),
    ).fetchone()


@app.get("/health")
def health(request: Request):
    with database.connection(request.app.state.db_path) as db:
        version = db.execute("PRAGMA user_version").fetchone()[0]
    return {"status": "ok", "schema_version": version}


@app.post("/accounts", response_model=Account, status_code=201)
def create_account(body: AccountInput, request: Request):
    with database.connection(request.app.state.db_path, write=True) as db:
        return database.create_account(db, body)


@app.get("/accounts", response_model=list[Account])
def list_accounts(request: Request, limit: Limit = 50, after_id: AfterId = 0):
    with database.connection(request.app.state.db_path) as db:
        rows = db.execute("SELECT * FROM accounts WHERE id > ? ORDER BY id LIMIT ?", (after_id, limit))
        return [database.decoded(row, "required_skills") for row in rows]


@app.post("/associates", response_model=Associate, status_code=201)
def create_associate(body: AssociateInput, request: Request):
    with database.connection(request.app.state.db_path, write=True) as db:
        account_for(db, body.selected_account_id)
        row = db.execute(
            "INSERT INTO associates (name, email, current_skills, selected_account_id) VALUES (?, ?, ?, ?) RETURNING id",
            (body.name, body.email, json.dumps(body.current_skills), body.selected_account_id),
        ).fetchone()
        return {"id": row["id"], **body.model_dump()}


@app.get("/associates", response_model=list[Associate])
def list_associates(request: Request, limit: Limit = 50, after_id: AfterId = 0):
    with database.connection(request.app.state.db_path) as db:
        rows = db.execute("SELECT * FROM associates WHERE id > ? ORDER BY id LIMIT ?", (after_id, limit))
        return [database.decoded(row, "current_skills") for row in rows]


@app.get("/gap/{associate_id}/{account_id}", response_model=Gap)
def gap(associate_id: Id, account_id: Id, request: Request):
    with database.connection(request.app.state.db_path) as db:
        account, current = profile_for(db, associate_id, account_id)
        matched, missing = scoring.skill_gap(account["required_skills"], current)
        return {
            "matched_skills": matched,
            "missing_skills": missing,
            "recommended_resources": database.resources_by_skill(db, missing),
        }


@app.get("/questions/{account_id}", response_model=list[Question])
def questions(account_id: Id, request: Request):
    with database.connection(request.app.state.db_path) as db:
        return question_sample(db, account_for(db, account_id)["required_skills"])


@app.post("/assessment/submit", response_model=Assessment, status_code=201)
def submit_assessment(body: AssessmentInput, request: Request, response: Response):
    with database.connection(request.app.state.db_path, write=True) as db:
        account, current = profile_for(db, body.associate_id, body.account_id)
        required = account["required_skills"]
        sample = question_sample(db, required)
        selected = {answer.question_id: answer.selected_option for answer in body.answers}
        options_by_id = {question["id"]: len(question["options"]) for question in sample}
        if any(option >= options_by_id.get(question_id, 0) for question_id, option in selected.items()):
            raise HTTPException(422, {"code": "invalid_assessment_answer"})
        payload = body.model_dump(mode="json", exclude={"answers"})
        payload["answers"] = [
            {"question_id": row["id"], "selected_option": selected[row["id"]]}
            for row in sample if row["id"] in selected
        ]
        request_id = str(body.request_id)
        previous = replay(db, "assessments", request_id, payload, response)
        if previous:
            return {"id": previous["id"], **json.loads(previous["result"])}
        correct, counts = scoring.grade(sample, selected)
        _, missing = scoring.skill_gap(required, current)
        weak = scoring.weak_topics(required, missing, counts)
        result = {
            "score": round(100 * correct / len(sample), 2),
            "topic_scores": scoring.topic_scores(counts),
            "weak_topics": weak,
            "recommended_resources": database.resources_by_skill(db, weak),
        }
        row = db.execute(
            """INSERT INTO assessments
               (associate_id, account_id, request_id, payload, correct_count, question_count, topic_counts, result)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id""",
            (body.associate_id, body.account_id, request_id, json.dumps(payload),
             correct, len(sample), json.dumps(counts), json.dumps(result)),
        ).fetchone()
        return {"id": row["id"], **result}


@app.post("/mock-interview", response_model=Interview, status_code=201)
def save_interview(body: InterviewInput, request: Request, response: Response):
    with database.connection(request.app.state.db_path, write=True) as db:
        profile_for(db, body.associate_id, body.account_id)
        request_id = str(body.request_id)
        payload = body.model_dump(mode="json")
        row = replay(db, "mock_interviews", request_id, payload, response)
        if row is None:
            row = db.execute(
                """INSERT INTO mock_interviews (associate_id, account_id, request_id, payload, trainer_score)
                   VALUES (?, ?, ?, ?, ?) RETURNING *""",
                (body.associate_id, body.account_id, request_id, json.dumps(payload), body.trainer_score),
            ).fetchone()
        return interview_result(row)


@app.get("/mock-interview/{associate_id}/{account_id}", response_model=Interview)
def get_interview(associate_id: Id, account_id: Id, request: Request):
    with database.connection(request.app.state.db_path) as db:
        profile_for(db, associate_id, account_id)
        row = latest_evidence(db, "mock_interviews", associate_id, account_id)
        if row is None:
            raise HTTPException(404, {"code": "interview_not_found"})
        return interview_result(row)


@app.get("/readiness/{associate_id}/{account_id}", response_model=Readiness)
def readiness(associate_id: Id, account_id: Id, request: Request):
    with database.connection(request.app.state.db_path) as db:
        account, current = profile_for(db, associate_id, account_id)
        assessment = latest_evidence(db, "assessments", associate_id, account_id)
        interview = latest_evidence(db, "mock_interviews", associate_id, account_id)
        report = scoring.readiness(
            account["required_skills"], current, account["pass_mark"],
            database.decoded(assessment, "topic_counts"), interview,
        )
        report["recommended_resources"] = database.resources_by_skill(db, report["weak_topics"])
        return report


@app.post("/readiness/{associate_id}/{account_id}/revision-tips", response_model=RevisionTips)
def get_revision_tips(associate_id: Id, account_id: Id, request: Request):
    report = readiness(associate_id, account_id, request)
    return revision_tips(request.app.state.groq, request.app.state.groq_model, report["recommended_resources"])


CHAT_PATH = "/mock-interview/{associate_id}/{account_id}/chat/{session_id}"


def chat_key(associate_id, account_id, session_id):
    return f"portal:interview:{associate_id}:{account_id}:{session_id}"


@app.post(CHAT_PATH, response_model=InterviewChat)
def start_interview_chat(associate_id: Id, account_id: Id, session_id: UUID4, request: Request):
    with chat_store(request.app.state.redis) as redis:
        report = readiness(associate_id, account_id, request)
        skills = [*report["weak_topics"], *report["matched_skills"]]
        return update_chat(
            redis, chat_key(associate_id, account_id, session_id),
            request.app.state.groq, request.app.state.groq_model, skills=skills,
        )


@app.get(CHAT_PATH, response_model=InterviewChat)
def get_interview_chat(associate_id: Id, account_id: Id, session_id: UUID4, request: Request):
    with chat_store(request.app.state.redis) as redis:
        return load_chat(redis.get(chat_key(associate_id, account_id, session_id)))


@app.post(CHAT_PATH + "/answer", response_model=InterviewChat)
def answer_interview_chat(associate_id: Id, account_id: Id, session_id: UUID4, body: ChatAnswer, request: Request):
    with chat_store(request.app.state.redis) as redis:
        return update_chat(
            redis, chat_key(associate_id, account_id, session_id),
            request.app.state.groq, request.app.state.groq_model, answer=body,
        )


@app.post(CHAT_PATH + "/review", response_model=Interview, status_code=201)
def review_interview_chat(
    associate_id: Id, account_id: Id, session_id: UUID4, body: ChatReview, request: Request, response: Response,
):
    with chat_store(request.app.state.redis) as redis:
        chat = load_chat(redis.get(chat_key(associate_id, account_id, session_id)))
    if not chat["complete"]:
        raise HTTPException(409, {"code": "interview_incomplete"})
    review = InterviewInput(
        request_id=session_id, associate_id=associate_id, account_id=account_id,
        qa_log=[{"question": turn["question"], "answer": turn["answer"]} for turn in chat["turns"]],
        **body.model_dump(),
    )
    return save_interview(review, request, response)
