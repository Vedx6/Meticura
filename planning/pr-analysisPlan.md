# PR Analysis — Detailed Execution Plan

## `/pr-analysis` — Pull Request Priority Analysis & Reallocation Engine

---

## 1. Executive Summary

Build a full-stack **PR Priority Analysis** page (`/pr-analysis`) that computes personalized priority scores for pull requests within a project, ranks them in a review queue, and **recommends reviewer/task reallocation** when bottlenecks or imbalances are detected. The feature combines a **dedicated ML model** (trained on project-specific PR data), a **rule-based scoring layer**, and **LLM-powered reallocation recommendations** to help teams focus on what matters most.

---

## 2. Feature Scope

| Capability | Description |
|---|---|
| **PR Priority Scoring** | Multi-signal priority score (0–1) computed per PR using ML + rules |
| **Personalized per Project** | Scores adapt to each project's patterns (file hotspots, team size, historical merge velocity) |
| **Priority Queue Dashboard** | Ranked list of all open PRs sorted by priority, with badges (URGENT / REVIEW SOON / NORMAL) |
| **Reallocation Recommendations** | AI-generated suggestions to redistribute PR review load and reassign blocked PRs |
| **Drill-Down Detail View** | Per-PR breakdown: risk score, priority factors, reviewer match, reallocation reasoning |
| **Real-Time Updates** | WebSocket push when a new PR is scored or reallocation is triggered |
| **Custom ML Model** | Separate `pr_priority_model.pkl` trained on project-specific MR data |

---

## 3. Architecture Overview

```
┌────────────────────────────────────────────────────────────────┐
│                    Frontend  (/pr-analysis)                     │
│  ┌──────────┐  ┌──────────────┐  ┌───────────────────────────┐ │
│  │ Priority  │  │ PR Detail    │  │ Reallocation Panel        │ │
│  │ Queue     │  │ Drill-Down   │  │ (AI Suggestions)          │ │
│  └─────┬────┘  └──────┬───────┘  └────────────┬──────────────┘ │
└────────┼──────────────┼───────────────────────┼────────────────┘
         │              │                       │
    ─────┴──────────────┴───────────────────────┴─────  HTTP / WS
         │              │                       │
┌────────┼──────────────┼───────────────────────┼────────────────┐
│        ▼              ▼                       ▼     Backend    │
│  ┌───────────────────────────────────────────────────────────┐ │
│  │           /api/v1/pr-analysis/*  (FastAPI Router)         │ │
│  └──────────────────────┬────────────────────────────────────┘ │
│                         │                                      │
│  ┌──────────────────────┴────────────────────────────────────┐ │
│  │              PR Analysis Service                          │ │
│  │  ┌──────────────┐  ┌──────────────┐  ┌────────────────┐  │ │
│  │  │ Priority     │  │ Risk Engine  │  │ Reallocation   │  │ │
│  │  │ Scorer       │  │ (existing)   │  │ Engine         │  │ │
│  │  └──────┬───────┘  └──────┬───────┘  └───────┬────────┘  │ │
│  │         │                 │                   │           │ │
│  │  ┌──────┴─────────────────┴───────────────────┴────────┐  │ │
│  │  │         PR Priority ML Model (dedicated)            │  │ │
│  │  │    pr_priority_model.pkl + pr_priority_scaler.pkl   │  │ │
│  │  └─────────────────────────────────────────────────────┘  │ │
│  └───────────────────────────────────────────────────────────┘ │
│                         │                                      │
│           ┌─────────────┴──────────────┐                       │
│           │     Supabase PostgreSQL     │                       │
│           │  pr_priority_scores (new)   │                       │
│           │  pr_reallocation_log (new)  │                       │
│           │  pr_priority_model_meta     │                       │
│           └────────────────────────────┘                       │
└────────────────────────────────────────────────────────────────┘
```

---

## 4. Existing Assets Inventory

Before building, the following already exists and **must be reused/extended** (not duplicated):

### 4.1 ML Pipeline (Backend/ml/ + Backend/data_collection/)

| Asset | Location | What It Does | How We Use It |
|---|---|---|---|
| Ensemble Trainer | `data_collection/ensemble_trainer.py` | Trains 5-classifier soft-voting ensemble (RF, GB, LR, SVM, XGB) | **Fork feature set & training loop** for priority-specific model |
| Dataset Pipeline | `data_collection/dataset_pipeline.py` | Converts raw GitLab MR data → ML-ready DataFrame with percentile-based auto-labeling | **Extend** with priority-specific features |
| GitLab Scraper | `data_collection/gitlab_scraper.py` | Scrapes MR data from GitLab REST API (files, lines, reviewers, deps, hours_open) | **Reuse as-is** for data collection |
| Seed Data | `ml/seed_data.py` | 10K synthetic MR generator | **Extend** to generate priority labels |
| Scraped Dataset | `ml/scraped_dataset.csv` | Real GitLab MR data | **Augment** with priority columns |

### 4.2 Services Layer

| Asset | Location | What It Does | How We Use It |
|---|---|---|---|
| Risk Engine | `services/risk_engine.py` | `compute_pr_risk()` → rule-based + ML risk score per PR | **Call directly** as one input to priority scoring |
| Priority Service | `services/priority_service.py` | `compute_priority(risk_score, hours, deps)` → priority 0–1 | **Replace** with enhanced multi-signal version |
| Suggestion Engine | `services/suggestion_engine.py` | Rule-based + LLM reallocation suggestions | **Extend** with PR-specific reallocation logic |
| LLM Client | `services/llm_client.py` | Gemini API wrapper with context injection | **Reuse** for reallocation reasoning |
| GitLab Integration | `services/gitlab_integration.py` | Full GitLab API wrapper (MRs, contributors, events) | **Reuse** for live PR data |

### 4.3 API Layer

| Asset | Location | What It Does | How We Use It |
|---|---|---|---|
| Risk Router | `routers/risk.py` | `/risk/pr/{pr_number}`, `/risk/pr-summary` | **Reference pattern** for new router |
| Analytics Router | `routers/analytics.py` | `/analytics/overview`, velocity, churn | **Reference pattern** for dashboard data |
| Risk Schemas | `models/risk_schemas.py` | `PRRiskScore`, `RiskResult` Pydantic models | **Extend** with priority schemas |

### 4.4 Database

