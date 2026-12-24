# Backend system design for Use Case 2

Use FastAPI, the existing Pydantic dependency, and Python's `sqlite3`. SQLite holds the roster, curated content, and score evidence. The backend owns all scoring. Run one backend container with a mounted data directory for the prototype.

```mermaid
flowchart LR
    UI[React portal] --> API[FastAPI]
    API --> Rules[Skill gaps, grading, readiness]
    API --> DB[(SQLite on /app/data)]
    API -->|On-demand revision tips| Groq[Groq Chat Completions]
```

## API contract

Request and response models live in `schemas.py`. Keep the existing route names. IDs are positive integers except the client-generated `request_id`, which is a UUID reused for a retry. JSON option indexes are zero-based.

| Endpoint | Request and result |
| --- | --- |
| `POST /accounts`, `GET /accounts` | Create using `account_name`, `required_skills`, optional `pass_mark`. Return account IDs and settings. Lists use `limit` and an exclusive `after_id`, sorted by ascending ID. |
| `POST /associates`, `GET /associates` | Create using `name`, optional `email`, `current_skills`, and `selected_account_id`. Return profile IDs and fields. Lists use the same pagination. |
| `GET /gap/{associate_id}/{account_id}` | Return `matched_skills`, `missing_skills`, and `recommended_resources` grouped by topic, including empty groups. |
| `GET /questions/{account_id}` | Return stable `id`, `skill`, `question_text`, and `options` for each MCQ. Return uncovered required skills with a 409 when the sample cannot be issued. |
| `POST /assessment/submit` | Accept `request_id`, `associate_id`, `account_id`, and `answers` as a list of `{question_id, selected_option}`. Return assessment ID, score, topic scores, weak topics, and resources. Reject duplicate IDs, out-of-scope questions, and invalid indexes. Count omitted answers as incorrect using the same sample issued by the GET endpoint. |
| `POST /mock-interview` | Accept `request_id`, `associate_id`, `account_id`, `qa_log` as a list of `{question, answer}`, `trainer_score`, and `feedback`. Return the saved interview and its ID. |
| `GET /mock-interview/{associate_id}/{account_id}` | Return the latest saved interview or 404 if no interview exists. |
| `GET /readiness/{associate_id}/{account_id}` | Return `status`, `assessment_id`, `mock_interview_id`, `assessment_score`, `trainer_score`, `final_score`, `pass_mark`, `topic_scores`, `matched_skills`, `weak_topics`, `recommended_resources`, `missing_evidence`, `uncovered_topics`, and `core_topics_below_minimum`. Include `below_pass_mark` as null when the final score is unavailable. Report the documented verdict even in an incomplete workflow. |
| `POST /readiness/{associate_id}/{account_id}/revision-tips` | Derive weak topics from the same report. Return `source` (`groq` or `curated`), suggested next steps grouped by topic, and curated resources. Use curated fallback for absent key, provider errors, or invalid output. Return an empty tips list when there are no weak topics. |

Use 201 for newly created rows and 200 for a successful idempotent replay. Use 404 for unknown entities, 409 for an existing associate paired with a different selected account, insufficient question coverage, or reuse of a submission UUID with changed data. Use 422 for malformed or out-of-range inputs. Return a stable error code in `detail` for domain errors so the UI can handle conflicts.

## Data and consistency

