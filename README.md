# Use Case 2 – AI-Powered Prep & Deploy Portal for Account-Ready Associates

A 3-day, 5-member team implementation plan and starter repository structured for **GitHub**, **Docker Compose**, and **Docker Hub CI/CD**.

## 1. Team Roles & Git Branch Mapping

| Member | Role | Branch | Core Ownership |
|---|---|---|---|
| **Member 1** | **DevOps & Team Lead** | `devops` *(manages `main`)* | Repo setup, PR reviews, Dockerfiles, Compose, GitHub Actions -> Docker Hub |
| **Member 2** | **Frontend** | `frontend` | React + Tailwind UI (Admin, Associate, Assessment, Trainer, Report pages) |
| **Member 3** | **Backend** | `backend` | FastAPI REST endpoints, skill-gap engine, MCQ grader, Readiness calculator |
| **Member 4** | **Database** | `database` | SQLite schema, DB initialization, `seed.json`, data persistence checks |
| **Member 5** | **Testing & QA** | `testing` | Test cases, API & UI verification, bug tracking, demo scenarios & Q8-Q14 slides |

## 2. Database Schema (SQLite - `data/portal.db`)

- `accounts`: `id` (PK), `account_name`, `required_skills` (JSON), `pass_mark` (INT, default 70)
- `associates`: `id` (PK), `name`, `email`, `current_skills` (JSON), `selected_account_id` (FK)
- `resources`: `id` (PK), `skill`, `title`, `type` (`note`/`link`), `content_or_url`
- `questions`: `id` (PK), `skill`, `question_text`, `options` (JSON), `correct_option`
- `assessments`: `id` (PK), `associate_id` (FK), `account_id` (FK), `score`, `topic_scores` (JSON), `weak_topics` (JSON), `taken_at`
- `mock_interviews`: `id` (PK), `associate_id` (FK), `account_id` (FK), `qa_log` (JSON), `trainer_score`, `feedback`, `created_at`

## 3. REST API Contract

- `POST /accounts` & `GET /accounts` – Create and list client accounts
- `POST /associates` & `GET /associates` – Register and list associates
- `GET /gap/{associate_id}/{account_id}` – Return `matched_skills`, `missing_skills`, and `recommended_resources`
- `GET /questions/{account_id}` – Fetch sample MCQs for the account's required skills
- `POST /assessment/submit` – Auto-grade answers, save score, flag topics `< 60%` as weak
- `POST /mock-interview` & `GET /mock-interview/{associate_id}/{account_id}` – Log and retrieve trainer Q&A, score, and feedback
- `GET /readiness/{associate_id}/{account_id}` – Compute weighted score and return `Ready` / `Needs Improvement`

## 4. Readiness Rules

- **Weak Topic**: Any required skill missing from the associate's profile OR assessment topic score `< 60%`.
- **Final Score**: `(0.6 * Assessment Score) + (0.4 * Mock Interview Score)`
- **Verdict**:
  - **Ready**: `Final Score >= pass_mark` (default 70%) AND no core topic score `< 50%`
  - **Needs Improvement**: Otherwise

## 5. 3-Day Execution Plan

### Day 1 – Foundation, Schema & Core Profiles
- **Member 1 (DevOps):** Create GitHub repo, add collaborators, commit folder structure, set up Docker Hub repos (`prep-portal-backend`, `prep-portal-frontend`) and GitHub Secrets (`DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`).
- **Member 2 (Frontend):** Scaffold React (Vite) + Tailwind CSS; build Admin Account Config and Associate Profile forms.
- **Member 3 (Backend):** Initialize FastAPI with CORS; implement `POST/GET /accounts`, `POST/GET /associates`, and `GET /gap/{associate_id}/{account_id}`.
- **Member 4 (Database):** Finalize `backend/database.py` and `data/seed.json` with 2 client accounts and learning resources.
- **Member 5 (Testing):** Maintain `tests/test_plan.md` and test Day 1 endpoints via `/docs`.

### Day 2 – Assessment, Mock Interview & Dockerization
- **Member 1 (DevOps):** Merge Day 1 PRs, verify `docker-compose.yml` and GitHub Actions workflow pushes `:latest` images to Docker Hub.
- **Member 2 (Frontend):** Connect forms to FastAPI; build MCQ Assessment UI, Quick Learning cards, and Trainer Mock Interview form.
- **Member 3 (Backend):** Implement `GET /questions/{account_id}`, `POST /assessment/submit`, and `POST/GET /mock-interview`.
- **Member 4 (Database):** Expand `data/seed.json` with 5-10 MCQs per skill and mock interview questions; verify FK integrity.
- **Member 5 (Testing):** Test MCQ grading (0%, partial, 100%), invalid inputs, and weak-topic detection; log bugs as GitHub Issues.

### Day 3 – Readiness Verdict, Final Polish & Demo Prep
- **Member 1 (DevOps):** Merge final PRs, confirm green GitHub Actions run, and test pulling fresh images from Docker Hub.
- **Member 2 (Frontend):** Build and connect the Readiness Report Dashboard with matched/weak skills, scores, status badge, and revision links.
- **Member 3 (Backend):** Implement `GET /readiness/{associate_id}/{account_id}`.
- **Member 4 (Database):** Verify SQLite volume persistence (`./data:/app/data`) across container restarts; prepare 2 demo associates (1 Ready, 1 Needs Improvement).
- **Member 5 (Testing):** Run full E2E acceptance test on the Dockerized app (`localhost:8080` + `localhost:8000/docs`) and finalize slides + answers to Q8-Q14.

## 6. Quick Start

Start the frontend, backend, and Redis from the repository root.

```powershell
docker compose up --build
```

Open the [portal](http://localhost:8080) or [FastAPI Swagger UI](http://localhost:8000/docs). The database seeds two example accounts automatically.

To run the backend directly with Python 3.11 or later:

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r backend/requirements.txt
.\.venv\Scripts\python -m uvicorn --app-dir backend main:app
```

Direct launches use environment variables from the shell. Set `REDIS_URL` to your Redis instance to enable interview chat. Docker Compose loads the root `.env` and connects the backend to its internal Redis service by default.

### AI mock interview

Select an associate and start the interview. The candidate answers five questions in the chat. Groq selects questions from a vetted bank using the account's skills and the last three answers. If Groq is unavailable, the portal displays a curated practice question. The trainer enters the score and feedback after the final answer.

Redis keeps the active conversation for seven days after its last update. Compose stores Redis data on a persistent volume. A saved trainer review copies the transcript into SQLite for readiness reporting. Groq receives recent answers and the allowed questions. Use synthetic data and keep client information and credentials out of answers. This local prototype needs server-side authentication and trainer authorization before shared use.

## 7. Backend tests

```powershell
.\.venv\Scripts\python -m pip install httpx==0.28.1
$env:PYTHONPATH = 'backend'
.\.venv\Scripts\python -m unittest discover -s tests -v
```

## Use Case 2 backend planning

- [Product requirements](docs/use-case-2-prd.md)
- [Backend system design and API contract](docs/use-case-2-system-design.md)
- [Three-day implementation plan](docs/use-case-2-implementation-plan.md)

For local Groq configuration, copy `.env.example` to `.env` if the file is absent, then set `GROQ_API_KEY` in the root `.env`. Docker Compose passes the key and `GROQ_MODEL` to the backend at runtime. The local `.env` is ignored by Git.