| Table | Purpose | Column of Interest |
|---|---|---|
| `pr_risk_scores` | Per-PR risk data | risk_score, priority_score, reasons, files_changed, author |
| `team_workload` | Member task/PR/blocked counts | pr_count, blocked_count, expertise_score |
| `gitlab_events` | Raw event stream | files_changed, lines_added, dependencies_changed |
| `knowledge_map` | Developer expertise per file path | expertise_score, commit_count, tech_stack |
| `expertise_scores` | Per-contributor expertise | expertise_score, module, repo_full_name |
| `reviewer_suggestions` | Historical reviewer picks | suggested_reviewer, was_accepted |

### 4.5 Frontend

| Asset | Location | What It Does | How We Use It |
|---|---|---|---|
| PRList / PRCard | `components/PRList/` | Basic PR event list | **Extend or build alongside** |
| RiskBadge | `components/RiskBadge/` | Risk level badge UI | **Reuse** for priority badge |
| Analytics Dashboard | `components/Analytics/` | Chart patterns (Recharts) | **Copy pattern** for priority charts |
| Sidebar | `components/Sidebar/Sidebar.jsx` | Navigation items | **Add** `/pr-analysis` nav entry |
| API Service | `services/api.js` | Axios client with auth interceptor | **Reuse** |

---

## 5. New Database Tables

### 5.1 `pr_priority_scores`

Stores computed priority for each PR, updated on every score event.

```sql
CREATE TABLE IF NOT EXISTS pr_priority_scores (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    pr_number INTEGER NOT NULL,
    pr_title TEXT,
    pr_url TEXT,
    repository TEXT NOT NULL,
    project_id INTEGER,
    author TEXT,
    reviewers JSONB DEFAULT '[]',

    -- Scoring
    priority_score FLOAT NOT NULL,            -- 0.0 – 1.0
    priority_badge TEXT NOT NULL,              -- URGENT | REVIEW SOON | NORMAL
    risk_score FLOAT,                         -- from risk engine (0–100)
    risk_level TEXT,                           -- HIGH | MEDIUM | LOW
    ml_priority_probability FLOAT,            -- raw ML model output
    
    -- Feature snapshot (for explainability & retraining)
    files_changed INTEGER DEFAULT 0,
    lines_added INTEGER DEFAULT 0,
    lines_deleted INTEGER DEFAULT 0,
    dependencies_changed BOOLEAN DEFAULT FALSE,
    has_tests BOOLEAN DEFAULT FALSE,
    reviewer_count INTEGER DEFAULT 0,
    hours_open FLOAT DEFAULT 0,
    author_experience FLOAT DEFAULT 0.5,
    review_comments INTEGER DEFAULT 0,
    target_branch TEXT,
    labels JSONB DEFAULT '[]',
    
    -- Score breakdown
    breakdown JSONB DEFAULT '{}',             -- { risk_component, staleness_component, ... }
    reasons JSONB DEFAULT '[]',
    
    -- Reallocation
    reallocation_suggested BOOLEAN DEFAULT FALSE,
    reallocation_type TEXT,                   -- reviewer_reassign | task_offload | split_pr | escalate
    reallocation_details JSONB DEFAULT '{}',
    
    -- Metadata
    scored_at TIMESTAMPTZ DEFAULT NOW(),
    org_id UUID,
    is_open BOOLEAN DEFAULT TRUE,
    merged_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Fast lookups
CREATE INDEX idx_pr_priority_org ON pr_priority_scores(org_id);
CREATE INDEX idx_pr_priority_repo ON pr_priority_scores(repository);
CREATE INDEX idx_pr_priority_score ON pr_priority_scores(priority_score DESC);
CREATE INDEX idx_pr_priority_open ON pr_priority_scores(is_open) WHERE is_open = TRUE;
```

### 5.2 `pr_reallocation_log`

Audit trail of reallocation recommendations.

```sql
CREATE TABLE IF NOT EXISTS pr_reallocation_log (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    pr_number INTEGER NOT NULL,
    repository TEXT NOT NULL,
    reallocation_type TEXT NOT NULL,           -- reviewer_reassign | task_offload | split_pr | escalate
    current_assignee TEXT,
    suggested_assignee TEXT,
    reason TEXT,
    ai_explanation TEXT,                       -- LLM-generated reasoning
    confidence FLOAT,                         -- 0.0 – 1.0
    was_accepted BOOLEAN,
    org_id UUID,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

### 5.3 `pr_priority_model_meta`

Tracks model versions, accuracy, and retraining history.

```sql
CREATE TABLE IF NOT EXISTS pr_priority_model_meta (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    model_version TEXT NOT NULL,
    accuracy FLOAT,
    f1_score FLOAT,
    auc_score FLOAT,
    training_samples INTEGER,
    feature_columns JSONB,
    trained_at TIMESTAMPTZ DEFAULT NOW(),
    model_path TEXT,
    is_active BOOLEAN DEFAULT TRUE
);
```

---

## 6. Dedicated ML Model: `pr_priority_model`

### 6.1 Why a Separate Model

The existing ensemble in `data_collection/ensemble_trainer.py` predicts **binary risk** (HIGH vs LOW). PR priority analysis requires a **regression/multi-class** output that ranks PRs relative to each other within a project. We need:

- **Continuous priority score** (0–1) not binary classification
- **Project-specific normalization** (a 20-file PR is normal in a monorepo, risky in a microservice)
- **Temporal features** (staleness, day-of-week, sprint phase) not in the risk model
- **Reviewer load features** (how busy is the assigned reviewer?) not in the risk model

### 6.2 Feature Set (18 features)

| # | Feature | Source | Type |
|---|---|---|---|
| 1 | `files_changed` | GitLab API / webhook | int |
| 2 | `lines_added` | GitLab API | int |
| 3 | `lines_deleted` | GitLab API | int |
| 4 | `churn_ratio` | `lines_added / max(lines_deleted, 1)` | float |
| 5 | `deps_updated` | File-name heuristic (package.json, requirements.txt, etc.) | bool→int |
| 6 | `has_tests` | File-name heuristic (*test*, *spec*) | bool→int |
| 7 | `reviewer_count` | GitLab API | int |
| 8 | `review_comment_count` | GitLab API (notes) | int |
| 9 | `hours_open` | `(now - created_at).total_hours` | float |
| 10 | `unique_extensions` | Count distinct file extensions | int |
| 11 | `author_experience` | `knowledge_map.expertise_score` for author | float (0–1) |
| 12 | `reviewer_load` | Sum of `team_workload.pr_count` for assigned reviewers | int |
| 13 | `target_is_main` | `target_branch in ('main', 'master', 'production')` | bool→int |
| 14 | `label_priority_flag` | Labels contain 'urgent','critical','hotfix','p0','p1' | bool→int |
| 15 | `project_avg_merge_hours` | Historical avg hours-to-merge for this project | float |
| 16 | `author_recent_merge_rate` | % of author's last 10 PRs that were merged (not closed) | float |
| 17 | `blocked_tasks_in_project` | Count of tasks with `status='blocked'` in same project | int |
| 18 | `open_prs_in_project` | Number of other open PRs in the same project | int |

### 6.3 Label Generation Strategy

Since there is no ground-truth "priority" label, we use a **composite scoring approach** (similar to `dataset_pipeline.py`'s percentile method):

```
priority_label = weighted_percentile_score(
    0.25 * percentile(churn),                    # Code complexity
    0.20 * percentile(hours_open),               # Staleness
    0.15 * percentile(files_changed),             # Scope
    0.10 * has_deps,                              # Dependency risk
    0.10 * (1 - author_experience),               # Author risk
    0.10 * reviewer_load_percentile,              # Bottleneck signal  
    0.05 * target_is_main,                        # Branch criticality
    0.05 * label_priority_flag                    # Explicit urgency
)
```

Output: Continuous score 0–1 → used as regression target.

For classification fallback: `URGENT (>0.7)`, `REVIEW_SOON (0.4–0.7)`, `NORMAL (<0.4)`.

### 6.4 Model Architecture

| Component | Choice | Rationale |
|---|---|---|
| **Primary Model** | GradientBoostingRegressor | Best for tabular regression with mixed feature types |
| **Secondary Model** | RandomForestRegressor | Ensemble diversity |
| **Tertiary Model** | XGBRegressor | Handles missing values natively |
| **Meta-Learner** | Ridge Regression (stacking) | Learns optimal blend of base models |
| **Scaler** | StandardScaler | Normalize features for Ridge |
| **Evaluation** | MAE, RMSE, R², Spearman Rank Correlation | Rank correlation matters most for queue ordering |

### 6.5 Training Pipeline

**File**: `Backend/ml/pr_priority_trainer.py`

```
1. Load scraped_dataset.csv + synthetic data from seed_data
2. Engineer 18 features (Section 6.2)
3. Compute priority labels (Section 6.3)
4. Train/test split (80/20, stratified by priority bucket)
5. Train 3 base regressors with 5-fold CV
6. Stack via Ridge meta-learner
7. Evaluate: MAE, RMSE, R², Spearman ρ
8. Save:
   - Backend/ml/pr_priority_model.pkl      (stacked ensemble)
   - Backend/ml/pr_priority_scaler.pkl     (StandardScaler)
   - Backend/ml/pr_priority_features.json  (feature names + metadata)
   - Backend/ml/pr_priority_accuracy.csv   (per-model metrics)
