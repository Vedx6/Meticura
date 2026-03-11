# Execution Plan — Meticura
## AI-Powered Project Risk & Insights Dashboard
### Task-Wise Implementation Roadmap

**Version 1.0 | March 2026**

> Reference architecture: [Huly Platform (hcengineering/platform)](https://github.com/hcengineering/platform) — an open-source, all-in-one project management platform built with TypeScript, Svelte, and a modular microservices architecture. Key patterns borrowed: plugin-based extensibility, typed API client layer, service-oriented backend decomposition, monorepo structure with clear separation between models, server-plugins, and services.

---

## Overview

This plan breaks the PRD and TRD into **18 discrete, sequentially executable tasks** grouped into four phases. Tasks 1–5 are marked **HIGHER PRIORITY** and must be completed before the first mentoring evaluation.

Each task includes: objective, deliverables, acceptance criteria, technical notes, and dependencies.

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
    services/
      __init__.py
      risk_engine.py
      llm_client.py
      db.py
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
The Huly Platform uses a monorepo managed by Rush.js with clear directory separation: `models/` for data schemas, `server-plugins/` for backend logic, `plugins/` for frontend extensions, and `services/` for standalone microservices. We adopt a simplified version of this pattern: `models/schemas.py` for Pydantic models, `routers/` for API endpoints, `services/` for business logic, and `components/` on the frontend.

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

### Task 10 — Advanced Predictive Risk Engine (ML + Gemini)
**Priority:** 🔵 MEDIUM | **Estimate:** —

#### Objective
Upgrade the rule-based risk engine with NLP sentiment analysis and Gemini-powered contextual reasoning.

#### Deliverables
- HuggingFace `distilbert-base-uncased-finetuned-sst-2-english` for sentiment scoring on PR descriptions and commit messages
- Gemini API call for contextual risk reasoning given sprint data
- PR Risk Prediction: analyze PR metadata (files changed, LOC delta, test coverage)
- Enhanced `risk_engine.py` combining rule-based + ML scores

#### Acceptance Criteria
- [ ] Each PR gets an individual risk score based on metadata + sentiment
- [ ] Sprint-level risk combines rule-based thresholds with ML signals
- [ ] High-risk PRs highlighted for review before merge

#### Dependencies
Task 4 (v0 risk engine), Task 6 (live data integration)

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
Task 7 (AI + live context), Task 10 (advanced risk)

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

## Phase 3 — Intelligence Layer (Tasks 15–18)

> **Goal:** Build advanced intelligence features: CI/CD forecasting, expertise mapping, cross-project risk, and AI retrospectives.

---

### Task 15 — CI/CD Failure Forecasting
**Priority:** 🔵 MEDIUM | **Estimate:** —

#### Objective
Analyze historical build results alongside commit-level signals to predict build failure probability.

#### Deliverables
- `Backend/services/cicd_forecaster.py` — Logistic Regression model (scikit-learn)
- Features: `files_changed_count`, `dependency_updates_count`, `test_file_modification_ratio`, `historical_failure_rate`, `config_files_changed`, `contributor_experience_score`
- `GET /api/builds/forecast` — returns failure probability per upcoming build
- Alert threshold: probability > 0.7 → HIGH risk notification

#### Acceptance Criteria
- [ ] Failure probability score generated per build
- [ ] High-risk builds flagged before pipeline trigger
- [ ] Model retrained on new build results periodically

#### Dependencies
Task 3 (GitHub events for commit data), Task 9 (full data persistence)

---

### Task 16 — Developer Expertise Mapping
**Priority:** 🔵 MEDIUM | **Estimate:** —

#### Objective
Build a knowledge map from commit history, PR ownership, code reviews, and bug fixes to auto-recommend reviewers and debug experts.

#### Deliverables
- `Backend/services/expertise_mapper.py` — scoring engine
- `GET /api/experts?module={module}` — top contributors for a module
- Auto-suggest reviewers per PR based on expertise scores
- Expertise visualization on team dashboard

#### API Contract
```
GET /api/experts?module=auth
Response: {
  "module": "auth",
  "top_contributors": [
    { "username": "alice", "commits": 42, "pr_reviews": 15, "bug_fixes": 8, "score": 95 }
  ]
}
```

#### Acceptance Criteria
- [ ] Expertise scores computed from real commit/PR data
- [ ] Reviewer auto-suggestion functional on PR creation
- [ ] Module-level expertise queryable

#### Dependencies
Task 3 (GitHub data), Task 9 (persistence)

---

### Task 17 — Cross-Project Dependency Risk Detection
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

### Task 18 — AI Sprint Retrospectives & Smart Review Prioritization
**Priority:** 🔵 MEDIUM | **Estimate:** —

#### Objective
Auto-generate sprint retrospectives from activity data and implement smart PR review prioritization.

#### Deliverables
**Retrospectives:**
- `GET /api/retrospective?sprint={number}` — auto-generated summary
- Sections: accomplishments, blockers, inefficiencies, improvement suggestions
- Generated via Gemini using sprint activity as context

**Review Prioritization:**
- `GET /api/reviews/prioritized` — PRs ranked by urgency
- Priority score factors: PR age, code change size, dependent tasks, review assignment status
- Most urgent PRs surfaced at top of review queue

#### Acceptance Criteria
- [ ] Sprint retrospective generated from real sprint data
- [ ] Structured sections with actionable insights
- [ ] PR priority queue reduces review bottlenecks
- [ ] Both features accessible from the dashboard

#### Dependencies
Task 7 (AI + context), Task 9 (full data), Task 10 (advanced risk)

---

## Dependency Graph

```
Task 1 (Scaffolding)
  ├── Task 2 (LLM Chat)
  │     └── Task 7 (AI + Live Context) ──────┐
  ├── Task 3 (GitHub Webhook)                 │
  │     ├── Task 11 (Slack)                   │
  │     ├── Task 12 (Jira)                    │
  │     ├── Task 14 (WebSocket)               │
  │     ├── Task 15 (CI/CD Forecast)          │
  │     └── Task 16 (Expertise Mapping)       │
  ├── Task 4 (Risk Engine v0)                 │
  │     └── Task 10 (Advanced Risk ML) ───────┤
  └── Task 5 (Supabase DB)                    │
        ├── Task 6 (Risk + Live DB)           │
        │     └── Task 14 (WebSocket)         │
        └── Task 9 (Full CRUD) ───────────────┤
              ├── Task 15 (CI/CD Forecast)    │
              ├── Task 16 (Expertise)         │
              └── Task 17 (Dependencies)      │
                                              │
  Task 8 (Git Tag v0.1) ← Task 2 + Task 4    │
  Task 13 (Recommendations) ← Task 7 + Task 10
  Task 18 (Retros + Reviews) ← Task 7 + Task 9 + Task 10
```

---

## Priority Summary

| Priority | Tasks | Phase |
|----------|-------|-------|
| 🔴 **HIGHER** | 1, 2, 3, 4, 5 | Phase 0 — Demo Ready |
| 🟠 **HIGH** | 6, 7, 8 | Phase 1 — Release & Integration |
| 🔵 **MEDIUM** | 9, 10, 11, 12, 13, 14 | Phase 2 — Extended Features |
| 🔵 **MEDIUM** | 15, 16, 17, 18 | Phase 3 — Intelligence Layer |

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

---

*Generated from PRD v1.0 and TRD v1.0 with architectural patterns referenced from [Huly Platform](https://github.com/hcengineering/platform).*
