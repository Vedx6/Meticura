
# Execution Plan — Meticura
## AI-Powered Project Risk & Insights Dashboard
### Task-Wise Implementation Roadmap

**Version 1.1 | March 2026** *(Updated to reflect PRD v1.1 & TRD v1.1 — expanded ML model specifications)*

> Reference architecture: [Huly Platform (hcengineering/platform)](https://github.com/hcengineering/platform) — an open-source, all-in-one project management platform built with TypeScript, Svelte, and a modular microservices architecture. Key patterns borrowed: plugin-based extensibility, typed API client layer, service-oriented backend decomposition, monorepo structure with clear separation between models, server-plugins, and services.

---

## Overview

This plan breaks the PRD and TRD into **22 discrete, sequentially executable tasks** grouped into four phases. Tasks 1–5 are marked **HIGHER PRIORITY** and must be completed before the first mentoring evaluation.

Each task includes: objective, deliverables, acceptance criteria, technical notes, and dependencies.

### Key Updates from v1.0 → v1.1
- **ML Model Layer** expanded: 6 dedicated ML models (XGBoost, Random Forest, Logistic Regression, DistilBERT, NetworkX + TF-IDF, weighted scoring)
- **ML Serving**: FastAPI ML endpoints served inline (no separate model server for v0)
- **Model Storage**: Serialized `.pkl` / `.pt` files in Supabase Storage
- **Synthetic Data Bootstrap**: Auto-generated training data for v0 cold start
- **Model Retraining Pipeline**: Scheduled retraining on sprint/PR/build lifecycle events
- **New stack additions**: scikit-learn, XGBoost, HuggingFace Transformers, spaCy, NetworkX, joblib

---

## Phase 0 — Demo Ready (Tasks 1–5) 🔴 HIGHER PRIORITY

> **Goal:** Produce a working demo with live LLM chat, a GitHub webhook event in the feed, a risk badge on the dashboard, database persistence, and a tagged release.

---

### Task 1 — Project Scaffolding & Monorepo Setup
**Priority:** 🔴 HIGHER | **Estimate:** —

#### Objective
Bootstrap the project skeleton following a modular structure inspired by the Huly Platform's separation of concerns (models, server, plugins, services directories). Establish the FastAPI backend, React frontend, shared configuration, and dev tooling.

#### Deliverables
- `Backend/` — FastAPI application scaffold
  ```
  Backend/
    main.py
    routers/
      __init__.py
      chat.py
      risk.py
      workload.py
      events.py
      ml_endpoints.py       # ML model inference API routes
    services/
      __init__.py
      risk_engine.py
      llm_client.py
      db.py
    ml/
      __init__.py
      sprint_delay.py       # XGBoost sprint delay model
      pr_risk.py            # Random Forest PR risk model
      cicd_failure.py       # Logistic Regression CI/CD model
      sentiment.py          # HuggingFace DistilBERT sentiment
      expertise.py          # NetworkX + TF-IDF expertise graph
      review_priority.py    # Weighted PR priority scoring
      training/
        __init__.py
        synthetic_data.py   # Synthetic training data generators
        train_pipeline.py   # Retraining orchestration
      models/               # Serialized .pkl / .pt model files (gitignored)
        .gitkeep
    models/
      __init__.py
      schemas.py
    requirements.txt
    .env.example
  ```
- `Frontend/` — React + Vite + Tailwind CSS application scaffold
  ```
  Frontend/
    src/
      components/
        ChatWidget/
        RiskBadge/
        InsightsFeed/
        WorkloadTracker/
        Dashboard/
      services/
        api.js
      App.jsx
      main.jsx
    .env.example
    package.json
    vite.config.js
    tailwind.config.js
  ```
- `infra/` — Docker Compose for local development (FastAPI + ngrok config notes)
- Root `.gitignore` covering `.env`, `node_modules/`, `__pycache__/`, `.venv/`
- `README.md` with local setup instructions

#### Acceptance Criteria
- [ ] `cd Backend && pip install -r requirements.txt && uvicorn main:app --reload` starts the API on port 8000
- [ ] `cd Frontend && npm install && npm run dev` starts the frontend on port 5173
- [ ] Both projects scaffold cleanly with no errors
- [ ] `.env.example` files document all required environment variables

#### Technical Notes (Huly Platform Context)
The Huly Platform uses a monorepo managed by Rush.js with clear directory separation: `models/` for data schemas, `server-plugins/` for backend logic, `plugins/` for frontend extensions, and `services/` for standalone microservices. We adopt a simplified version of this pattern: `models/schemas.py` for Pydantic models, `routers/` for API endpoints, `services/` for business logic, `ml/` for the ML model layer (training, inference, serialized models), and `components/` on the frontend. ML model files (`.pkl`, `.pt`) are gitignored and stored in Supabase Storage for deployment.

#### Dependencies
None — this is the foundational task.

---

### Task 2 — Wire AI Assistant to Real LLM (Gemini API)
**Priority:** 🔴 HIGHER | **Estimate:** —

#### Objective
Replace any static/mock AI responses with a live call to the Google Gemini API. The backend proxies the request so the API key is never exposed to the frontend.

#### Deliverables
- `Backend/routers/chat.py` — `POST /api/chat` endpoint
- `Backend/services/llm_client.py` — Gemini API wrapper using `google-generativeai` or raw `httpx` fetch
- `Frontend/src/components/ChatWidget/` — Chat UI component with input box, message history, and loading state
- `Frontend/src/services/api.js` — `sendChatMessage(question)` function calling backend

#### API Contract
```
POST /api/chat
Request:  { "question": "What's blocker the sprint?" }
Response: { "answer": "Based on current data, there are 3 blocked tasks..." }
```

#### System Prompt Template
```
You are a sprint intelligence assistant for the Meticura platform.
Current sprint data:
- Open PRs: {pr_count}
- Blocked tasks: {blocked_count}
- Team workload: {workload_json}
- Risk level: {risk_level}
Answer questions about this sprint concisely and actionably.
```

#### Acceptance Criteria
- [ ] Chat widget visible and functional in the dashboard UI
- [ ] Every question triggers a real API call to Gemini via the backend proxy
- [ ] Sprint data is included in the system prompt as context
- [ ] Response is a real LLM-generated string, not hardcoded
- [ ] API key stored in `Backend/.env`, never in frontend source
- [ ] Error handling: timeout (5s UI feedback), API failure (user-friendly message)

#### Technical Notes (Huly Platform Context)
Huly's typed API client pattern (`@hcengineering/api-client`) provides a clean interface between frontend and backend. Similarly, our `api.js` service layer abstracts all backend calls, so components never make raw fetch calls. The backend acts as a proxy — mirroring Huly's server-plugin pattern where external integrations (GitHub, Slack) are isolated in dedicated service modules.

#### Dependencies
Task 1 (scaffolding complete)

---

### Task 3 — Connect Live GitHub Webhook Event
**Priority:** 🔴 HIGHER | **Estimate:** —

#### Objective
Implement a webhook receiver that ingests GitHub push and pull_request events into an in-memory store, and surface the latest events in the AI Insights Feed on the frontend.

#### Deliverables
- `Backend/routers/events.py`:
  - `POST /webhook/github` — receives and stores webhook payloads
  - `GET /api/events` — returns latest events array
- `Frontend/src/components/InsightsFeed/` — Real-time event feed component with polling
- Webhook signature validation using `GITHUB_WEBHOOK_SECRET`

#### Webhook Processing Logic
```python
events = []  # in-memory, max 50 entries

@app.post('/webhook/github')
async def github_webhook(request: Request):
    # 1. Validate X-Hub-Signature-256 HMAC
    # 2. Parse event type from X-GitHub-Event header
    # 3. Build summary (push: "alice pushed 3 commits to main", PR: "bob opened PR #12")
    # 4. Insert at index 0, trim to 50
    # 5. Return 200
```

#### Frontend Polling
```
GET /api/events → polled every 5 seconds
Renders: event type icon, actor, repo, summary, relative timestamp
```

#### Acceptance Criteria
- [ ] Webhook endpoint receives push and pull_request events from GitHub
- [ ] `X-Hub-Signature-256` HMAC validation implemented (rejects invalid payloads)
- [ ] Latest event appears in the AI Insights Feed within 5 seconds of delivery
- [ ] In-memory store — no database dependency for this task
- [ ] Endpoint works locally via ngrok for demo

#### Technical Notes (Huly Platform Context)
Huly Platform uses dedicated `server-plugins/` for each external integration (e.g., `server-plugins/notification`, `server-plugins/github`). We follow the same isolation principle: GitHub webhook logic lives entirely in `routers/events.py` and its supporting service. Huly also validates webhook signatures server-side before processing — we replicate this with HMAC-SHA256 verification per GitHub's spec.

#### Dependencies
Task 1 (scaffolding complete)

---

### Task 4 — Predictive Risk Engine (Rule-Based v0)
**Priority:** 🔴 HIGHER | **Estimate:** —

#### Objective
Implement a deterministic risk scoring engine that evaluates project data and returns a GREEN / YELLOW / RED risk level, displayed as a colored badge on the dashboard.

#### Deliverables
- `Backend/services/risk_engine.py` — Pure function implementing scoring algorithm
- `Backend/routers/risk.py` — `GET /api/risk` endpoint
- `Frontend/src/components/RiskBadge/` — Colored badge component

#### Risk Scoring Algorithm (v0)
```python
def compute_risk(open_prs: int, blocked_tasks: int, total_tasks: int) -> dict:
    score = 0
    reasons = []

    if open_prs > 3:
        score += 40
        reasons.append(f"{open_prs} open PRs exceeds threshold (>3)")
    if blocked_tasks > 2:
        score += 40
        reasons.append(f"{blocked_tasks} blocked tasks exceeds threshold (>2)")
    if total_tasks > 0 and (blocked_tasks / total_tasks) > 0.3:
        score += 20
        reasons.append(f"Blocked ratio {blocked_tasks}/{total_tasks} exceeds 30%")

    if score >= 60:
        return {"level": "HIGH", "color": "RED", "score": score, "reasons": reasons}
    elif score >= 30:
        return {"level": "MEDIUM", "color": "YELLOW", "score": score, "reasons": reasons}
    else:
        return {"level": "LOW", "color": "GREEN", "score": score, "reasons": reasons}
```

#### API Contract
```
GET /api/risk
Response: {
  "level": "HIGH",
  "color": "RED",
  "score": 80,
  "reasons": ["5 open PRs exceeds threshold (>3)", "3 blocked tasks exceeds threshold (>2)"]
}
```

#### Acceptance Criteria
- [ ] Risk badge visible on the Project Dashboard with correct color (RED / YELLOW / GREEN)
- [ ] Logic correctly evaluates open PR count, blocked task count, and blocked ratio
- [ ] Three states supported and visually distinct
- [ ] `reasons` array returned so mentors can ask "how does it decide risk?" and receive a coherent explanation
- [ ] Risk engine has unit tests covering all scoring branches

#### Technical Notes (Huly Platform Context)
Huly Platform's architecture separates pure business logic from API routing — models and processing live in `models/` and business logic in dedicated service layers, not inside route handlers. We follow this: `risk_engine.py` is a pure, testable function with no FastAPI dependencies. The router simply calls it and returns the result. This mirrors Huly's pattern of keeping route handlers thin.

#### Dependencies
Task 1 (scaffolding complete)

---

### Task 5 — Supabase Database Persistence (Team Workload)
**Priority:** 🔴 HIGHER | **Estimate:** —

#### Objective
Provision a Supabase PostgreSQL instance and persist team workload data so it survives browser refresh. Replace any in-memory or seeded data with persistent database state.

#### Deliverables
- Supabase project provisioned (free tier)
- Database schema applied (SQL in `infra/schema.sql`):
  ```sql
  CREATE TABLE team_workload (
      id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
      member_name TEXT NOT NULL,
      task_count INTEGER DEFAULT 0,
      blocked_count INTEGER DEFAULT 0,
      pr_count INTEGER DEFAULT 0,
      updated_at TIMESTAMPTZ DEFAULT NOW()
  );

  CREATE TABLE projects (
      id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
      name TEXT NOT NULL,
      sprint_number INTEGER,
      status TEXT DEFAULT 'active',
      risk_level TEXT DEFAULT 'LOW',
      created_at TIMESTAMPTZ DEFAULT NOW()
  );

  CREATE TABLE tasks (
      id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
      project_id UUID REFERENCES projects(id),
      title TEXT NOT NULL,
      assignee TEXT,
      status TEXT DEFAULT 'open',
      is_blocked BOOLEAN DEFAULT FALSE,
      created_at TIMESTAMPTZ DEFAULT NOW()
  );
  ```
- `Backend/services/db.py` — Supabase client wrapper using `supabase-py`
- `Backend/routers/workload.py`:
  - `GET /api/workload` — read all team members' workload
  - `POST /api/workload` — upsert workload array
- `Frontend/src/components/WorkloadTracker/` — Table/chart displaying team workload
- Row Level Security (RLS) enabled on all tables

#### API Contracts
```
GET  /api/workload         → [{ member_name, task_count, blocked_count, pr_count }]
POST /api/workload         → { "members": [...] } — upserts workload data
GET  /api/projects         → [{ id, name, sprint_number, status, risk_level }]
POST /api/projects         → { "name": "...", "sprint_number": 1 }
GET  /api/projects/{id}/tasks → [{ id, title, assignee, status, is_blocked }]
```

#### Acceptance Criteria
- [ ] Supabase PostgreSQL provisioned and connected via `SUPABASE_URL` + `SUPABASE_ANON_KEY`
- [ ] Team workload data persists across browser refreshes
- [ ] API route saves workload on page load, reads on refresh
- [ ] No data loss on refresh — mentors can verify live
- [ ] RLS enabled; service role key used only server-side
- [ ] Environment variables in `Backend/.env`, not in code

#### Technical Notes (Huly Platform Context)
Huly Platform uses PostgreSQL as its persistence layer with a clear data model layer (`models/`). Their schema design uses UUIDs as primary keys and maintains referential integrity across entities. We mirror this with UUID-based schemas in Supabase. Huly also enforces access control at the data layer — we implement Supabase RLS as our equivalent security boundary.

#### Dependencies
Task 1 (scaffolding complete)

---

## Phase 1 — Release & Integration (Tasks 6–8)

> **Goal:** Tag v0.1 release, integrate the risk engine with live data, and connect the AI assistant to real project state.

---

### Task 6 — Integrate Risk Engine with Live Database
**Priority:** 🟠 HIGH | **Estimate:** —

#### Objective
Wire the risk engine (`GET /api/risk`) to read from the Supabase database instead of hardcoded values. Compute risk from actual workload, task, and project data.

#### Deliverables
- Update `risk.py` router to query `team_workload` and `tasks` tables
- Aggregate `open_prs` from workload, `blocked_tasks` from tasks where `is_blocked = TRUE`
- Risk badge updates automatically as data changes

#### Acceptance Criteria
- [ ] Risk score computed from live database state
- [ ] Adding a blocked task in the DB changes the risk badge in real-time (on next poll)
- [ ] No hardcoded values in production risk calculation

#### Dependencies
Task 4 (Risk Engine), Task 5 (Database)

---

### Task 7 — Connect AI Assistant to Live Project Context
**Priority:** 🟠 HIGH | **Estimate:** —

#### Objective
Update the chat system prompt to inject real-time data from Supabase (workload, tasks, risk level) so the LLM answers based on actual project state.

#### Deliverables
- `chat.py` queries DB before each LLM call
- System prompt dynamically built from current sprint state
- Chat responses reference real data (not stale/mock)

#### Acceptance Criteria
- [ ] Asking "how many blocked tasks?" returns the actual count from the DB
- [ ] System prompt updated on every chat request with fresh data
- [ ] LLM answers are consistent with dashboard state

#### Dependencies
Task 2 (LLM Integration), Task 5 (Database)

---

### Task 8 — Git Tag v0.1 Release
**Priority:** 🟠 HIGH | **Estimate:** —

#### Objective
Create and push the `v0.1` tag once the LLM chat and risk badge are both live. Ensure commit history demonstrates meaningful velocity.

#### Deliverables
- Git tag `v0.1` pushed to origin
- Commit history uses conventional commit messages (`feat:`, `fix:`, `chore:`, `docs:`)

#### Pre-Conditions (must verify before tagging)
1. LLM chat returns a live response (not static)
2. Risk badge displays on the dashboard with correct color logic

#### Commands
```bash
git add -A
git commit -m "feat: live LLM chat + risk engine — v0.1 ready"
git tag v0.1
git push origin main
git push origin v0.1
```

#### Acceptance Criteria
- [ ] `git tag v0.1` exists and is pushed to origin
- [ ] Commit history shows incremental, meaningful commits — not single-commit dumps
- [ ] Both pre-conditions verified before tag creation

#### Dependencies
Task 2 (LLM), Task 4 (Risk Badge) — both must be live

---

## Phase 2 — Extended Features (Tasks 9–14)

> **Goal:** Replace all mock data, add advanced risk analysis, integrate Slack/Jira, and implement automated recommendations.

---

### Task 9 — Full Backend API & Mock Data Elimination
**Priority:** 🔵 MEDIUM | **Estimate:** —

#### Objective
Replace all remaining seeded/demo data with persistent Supabase state. Every entity (projects, tasks, workload members) is CRUD-managed via the API.

#### Deliverables
- Full CRUD routes for projects, tasks, and workload
- Seed script (`Backend/scripts/seed.py`) for initial demo data in Supabase
- Frontend reads all data from API — zero hardcoded arrays

#### Acceptance Criteria
- [ ] No mock/hardcoded data in any production code path
- [ ] Creating a project via API immediately reflects on the dashboard
- [ ] Deleting a task updates risk and workload in real-time

#### Dependencies
Task 5, Task 6

---

### Task 10 — ML Model Layer Foundation & Synthetic Data Bootstrap
**Priority:** 🔵 MEDIUM | **Estimate:** —

#### Objective
Set up the ML model infrastructure: synthetic data generators for cold-start training, model serialization pipeline, Supabase Storage integration for `.pkl` files, and the shared ML inference API router. This is the foundation all 6 ML models depend on.

#### Deliverables
- `Backend/ml/training/synthetic_data.py` — Generators for all training datasets:
  ```python
  # Sprint delay training data (200+ synthetic samples)
  def generate_sprint_training_data(n=300):
      np.random.seed(42)
      data = {
          'total_tasks': np.random.randint(10, 50, n),
          'blocked_tasks_count': np.random.randint(0, 15, n),
          'open_prs_count': np.random.randint(0, 20, n),
          'avg_pr_age_days': np.random.uniform(0, 14, n),
          'days_remaining_in_sprint': np.random.randint(0, 14, n),
      }
      df = pd.DataFrame(data)
      df['delayed'] = (
          (df['blocked_tasks_count'] / df['total_tasks'] > 0.25) &
          (df['days_remaining_in_sprint'] < 3)
      ).astype(int)
      return df

  # PR risk training data (500+ synthetic PRs)
  # CI/CD failure training data (300+ synthetic builds)
  # Sentiment training data (1000+ labelled messages)
  ```
- `Backend/ml/training/train_pipeline.py` — Orchestrator to train all models, serialize to `.pkl`, upload to Supabase Storage
- `Backend/routers/ml_endpoints.py` — Shared ML API router mounting all model endpoints:
  - `POST /api/ml/sprint-delay`
  - `POST /api/ml/pr-risk`
  - `POST /api/ml/cicd-risk`
  - `POST /api/ml/sentiment`
  - `GET /api/ml/reviewer-suggest`
  - `GET /api/ml/pr-priority`
  - `POST /api/ml/retrain?model={model_name}`
- Model storage: serialized files in `Backend/ml/models/` locally, backed by Supabase Storage

#### Synthetic Data Requirements

| Model | Training Data | Min Samples |
|---|---|---|
| Sprint Delay | Historical sprint records + synthetic | 200 sprints |
| PR Risk | Merged PR metadata + post-merge bug count | 500 PRs |
| CI/CD Failure | Build history + commit metadata | 300 builds |
| Sentiment | Labelled Slack/Jira messages | 1000 messages |
| Expertise Map | Commit + PR history | All available |

#### Model Retraining Schedule

| Trigger | Action |
|---|---|
| Every sprint completion | Retrain sprint delay model with new data point |
| Every 50 PR merges | Retrain PR risk model |
| Every 20 builds | Retrain CI/CD failure model |
| On demand via API | `POST /api/ml/retrain?model=sprint_delay` |

#### Acceptance Criteria
- [ ] Synthetic data generators produce valid, labelled datasets for all models
- [ ] Training pipeline trains, serializes, and stores models end-to-end
- [ ] ML API router operational with health check endpoint
- [ ] Model files stored in Supabase Storage and loadable on backend startup
- [ ] `POST /api/ml/retrain` triggers retraining for specified model
- [ ] All serialized model files gitignored (only in Supabase Storage)

#### Dependencies
Task 5 (Supabase DB), Task 9 (Full CRUD for training data sources)

---

### Task 11 — Slack Integration (Smart Communication Analysis)
**Priority:** 🔵 MEDIUM | **Estimate:** —

#### Objective
Integrate Slack Events API to ingest team messages, detect blockers, and surface communication insights in the dashboard.

#### Deliverables
- `Backend/routers/slack.py` — Slack Events API webhook receiver
- Sentiment analysis pipeline on messages mentioning project keywords
- Blocker detection: flag messages containing "blocked", "stuck", "waiting on"
- Insights surfaced in the AI Feed alongside GitHub events

#### Acceptance Criteria
- [ ] Slack events ingested and stored in DB
- [ ] Hidden blockers detected from message content
- [ ] Team misalignment signals visible on dashboard

#### Dependencies
Task 3 (event feed pattern), Task 5 (database)

---

### Task 12 — Jira Integration (Live Event Ingestion)
**Priority:** 🔵 MEDIUM | **Estimate:** —

#### Objective
Connect Jira webhooks to ingest ticket lifecycle events (created, transitioned, commented) into the platform.

#### Deliverables
- `Backend/routers/jira.py` — Jira webhook receiver
- Task status sync: Jira ticket transitions update task status in Supabase
- Jira events rendered in the AI Insights Feed

#### Acceptance Criteria
- [ ] Jira ticket transitions reflected in the dashboard within 10 seconds
- [ ] Task status in Supabase stays in sync with Jira state
- [ ] Jira events appear in the insights feed

#### Dependencies
Task 3 (event feed), Task 5 (database), Task 9 (full CRUD)

---

### Task 13 — Automated Decision Recommendations
**Priority:** 🔵 MEDIUM | **Estimate:** —

#### Objective
Move the AI assistant from reactive Q&A to proactive recommendations. The system automatically suggests task reallocations, reviewer assignments, and risk mitigations.

#### Deliverables
- `Backend/services/recommendation_engine.py` — rule + LLM hybrid engine
- `GET /api/recommendations` — returns current recommendations
- Recommendation types: task reallocation, reviewer suggestion, risk mitigation
- Frontend notification panel for proactive alerts

#### Acceptance Criteria
- [ ] System proactively generates recommendations without user prompting
- [ ] Recommendations update when sprint data changes
- [ ] At least 3 recommendation types functional

#### Dependencies
Task 7 (AI + live context), Task 15 (Sprint Delay model), Task 16 (PR Risk model)

---

### Task 14 — WebSocket Real-Time Architecture
**Priority:** 🔵 MEDIUM | **Estimate:** —

#### Objective
Replace frontend polling with WebSocket connections for instant event delivery.

#### Deliverables
- FastAPI WebSocket endpoint at `/ws/events`
- Frontend WebSocket client replacing 5-second polling
- Real-time push for: GitHub events, risk score changes, new recommendations

#### Acceptance Criteria
- [ ] Events appear on the dashboard within 1 second of delivery (not 5)
- [ ] WebSocket reconnection on disconnect
- [ ] Polling fallback for environments that block WebSocket

#### Dependencies
Task 3 (event feed), Task 6 (live risk)

---

## Phase 3 — ML Intelligence Layer (Tasks 15–22)

> **Goal:** Build and deploy the 6 ML models specified in the TRD: sprint delay prediction, PR risk scoring, CI/CD failure forecasting, sentiment analysis, developer expertise mapping, and smart review prioritization. Each model is a dedicated task with its own training, inference, and API contract.

---

### Task 15 — Sprint Delay Prediction Model (XGBoost)
**Priority:** 🔵 MEDIUM | **Estimate:** —

#### Objective
Train an XGBoost classifier on sprint history data to predict whether the current sprint will be delayed before it happens.

#### Model Specification
- **Algorithm:** `xgboost.XGBClassifier` (n_estimators=100, max_depth=4, learning_rate=0.1)
- **Threshold:** probability > 0.65 → predict delay

#### Input Features

| Feature | Type | Source |
|---|---|---|
| `total_tasks` | int | Supabase tasks table |
| `blocked_tasks_count` | int | Supabase tasks table |
| `open_prs_count` | int | GitHub API |
| `avg_pr_age_days` | float | GitHub API |
| `team_size` | int | Workload table |
| `tasks_completed_pct` | float | Computed |
| `prev_sprint_delay_flag` | bool | Historical data |
| `days_remaining_in_sprint` | int | Sprint metadata |
| `blocker_rate` | float | blocked / total |

#### Deliverables
- `Backend/ml/sprint_delay.py`:
  ```python
  from xgboost import XGBClassifier
  import joblib

  model = XGBClassifier(n_estimators=100, max_depth=4, learning_rate=0.1)
  model.fit(X_train, y_train)
  joblib.dump(model, 'ml/models/sprint_delay_model.pkl')

  def predict_sprint_delay(features: dict) -> dict:
      model = joblib.load('ml/models/sprint_delay_model.pkl')
      X = pd.DataFrame([features])
      prob = model.predict_proba(X)[0][1]
      return {"delayed": prob > 0.65, "probability": round(prob, 2)}
  ```
- Serialized model: `sprint_delay_model.pkl`

#### API Contract
```
POST /api/ml/sprint-delay
Body: { "sprint_id": "string" }
Response: { "delayed": true, "probability": 0.82, "top_risk_factors": ["high_blocker_rate", "low_days_remaining"] }
```

#### Acceptance Criteria
- [ ] Model trained on 200+ synthetic sprint records
- [ ] Predicts delay with >75% accuracy on synthetic test set
- [ ] `top_risk_factors` returned from feature importance
- [ ] Auto-retrains on each sprint completion
- [ ] Prediction available on dashboard sprint view

#### Dependencies
Task 10 (ML foundation), Task 9 (full data)

---

### Task 16 — PR Risk Prediction Model (Random Forest)
**Priority:** 🔵 MEDIUM | **Estimate:** —

#### Objective
Score every pull request with a risk level (HIGH/MEDIUM/LOW) before it is merged using a Random Forest classifier, with a rule-based fallback for cold-start.

#### Model Specification
- **Algorithm:** `sklearn.ensemble.RandomForestClassifier`
- **Fallback:** Rule-based scoring when model unavailable

#### Input Features

| Feature | Type | Source |
|---|---|---|
| `files_changed` | int | GitHub PR API |
| `lines_added` | int | GitHub PR API |
| `lines_deleted` | int | GitHub PR API |
| `test_files_changed` | bool | GitHub PR API |
| `has_dependency_update` | bool | Detect package.json / requirements.txt changes |
| `pr_age_days` | float | GitHub PR API |
| `open_review_comments` | int | GitHub PR API |
| `contributor_commit_count` | int | GitHub contributor stats |
| `target_branch` | categorical | main=2, develop=1, feature=0 |
| `linked_issues_count` | int | GitHub PR body parsing |

#### Deliverables
- `Backend/ml/pr_risk.py`:
  ```python
  # Rule-based fallback (v0)
  def rule_based_pr_risk(pr: dict) -> str:
      score = 0
      if pr['files_changed'] > 20: score += 30
      if pr['lines_added'] > 500: score += 20
      if not pr['test_files_changed']: score += 25
      if pr['has_dependency_update']: score += 15
      if pr['pr_age_days'] > 7: score += 10
      if score >= 60: return "HIGH"
      elif score >= 30: return "MEDIUM"
      return "LOW"
  ```
- Random Forest model trained on 500+ PR samples
- Serialized model: `pr_risk_model.pkl`

#### API Contract
```
POST /api/ml/pr-risk
Body: { "pr_number": 42, "repo": "my-repo" }
Response: { "risk": "HIGH", "score": 78, "reasons": ["20+ files changed", "no test files modified"], "reviewer_suggestion": "alice" }
```

#### Acceptance Criteria
- [ ] Every PR gets an individual risk score (HIGH/MEDIUM/LOW)
- [ ] Rule-based fallback works when ML model is unavailable
- [ ] High-risk PRs highlighted for review before merge
- [ ] Retrains every 50 PR merges
- [ ] Reviewer suggestion included in response (from expertise model if available)

#### Dependencies
Task 10 (ML foundation), Task 3 (GitHub events for PR data)

---

### Task 17 — CI/CD Failure Forecasting Model (Logistic Regression)
**Priority:** 🔵 MEDIUM | **Estimate:** —

#### Objective
Predict whether an upcoming build will fail before it runs, using historical build results and commit-level signals.

#### Model Specification
- **Algorithm:** `sklearn.linear_model.LogisticRegression` (max_iter=500)
- **Scaler:** `sklearn.preprocessing.StandardScaler`
- **Threshold:** probability > 0.7 → HIGH risk, alert before triggering pipeline

#### Input Features

| Feature | Type | Source |
|---|---|---|
| `files_changed_count` | int | GitHub commit API |
| `dependency_updates_count` | int | Diff parser |
| `test_file_modification_ratio` | float | files_changed / total |
| `config_files_changed` | bool | .yml, .env, Dockerfile detected |
| `historical_failure_rate` | float | Last 10 builds pass/fail ratio |
| `contributor_experience_score` | float | Commit count normalized 0–1 |
| `time_since_last_green_build` | int | Hours since last passing build |

#### Deliverables
- `Backend/ml/cicd_failure.py`:
  ```python
  from sklearn.linear_model import LogisticRegression
  from sklearn.preprocessing import StandardScaler
  import joblib

  scaler = StandardScaler()
  X_scaled = scaler.fit_transform(X_train)
  model = LogisticRegression(max_iter=500)
  model.fit(X_scaled, y_train)

  joblib.dump(model, 'ml/models/cicd_failure_model.pkl')
  joblib.dump(scaler, 'ml/models/cicd_scaler.pkl')
  ```
- Serialized models: `cicd_failure_model.pkl` + `cicd_scaler.pkl`

#### API Contract
```
POST /api/ml/cicd-risk
Body: { "commit_sha": "abc123", "repo": "my-repo" }
Response: { "will_fail": true, "probability": 0.78, "risk_signals": ["config_files_changed", "high_historical_failure_rate"] }
```

#### Acceptance Criteria
- [ ] Failure probability score generated per build
- [ ] High-risk builds (>0.7) flagged before pipeline trigger
- [ ] Alert notification surfaced on dashboard
- [ ] Retrains every 20 builds
- [ ] Scaler and model persisted together

#### Dependencies
Task 10 (ML foundation), Task 3 (GitHub events for commit data), Task 9 (persistence)

---

### Task 18 — Sentiment Analysis Pipeline (HuggingFace DistilBERT)
**Priority:** 🔵 MEDIUM | **Estimate:** —

#### Objective
Detect team stress, hidden blockers, and urgency signals from Slack messages, Jira comments, and PR review comments using a HuggingFace sentiment analysis pipeline.

#### Model Specification
- **Model:** `distilbert-base-uncased-finetuned-sst-2-english` (HuggingFace Transformers)
- **Keyword Detectors:** Blocker and urgency keyword matching

#### Deliverables
- `Backend/ml/sentiment.py`:
  ```python
  from transformers import pipeline

  sentiment_pipeline = pipeline(
      "sentiment-analysis",
      model="distilbert-base-uncased-finetuned-sst-2-english"
  )

  BLOCKER_KEYWORDS = ["blocked", "stuck", "can't proceed", "waiting on", "dependency"]
  URGENCY_KEYWORDS = ["urgent", "asap", "deadline", "critical", "breaking"]

  def analyse_message(text: str) -> dict:
      result = sentiment_pipeline(text[:512])[0]
      return {
          "sentiment": result["label"],       # POSITIVE / NEGATIVE
          "confidence": result["score"],
          "is_blocker": any(kw in text.lower() for kw in BLOCKER_KEYWORDS),
          "urgency": any(kw in text.lower() for kw in URGENCY_KEYWORDS)
      }
  ```
- Integration with Slack webhook (Task 11) and Jira webhook (Task 12) pipelines

#### API Contract
```
POST /api/ml/sentiment
Body: { "text": "I'm stuck on the auth module, waiting on API keys", "source": "slack" }
Response: { "sentiment": "NEGATIVE", "confidence": 0.94, "is_blocker": true, "urgency": false }
```

#### Acceptance Criteria
- [ ] Sentiment analysis runs on Slack messages, Jira comments, and PR comments
- [ ] Blocker keywords detected and flagged
- [ ] Urgency signals detected and flagged
- [ ] Results surfaced in AI Insights Feed alongside event source
- [ ] Pipeline loads DistilBERT model on first call, caches thereafter

#### Dependencies
Task 10 (ML foundation), Task 11 (Slack events), Task 12 (Jira events)

---

### Task 19 — Developer Expertise Mapping (NetworkX + TF-IDF)
**Priority:** 🔵 MEDIUM | **Estimate:** —

#### Objective
Build a knowledge graph from contribution history using TF-IDF on commit messages and module ownership scoring via NetworkX to auto-recommend the best reviewer for each PR.

#### Model Specification
- **Graph:** `networkx.DiGraph` — edges from author → module, weight = commit count
- **Text Similarity:** `sklearn.feature_extraction.text.TfidfVectorizer` + `cosine_similarity`

#### Deliverables
- `Backend/ml/expertise.py`:
  ```python
  from sklearn.feature_extraction.text import TfidfVectorizer
  import networkx as nx

  def build_expertise_graph(commits: list) -> nx.DiGraph:
      G = nx.DiGraph()
      for commit in commits:
          author = commit['author']
          for file in commit['files_changed']:
              module = extract_module(file)
              if G.has_edge(author, module):
                  G[author][module]['weight'] += 1
              else:
                  G.add_edge(author, module, weight=1)
      return G

  def recommend_reviewer(pr_files: list, graph: nx.DiGraph) -> str:
      modules = [extract_module(f) for f in pr_files]
      scores = {}
      for author in graph.nodes():
          score = sum(
              graph[author].get(m, {}).get('weight', 0)
              for m in modules if graph.has_edge(author, m)
          )
          scores[author] = score
      return max(scores, key=scores.get)
  ```

#### API Contracts
```
GET /api/experts?module=auth
Response: {
  "module": "auth",
  "top_contributors": [
    { "username": "alice", "commits": 42, "pr_reviews": 15, "bug_fixes": 8, "score": 95 }
  ]
}

GET /api/ml/reviewer-suggest?pr_number=42&repo=my-repo
Response: { "suggested_reviewer": "alice", "confidence_score": 0.87, "expertise_modules": ["auth", "middleware"] }
```

#### Acceptance Criteria
- [ ] Expertise graph built from real commit/PR data
- [ ] Reviewer auto-suggestion functional on PR creation
- [ ] Module-level expertise queryable via API
- [ ] Graph updates incrementally as new commits arrive
- [ ] Expertise visualization available on team dashboard

#### Dependencies
Task 10 (ML foundation), Task 3 (GitHub data), Task 9 (persistence)

---

### Task 20 — Smart Review Prioritization (Weighted Scoring)
**Priority:** 🔵 MEDIUM | **Estimate:** —

#### Objective
Rank open PRs by urgency using a weighted scoring formula so the most critical reviews are surfaced first. No ML training required — rule-based v0 with ML risk score integration.

#### Scoring Formula
```python
def compute_pr_priority_score(pr: dict) -> float:
    score = 0.0
    # Age factor — older PRs score higher
    score += min(pr['age_days'] * 2, 30)
    # Size factor — larger changes are higher risk
    score += min(pr['lines_changed'] / 50, 20)
    # Dependent tasks blocked by this PR
    score += pr['blocked_tasks_count'] * 10
    # Review assignment — unassigned PRs penalised
    if not pr['has_reviewer']: score += 15
    # Target branch — merging to main is higher priority
    if pr['target_branch'] == 'main': score += 10
    # ML risk score from PR Risk Model (Task 16)
    score += pr.get('ml_risk_score', 0) * 0.25
    return round(score, 2)
```

#### Deliverables
- `Backend/ml/review_priority.py` — Weighted scoring engine
- Integration with PR Risk Model (Task 16) for `ml_risk_score` input
- Frontend PR review queue sorted by priority score

#### API Contract
```
GET /api/ml/pr-priority?repo=my-repo
Response: [
  { "pr_number": 42, "title": "Add auth middleware", "priority_score": 78.5, "risk_level": "HIGH", "recommended_action": "Review immediately — blocks 3 tasks" },
  { "pr_number": 38, "title": "Update README", "priority_score": 12.0, "risk_level": "LOW", "recommended_action": "Low priority — no blocked tasks" }
]
```

#### Acceptance Criteria
- [ ] PRs ranked by computed priority score
- [ ] ML risk score from Task 16 integrated when available
- [ ] Most urgent PRs surfaced at top of review queue on dashboard
- [ ] Priority recalculates when new PRs arrive or data changes
- [ ] Recommended action string generated for each PR

#### Dependencies
Task 10 (ML foundation), Task 16 (PR risk model), Task 3 (GitHub PR data)

---

### Task 21 — Cross-Project Dependency Risk Detection
**Priority:** 🔵 MEDIUM | **Estimate:** —

#### Objective
Analyze relationships between repositories, services, and tickets. Detect when delays in one component cascade to downstream projects.

#### Deliverables
- `Backend/services/dependency_analyzer.py` — dependency graph builder
- `GET /api/dependencies/risks` — at-risk dependency chains
- Visual dependency graph on dashboard
- Proactive alerts for downstream teams

#### Acceptance Criteria
- [ ] Dependency relationships mapped across projects
- [ ] Cascading delay risks identified and flagged
- [ ] At-risk dependent teams notified before delay propagates

#### Dependencies
Task 9 (full CRUD), Task 12 (Jira integration for cross-project tickets)

---

### Task 22 — AI Sprint Retrospectives
**Priority:** 🔵 MEDIUM | **Estimate:** —

#### Objective
Auto-generate sprint retrospectives from activity data using Gemini API with real sprint context.

#### Deliverables
**Retrospectives:**
- `GET /api/retrospective?sprint={number}` — auto-generated summary
- Sections: accomplishments, blockers, inefficiencies, improvement suggestions
- Generated via Gemini using sprint activity as context

#### Acceptance Criteria
- [ ] Sprint retrospective generated from real sprint data
- [ ] Structured sections with actionable insights
- [ ] Accessible from the dashboard sprint view
- [ ] References actual tasks, PRs, and blockers from the sprint

#### Dependencies
Task 7 (AI + context), Task 9 (full data), Task 15 (sprint delay insights)

---

## Dependency Graph

```
Task 1 (Scaffolding)
  ├── Task 2 (LLM Chat)
  │     └── Task 7 (AI + Live Context) ──────────────────┐
  ├── Task 3 (GitHub Webhook)                              │
  │     ├── Task 11 (Slack)                                │
  │     ├── Task 12 (Jira)                                 │
  │     ├── Task 14 (WebSocket)                            │
  │     ├── Task 16 (PR Risk Model) ─── Task 20 (Review Prioritization)
  │     ├── Task 17 (CI/CD Failure Model)                  │
  │     └── Task 19 (Expertise Mapping)                    │
  ├── Task 4 (Risk Engine v0)                              │
  └── Task 5 (Supabase DB)                                 │
        ├── Task 6 (Risk + Live DB)                        │
        │     └── Task 14 (WebSocket)                      │
        └── Task 9 (Full CRUD) ────────────────────────────┤
              └── Task 10 (ML Foundation) ─────────────────┤
                    ├── Task 15 (Sprint Delay — XGBoost)   │
                    ├── Task 16 (PR Risk — Random Forest)  │
                    ├── Task 17 (CI/CD — Logistic Reg.)    │
                    ├── Task 18 (Sentiment — DistilBERT)   │
                    ├── Task 19 (Expertise — NetworkX)     │
                    └── Task 20 (Review Priority — Weighted)
                                                           │
  Task 8 (Git Tag v0.1) ← Task 2 + Task 4                 │
  Task 13 (Recommendations) ← Task 7 + Task 15 + Task 16  │
  Task 18 (Sentiment) ← Task 10 + Task 11 + Task 12       │
  Task 21 (Dependency Risk) ← Task 9 + Task 12            │
  Task 22 (Retros) ← Task 7 + Task 9 + Task 15
```

---

## ML Model Summary

| Task | Model | Algorithm | Input Source | API Endpoint |
|------|-------|-----------|-------------|--------------|
| 15 | Sprint Delay Prediction | XGBoost Classifier | Supabase + GitHub | `POST /api/ml/sprint-delay` |
| 16 | PR Risk Scoring | Random Forest | GitHub PR API | `POST /api/ml/pr-risk` |
| 17 | CI/CD Failure Forecast | Logistic Regression | GitHub + Build history | `POST /api/ml/cicd-risk` |
| 18 | Sentiment Analysis | DistilBERT (HuggingFace) | Slack / Jira / PR comments | `POST /api/ml/sentiment` |
| 19 | Expertise Mapping | NetworkX + TF-IDF | Commit history | `GET /api/ml/reviewer-suggest` |
| 20 | Review Prioritization | Weighted Scoring (rule-based) | PR metadata + ML risk | `GET /api/ml/pr-priority` |

---

## Priority Summary

| Priority | Tasks | Phase |
|----------|-------|-------|
| 🔴 **HIGHER** | 1, 2, 3, 4, 5 | Phase 0 — Demo Ready |
| 🟠 **HIGH** | 6, 7, 8 | Phase 1 — Release & Integration |
| 🔵 **MEDIUM** | 9, 10, 11, 12, 13, 14 | Phase 2 — Extended Features |
| 🔵 **MEDIUM** | 15, 16, 17, 18, 19, 20, 21, 22 | Phase 3 — ML Intelligence Layer |

---

## Environment Variables Reference

| Variable | Used By | Source |
|----------|---------|--------|
| `GEMINI_API_KEY` | Backend — LLM proxy | Google AI Studio (free tier) |
| `GITHUB_WEBHOOK_SECRET` | Backend — webhook validation | GitHub webhook settings |
| `SUPABASE_URL` | Backend — database client | Supabase project settings |
| `SUPABASE_ANON_KEY` | Backend — database client | Supabase project settings |
| `SUPABASE_SERVICE_ROLE_KEY` | Backend — RLS bypass (server only) | Supabase project settings |
| `VITE_API_BASE_URL` | Frontend — API base URL | Local: `http://localhost:8000` |

---

## Tech Stack Reference

| Category | Technology |
|----------|-----------|
| Frontend | React + Vite + Tailwind CSS |
| Backend API | FastAPI (Python) |
| Database | Supabase (PostgreSQL, free tier) |
| AI / LLM | Google Gemini API |
| ML — Classification | scikit-learn, XGBoost |
| ML — NLP | HuggingFace Transformers (DistilBERT), spaCy |
| ML — Graph Analysis | NetworkX, TF-IDF (scikit-learn) |
| ML — Serialization | joblib (.pkl files) |
| ML — Serving | FastAPI inline endpoints (no separate model server) |
| Model Storage | Supabase Storage (.pkl / .pt files) |
| Event Ingestion | GitHub Webhooks, Slack Events API, Jira Webhooks |
| Version Control | GitLab (with tagged releases) |
| Deployment | Local (demo) + cloud-ready (Render / Railway) |

---

## Commit Convention

All commits must follow [Conventional Commits](https://www.conventionalcommits.org/):

```
feat: <feature description>       # New feature
fix: <bug fix description>        # Bug fix
chore: <maintenance task>          # Build, deps, configs
docs: <documentation update>       # Docs only
test: <test addition/update>       # Tests only
refactor: <code restructure>       # No behavior change
```

---

## Testing Strategy

| Layer | Test Type | Tool | Coverage Target |
|-------|-----------|------|-----------------|
| Risk Engine | Unit tests | pytest | 100% scoring branches |
| API Routes | Integration tests | pytest + httpx | All endpoints |
| Webhook Handler | Integration test (mock payloads) | pytest | push + PR events |
| LLM Integration | Mock API test | pytest + respx | Response parsing |
| ML Models | Unit tests (predict, train, serialize) | pytest | All 6 models |
| ML Synthetic Data | Validation tests | pytest | Data shape, labels, distributions |
| ML API Endpoints | Integration tests | pytest + httpx | All /api/ml/* routes |
| Sentiment Pipeline | Mock HuggingFace test | pytest | Blocker + urgency detection |
| Frontend Components | Component tests | Vitest | Chat, RiskBadge, Feed |
| E2E | Smoke tests | Playwright | Happy path flows |

---

## Security Checklist

- [ ] API keys in `.env` files, never committed (`.gitignore` verified)
- [ ] `X-Hub-Signature-256` HMAC validation on all GitHub webhooks
- [ ] Supabase RLS enabled on all tables
- [ ] FastAPI CORS restricted to frontend origin in production
- [ ] Rate limiting on `/api/chat` to prevent LLM cost overrun
- [ ] No secrets in frontend bundle (`VITE_` prefix only for safe values)
- [ ] ML model files (`.pkl`, `.pt`) never committed to version control
- [ ] Serialized models loaded only from trusted sources (Supabase Storage)

---

*Generated from PRD v1.1 and TRD v1.1 with architectural patterns referenced from [Huly Platform](https://github.com/hcengineering/platform). Updated to include full ML model layer specifications: XGBoost, Random Forest, Logistic Regression, DistilBERT, NetworkX + TF-IDF, and weighted scoring.*