9. Insert row into pr_priority_model_meta table
```

### 6.6 Retraining Strategy

- **Automatic**: Triggered when 500+ new MRs are collected since last training date
- **Manual**: `POST /api/v1/pr-analysis/retrain` endpoint (admin-only)
- **Periodic**: Weekly cron-compatible script at `retrain_priority.py` (project root)

---

## 7. Backend Implementation

### 7.1 New Files to Create

```
Backend/
├── ml/
│   ├── pr_priority_trainer.py        # Training pipeline (Section 6.5)
│   └── pr_priority_predictor.py      # Inference helper (load model, predict)
├── services/
│   ├── pr_analysis_service.py        # Core orchestrator
│   └── reallocation_engine.py        # Reallocation logic + LLM reasoning
├── routers/
│   └── pr_analysis.py                # FastAPI router
└── models/
    └── pr_analysis_schemas.py        # Pydantic schemas
```

### 7.2 Router: `Backend/routers/pr_analysis.py`

| Method | Endpoint | Description | Response |
|---|---|---|---|
| `GET` | `/pr-analysis/queue` | Priority-ranked list of all open PRs for the org | `List[PRPriorityEntry]` |
| `GET` | `/pr-analysis/queue?project_id={id}` | Filter queue by project | `List[PRPriorityEntry]` |
| `GET` | `/pr-analysis/pr/{pr_number}` | Detailed priority breakdown for a single PR | `PRPriorityDetail` |
| `POST` | `/pr-analysis/score` | Score a single PR on demand (body: PR features) | `PRPriorityDetail` |
| `POST` | `/pr-analysis/score-all` | Batch re-score all open PRs for the org | `{ scored: int, duration_ms: int }` |
| `GET` | `/pr-analysis/reallocations` | Get pending reallocation suggestions | `List[ReallocationSuggestion]` |
| `POST` | `/pr-analysis/reallocations/{id}/accept` | Accept a reallocation | `{ status: "accepted" }` |
| `POST` | `/pr-analysis/reallocations/{id}/dismiss` | Dismiss a reallocation | `{ status: "dismissed" }` |
| `GET` | `/pr-analysis/stats` | Aggregate stats: avg priority, distribution, trends | `PRAnalyticsStats` |
| `GET` | `/pr-analysis/model-info` | Current ML model version, accuracy, last trained | `ModelInfo` |
| `POST` | `/pr-analysis/retrain` | Trigger model retraining (admin) | `{ status: "training_started" }` |

### 7.3 Schemas: `Backend/models/pr_analysis_schemas.py`

```python
from pydantic import BaseModel
from typing import List, Optional, Dict, Any
from datetime import datetime

class PRPriorityEntry(BaseModel):
    pr_number: int
    pr_title: Optional[str]
    pr_url: Optional[str]
    repository: str
    author: Optional[str]
    reviewers: List[str] = []
    priority_score: float          # 0.0 – 1.0
    priority_badge: str            # URGENT | REVIEW SOON | NORMAL
    risk_level: str                # HIGH | MEDIUM | LOW
    risk_score: float
    hours_open: float
    files_changed: int
    has_reallocation: bool = False
    scored_at: datetime

class PRPriorityDetail(BaseModel):
    pr_number: int
    pr_title: Optional[str]
    pr_url: Optional[str]
    repository: str
    author: Optional[str]
    reviewers: List[str] = []
    priority_score: float
    priority_badge: str
    risk_level: str
    risk_score: float
    ml_priority_probability: Optional[float]
    breakdown: Dict[str, float]    # component → contribution
    reasons: List[str]
    features_snapshot: Dict[str, Any]
    reallocation: Optional[Dict[str, Any]]
    scored_at: datetime

class ReallocationSuggestion(BaseModel):
    id: str
    pr_number: int
    repository: str
    reallocation_type: str         # reviewer_reassign | task_offload | split_pr | escalate
    current_assignee: Optional[str]
    suggested_assignee: Optional[str]
    reason: str
    ai_explanation: Optional[str]
    confidence: float
    created_at: datetime

