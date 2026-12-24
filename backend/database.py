import json
import sqlite3
from contextlib import closing, contextmanager

from schemas import AccountInput, Question, Resource, skill_key

SCHEMA_VERSION = 1
SCHEMA = """
CREATE TABLE accounts (
    id INTEGER PRIMARY KEY,
    account_name TEXT NOT NULL,
    required_skills TEXT NOT NULL,
    pass_mark INTEGER NOT NULL CHECK (pass_mark BETWEEN 0 AND 100)
);
CREATE TABLE associates (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT,
    current_skills TEXT NOT NULL,
    selected_account_id INTEGER NOT NULL REFERENCES accounts(id),
    UNIQUE (id, selected_account_id)
);
CREATE TABLE resources (
    id INTEGER PRIMARY KEY,
    skill_key TEXT NOT NULL,
    title TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('note', 'link')),
    content_or_url TEXT NOT NULL
);
CREATE TABLE questions (
    id INTEGER PRIMARY KEY,
    skill_key TEXT NOT NULL,
    question_text TEXT NOT NULL,
    options TEXT NOT NULL CHECK (json_array_length(options) BETWEEN 2 AND 8),
    correct_option INTEGER NOT NULL CHECK (correct_option >= 0 AND correct_option < json_array_length(options))
);
CREATE TABLE assessments (
    id INTEGER PRIMARY KEY,
    associate_id INTEGER NOT NULL,
    account_id INTEGER NOT NULL,
    request_id TEXT NOT NULL UNIQUE,
    payload TEXT NOT NULL,
    correct_count INTEGER NOT NULL,
    question_count INTEGER NOT NULL CHECK (question_count > 0),
    topic_counts TEXT NOT NULL,
    result TEXT NOT NULL,
    taken_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    CHECK (correct_count BETWEEN 0 AND question_count),
    FOREIGN KEY (associate_id, account_id) REFERENCES associates(id, selected_account_id)
);
CREATE TABLE mock_interviews (
    id INTEGER PRIMARY KEY,
    associate_id INTEGER NOT NULL,
    account_id INTEGER NOT NULL,
    request_id TEXT NOT NULL UNIQUE,
    payload TEXT NOT NULL,
    trainer_score INTEGER NOT NULL CHECK (trainer_score BETWEEN 0 AND 100),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    FOREIGN KEY (associate_id, account_id) REFERENCES associates(id, selected_account_id)
);
CREATE INDEX resources_by_skill ON resources(skill_key, id);
CREATE INDEX questions_by_skill ON questions(skill_key, id);
CREATE INDEX latest_assessment ON assessments(associate_id, account_id, id DESC);
CREATE INDEX latest_interview ON mock_interviews(associate_id, account_id, id DESC);
"""


@contextmanager
def connection(path, *, write=False):
    with closing(sqlite3.connect(path, timeout=2, isolation_level=None)) as db:
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys = ON")
        with db:
            db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
            yield db


def initialize(path, seed_path):
    path.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(path, timeout=2, isolation_level=None)) as db:
        db.execute("PRAGMA journal_mode = WAL")
    with connection(path, write=True) as db:
        version = db.execute("PRAGMA user_version").fetchone()[0]
        if version == SCHEMA_VERSION:
            return
        if version or db.execute("SELECT 1 FROM sqlite_schema WHERE type = 'table' LIMIT 1").fetchone():
            raise RuntimeError(f"Unsupported portal schema version {version}")
        for statement in SCHEMA.strip().rstrip(";").split(";"):
            db.execute(statement)
        seed = json.loads(seed_path.read_text(encoding="utf-8"))
        for item in seed["accounts"]:
            create_account(db, AccountInput.model_validate(item))
        for item in seed["resources"]:
            resource = Resource.model_validate(item)
            db.execute(
                "INSERT INTO resources (skill_key, title, type, content_or_url) VALUES (?, ?, ?, ?)",
                (skill_key(item["skill"]), resource.title, resource.type, resource.content_or_url),
            )
        for skill, items in seed["questions"].items():
            if not 1 <= len(items) <= 5:
                raise ValueError(f"Expected one to five seed questions for {skill}")
            for text, options, correct in items:
                question = Question(id=1, skill=skill, question_text=text, options=options)
                db.execute(
                    "INSERT INTO questions (skill_key, question_text, options, correct_option) VALUES (?, ?, ?, ?)",
                    (skill_key(skill), question.question_text, json.dumps(question.options), correct),
                )
        db.execute(f"PRAGMA user_version = {SCHEMA_VERSION}")


def decoded(row, *fields):
    if row is None:
        return None
    data = dict(row)
    for field in fields:
        data[field] = json.loads(data[field])
    return data


def create_account(db, account):
    row = db.execute(
        "INSERT INTO accounts (account_name, required_skills, pass_mark) VALUES (?, ?, ?) RETURNING *",
        (account.account_name, json.dumps(account.required_skills), account.pass_mark),
    ).fetchone()
    return decoded(row, "required_skills")


def resources_by_skill(db, skills):
    resources = {skill: [] for skill in skills}
    if resources:
        labels = {skill_key(skill): skill for skill in skills}
        params = ", ".join("?" for _ in labels)
        rows = db.execute(
            f"SELECT skill_key, title, type, content_or_url FROM resources WHERE skill_key IN ({params}) ORDER BY id",
            tuple(labels),
        )
        for row in rows:
            resource = dict(row)
            label = labels[resource.pop("skill_key")]
            resources[label].append(resource)
    return resources


def questions_for(db, skills):
    groups = {skill_key(skill): [] for skill in skills}
    params = ", ".join("?" for _ in groups)
    rows = db.execute(
        f"SELECT * FROM questions WHERE skill_key IN ({params}) ORDER BY skill_key, id",
        tuple(groups),
    )
    for row in rows:
        if len(groups[row["skill_key"]]) < 5:
            groups[row["skill_key"]].append(decoded(row, "options"))
    return groups
