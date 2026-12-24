# Backend implementation plan for Use Case 2

The starter repository contains FastAPI dependencies, Docker configuration, seed accounts and resources, and a QA checklist. The backend entry point, persistence layer, and seeded question bank still need implementation. Use the [PRD](use-case-2-prd.md) for acceptance criteria and the [system design](use-case-2-system-design.md) for the frontend contract.

## Day 1 — Accounts, profiles, and skill gaps

1. Agree on request and response shapes with the frontend and schema ownership with the database developer. Use the README's `backend` branch convention for backend changes.
2. Pair with the database developer on `backend/database.py` for SQLite connection setup, versioned schema, and transactional seed loading. Resolve the data directory relative to the backend module for local runs and use the mounted `/app/data` in Compose.
3. Add `backend/main.py` for FastAPI setup, environment configuration, CORS, and routes. Put Pydantic request and response models in `backend/schemas.py`. Implement accounts, associates, and gap endpoints. Reuse one skill-normalization rule and one resource lookup. Keep SQL near its owning route unless multiple routes need the same query.
4. Hand off a running `/docs` with the account, associate, and gap routes. Verify that blank profile skills are valid, differently cased skill labels match, and a missing or mismatched target account is handled.

## Day 2 — Assessment and mock interview

1. Coordinate seed updates with the database developer. Add five reviewed MCQs per required topic for the demo accounts, plus curated material for currently uncovered topics. Check seed option indexes and question coverage at test time.
2. Add question retrieval and assessment submission. Reuse the same ordered query on issue and grade paths. Use a dictionary of submitted options and a single grading pass. Put scoring and skill comparison rules in `backend/scoring.py` so tests and readiness use the same implementation.
3. Add trainer interview write and latest-result read. Apply the same submission UUID semantics to both write routes. Bound input sizes and ensure each response uses its public schema.
4. Hand off issued question IDs and zero-based options to the frontend. QA verifies all correct, all wrong, partial or empty answers, invalid indexes, cross-account submissions, repeated UUIDs, and persistent trainer records.

## Day 3 — Readiness, optional Groq, and demo

1. Build the report from latest records and the shared scoring and resource functions. Return both evidence IDs, the reason for incomplete evidence or failed gates, and the curated resources.
2. Implement the Groq call in `backend/revision.py`. Use the official SDK with one pinned dependency and a reusable client. Configure the key in the existing root `.env`. Mock the Groq call in tests. Validate that only approved catalog topics leave the application and every Groq failure uses curated guidance.
3. Run API tests against a temporary SQLite database and the full acceptance flow against the Dockerized app. Coordinate with DevOps on the main-branch image build and with QA on the two demo outcomes.

## Release checks

| Scenario | Expected result |
| --- | --- |
| Assessment 72, interview 67, all core topics at least 50 | Final score 70 and Ready at the default pass mark. |
| 20 correct out of 25, interview 100, one topic 1/5 | Final score 88 and Needs Improvement due to the core topic. |
| Topic at 50 or 60 | 50 passes the core gate and remains weak. 60 meets the weak-topic score threshold when the skill is present in the profile. |
| Unit test with 86/97 overall, interview 42, all topics at least 50, pass mark 70 | The final score is about 69.995876. The report displays 70.00 and the exact comparison returns Needs Improvement. |
| Interview missing, or a required skill missing from the stored topic scores | Report identifies missing evidence or uncovered topics and returns Needs Improvement. |
| Same submission UUID sent concurrently, then sent with changed data | One evidence row, equivalent replay returns its ID, changed replay gets 409. |
| Question response and OpenAPI schema | Public responses omit correct options. Grading uses server-side answer keys. |
| Groq absent, slow, invalid, or rate-limited | Curated guidance remains available and saved results are identical. |
| Compose restart | Accounts, profiles, assessment and interview records persist. |

Run focused rule and integration tests with Python's `unittest` and an HTTP test client compatible with the pinned FastAPI stack. Use a temporary database for each integration test group. Check indexed queries with `EXPLAIN QUERY PLAN` on representative data and use measured timings before promising latency targets. Treat the backend as demo-ready when the end-to-end checks pass with the Groq key both present and absent.