class PRAnalyticsStats(BaseModel):
    total_open_prs: int
    urgent_count: int
    review_soon_count: int
    normal_count: int
    avg_priority_score: float
    avg_hours_open: float
    top_bottleneck_reviewers: List[Dict[str, Any]]
    priority_trend_7d: List[Dict[str, Any]]  # daily avg priority
    reallocation_acceptance_rate: Optional[float]

class ModelInfo(BaseModel):
    model_version: str
    accuracy: Optional[float]
    f1_score: Optional[float]
    training_samples: Optional[int]
    feature_columns: List[str]
    trained_at: Optional[datetime]
    is_active: bool

class ScorePRRequest(BaseModel):
    pr_number: int
    repository: str
    files_changed: int = 0
    lines_added: int = 0
    lines_deleted: int = 0
    dependencies_changed: bool = False
    has_tests: bool = False
    reviewer_count: int = 0
    review_comment_count: int = 0
    hours_open: float = 0
    author: Optional[str] = None
    target_branch: Optional[str] = None
    labels: List[str] = []
    pr_title: Optional[str] = None
    pr_url: Optional[str] = None
```

### 7.4 Service: `Backend/services/pr_analysis_service.py`

Core orchestrator that combines all signals.

**Key Methods:**

```python
class PRAnalysisService:

    async def score_pr(self, pr_data: dict, org_id: str) -> PRPriorityDetail:
        """
        Full scoring pipeline for a single PR:
        1. Extract/enrich features (author experience from knowledge_map,
           reviewer load from team_workload, project context from tasks)
        2. Call risk_engine.compute_pr_risk() → risk_score
        3. Call pr_priority_predictor.predict() → ml_priority
        4. Blend: 40% ML priority + 30% rule-based risk + 30% contextual signals
        5. Generate reasons list
        6. Check reallocation triggers
        7. Persist to pr_priority_scores
        8. Broadcast via WebSocket
        """

    async def score_all_open_prs(self, org_id: str) -> dict:
        """
        Batch scoring:
        1. Fetch all open MRs via gitlab_integration
        2. Score each with score_pr()
        3. Mark closed PRs as is_open=False
        4. Return count + timing
        """

    async def get_priority_queue(self, org_id: str, project_id: int = None) -> List[PRPriorityEntry]:
        """
        Fetch pr_priority_scores WHERE is_open=TRUE
        ORDER BY priority_score DESC
        Optional project_id filter
        """

    async def get_pr_detail(self, pr_number: int, org_id: str) -> PRPriorityDetail:
        """Single PR with full breakdown + reallocation info"""

    async def get_stats(self, org_id: str) -> PRAnalyticsStats:
        """Aggregate statistics for the analytics panel"""

    def _enrich_features(self, pr_data: dict, org_id: str) -> dict:
        """
        Add derived features from DB:
        - author_experience: from knowledge_map / expertise_scores
        - reviewer_load: from team_workload
        - project_avg_merge_hours: from historical pr_priority_scores
        - blocked_tasks_in_project: from tasks table
        - open_prs_in_project: from pr_priority_scores
        """

    def _blend_scores(self, ml_priority: float, risk_score: float, contextual: dict) -> float:
        """
        Weighted blend:
        - 40% ml_priority (from dedicated model)
        - 30% normalized risk_score (from risk_engine)
        - 15% staleness signal (hours_open / 72h)
        - 10% reviewer bottleneck signal
        - 5% dependency change flag
        Clamp to [0, 1]
        """
```

### 7.5 Service: `Backend/services/reallocation_engine.py`

Handles PR-specific reallocation recommendations.

**Trigger Conditions:**

| Condition | Reallocation Type | Action |
|---|---|---|
| Assigned reviewer has `pr_count > 5` in `team_workload` | `reviewer_reassign` | Suggest reviewer with lowest PR count + matching expertise |
| PR has been open > 48h with no review comments | `escalate` | Suggest escalation to tech lead |
| PR touches > 15 files across > 3 distinct modules | `split_pr` | Suggest splitting into smaller PRs |
| Author has > 4 open PRs simultaneously | `task_offload` | Suggest reassigning one of author's other PRs |
| PR is URGENT but all reviewers are overloaded | `reviewer_reassign` | Query `expertise_scores` for alternative reviewers in same module |

**LLM Enhancement:**

For each reallocation, generate a human-readable explanation via `LLMClient`:

```
Prompt: "Given this PR context: {pr_summary}. The reviewer {current_reviewer} 
currently has {pr_count} open PRs. {suggested_reviewer} has expertise score 
{score} in the modules touched ({modules}) and only {their_pr_count} open PRs. 
Write a 2-sentence explanation of why this reallocation makes sense."
```

**Key Methods:**

```python
class ReallocationEngine:

    async def check_and_suggest(self, pr_priority: PRPriorityDetail, org_id: str) -> Optional[ReallocationSuggestion]:
        """
        1. Check each trigger condition
        2. If triggered, find best alternative (query expertise_scores + team_workload)
        3. Generate LLM explanation
        4. Persist to pr_reallocation_log
        5. Return suggestion (or None)
        """

    async def find_best_reviewer(self, modules: List[str], exclude: List[str], org_id: str) -> Optional[dict]:
        """
        Query expertise_scores for contributors with highest scores
        in the given modules, excluding already-assigned reviewers.
        Cross-reference team_workload to prefer least-loaded.
        """

    async def get_pending_suggestions(self, org_id: str) -> List[ReallocationSuggestion]:
        """Fetch from pr_reallocation_log WHERE was_accepted IS NULL"""

    async def accept(self, suggestion_id: str) -> None:
        """Mark accepted, optionally trigger GitLab API to reassign reviewer"""

    async def dismiss(self, suggestion_id: str) -> None:
        """Mark dismissed"""
```

### 7.6 ML Predictor: `Backend/ml/pr_priority_predictor.py`

Runtime inference module.

```python
import os, pickle, json
import numpy as np

_MODEL = None
_SCALER = None
_FEATURES = None

def _load():
    global _MODEL, _SCALER, _FEATURES
    base = os.path.dirname(__file__)
    model_path = os.path.join(base, "pr_priority_model.pkl")
    scaler_path = os.path.join(base, "pr_priority_scaler.pkl")
    features_path = os.path.join(base, "pr_priority_features.json")
    
    if os.path.exists(model_path):
        with open(model_path, "rb") as f:
            _MODEL = pickle.load(f)
        with open(scaler_path, "rb") as f:
            _SCALER = pickle.load(f)
        with open(features_path, "r") as f:
            _FEATURES = json.load(f)