- Keep the accounts, associates, resources, questions, assessments, and mock-interviews tables in the README. Store bounded lists and result snapshots as JSON. Use integer primary keys, foreign keys, and checks for score bounds and valid enum values. Store timestamps in UTC and use the row ID for deterministic latest-result ordering.
- Canonicalize skill keys with whitespace collapsing and `casefold()` in one place. Preserve the configured label for display. Reject normalized duplicates in an account and deduplicate profile skills on write. Use canonical indexed keys for question and resource lookups.
- Seed the two demo accounts and curated data transactionally. Seed every required skill with verified MCQs and revision material. Track the schema version, initialize fresh databases once, and fail startup on an unsupported version instead of overwriting a volume. The starter has seed JSON and no checked-in database schema implementation.
- Publish an immutable sample for each account in the prototype. Use an explicit stable ordering by question ID within each topic and a maximum of five seeded questions per topic. Keep the bank and account requirements immutable while issued assessments may be submitted. For an admin-configured stack with a missing question bank, expose the uncovered skills and let the team add vetted seed content before enabling assessments for that stack. If question editing is added later, persist a versioned question snapshot per attempt before exposing edits.
- Persist overall correct and total counts and per-topic counts alongside the assessment results. Save the validated answers in issued-question order and make the submission UUID unique per table. Insert the evidence and UUID in a single transaction. A retry with the same validated payload returns the original record. Changed data gets 409. Apply the same rule to mock interviews, preserving Q&A order. A new UUID represents an intentional new attempt.
- Enable foreign keys and a short busy timeout on every connection. Enable WAL at initialization. Scope connections to requests and close them explicitly. Fetch both evidence rows and related report inputs in one read transaction. Keep transactions short, map exhausted SQLite write contention to 503, and make zero network calls while a transaction is open.
- Index `questions(skill_key, id)`, `resources(skill_key)`, and `(associate_id, account_id, id DESC)` on both evidence tables. Use parameterized SQL and one indexed batch lookup per collection. Sort by account skill order for display and by question ID within a skill.

## Scoring and efficiency

Compute matched and missing skills by walking the ordered required skills once against the associate's skill set. Build an answer dictionary once and make one pass over the issued MCQs for per-topic counts. The overall assessment percentage is correct answers divided by all issued questions, including omissions. Topic percentages use their own denominators.

Use integer comparisons for topic thresholds, such as `100 * correct < 60 * total`. With `c` correct answers out of `n > 0` and integer trainer score `t`, the final score is `60 * c / n + 0.4 * t`. Compare it to the pass mark using `6000 * c + 40 * t * n >= 100 * pass_mark * n`. Round percentages to two decimal places for display after deciding the verdict. An untested core topic blocks readiness even if a legacy or incomplete assessment has a high overall score.

For `A` profile skills, `S` required skills, `Q` issued questions and `R` returned resources, average Python work and peak working memory are each bounded by `O(A + S + Q + R)`, including response materialization. Latest-evidence queries use a composite index and `LIMIT 1`. Bound account skills at 20, profile skills at 100, MCQs at 100 per assessment, and list page size at 100. Validate bounded text and Q&A entries in Pydantic. Use `set`, `dict`, `len`, and `defaultdict` to keep the rules readable.

## Groq, privacy, and failure handling

Read `GROQ_API_KEY` and `GROQ_MODEL` from the backend environment. Default to Groq's `openai/gpt-oss-20b`. Call Groq only from the revision-tips endpoint using a shared client, a three-second SDK timeout, automatic retries disabled, and a 500-token output cap. Use strict structured outputs with a simple JSON schema, then validate topic membership and response bounds in Pydantic. Request up to three tips for the first three eligible weak topics in account order. The frontend renders suggestions as text. [Groq supported models](https://console.groq.com/docs/models)

Send only curated public technology labels and fixed instructions. Skip labels absent from the curated catalog. Keep names, emails, client account names, assessment answers, and interview transcripts inside the application. Keep the key server-side and redact it from logs. Capture response status and elapsed time without logging prompts or provider payloads. Return curated tips on fallback. A Groq error does not change a saved score or verdict. [Groq quickstart](https://console.groq.com/docs/quickstart), [Groq structured outputs](https://console.groq.com/docs/structured-outputs)

Restrict browser origins to the configured frontend. The prototype's role screens assume synthetic local data. Before sharing real data, enforce server-side identity, role checks, account membership and ownership on reads and writes. CORS is a browser policy.
