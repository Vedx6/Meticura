# Meticura — Complete Setup & Execution Guide

> This document covers the full-stack local setup for all components of Meticura: Frontend, Backend, AI/ML, Database, and Infrastructure.

---

## Table of Contents

- [Architecture Overview](#architecture-overview)
- [Prerequisites](#prerequisites)
- [Environment Variables](#environment-variables)
- [Database Setup](#database-setup)
- [Backend Setup](#backend-setup)
- [Frontend Setup](#frontend-setup)
- [AI & ML Models Setup](#ai--ml-models-setup)
- [Docker Compose (Full Stack)](#docker-compose-full-stack)
- [Verification Checklist](#verification-checklist)

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────┐
│                   Nginx Load Balancer               │
│                      (port 80)                      │
└────────┬───────────────────┬────────────────────────┘
         │                   │
  ┌──────▼──────┐    ┌──────▼──────┐    ┌────────────┐
  │  Backend #1 │    │  Backend #2 │    │  Frontend   │
  │  (FastAPI)  │    │  (FastAPI)  │    │ (React SPA) │
  │  :8000      │    │  :8000      │    │  :5173 dev  │
  └──────┬──────┘    └──────┬──────┘    └────────────┘
         │                   │
         └─────────┬─────────┘
                   │
     ┌─────────────▼─────────────┐
     │     Supabase PostgreSQL   │
     │        (hosted)           │
     └───────────────────────────┘
                   │
     ┌─────────────▼─────────────┐
     │    Google Gemini API      │
     │    GitLab API             │
     └───────────────────────────┘
```

| Component | Technology | Port |
|-----------|-----------|------|
| Frontend | React 18, Vite, Tailwind CSS | 5173 (dev) / 80 (prod) |
| Backend | Python, FastAPI, Uvicorn | 8000 |
| Database | Supabase (PostgreSQL) | Remote |
| AI/LLM | Google Gemini | Remote API |
| ML Models | scikit-learn, XGBoost | In-process |
| Load Balancer | Nginx | 80 |

---

## Prerequisites

| Requirement | Version | Required For |
|------------|---------|--------------|
| Python | 3.10+ | Backend, ML |
| Node.js | 18+ | Frontend |
| npm or Bun | latest | Frontend |
| Docker + Docker Compose | latest | Containerized deployment |
| Git | latest | Version control |

External accounts:
- **Supabase** account with a project (free tier works)
- **Google Gemini** API key from [AI Studio](https://aistudio.google.com/apikey)
- (Optional) **GitLab** personal access token with `read_api` scope

---

## Environment Variables

Create a `.env` file in the `Backend/` directory:

```env
# ── Database (Required) ──
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=your-supabase-anon-key

# ── Authentication (Required) ──
JWT_SECRET=generate-a-strong-random-secret
JWT_ALGORITHM=HS256
JWT_EXPIRE_MINUTES=10080

# ── AI / LLM (Required) ──
GEMINI_API_KEY=your-gemini-api-key
LLM_MODEL=gemini-3-flash-preview

# ── GitLab Integration (Optional) ──
GITLAB_TOKEN=your-gitlab-personal-access-token
GITLAB_ORG=your-gitlab-group-or-org
GITLAB_URL=https://gitlab.com
GITLAB_WEBHOOK_SECRET=your-webhook-secret

# ── CORS (Optional) ──
CORS_ORIGINS=http://localhost:5173

# ── Environment (Optional) ──
ENVIRONMENT=development
```

Also create a `.env` at the project root for Docker Compose:

```env
# Same variables as above, plus:
VITE_API_BASE_URL=
LB_PORT=80
```

> **Where to find credentials:**
> - **Supabase URL & Key**: Dashboard → Settings → API
> - **Gemini API Key**: [Google AI Studio](https://aistudio.google.com/apikey)
> - **GitLab Token**: GitLab → User Settings → Access Tokens → create with `read_api` scope
> - **DATABASE_URL** (for migrations): Supabase Dashboard → Settings → Database → Connection string → URI

---

## Database Setup

### Option A — Supabase SQL Editor (Recommended)

1. Log in to your [Supabase Dashboard](https://supabase.com/dashboard)
2. Select your project → **SQL Editor**
3. Copy the entire contents of `infra/schema.sql`
4. Paste and execute

This creates all tables: `users`, `organizations`, `chat_history`, `gitlab_events`, `risk_log`, `pr_risk_scores`, `pr_priority_scores`, `team_workload`, `projects`, `tasks`, `knowledge_map`, `sprint_insights`, `tickets`, `team_chat_messages`, `cicd_predictions`, `ai_suggestions`, and associated indexes.

### Option B — Command-line migration

Set `DATABASE_URL` in `Backend/.env`:

```env
DATABASE_URL=postgresql://postgres.[ref]:[password]@aws-[region].pooler.supabase.com:6543/postgres
```

Then run:

```bash
python migrate.py
```

### Option C — Init DB helper

```bash
python -m Backend.init_db
```

This prints the required SQL and verifies table accessibility.

---

## Backend Setup

### Step 1: Create Virtual Environment

```bash
cd meticura
python -m venv .venv
source .venv/bin/activate    # Linux/Mac
# .venv\Scripts\activate     # Windows
```

### Step 2: Install Dependencies

```bash
pip install -r Backend/requirements.txt
```

Key packages installed:
- `fastapi`, `uvicorn[standard]`, `gunicorn` — Web framework
- `supabase`, `psycopg2-binary` — Database
- `google-generativeai` — Gemini LLM
- `scikit-learn`, `xgboost`, `pandas`, `numpy` — ML
- `PyJWT`, `passlib[bcrypt]` — Authentication
- `httpx` — Async HTTP (GitLab API)

### Step 3: Start the Backend

```bash
uvicorn Backend.main:app --reload --port 8000
```

### Step 4: Verify

- **API Docs**: http://localhost:8000/docs
- **Health Check**: http://localhost:8000/health

Expected output:

```
INFO:     Uvicorn running on http://0.0.0.0:8000
INFO:     Started reloader process
```

---

## Frontend Setup

### Step 1: Install Dependencies

```bash
cd Frontend

# Using npm
npm install

# OR using Bun
bun install
```

### Step 2: Configure (Optional)

Create `Frontend/.env` if using a non-default backend URL:

```env
VITE_API_BASE_URL=http://localhost:8000
```

> In development, Vite proxies `/api` and `/ws` to `localhost:8000` automatically, so this is optional.

### Step 3: Start Development Server

```bash
npm run dev    # or: bun dev
```

### Step 4: Verify

Open **http://localhost:5173** in your browser.

You should see the Meticura landing page. Register a new account to access the dashboard.

### Build for Production

```bash
npm run build     # Output in Frontend/dist/
npm run preview   # Preview the production build
```

---

## AI & ML Models Setup

### Train Risk Ensemble Model

```bash
# From project root, with venv activated

# Option A — Quick train with synthetic data
python check_and_train.py

# Option B — Full pipeline (scrape real GitLab MRs + train)
python train_model.py

# Option C — Retrain on existing dataset
python retrain.py
```

**What it produces:**
- `Backend/ml/models/ensemble_model.pkl` — 5-classifier ensemble
- `Backend/ml/models/best_model.pkl` — Best single model
- `Backend/ml/models/scaler.pkl` — Feature scaler
- `Backend/ml/model_accuracy.csv` — Performance metrics
- `Backend/ml/confusion_matrices.json` — Evaluation results

### Train PR Priority Model

```bash
python retrain_priority.py

# Options:
python retrain_priority.py --scraped          # Use real data if available
python retrain_priority.py --samples 10000    # Custom sample count
```

**What it produces:**
- `Backend/ml/pr_priority_model.pkl` — Stacked regression ensemble
- `Backend/ml/pr_priority_scaler.pkl` — Feature scaler
- `Backend/ml/pr_priority_features.json` — Feature metadata

### Verify Models

```bash
# Check model status via API (backend must be running)
curl http://localhost:8000/api/v1/ml/status
curl http://localhost:8000/api/v1/pr-analysis/model-info
```

> Models are **lazy-loaded** at first inference request — no backend restart needed after training.

---

## Docker Compose (Full Stack)

### Quick Start

```bash
# From project root
docker compose up --build
```

This starts:

| Service | Description | Internal Port |
|---------|-----------|---------------|
| `loadbalancer` | Nginx reverse proxy | 80 (mapped to host) |
| `backend-1` | FastAPI replica 1 | 8000 |
| `backend-2` | FastAPI replica 2 | 8000 |
| `frontend` | React SPA on Nginx | 80 |

### Access Points

| URL | Description |
|-----|-------------|
| http://localhost | Full application (via load balancer) |
| http://localhost/api/v1/... | API endpoints |
| http://localhost/docs | Swagger docs (dev mode only) |
| http://localhost/health | Health check |

### Stop

```bash
docker compose down
```

### Rebuild After Changes

```bash
docker compose up --build -d
```

---

## Verification Checklist

After setup, verify each component:

| # | Check | Command / URL | Expected |
|---|-------|---------------|----------|
| 1 | Backend running | `curl http://localhost:8000/health` | `200 OK` |
| 2 | API docs accessible | http://localhost:8000/docs | Swagger UI |
| 3 | Frontend running | http://localhost:5173 | Landing page |
| 4 | Database connected | Register a new user | Success response |
| 5 | AI chat working | Send a message in Chat page | Gemini response |
| 6 | GitLab sync | Trigger sync in dashboard | Projects/MRs listed |
| 7 | ML risk model | `curl /api/v1/ml/status` | Model loaded |
| 8 | PR priority model | `curl /api/v1/pr-analysis/model-info` | Model info JSON |

---

## Common Issues

| Issue | Solution |
|-------|---------|
| `ModuleNotFoundError: Backend` | Run from project root, not inside `Backend/` |
| `SUPABASE_URL not set` | Create `Backend/.env` with credentials |
| `Gemini API error` | Verify `GEMINI_API_KEY` is valid |
| `GitLab 401 Unauthorized` | Check `GITLAB_TOKEN` has `read_api` scope |
| `Port 8000 in use` | Run `fuser -k 8000/tcp` or change port |
| `Frontend can't reach API` | Ensure backend is on port 8000 (Vite proxy) |
| `ML model not found` | Train models first: `python check_and_train.py` |
| `psycopg2 install error` | Install `libpq-dev`: `sudo apt install libpq-dev` |

---

## Individual Component Docs

For detailed documentation on each component, see:

- [Frontend Setup](frontend-setup.md) — React app, routes, build, Docker
- [Backend Setup](backend-setup.md) — FastAPI API, database, endpoints, Docker
- [AI & ML Setup](ai-ml-setup.md) — Models, training, features, inference