def predict_priority(features: dict) -> Optional[float]:
    """
    Returns priority score 0–1, or None if model unavailable.
    """
    if _MODEL is None:
        _load()
    if _MODEL is None:
        return None
    
    feature_vector = [features.get(col, 0) for col in _FEATURES["columns"]]
    scaled = _SCALER.transform([feature_vector])
    score = _MODEL.predict(scaled)[0]
    return float(np.clip(score, 0.0, 1.0))
```

### 7.7 Register Router in `Backend/main.py`

```python
from .routers import pr_analysis

app.include_router(pr_analysis.router, prefix="/api/v1/pr-analysis", tags=["PR Analysis"])
```

### 7.8 WebSocket Integration

On every `score_pr()` call, broadcast to connected clients:

```python
await ws_manager.broadcast({
    "type": "pr_priority_update",
    "data": {
        "pr_number": scored.pr_number,
        "repository": scored.repository,
        "priority_score": scored.priority_score,
        "priority_badge": scored.priority_badge,
        "risk_level": scored.risk_level,
    }
})
```

On reallocation suggestion:

```python
await ws_manager.broadcast({
    "type": "pr_reallocation_suggestion",
    "data": suggestion.dict()
})
```

---

## 8. Frontend Implementation

### 8.1 New Files

```
Frontend/src/components/PRAnalysis/
├── PRAnalysis.jsx              # Main page container
├── PriorityQueue.jsx           # Ranked PR list with filters
├── PriorityCard.jsx            # Single PR card in queue
├── PRDetailModal.jsx           # Drill-down modal with breakdown
├── ReallocationPanel.jsx       # Reallocation suggestions sidebar
├── ReallocationCard.jsx        # Single suggestion card
├── PriorityStats.jsx           # Top-level stat cards
├── PriorityDistribution.jsx    # Donut/pie chart of URGENT/REVIEW SOON/NORMAL
├── PriorityTrend.jsx           # 7-day priority trend line chart
└── BottleneckChart.jsx         # Bar chart of reviewer load
```

### 8.2 Page Layout

```
┌─────────────────────────────────────────────────────────────────┐
│  PR Priority Analysis                          [Score All] [⟳] │
├─────────────────────────────────────────────────────────────────┤
│ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐           │
│ │ Total    │ │ URGENT   │ │ REVIEW   │ │ Avg Hrs  │           │
│ │ Open: 12 │ │ 3        │ │ SOON: 5  │ │ Open: 18 │           │
│ └──────────┘ └──────────┘ └──────────┘ └──────────┘           │
├────────────────────────────────────┬────────────────────────────┤
│                                    │                            │
│  Priority Queue                    │  Reallocation Suggestions  │
│  ┌─ Filter: [All Projects ▼] ──┐  │  ┌────────────────────┐   │
│  │                               │  │  │ 🔄 Reassign PR #42 │   │
│  │  🔴 URGENT   PR #142         │  │  │ from @alice → @bob  │   │
│  │  repo/backend  @alice  2d    │  │  │ AI: "Bob has 87%   │   │
│  │  Score: 0.89  Risk: HIGH     │  │  │ expertise in auth   │   │
│  │  [View Details]              │  │  │ module and only 1   │   │
│  │                               │  │  │ open review."       │   │
│  │  🟡 REVIEW SOON  PR #138    │  │  │ [Accept] [Dismiss]  │   │
│  │  repo/frontend  @charlie     │  │  └────────────────────┘   │
│  │  Score: 0.55  Risk: MEDIUM   │  │                            │
│  │  [View Details]              │  │  ┌────────────────────┐   │
│  │                               │  │  │ ✂️ Split PR #145    │   │
│  │  🟢 NORMAL  PR #135         │  │  │ 22 files across 4   │   │
│  │  repo/docs  @dave            │  │  │ modules. Recommend  │   │
│  │  Score: 0.22  Risk: LOW      │  │  │ splitting into 3    │   │
│  │  [View Details]              │  │  │ focused PRs.        │   │
│  └───────────────────────────────┘  │  │ [Accept] [Dismiss]  │   │
│                                    │  └────────────────────────┘   │
├────────────────────────────────────┴────────────────────────────┤
│  ┌─ Priority Distribution ──┐  ┌─ 7-Day Trend ──────────────┐ │
│  │      ╭───╮               │  │  0.6 ─ ·                    │ │
│  │     │ 25% │ URGENT       │  │  0.5 ─    · ─ ·            │ │
│  │      ╰───╯               │  │  0.4 ─         · · ─ ·     │ │
│  │      ╭───╮               │  │  0.3 ─                  ·  │ │
│  │     │ 42% │ REVIEW SOON  │  │       M  T  W  T  F  S  S  │ │
│  │      ╰───╯               │  └────────────────────────────┘ │
│  │      ╭───╮               │  ┌─ Reviewer Load ────────────┐ │
│  │     │ 33% │ NORMAL       │  │  alice  ████████░░ 8 PRs   │ │
│  │      ╰───╯               │  │  bob    ███░░░░░░░ 3 PRs   │ │
│  └───────────────────────────┘  │  charlie █░░░░░░░░░ 1 PR   │ │
│                                  └────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
```

### 8.3 PR Detail Modal (on "View Details" click)

```
┌─────────────────────────────────────────────────┐
│  PR #142 — Fix authentication middleware        │
│  repo/backend · @alice · opened 2 days ago      │
├─────────────────────────────────────────────────┤
│                                                  │
│  Priority Score: 0.89  [████████████████████░]  │
│  Badge: 🔴 URGENT                               │
│  Risk Level: HIGH (score: 78)                    │
│                                                  │
│  ── Score Breakdown ──                           │
│  ML Model Prediction    ████████░░  0.35 (40%)  │
│  Risk Engine Score      ████████░░  0.23 (30%)  │
│  Staleness              █████░░░░░  0.15 (15%)  │
│  Reviewer Bottleneck    ████░░░░░░  0.10 (10%)  │
│  Dependency Flag        ██░░░░░░░░  0.06 (5%)   │
│                                                  │
│  ── Reasons ──                                   │
│  • 18 files changed across 4 modules            │
│  • Dependency files modified (requirements.txt)  │
│  • Reviewer @alice has 8 open reviews            │
│  • No test files in changeset                    │
│  • Open for 48+ hours without comments           │
│                                                  │
│  ── Feature Snapshot ──                          │
│  Files: 18  Lines: +342 / -89  Extensions: 4   │
│  Tests: No  Deps: Yes  Target: main             │
│  Author exp: 0.72  Reviewer load: 8             │
│                                                  │
│  ── Reallocation ──                              │
│  ⚡ Reassign review from @alice to @bob          │
│  "Bob has 87% expertise in auth module and       │
│   currently has only 1 open review."             │
│  Confidence: 0.82                                │
│  [Accept Reallocation] [Dismiss]                 │
│                                                  │
└─────────────────────────────────────────────────┘
```

### 8.4 Key UI Libraries

- **Recharts** — Donut chart (priority distribution), line chart (trend), bar chart (reviewer load)
- **Lucide React** — Icons (GitPullRequest, AlertTriangle, ArrowRightLeft, BarChart3, Users, Zap)
- **Tailwind CSS** — Styling (consistent with existing components)
- **Framer Motion** (optional) — Smooth card transitions when queue re-orders

### 8.5 App.jsx & Sidebar Integration

**Add route** in `App.jsx`:
```jsx
import PRAnalysis from './components/PRAnalysis/PRAnalysis';

