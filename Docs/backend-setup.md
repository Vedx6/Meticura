# Backend Setup Guide

## Overview

The Meticura backend is a **Python FastAPI** application that provides 20+ REST API endpoints for project management, AI chat, GitLab integration, ML-based risk scoring, and real-time WebSocket communication. It uses **Supabase (PostgreSQL)** as the database and integrates with **Google Gemini** for AI features.

---

## Tech Stack

| Technology | Purpose |
|-----------|---------|
| FastAPI | Web framework (async, auto-docs) |
| Uvicorn | ASGI server |
| Gunicorn | Process manager (production) |
| Supabase | PostgreSQL database (hosted) |
| Google Gemini | LLM for AI chat & insights |
| PyJWT + Passlib | JWT authentication with bcrypt |
| httpx | Async HTTP client (GitLab API) |
| Pydantic | Request/response validation |
| WebSockets | Real-time communication |
| psycopg2 | PostgreSQL driver |

---

## Prerequisites

- **Python 3.10+** (3.11 recommended)
- A **Supabase** account with a project created
- A **Google Gemini API key**
- (Optional) A **GitLab personal access token** with `read_api` scope

---

## Project Structure

```
Backend/
├── main.py                  # FastAPI app, CORS, router registration
├── Dockerfile               # Multi-stage Docker build
├── requirements.txt         # Python dependencies
├── init_db.py               # Database initialization helper
├── __init__.py
├── core/
│   ├── config.py            # Centralized settings (env vars)
│   └── websocket_manager.py # WebSocket broadcast manager
├── routers/                 # API route handlers
│   ├── auth.py              # JWT auth (signup, login, /me)
│   ├── chat.py              # AI chat with history
│   ├── pr_analysis.py       # PR risk & priority scoring
│   ├── gitlab_sync.py       # GitLab data sync
│   ├── analytics.py         # Code metrics & velocity
│   ├── workload.py          # Team workload CRUD
│   ├── risk.py              # Risk dashboard
│   ├── projects.py          # Project management
│   ├── tickets.py           # Issue tracking
│   ├── knowledge.py         # Developer expertise map
│   ├── planner.py           # Sprint planning
│   ├── reports.py           # AI-generated reports
│   ├── cicd.py              # CI/CD forecasting
│   ├── team_chat.py         # Team messaging
│   ├── threats.py           # Threat modeling
│   ├── events.py            # Event tracking
│   ├── org.py               # Organization management
│   ├── webhooks.py          # GitLab webhook receiver
│   ├── ml_pipeline.py       # ML scrape/train/predict
│   ├── github_connect.py    # GitHub integration
│   ├── notifications.py     # Notification system
│   ├── documents.py         # Knowledge documents
│   └── activity.py          # Activity timeline
├── services/                # Business logic & integrations
│   ├── database.py          # Supabase client wrapper
│   ├── db_manager.py        # Table/column management
│   ├── llm_client.py        # Gemini LLM integration
│   ├── gitlab_integration.py # GitLab API calls
│   ├── gitlab_service.py    # GitLab data queries
│   ├── pr_analysis_service.py # PR scoring logic
│   ├── risk_engine.py       # Risk scoring (rules + ML)
│   ├── priority_service.py  # Priority calculations
│   ├── chat_service.py      # Chat persistence
│   ├── workload_service.py  # Workload operations
│   ├── org_service.py       # Org management
│   ├── project_service.py   # Project operations
│   ├── insights_service.py  # AI insights generation
│   └── ...                  # Additional service modules
├── models/                  # Pydantic schemas
│   ├── schemas.py           # Core schemas
│   ├── auth_schemas.py      # Auth request/response
│   ├── pr_analysis_schemas.py # PR analysis models
│   ├── risk_schemas.py      # Risk models
│   ├── workload_schemas.py  # Workload models
│   └── ...
├── ml/                      # ML models & training
│   ├── train.py             # Basic risk model trainer
│   ├── seed_data.py         # Synthetic data generator
│   ├── pr_priority_trainer.py    # Priority model trainer
│   ├── pr_priority_predictor.py  # Priority inference
│   └── models/              # Saved model artifacts (.pkl)
├── data_collection/         # Data pipeline
│   ├── gitlab_scraper.py    # GitLab MR scraper
│   ├── dataset_pipeline.py  # Data → DataFrame → labels
│   └── ensemble_trainer.py  # 5-classifier ensemble
├── sql/                     # SQL scripts
└── tests/                   # Test suite
```

---

## Local Setup

### 1. Create Virtual Environment

```bash
# From project root (meticura/)
python -m venv .venv
source .venv/bin/activate    # Linux/Mac
# .venv\Scripts\activate     # Windows
```

### 2. Install Dependencies

```bash
pip install -r Backend/requirements.txt
```

### 3. Configure Environment Variables

Create a `.env` file in `Backend/` directory:

