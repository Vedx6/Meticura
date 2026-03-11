# Technical Requirements Document
## AI-Powered Project Risk & Insights Dashboard
### Sprint Intelligence Platform — Engineering Specification

**Version 1.0 | March 2026 | CONFIDENTIAL**

---

## 1. Technical Overview

This document defines the architecture, stack decisions, API contracts, data models, and implementation specifications for the AI-Powered Project Risk & Insights Dashboard.

| Attribute | Value |
|---|---|
| Frontend | React (existing) + Tailwind CSS |
| Backend API | FastAPI (Python) or Express.js (Node.js) |
| Database | Supabase (PostgreSQL, free tier) |
| AI / LLM | Google Gemini API or OpenAI GPT-4o-mini (free tier) |
| Event Ingestion | GitHub Webhooks, Slack Events API, Jira Webhooks |
| ML / NLP | Gemini API + open-source HuggingFace models |
| Version Control | GitLab (with tagged releases) |
| Deployment Target | Local (demo) + cloud-ready (Render / Railway) |

---

## 2. System Architecture

### 2.1 High-Level Architecture

The system follows a three-tier architecture:

- **Presentation Layer:** React frontend consuming REST APIs and WebSocket streams
- **Application Layer:** FastAPI backend handling business logic, risk computation, LLM proxying
- **Data Layer:** Supabase PostgreSQL for persistence + in-memory cache for real-time event feeds

### 2.2 Component Diagram

```
[React Frontend]
    |-- REST /api/*       --> [FastAPI Backend]
    |-- WebSocket         --> [Event Feed Service]

[FastAPI Backend]
    |-- /api/chat         --> [Gemini API / OpenAI]
    |-- /api/risk         --> [Risk Engine (in-process)]
    |-- /api/workload     --> [Supabase PostgreSQL]
    |-- /webhook/github   --> [GitHub Webhook Receiver]

[GitHub]  --push/PR events--> /webhook/github --> [In-Memory Event Store]
```

---

## 3. Priority Technical Specifications (Tasks 1–5)

> **Tasks 1–5 are CRITICAL / HIGH PRIORITY** and must be production-ready before Mentoring Round 1.

---

### 3.1 Task 1 — LLM Integration (AI Assistant)
**Priority: 🔴 CRITICAL**

#### Implementation

Add a `fetch()` call from the existing chat widget to the Gemini or OpenAI completions endpoint. No backend proxy required for v0 — call the API directly from the frontend using environment variables.

#### API Endpoints

```
POST https://generativelanguage.googleapis.com/v1beta/models/gemini-pro:generateContent
  OR
POST https://api.openai.com/v1/chat/completions
```

#### Request Schema

```json
// Gemini
{
  "contents": [{ "parts": [{ "text": "<system_context>\n<user_question>" }] }]
}

// OpenAI
{
  "model": "gpt-4o-mini",
  "messages": [
    { "role": "system", "content": "<sprint_data_context>" },
    { "role": "user", "content": "<user_question>" }
  ]
}
```

#### System Prompt Template

```
You are a sprint intelligence assistant. Current sprint data:
- Open PRs: {pr_count}
- Blocked tasks: {blocked_count}
- Team workload: {workload_json}
Answer questions about this sprint concisely.
```

#### Environment Variables

```
VITE_GEMINI_API_KEY=<key>   # or VITE_OPENAI_API_KEY
```

---

### 3.2 Task 2 — Live GitHub Webhook Integration
**Priority: 🔴 CRITICAL**

#### Endpoint Specification

```
POST /webhook/github
Headers: X-GitHub-Event, X-Hub-Signature-256
Body: GitHub push or pull_request webhook payload (JSON)
```

#### Processing Logic

```python
events = []  # in-memory store (list, max 50)

@app.post('/webhook/github')
async def github_webhook(request: Request):
    event_type = request.headers.get('X-GitHub-Event')
    payload = await request.json()
    event = {
        "type": event_type,
        "repo": payload["repository"]["name"],
        "actor": payload["sender"]["login"],
        "timestamp": datetime.utcnow().isoformat(),
        "summary": build_summary(event_type, payload)
    }
    events.insert(0, event)
    if len(events) > 50: events.pop()
    return {'status': 'ok'}
```

#### Frontend Polling

```
GET /api/events  ->  returns events[] array
```

Frontend polls `/api/events` every 5 seconds and renders the latest event in the AI Insights Feed component.

#### GitHub Webhook Config

- Payload URL: `http://<ngrok-url>/webhook/github`
- Content type: `application/json`
- Events: `push`, `pull_request`
- Secret: stored in `GITHUB_WEBHOOK_SECRET` env var

---

### 3.3 Task 3 — Predictive Risk Engine
**Priority: 🔴 CRITICAL**

#### Risk Scoring Algorithm (v0)

```python
def compute_risk(open_prs: int, blocked_tasks: int, total_tasks: int) -> dict:
    score = 0
    if open_prs > 3: score += 40
    if blocked_tasks > 2: score += 40
    if total_tasks > 0:
        blocked_pct = blocked_tasks / total_tasks
        if blocked_pct > 0.3: score += 20
    if score >= 60:
        return {"level": "HIGH", "color": "RED", "score": score}
    elif score >= 30:
        return {"level": "MEDIUM", "color": "YELLOW", "score": score}
    else:
        return {"level": "LOW", "color": "GREEN", "score": score}
```

#### API Endpoint

```
GET /api/risk
Response: { level: 'HIGH'|'MEDIUM'|'LOW', color: 'RED'|'YELLOW'|'GREEN', score: number, reasons: string[] }
```