// Inside <Route> children:
<Route path="pr-analysis" element={<PRAnalysis />} />
```

**Add nav item** in `Sidebar.jsx`:
```jsx
import { GitPullRequestArrow } from 'lucide-react'; // or similar icon

// In NAV_ITEMS array:
{ to: '/pr-analysis', label: 'PR Analysis', icon: GitPullRequestArrow },
```

### 8.6 WebSocket Listener

In `PRAnalysis.jsx`, subscribe to WebSocket for real-time updates:

```jsx
useEffect(() => {
    const ws = new WebSocket(`${WS_URL}/ws`);
    ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.type === 'pr_priority_update') {
            // Update the specific PR in the queue
            updatePRInQueue(msg.data);
        }
        if (msg.type === 'pr_reallocation_suggestion') {
            // Append new suggestion to panel
            addReallocationSuggestion(msg.data);
        }
    };
    return () => ws.close();
}, []);
```

---

## 9. Reallocation Logic — Full Details

### 9.1 Decision Flow

```
Score PR
  │
  ├─ priority_badge == "URGENT" ?
  │    │
  │    ├─ YES → Check reviewer load
  │    │         │
  │    │         ├─ reviewer.pr_count > 5 → REVIEWER_REASSIGN
  │    │         │    Find best reviewer from expertise_scores
  │    │         │    with lowest pr_count in team_workload
  │    │         │
  │    │         ├─ hours_open > 48 && review_comments == 0 → ESCALATE
  │    │         │    Notify tech lead / manager
  │    │         │
  │    │         └─ files_changed > 15 && unique_modules > 3 → SPLIT_PR
  │    │              Suggest splitting into module-scoped PRs
  │    │
  │    └─ NO → Check author
  │              │
  │              └─ author open PRs > 4 → TASK_OFFLOAD
  │                   Suggest reassigning oldest PR to teammate
  │
  └─ No reallocation needed
```

### 9.2 Reviewer Matching Algorithm

```python
def find_best_reviewer(modules_touched, current_reviewers, org_id):
    """
    1. Query expertise_scores WHERE module IN modules_touched
       AND contributor NOT IN current_reviewers
       ORDER BY expertise_score DESC
    
    2. For top 5 candidates, look up team_workload.pr_count
    
    3. Compute match_score = 0.6 * expertise + 0.4 * (1 - load_normalized)
    
    4. Return top candidate with match_score & explanation
    """
```

### 9.3 LLM-Powered Explanation

For each reallocation suggestion, pass context to Gemini:

```
System: You are a project management AI. Generate a concise, actionable 
2-sentence explanation for why a PR review should be reallocated.

User: PR #{pr_number} "{pr_title}" touches modules: {modules}.
Current reviewer {current} has {their_load} open reviews.
Suggested reviewer {suggested} has expertise {expertise_score} in these 
modules and {their_load} open reviews.
Explain why this reallocation improves team throughput.
```

---

## 10. ML Model Training — Step-by-Step Implementation

### 10.1 File: `Backend/ml/pr_priority_trainer.py`

```
Step 1: Data Loading
    - Load Backend/ml/scraped_dataset.csv (real GitLab data)
    - If < 2000 rows, augment with synthetic data from seed_data.py
    - Minimum training set: 5000 rows

Step 2: Feature Engineering
    - Compute all 18 features (Section 6.2)
    - For features requiring DB lookups (author_experience, reviewer_load),
      use defaults during offline training (0.5, 0, etc.)
    - Add noise to synthetic features for robustness

Step 3: Label Computation
    - Apply composite percentile scoring (Section 6.3)
    - Verify distribution: ~20% URGENT, ~35% REVIEW SOON, ~45% NORMAL

Step 4: Preprocessing
    - StandardScaler on all features
    - Save scaler to pr_priority_scaler.pkl

Step 5: Base Model Training
    - GradientBoostingRegressor(n_estimators=200, max_depth=6, learning_rate=0.1)
    - RandomForestRegressor(n_estimators=150, max_depth=8)
    - XGBRegressor(n_estimators=200, max_depth=6, learning_rate=0.1)
    - 5-fold CV for each, report MAE & R²

Step 6: Stacking
    - Generate out-of-fold predictions from each base model
    - Train Ridge(alpha=1.0) on stacked predictions
    - Final model = StackingRegressor pipeline

Step 7: Evaluation
    - Test set: MAE, RMSE, R², Spearman rank correlation
    - Priority bucket accuracy (URGENT/REVIEW/NORMAL classification)
    - Feature importance (permutation importance)

Step 8: Persistence
    - Save model, scaler, feature metadata, accuracy report
    - Print summary to console

Step 9: DB Registration
    - Insert into pr_priority_model_meta (if DB available)
```

### 10.2 File: `retrain_priority.py` (project root)

Standalone script for retraining:

```python
"""
Retrain the PR priority model.
Usage: python retrain_priority.py [--data path/to/data.csv]

1. Loads latest scraped data
2. Runs full training pipeline
3. Reports accuracy comparison vs previous model
4. Saves new model artifacts
"""
```

---

## 11. Integration Points

### 11.1 GitLab Sync Hook

When `POST /gitlab/sync` runs (Backend/routers/gitlab_sync.py), add a post-sync scoring step:

```python
# After existing sync logic:
from ..services.pr_analysis_service import PRAnalysisService

analysis = PRAnalysisService()
await analysis.score_all_open_prs(org_id)
```

### 11.2 Webhook Integration

When GitLab/GitHub webhook fires for PR events (`opened`, `updated`, `review_requested`), auto-score:

```python
# In Backend/routers/webhooks.py, after event parsing:
if event_type == "merge_request" and action in ("open", "update", "reopen"):
    analysis = PRAnalysisService()
    await analysis.score_pr(pr_data, org_id)
