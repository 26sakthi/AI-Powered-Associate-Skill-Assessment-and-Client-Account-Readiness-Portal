# AI-Powered Associate Skill Assessment & Client Account Readiness Portal

An end-to-end **Prep & Deploy Portal** (Use Case 2) that helps service organizations evaluate and prepare associates for specific client accounts. Each account defines its required technology stack and pass mark. Associates register their skills, review skill gaps and study materials, take an auto-graded MCQ assessment, complete a trainer mock interview, and receive a weighted readiness verdict with optional AI-generated revision tips.

---

## Table of Contents

- [About the Project](#about-the-project)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Database Schema](#database-schema)
- [REST API Reference](#rest-api-reference)
- [Folder Structure](#folder-structure)
- [How to Download and Run](#how-to-download-and-run)
- [Running Tests](#running-tests)
- [CI/CD & Docker Hub](#cicd--docker-hub)
- [Team Roles & Branches](#team-roles--branches)
- [Documentation](#documentation)

---

## About the Project

### Key Features

- **Client Account Configuration:** Define client accounts with custom required skills (1–20 distinct skills) and pass marks (default `70%`).
- **Associate Profiles & Skill Gap Analysis:** Register associates under a target account with case-insensitive, whitespace-normalized skill matching. Displays matched skills, missing skills, and grouped curated study notes/links.
- **MCQ Assessment Engine:** Issues 5 vetted MCQs per required skill (45 total seeded across 9 skills), auto-grades server-side without exposing answer keys, supports idempotent UUID retries, and flags topics scoring `< 60%` as weak.
- **Trainer Mock Interview Logging:** Record Q&A transcripts, trainer scores (`0–100`), and qualitative feedback with deterministic latest-record retrieval.
- **Weighted Readiness Report:** Combines assessment (`60%`) and mock interview (`40%`) using exact integer threshold comparisons.
- **Optional AI Revision Tips (Groq):** Generates short practice exercises for up to 3 weak topics on demand. Only public technology labels are sent to Groq; curated fallback tips are returned automatically whenever `GROQ_API_KEY` is blank or the provider is unavailable.
- **Three-Container Docker Stack:** Orchestrates `database`, `backend`, and `frontend` services with shared persistence and health checks.

### Readiness Rules

- **Weak Topic:** Any required skill missing from the associate's profile **OR** an assessment topic score strictly below `60%`.
- **Final Score:** `(0.6 × Assessment Score) + (0.4 × Mock Interview Score)`
- **Ready Verdict** requires all of the following:
  1. Both an assessment and a mock interview recorded.
  2. Every required skill covered in the submitted assessment.
  3. No core (required) topic scoring strictly below `50%`.
  4. Exact final score `>= pass_mark` (default `70%`).
- **Needs Improvement:** Returned whenever any gate above is not met.

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, Vite 6, Tailwind CSS 3, Lucide Icons, Nginx (Alpine) |
| **Backend** | Python 3.11, FastAPI 0.115, Uvicorn 0.30, Pydantic 2.9 |
| **Database** | SQLite 3 (WAL mode, foreign keys, versioned schema, indexed lookups) |
| **AI Integration** | Groq Python SDK (`groq==0.31.0`), default model `openai/gpt-oss-20b` (optional) |
| **Containers & CI/CD** | Docker, Docker Compose, GitHub Actions, Docker Hub |
| **Testing** | Python `unittest`, FastAPI `TestClient` / `httpx` |

---

## Architecture

The application runs as **three Docker containers** connected on the `portal-net` bridge network with a shared host bind mount (`./data:/app/data`) for persistent SQLite storage:

```mermaid
flowchart LR
    User["Browser"] -->|"http://localhost:8080"| FE["Frontend Container\n(React + Nginx :80)"]
    FE -->|"REST API\nhttp://localhost:8000"| BE["Backend Container\n(FastAPI + Uvicorn :8000)"]
    DBInit["Database Container\n(Python SQLite Init/Seed)"] -->|"Initializes & verifies\nportal.db (exits 0)"| Vol[("./data/portal.db\nShared Volume")]
    BE <-->|"Read/Write\n(WAL mode)"| Vol
    BE -.->|"On-demand weak topic\nlabels only"| Groq["Groq Chat Completions API"]
```

### Startup Order & Health Checks

1. **`database` (`prep-portal-database`)** runs `database/init_db.py`, initializes `/app/data/portal.db` from `data/seed.json` (idempotent; skips reseeding if schema version matches), executes `PRAGMA integrity_check`, logs row counts, and exits `0`.
2. **`backend` (`prep-portal-backend`)** waits for `database` (`service_completed_successfully`), starts FastAPI/Uvicorn on port `8000`, and exposes `GET /health` for Docker's healthcheck.
3. **`frontend` (`prep-portal-frontend`)** waits for `backend` (`service_healthy`) and serves the production Vite build via Nginx on port `8080`.

---

## Database Schema

Stored in `data/portal.db` (schema version `1`, defined in `backend/database.py`):

| Table | Purpose & Key Columns |
|---|---|
| `accounts` | `id`, `account_name`, `required_skills` (JSON), `pass_mark` (`0–100`) |
| `associates` | `id`, `name`, `email`, `current_skills` (JSON), `selected_account_id` (FK → `accounts`) |
| `resources` | `id`, `skill_key` (indexed), `title`, `type` (`note`/`link`), `content_or_url` |
| `questions` | `id`, `skill_key` (indexed), `question_text`, `options` (JSON, 2–8 items), `correct_option` |
| `assessments` | `id`, `associate_id`, `account_id`, `request_id` (unique UUID), `payload`, `correct_count`, `question_count`, `topic_counts`, `result`, `taken_at` |
| `mock_interviews` | `id`, `associate_id`, `account_id`, `request_id` (unique UUID), `payload`, `trainer_score` (`0–100`), `created_at` |

Two demo accounts are seeded automatically from `data/seed.json`:
- **Java Backend Account** — `Java`, `Spring Boot`, `REST API`, `SQL`, `Microservices` (pass mark `70%`)
- **Full-Stack React Account** — `JavaScript`, `React`, `Node.js`, `SQL`, `Docker` (pass mark `70%`)

---

## REST API Reference

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | Health check returning DB status and `schema_version` |
| `POST` | `/accounts` | Create a client account |
| `GET` | `/accounts` | List accounts (`limit`, `after_id` pagination) |
| `POST` | `/associates` | Register an associate profile |
| `GET` | `/associates` | List associates (`limit`, `after_id` pagination) |
| `GET` | `/gap/{associate_id}/{account_id}` | Matched/missing skills and recommended resources |
| `GET` | `/questions/{account_id}` | Fetch issued MCQs (omits `correct_option`) |
| `POST` | `/assessment/submit` | Auto-grade answers and store attempt (UUID idempotent) |
| `POST` | `/mock-interview` | Log trainer Q&A, score, and feedback (UUID idempotent) |
| `GET` | `/mock-interview/{associate_id}/{account_id}` | Retrieve latest mock interview |
| `GET` | `/readiness/{associate_id}/{account_id}` | Compute weighted readiness report & gates |
| `POST` | `/readiness/{associate_id}/{account_id}/revision-tips` | Generate Groq or curated revision tips |

Interactive Swagger documentation is available at `http://localhost:8000/docs`.

---

## Folder Structure

```text
.
├── .github/
│   └── workflows/
│       └── docker-publish.yml          # CI/CD: builds & pushes 3 images to Docker Hub
├── backend/
│   ├── Dockerfile                      # Python 3.11-slim FastAPI image
│   ├── database.py                     # SQLite schema, WAL setup, seed loader & queries
│   ├── main.py                         # FastAPI app, CORS, healthcheck & REST endpoints
│   ├── requirements.txt                # Pinned Python dependencies
│   ├── revision.py                     # Optional Groq integration with curated fallback
│   ├── schemas.py                      # Pydantic request/response models & validation
│   └── scoring.py                      # Skill-gap, MCQ grading & exact readiness rules
├── data/
│   └── seed.json                       # Seeded accounts, learning resources & 45 MCQs
├── database/
│   ├── Dockerfile                      # SQLite init/verification container image
│   └── init_db.py                      # Seeds portal.db, runs integrity_check & logs counts
├── docs/
│   ├── use-case-2-implementation-plan.md
│   ├── use-case-2-prd.md
│   └── use-case-2-system-design.md
├── frontend/
│   ├── Dockerfile                      # Multi-stage Node 20 build → Nginx Alpine serve
│   ├── .env.example                    # Optional VITE_API_URL override
│   ├── index.html
│   ├── package.json
│   ├── package-lock.json
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   ├── vite.config.js
│   └── src/
│       ├── App.jsx                     # Layout shell, hash router & account/associate state
│       ├── index.css
│       ├── main.jsx
│       ├── components/
│       │   └── ui.jsx                  # Shared UI components
│       ├── lib/
│       │   ├── api.js                  # Fetch wrapper & API client
│       │   └── utils.js                # Formatting, UUID & error helpers
│       └── pages/
│           ├── AccountsPage.jsx        # Client account management
│           ├── AssessmentPage.jsx      # MCQ assessment & grading results
│           ├── AssociatesPage.jsx      # Associate profiles & skill-gap view
│           ├── InterviewPage.jsx       # Trainer mock interview logging
│           ├── OverviewPage.jsx        # Readiness tracker dashboard
│           └── ReadinessPage.jsx       # Final verdict, gates & revision tips
├── tests/
│   ├── test_backend.py                 # Automated unit & integration test suite
│   └── test_plan.md                    # QA acceptance checklist
├── .dockerignore
├── .env.example                        # Root environment template (GROQ_API_KEY, GROQ_MODEL)
├── .gitignore
├── docker-compose.yml                  # 3-container orchestration (database, backend, frontend)
└── README.md
```

---

## How to Download and Run

### Prerequisites

- [Git](https://git-scm.com/)
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (with Docker Compose v2)
- *(Optional, for local non-Docker dev)* Python 3.11+ and Node.js 20+

### 1. Clone the Repository

```powershell
git clone https://github.com/26sakthi/AI-Powered-Associate-Skill-Assessment-and-Client-Account-Readiness-Portal.git
cd AI-Powered-Associate-Skill-Assessment-and-Client-Account-Readiness-Portal
```

### 2. Configure Environment Variables (Optional)

Copy `.env.example` to `.env` if you want live AI revision tips via Groq:

```powershell
Copy-Item .env.example .env
```

Edit `.env` and add your Groq API key (leave blank to use built-in curated revision tips):

```env
GROQ_API_KEY=your_groq_api_key_here
GROQ_MODEL=openai/gpt-oss-20b
```

> Never commit `.env` to Git. It is already listed in `.gitignore`.

### 3A. Run with Docker Compose (Recommended)

Build and start all three containers (`database`, `backend`, `frontend`):

```powershell
docker compose up -d --build --wait
```

Open the application:
- **Frontend Portal:** http://localhost:8080
- **Backend Swagger UI:** http://localhost:8000/docs
- **Health Check:** http://localhost:8000/health

Useful commands:

```powershell
# View container status
docker compose ps -a

# Inspect database initialization logs
docker compose logs database

# Restart containers after editing .env
docker compose up -d --force-recreate --wait

# Stop all containers (data persists in ./data/portal.db)
docker compose down
```

### 3B. Pull and Run Prebuilt Images from Docker Hub

Images are published automatically on pushes to `main`:
- `sakthivelprani/prep-portal-database:latest`
- `sakthivelprani/prep-portal-backend:latest`
- `sakthivelprani/prep-portal-frontend:latest`

```powershell
docker network create portal-net

docker pull sakthivelprani/prep-portal-database:latest
docker pull sakthivelprani/prep-portal-backend:latest
docker pull sakthivelprani/prep-portal-frontend:latest

# Initialize and verify SQLite database
docker run --rm --name prep-portal-database `
  --network portal-net `
  -v "${PWD}\data:/app/data" `
  sakthivelprani/prep-portal-database:latest

# Start backend API
docker run -d --name prep-portal-backend `
  --network portal-net `
  -p 127.0.0.1:8000:8000 `
  -v "${PWD}\data:/app/data" `
  --env-file .env `
  sakthivelprani/prep-portal-backend:latest

# Start frontend UI
docker run -d --name prep-portal-frontend `
  --network portal-net `
  -p 8080:80 `
  sakthivelprani/prep-portal-frontend:latest
```

### 3C. Run Locally Without Docker

**Backend (Python 3.11+):**

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r backend/requirements.txt
.\.venv\Scripts\python -m uvicorn --app-dir backend main:app --reload
```

**Frontend (Node.js 20+):**

```powershell
cd frontend
npm install
npm run dev
```

The Vite dev server runs on `http://localhost:5173` and connects to `http://localhost:8000` (override with `VITE_API_URL` in `frontend/.env`).

---

## Running Tests

**Inside Docker (recommended — matches production Python 3.11 environment):**

```powershell
docker compose run --rm --no-deps `
  -v "${PWD}\tests:/tests:ro" `
  -v "${PWD}\data:/data:ro" `
  -e PORTAL_DATA_DIR=/data `
  backend `
  python -m unittest discover -s /tests -p test_backend.py -v
```

**Locally (with `.venv`):**

```powershell
.\.venv\Scripts\python -m pip install httpx==0.28.1
$env:PYTHONPATH = 'backend'
.\.venv\Scripts\python -m unittest discover -s tests -v
```

---

## CI/CD & Docker Hub

Every push to `main` runs [`.github/workflows/docker-publish.yml`](.github/workflows/docker-publish.yml), which builds and pushes all three `:latest` images to Docker Hub using these GitHub Actions repository secrets:

- `DOCKERHUB_USERNAME`
- `DOCKERHUB_TOKEN`

---

## Team Roles & Branches

| Member | Role | Branch | Core Ownership |
|---|---|---|---|
| **Member 1** | **DevOps & Team Lead** | `devops` *(manages `main`)* | Repo setup, Dockerfiles, Compose, GitHub Actions → Docker Hub |
| **Member 2** | **Frontend** | `frontend` | React + Vite + Tailwind UI |
| **Member 3** | **Backend** | `backend` | FastAPI endpoints, skill-gap engine, MCQ grader, readiness calculator, Groq tips |
| **Member 4** | **Database** | `database` | SQLite schema, DB init container, `seed.json`, persistence checks |
| **Member 5** | **Testing & QA** | `testing` | Automated/manual tests, acceptance scenarios & demo prep |

---

## Documentation

- [Product Requirements (PRD)](docs/use-case-2-prd.md)
- [Backend System Design & API Contract](docs/use-case-2-system-design.md)
- [Three-Day Implementation Plan](docs/use-case-2-implementation-plan.md)
- [QA Test Plan](tests/test_plan.md)
