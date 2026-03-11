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
| ML / NLP | scikit-learn, HuggingFace Transformers, spaCy, XGBoost |
| ML Serving | FastAPI ML endpoints (inline, no separate model server for v0) |
| Model Storage | Supabase Storage (serialized .pkl / .pt model files) |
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
    |-- /api/ml/*         --> [ML Model Layer]
    |-- /api/workload     --> [Supabase PostgreSQL]
    |-- /webhook/github   --> [GitHub Webhook Receiver]

[ML Model Layer]
    |-- sprint_delay_model.pkl     (XGBoost Classifier)
    |-- pr_risk_model.pkl          (Random Forest)
    |-- cicd_failure_model.pkl     (Logistic Regression)
    |-- sentiment_pipeline         (HuggingFace DistilBERT)
    |-- expertise_graph            (NetworkX + TF-IDF)

[GitHub]  --push/PR events--> /webhook/github --> [In-Memory Event Store]
[Slack]   --messages------->  /webhook/slack  --> [DB + Sentiment Pipeline]
[Jira]    --ticket events-->  /webhook/jira   --> [DB + Blocker Detector]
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

### 4.2 ML Model Specifications

---

#### 4.2.1 Sprint Delay Prediction Model
**Purpose:** Predict whether the current sprint will be delayed before it happens.

**Model:** XGBoost Classifier (`xgboost.XGBClassifier`)

**Input Features:**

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

**Output:** `{ "delayed": true/false, "probability": 0.82, "confidence": "HIGH" }`

**Training Data:** Historical sprint records (seed with 200+ synthetic samples for v0)

**Threshold:** probability > 0.65 → predict delay

```python
from xgboost import XGBClassifier
import joblib

model = XGBClassifier(n_estimators=100, max_depth=4, learning_rate=0.1)
model.fit(X_train, y_train)
joblib.dump(model, 'models/sprint_delay_model.pkl')

# Inference
def predict_sprint_delay(features: dict) -> dict:
    model = joblib.load('models/sprint_delay_model.pkl')
    X = pd.DataFrame([features])
    prob = model.predict_proba(X)[0][1]
    return {"delayed": prob > 0.65, "probability": round(prob, 2)}
```

**API Endpoint:**
```
POST /api/ml/sprint-delay
Body: { sprint_id: string }
Response: { delayed: bool, probability: float, top_risk_factors: string[] }
```

---

#### 4.2.2 PR Risk Prediction Model
**Purpose:** Score every pull request with a risk level before it is merged.

**Model:** Random Forest Classifier (`sklearn.ensemble.RandomForestClassifier`)

**Input Features:**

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

**Output:** `{ "risk": "HIGH"/"MEDIUM"/"LOW", "score": 0-100, "reasons": [...] }`

**Risk Rules (v0 hard-coded fallback):**
```python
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

**API Endpoint:**
```
POST /api/ml/pr-risk
Body: { pr_number: int, repo: string }
Response: { risk: string, score: int, reasons: string[], reviewer_suggestion: string }
```

---

#### 4.2.3 CI/CD Failure Forecasting Model
**Purpose:** Predict whether an upcoming build will fail before it runs.

**Model:** Logistic Regression (`sklearn.linear_model.LogisticRegression`)

**Input Features:**

| Feature | Type | Source |
|---|---|---|
| `files_changed_count` | int | GitHub commit API |
| `dependency_updates_count` | int | Diff parser |
| `test_file_modification_ratio` | float | files_changed / total |
| `config_files_changed` | bool | .yml, .env, Dockerfile detected |
| `historical_failure_rate` | float | Last 10 builds pass/fail ratio |
| `contributor_experience_score` | float | Commit count normalized 0–1 |
| `time_since_last_green_build` | int | Hours since last passing build |

**Output:** `{ "will_fail": true/false, "probability": 0.78 }`

```python
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
import joblib

scaler = StandardScaler()
X_scaled = scaler.fit_transform(X_train)
model = LogisticRegression(max_iter=500)
model.fit(X_scaled, y_train)

joblib.dump(model, 'models/cicd_failure_model.pkl')
joblib.dump(scaler, 'models/cicd_scaler.pkl')
```

**API Endpoint:**
```
POST /api/ml/cicd-risk
Body: { commit_sha: string, repo: string }
Response: { will_fail: bool, probability: float, risk_signals: string[] }
```

---

#### 4.2.4 Sentiment Analysis — Slack & Jira NLP
**Purpose:** Detect team stress, hidden blockers, and misalignment from communication channels.

**Model:** HuggingFace `distilbert-base-uncased-finetuned-sst-2-english`

```python
from transformers import pipeline

sentiment_pipeline = pipeline(
    "sentiment-analysis",
    model="distilbert-base-uncased-finetuned-sst-2-english"
)

def analyse_message(text: str) -> dict:
    result = sentiment_pipeline(text[:512])[0]
    return {
        "sentiment": result["label"],       # POSITIVE / NEGATIVE
        "confidence": result["score"],
        "is_blocker": detect_blocker_keywords(text),
        "urgency": detect_urgency(text)
    }

BLOCKER_KEYWORDS = ["blocked", "stuck", "can't proceed", "waiting on", "dependency"]
URGENCY_KEYWORDS = ["urgent", "asap", "deadline", "critical", "breaking"]

def detect_blocker_keywords(text: str) -> bool:
    return any(kw in text.lower() for kw in BLOCKER_KEYWORDS)
```

**API Endpoint:**
```
POST /api/ml/sentiment
Body: { text: string, source: "slack"|"jira"|"pr_comment" }
Response: { sentiment: string, confidence: float, is_blocker: bool, urgency: bool }
```

---

#### 4.2.5 Developer Expertise Mapping
**Purpose:** Build a knowledge graph from contribution history to recommend the best reviewer for each PR.

**Approach:** TF-IDF on commit messages + module ownership scoring via NetworkX graph

```python
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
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

**API Endpoint:**
```
GET /api/ml/reviewer-suggest?pr_number=42&repo=my-repo
Response: { suggested_reviewer: string, confidence_score: float, expertise_modules: string[] }
```

---

#### 4.2.6 Smart Review Prioritization
**Purpose:** Rank open PRs by urgency so the most critical ones are reviewed first.

**Model:** Weighted scoring formula (rule-based, no training required for v0)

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
    # ML risk score from PR Risk Model
    score += pr.get('ml_risk_score', 0) * 0.25
    return round(score, 2)
```

**API Endpoint:**
```
GET /api/ml/pr-priority?repo=my-repo
Response: [{ pr_number, title, priority_score, risk_level, recommended_action }]
```

---

### 4.3 ML Model Training Pipeline

#### Data Sources for Training

| Model | Training Data | Min Samples |
|---|---|---|
| Sprint Delay | Historical sprint records + synthetic | 200 sprints |
| PR Risk | Merged PR metadata + post-merge bug count | 500 PRs |
| CI/CD Failure | Build history + commit metadata | 300 builds |
| Sentiment | Labelled Slack/Jira messages | 1000 messages |
| Expertise Map | Commit + PR history | All available |

#### Synthetic Data Generation (v0 Bootstrap)

Since real historical data may not exist at project start, seed training with synthetic data:

```python
import numpy as np
import pandas as pd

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
    # Label: delayed if high blockers + low days remaining
    df['delayed'] = (
        (df['blocked_tasks_count'] / df['total_tasks'] > 0.25) &
        (df['days_remaining_in_sprint'] < 3)
    ).astype(int)
    return df
```

#### Model Retraining Schedule

| Trigger | Action |
|---|---|
| Every sprint completion | Retrain sprint delay model with new data point |
| Every 50 PR merges | Retrain PR risk model |
| Every 20 builds | Retrain CI/CD failure model |
| On demand via API | `POST /api/ml/retrain?model=sprint_delay` |

---

### 4.4 Real-Time Architecture (Phase 2)

| Source | Method | Frequency | Store |
|---|---|---|---|
| GitHub | Webhook POST | On event | In-memory + DB |
| Slack | Events API subscription | On message | DB |
| Jira | Webhook POST | On ticket change | DB |
| Frontend polling | GET /api/events | Every 5s | Read from memory |

### 4.5 Developer Expertise Mapping (Phase 3)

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

### 4.6 CI/CD Failure Forecasting (Phase 3)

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