```

### 11.3 Dashboard Widget

Add a compact "PR Priority" widget to the main Dashboard (`Frontend/src/components/Dashboard/Dashboard.jsx`):

- Show top 3 URGENT PRs with quick-action buttons
- Link to full `/pr-analysis` page

### 11.4 AI Insights Feed

When reallocation suggestions are generated, also create entries in `ai_insights`:

```python
db.table("ai_insights").insert({
    "org_id": org_id,
    "insight_type": "pr_reallocation",
    "title": f"Review reallocation suggested for PR #{pr_number}",
    "summary": suggestion.reason,
    "details": suggestion.dict(),
    "severity": "warning" if priority > 0.7 else "info"
})
```

---

## 12. Execution Order — Implementation Phases

### Phase 1: Database & ML Foundation (Backend)

| Step | Task | File(s) | Dependencies |
|------|------|---------|--------------|
| 1.1 | Add new tables to schema | `infra/schema.sql` | None |
| 1.2 | Run migration (add tables to Supabase) | `migrate.py` or manual | 1.1 |
| 1.3 | Create Pydantic schemas | `Backend/models/pr_analysis_schemas.py` | None |
| 1.4 | Build training pipeline | `Backend/ml/pr_priority_trainer.py` | 1.1 |
| 1.5 | Train initial model | Run `pr_priority_trainer.py` | 1.4 |
| 1.6 | Build predictor module | `Backend/ml/pr_priority_predictor.py` | 1.5 |
| 1.7 | Create retrain script | `retrain_priority.py` | 1.4 |

### Phase 2: Core Services (Backend)

| Step | Task | File(s) | Dependencies |
|------|------|---------|--------------|
| 2.1 | Build PR Analysis Service | `Backend/services/pr_analysis_service.py` | 1.3, 1.6 |
| 2.2 | Build Reallocation Engine | `Backend/services/reallocation_engine.py` | 1.3, existing services |
| 2.3 | Enhance priority_service.py | `Backend/services/priority_service.py` | 1.6 |

### Phase 3: API Layer (Backend)

| Step | Task | File(s) | Dependencies |
|------|------|---------|--------------|
| 3.1 | Build PR Analysis Router | `Backend/routers/pr_analysis.py` | 2.1, 2.2 |
| 3.2 | Register router in main.py | `Backend/main.py` | 3.1 |
| 3.3 | Add WebSocket events | `Backend/core/websocket_manager.py` + service | 2.1 |
| 3.4 | Wire webhook auto-scoring | `Backend/routers/webhooks.py` | 2.1 |
| 3.5 | Wire gitlab_sync post-hook | `Backend/routers/gitlab_sync.py` | 2.1 |

### Phase 4: Frontend

| Step | Task | File(s) | Dependencies |
|------|------|---------|--------------|
| 4.1 | Create PRAnalysis page component | `Frontend/src/components/PRAnalysis/PRAnalysis.jsx` | 3.1 |
| 4.2 | Build PriorityQueue + PriorityCard | `PRAnalysis/PriorityQueue.jsx`, `PriorityCard.jsx` | 4.1 |
| 4.3 | Build PRDetailModal | `PRAnalysis/PRDetailModal.jsx` | 4.2 |
| 4.4 | Build ReallocationPanel + Card | `PRAnalysis/ReallocationPanel.jsx`, `ReallocationCard.jsx` | 4.1 |
| 4.5 | Build stat cards & charts | `PriorityStats.jsx`, `PriorityDistribution.jsx`, `PriorityTrend.jsx`, `BottleneckChart.jsx` | 4.1 |
| 4.6 | Add route to App.jsx | `Frontend/src/App.jsx` | 4.1 |
| 4.7 | Add nav item to Sidebar | `Frontend/src/components/Sidebar/Sidebar.jsx` | 4.1 |
| 4.8 | Add WebSocket listener | Inside `PRAnalysis.jsx` | 4.1 |
| 4.9 | Add Dashboard widget | `Frontend/src/components/Dashboard/Dashboard.jsx` | 4.1 |

### Phase 5: Integration & Testing

| Step | Task | File(s) | Dependencies |
|------|------|---------|--------------|
| 5.1 | Write backend unit tests | `Backend/tests/test_pr_analysis.py` | Phase 2–3 |
| 5.2 | Write ML model tests | `Backend/tests/test_pr_priority_model.py` | Phase 1 |
| 5.3 | Integration test (sync → score → reallocate) | `Backend/tests/test_pr_analysis_integration.py` | Phase 3 |
| 5.4 | Manual E2E test | Frontend ↔ Backend | Phase 4 |
| 5.5 | Wire AI Insights integration | `Backend/services/pr_analysis_service.py` | 2.1 |

---

## 13. Testing Strategy

### 13.1 Unit Tests: `Backend/tests/test_pr_analysis.py`

```python
# Test scoring with known inputs
def test_score_urgent_pr():
    """PR with 20+ files, no tests, high churn → URGENT"""

def test_score_normal_pr():
    """PR with 2 files, tests present, low churn → NORMAL"""

def test_reallocation_reviewer_overload():
    """Reviewer with 6 PRs triggers reviewer_reassign"""

def test_reallocation_stale_pr():
    """PR open 72h with 0 comments triggers escalate"""

def test_reallocation_large_pr():
    """PR with 20 files, 4 modules triggers split_pr"""

def test_blend_scores():
    """Verify weighted blending math"""

def test_feature_enrichment():
    """Verify author_experience lookup from knowledge_map"""
```

### 13.2 ML Tests: `Backend/tests/test_pr_priority_model.py`

```python
def test_model_loads():
    """Model pickle loads without errors"""

def test_prediction_range():
    """Output is always in [0, 1]"""

def test_high_risk_high_priority():
    """Large, stale, dep-changing PR scores > 0.7"""

def test_feature_count():
    """Model expects exactly 18 features"""

def test_model_accuracy():
    """Test-set MAE < 0.15"""