#### Frontend Badge

```jsx
// React component
const colors = { RED: '#C0392B', YELLOW: '#F39C12', GREEN: '#27AE60' }
<span style={{ background: colors[risk.color] }}>{risk.level}</span>
```

---

### 3.4 Task 4 — Supabase Database Persistence
**Priority: 🟠 HIGH**

#### Database Schema

```sql
-- Supabase SQL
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

#### API Routes

```
GET  /api/workload              # Read all team members' workload
POST /api/workload              # Upsert workload array on page load
GET  /api/projects              # List all projects
POST /api/projects              # Create project
GET  /api/projects/{id}/tasks   # List tasks for project
```

#### Supabase Setup

- Create free Supabase project at supabase.com
- Run schema SQL in Supabase SQL editor
- Store `SUPABASE_URL` and `SUPABASE_ANON_KEY` in `.env`
- Use `supabase-py` (Python) or `@supabase/supabase-js` (Node) client

---

### 3.5 Task 5 — GitLab Tagging & Release Protocol
**Priority: 🟠 HIGH**

#### Tagging Commands

```bash
# Verify both conditions met first:
# 1. LLM chat returns live response
# 2. Risk badge visible on dashboard

git add -A
git commit -m "feat: live LLM chat + risk engine — v0.1 ready"
git tag v0.1
git push origin main
git push origin v0.1
```

#### Commit Message Convention

```
feat: <feature description>
fix: <bug fix description>
chore: <maintenance task>
docs: <documentation update>
```

Use conventional commits throughout to demonstrate velocity and structured development history.

---

## 4. Extended Technical Specifications

### 4.1 FastAPI Backend Structure

```
project/
  backend/
    main.py              # FastAPI app entry
    routers/
      chat.py            # /api/chat -> Gemini proxy
      risk.py            # /api/risk -> Risk Engine
      workload.py        # /api/workload -> Supabase
      events.py          # /api/events + /webhook/github
    services/
      risk_engine.py     # Risk scoring logic
      llm_client.py      # Gemini/OpenAI wrapper
      db.py              # Supabase client
    models/
      schemas.py         # Pydantic models
    .env                 # API keys (gitignored)
```

### 4.2 ML/NLP Pipeline (Phase 2)

- Use HuggingFace transformers for sentiment analysis on PR descriptions and commit messages
- Integrate Gemini API for advanced contextual risk reasoning
- Model: `distilbert-base-uncased-finetuned-sst-2-english` for quick sentiment scoring
- PR metadata features: file count changed, LOC delta, contributor seniority score, test coverage delta

### 4.3 Real-Time Architecture (Phase 2)

| Source | Method | Frequency | Store |
|---|---|---|---|
| GitHub | Webhook POST | On event | In-memory + DB |
| Slack | Events API subscription | On message | DB |
| Jira | Webhook POST | On ticket change | DB |
| Frontend polling | GET /api/events | Every 5s | Read from memory |

### 4.4 Developer Expertise Mapping (Phase 3)

```json
GET /api/experts?module=auth
Response:
{
  "module": "auth",
  "top_contributors": [
    { "username": "alice", "commits": 42, "pr_reviews": 15, "bug_fixes": 8, "score": 95 }
  ]
}
```

### 4.5 CI/CD Failure Forecasting (Phase 3)

```
Features used for failure prediction model:
  - files_changed_count
  - dependency_updates_count
  - test_file_modification_ratio
  - historical_failure_rate (last 10 builds)
  - config_files_changed (bool)
  - contributor_experience_score

Model: Logistic Regression (scikit-learn) -> failure_probability float [0,1]
Threshold: > 0.7 -> HIGH risk, alert before triggering pipeline
```

---

## 5. Security Requirements

| Concern | Mitigation |
|---|---|
| API Keys | Stored in `.env` files, never committed to GitLab. CI uses secret variables. |
| Webhook Validation | Verify `X-Hub-Signature-256` HMAC on all GitHub webhook requests |
| Supabase RLS | Enable Row Level Security on all tables; use service role key only server-side |
| CORS | Restrict FastAPI CORS to frontend origin only in production |
| Rate Limiting | Implement per-IP rate limiting on `/api/chat` to prevent LLM cost overrun |

---

## 6. Testing Requirements

| Layer | Test Type | Tool | Coverage Target |
|---|---|---|---|
| Risk Engine | Unit tests | pytest | 100% of scoring branches |
| API Routes | Integration tests | pytest + httpx | All endpoints |
| Webhook Handler | Integration test with mock payload | pytest | push + PR events |
| LLM Integration | Mock API test | pytest + respx | Response parsing |
| Frontend | Component tests | Vitest / Jest | Chat + Risk Badge |

---

## 7. Deployment Specification

### 7.1 Local Demo Setup

```bash
# Backend
cd backend && pip install -r requirements.txt
uvicorn main:app --reload --port 8000

# Expose webhook locally
ngrok http 8000
# -> set as GitHub webhook URL

# Frontend
cd frontend && npm install && npm run dev
```

### 7.2 Environment Variables

| Variable | Used By | Source |
|---|---|---|
| `GEMINI_API_KEY` | Backend LLM proxy | Google AI Studio (free) |
| `GITHUB_WEBHOOK_SECRET` | Webhook validation | GitHub webhook settings |
| `SUPABASE_URL` | Database client | Supabase project settings |
| `SUPABASE_ANON_KEY` | Database client | Supabase project settings |
| `VITE_API_BASE_URL` | React frontend | Local: http://localhost:8000 |