```env
# Required — Database
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=your-supabase-anon-key

# Required — AI
GEMINI_API_KEY=your-gemini-api-key

# Required — Authentication
JWT_SECRET=a-strong-random-secret-string
JWT_ALGORITHM=HS256
JWT_EXPIRE_MINUTES=10080

# Optional — GitLab Integration
GITLAB_TOKEN=your-gitlab-personal-access-token
GITLAB_ORG=your-gitlab-group-or-org
GITLAB_URL=https://gitlab.com
GITLAB_WEBHOOK_SECRET=your-webhook-secret

# Optional — LLM Model
LLM_MODEL=gemini-3-flash-preview

# Optional — CORS
CORS_ORIGINS=http://localhost:5173

# Optional — Environment
ENVIRONMENT=development
```

> **Where to find these:**
> - **Supabase URL & Key**: Supabase Dashboard → Settings → API
> - **Gemini API Key**: [Google AI Studio](https://aistudio.google.com/apikey)
> - **GitLab Token**: GitLab → Settings → Access Tokens → create with `read_api` scope

### 4. Set Up Database

Run the schema SQL in your Supabase SQL Editor:

1. Go to your Supabase Dashboard → SQL Editor
2. Copy the contents of `infra/schema.sql`
3. Execute the SQL to create all required tables

Alternatively, if you have `DATABASE_URL` set:

```bash
python migrate.py
```

### 5. Run the Backend

```bash
# From project root
uvicorn Backend.main:app --reload --port 8000
```

The API will be available at **http://localhost:8000**.

- **Swagger Docs**: http://localhost:8000/docs (only in development mode)
- **Health Check**: http://localhost:8000/health

---

## API Endpoints

All routes are prefixed with `/api/v1`.

| Module | Prefix | Key Endpoints |
|--------|--------|---------------|
| **Auth** | `/auth` | `POST /signup`, `POST /login`, `GET /me` |
| **Chat** | `/chat` | `POST /chat`, `GET /chat/history` |
| **GitLab Sync** | `/gitlab` | `POST /gitlab/sync`, `GET /gitlab/projects`, `GET /gitlab/commits` |
| **PR Analysis** | `/pr-analysis` | `POST /pr-analysis/score`, `GET /pr-analysis/queue`, `POST /pr-analysis/retrain` |
| **Analytics** | `/analytics` | `GET /analytics/commits`, `GET /analytics/velocity`, `GET /analytics/churn` |
| **Workload** | `/workload` | `GET /workload`, `POST /workload`, `GET /workload/summary` |
| **Risk** | `/risk` | `GET /risk/dashboard`, `GET /risk/pr-scores` |
| **Projects** | `/projects` | CRUD for projects and tasks |
| **Tickets** | `/tickets` | CRUD for issues/tickets |
| **Knowledge** | `/knowledge` | `GET /knowledge/map`, developer expertise data |
| **Planner** | `/planner` | Sprint planning and insights |
| **Reports** | `/reports` | `GET /reports/summary` (AI-generated) |
| **CI/CD** | `/cicd` | Pipeline predictions |
| **Team Chat** | `/team-chat` | `POST /team-chat`, `GET /team-chat/messages` |
| **Threats** | `/threats` | Threat modeling endpoints |
| **Webhooks** | `/webhooks` | `POST /webhooks/gitlab` (push/MR events) |
| **ML Pipeline** | `/ml` | `POST /ml/scrape-and-train`, `POST /ml/predict`, `GET /ml/status` |

---

## Database Tables

Key tables (defined in `infra/schema.sql`):

| Table | Purpose |
|-------|---------|
| `users` | User accounts (UUID, email, hashed_password, org_id) |
| `organizations` | Multi-tenant org isolation |
| `chat_history` | Persistent AI chat sessions |
| `gitlab_events` | GitLab webhook/API events (JSONB payload) |
| `risk_log` | Risk assessment history |
| `pr_risk_scores` | Per-PR risk predictions |
| `pr_priority_scores` | Per-PR priority scores |
| `team_workload` | Developer workload metrics |
| `projects` | Project metadata |
| `tasks` | Work items with assignees and status |
| `knowledge_map` | Developer expertise by file path |
| `sprint_insights` | Sprint analytics snapshots |
| `tickets` | Issue tracker entries |
| `team_chat_messages` | Team messaging (org-scoped) |
| `cicd_predictions` | CI/CD failure forecasting |
| `ai_suggestions` | Auto-generated recommendations |

---

## Docker Build

```bash
# From project root
docker build -f Backend/Dockerfile -t meticura-backend .
docker run -p 8000:8000 --env-file .env meticura-backend
```

The Dockerfile uses a multi-stage build:
1. **Build stage** — Python 3.11 slim, installs gcc/g++/libpq-dev for native extensions
2. **Runtime stage** — Python 3.11 slim, runs as non-root user, Gunicorn with 4 Uvicorn workers

---

## Production Deployment

### Railway

```bash
# Deploys automatically via railway.toml
# Start command: uvicorn Backend.main:app --host 0.0.0.0 --port $PORT --workers 2
```

### Render

```bash
# Deploys via render.yaml
# Build: pip install -r Backend/requirements.txt
# Start: uvicorn Backend.main:app --host 0.0.0.0 --port $PORT --workers 2
```

### Docker Compose (with load balancer)

```bash
docker compose up --build
```

This starts 2 backend replicas behind Nginx load balancer (least_conn) on port 80.