```

---

## 14. Performance Considerations

| Concern | Mitigation |
|---|---|
| Batch scoring N PRs | Use `asyncio.gather()` for parallel feature enrichment |
| ML inference latency | Model is <5MB, inference is <10ms per PR (sklearn predict) |
| DB query N+1 for enrichment | Batch-load `knowledge_map`, `team_workload`, `tasks` in one query each |
| Frontend re-render on queue update | Use React `useMemo` + virtualized list for 100+ PRs |
| WebSocket noise | Debounce broadcasts: max 1 update per PR per 5 seconds |

---

## 15. API Response Examples

### `GET /api/v1/pr-analysis/queue`

```json
[
    {
        "pr_number": 142,
        "pr_title": "Fix authentication middleware",
        "pr_url": "https://gitlab.com/org/backend/-/merge_requests/142",
        "repository": "org/backend",
        "author": "alice",
        "reviewers": ["alice"],
        "priority_score": 0.89,
        "priority_badge": "URGENT",
        "risk_level": "HIGH",
        "risk_score": 78.0,
        "hours_open": 52.3,
        "files_changed": 18,
        "has_reallocation": true,
        "scored_at": "2026-03-12T14:30:00Z"
    },
    {
        "pr_number": 138,
        "pr_title": "Update dashboard charts",
        "pr_url": "https://gitlab.com/org/frontend/-/merge_requests/138",
        "repository": "org/frontend",
        "author": "charlie",
        "reviewers": ["dave"],
        "priority_score": 0.55,
        "priority_badge": "REVIEW SOON",
        "risk_level": "MEDIUM",
        "risk_score": 42.0,
        "hours_open": 24.1,
        "files_changed": 7,
        "has_reallocation": false,
        "scored_at": "2026-03-12T14:30:00Z"
    }
]
```

### `GET /api/v1/pr-analysis/reallocations`

```json
[
    {
        "id": "abc-123",
        "pr_number": 142,
        "repository": "org/backend",
        "reallocation_type": "reviewer_reassign",
        "current_assignee": "alice",
        "suggested_assignee": "bob",
        "reason": "Reviewer alice has 8 open reviews. bob has expertise 0.87 in auth module with only 1 open review.",
        "ai_explanation": "Bob has deep expertise in the authentication module from 23 recent commits and 5 reviewed PRs in this area. Reassigning this review would reduce Alice's queue by 12% while ensuring qualified review coverage.",
        "confidence": 0.82,
        "created_at": "2026-03-12T14:30:00Z"
    }
]
```

### `GET /api/v1/pr-analysis/stats`

```json
{
    "total_open_prs": 12,
    "urgent_count": 3,
    "review_soon_count": 5,
    "normal_count": 4,
    "avg_priority_score": 0.48,
    "avg_hours_open": 28.5,
    "top_bottleneck_reviewers": [
        { "reviewer": "alice", "pr_count": 8, "avg_priority": 0.72 },
        { "reviewer": "dave", "pr_count": 4, "avg_priority": 0.45 }
    ],
    "priority_trend_7d": [
        { "date": "2026-03-06", "avg_priority": 0.52 },
        { "date": "2026-03-07", "avg_priority": 0.48 },
        { "date": "2026-03-08", "avg_priority": 0.55 },
        { "date": "2026-03-09", "avg_priority": 0.43 },
        { "date": "2026-03-10", "avg_priority": 0.41 },
        { "date": "2026-03-11", "avg_priority": 0.39 },
        { "date": "2026-03-12", "avg_priority": 0.48 }
    ],
    "reallocation_acceptance_rate": 0.73
}
```

---

## 16. File Manifest — Complete List of Changes

### New Files (Create)

| File | Purpose |
|---|---|
| `Backend/ml/pr_priority_trainer.py` | ML training pipeline |
| `Backend/ml/pr_priority_predictor.py` | Runtime inference |
| `Backend/services/pr_analysis_service.py` | Core orchestration service |
| `Backend/services/reallocation_engine.py` | Reallocation logic + LLM |
| `Backend/routers/pr_analysis.py` | FastAPI router (11 endpoints) |
| `Backend/models/pr_analysis_schemas.py` | Pydantic schemas |
| `Backend/tests/test_pr_analysis.py` | Unit tests |
| `Backend/tests/test_pr_priority_model.py` | ML model tests |
| `retrain_priority.py` | Root-level retraining script |
| `Frontend/src/components/PRAnalysis/PRAnalysis.jsx` | Main page |
| `Frontend/src/components/PRAnalysis/PriorityQueue.jsx` | Queue component |
| `Frontend/src/components/PRAnalysis/PriorityCard.jsx` | PR card component |
| `Frontend/src/components/PRAnalysis/PRDetailModal.jsx` | Detail drill-down |
| `Frontend/src/components/PRAnalysis/ReallocationPanel.jsx` | Suggestions panel |
| `Frontend/src/components/PRAnalysis/ReallocationCard.jsx` | Suggestion card |
| `Frontend/src/components/PRAnalysis/PriorityStats.jsx` | Stat cards |
| `Frontend/src/components/PRAnalysis/PriorityDistribution.jsx` | Distribution chart |
| `Frontend/src/components/PRAnalysis/PriorityTrend.jsx` | Trend chart |
| `Frontend/src/components/PRAnalysis/BottleneckChart.jsx` | Bottleneck chart |

### Modified Files (Edit)

| File | Change |
|---|---|
| `infra/schema.sql` | Add 3 tables (pr_priority_scores, pr_reallocation_log, pr_priority_model_meta) |
| `Backend/main.py` | Register pr_analysis router |
| `Backend/services/priority_service.py` | Enhance with ML model integration |
| `Frontend/src/App.jsx` | Add `/pr-analysis` route |
| `Frontend/src/components/Sidebar/Sidebar.jsx` | Add nav item |
| `Backend/routers/webhooks.py` | Add auto-scoring hook |
| `Backend/routers/gitlab_sync.py` | Add post-sync scoring |

---

## 17. Success Criteria

| Metric | Target |
|---|---|
| ML model MAE on test set | < 0.15 |
| ML model Spearman rank correlation | > 0.80 |
| API response time (single PR score) | < 200ms |
| API response time (batch score 50 PRs) | < 5s |
| Reallocation suggestion precision | > 70% accepted by users |
| Frontend page load (priority queue) | < 1.5s |
| WebSocket update latency | < 500ms |

---

## 18. Risk Mitigation

| Risk | Mitigation |
|---|---|
| Insufficient real training data | Augment with synthetic data; use percentile-based labeling |
| ML model cold start (new project) | Fall back to enhanced rule-based `compute_priority()` |
| LLM API rate limits for reallocation explanations | Cache explanations; batch LLM calls; rule-based fallback |
| Stale priority scores | Auto-rescore on gitlab_sync; periodic 15-min rescore |
| Reviewer matching fails (small team) | Degrade gracefully: show "No alternative reviewer found" |

---

*This plan covers the complete end-to-end implementation of the `/pr-analysis` feature, from ML model training through API endpoints to frontend visualization, with reallocation recommendations powered by expertise matching and LLM reasoning.*
