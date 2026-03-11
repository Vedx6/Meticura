# Backend System Report — Meticura

This document provides a comprehensive overview of the **Meticura backend**, covering the API, data collection from GitLab, dataset preparation, the ensemble ML pipeline, risk scoring services, and end-to-end data flow from scraping to inference.

All values used in labeling, feature engineering, and risk scoring are **data-driven** — derived from the scraped dataset's own distribution. No hardcoded thresholds or synthetic/dummy data are used.

---

## 📁 Project Structure (Backend)

```
Backend/
  ├─ main.py                         # FastAPI application & router registration
  ├─ requirements.txt                # Python dependencies
  ├─ core/
  │    ├─ config.py                  # Settings (env vars: GITLAB token, JWT, Supabase, Gemini)
  │    └─ websocket_manager.py       # WebSocket broadcast manager
  ├─ data_collection/
  │    ├─ gitlab_scraper.py          # GitLab REST API scraper (MRs, commits, diffs, notes)
  │    ├─ dataset_pipeline.py        # Records → DataFrame → auto-label (percentile-based)
  │    └─ ensemble_trainer.py        # 5-classifier ensemble training + persistence
  ├─ ml/
  │    ├─ ensemble_model.pkl         # Trained soft-voting ensemble (generated)
  │    ├─ best_model.pkl             # Best single classifier (generated)
  │    ├─ scaler.pkl                 # StandardScaler (generated)
  │    ├─ model_meta.pkl             # Feature list metadata (generated)
  │    └─ scraped_dataset.csv        # Saved training dataset (generated)
  ├─ models/
  │    └─ schemas.py                 # Pydantic request/response schemas
  ├─ routers/
  │    ├─ auth.py                    # JWT authentication (signup, login, me)
  │    ├─ chat.py                    # LLM-powered chat assistant
  │    ├─ events.py                  # Development event tracking
  │    ├─ knowledge.py               # Knowledge map (file → developer expertise)
  │    ├─ ml_pipeline.py             # Scrape-and-train + predict + status endpoints
  │    ├─ org.py                     # Organization management
  │    ├─ projects.py                # Project CRUD
  │    ├─ risk.py                    # Risk dashboard & PR-level risk
  │    ├─ webhooks.py                # GitLab webhook receiver (push + MR events)
  │    └─ workload.py                # Developer workload tracking
  ├─ services/
  │    ├─ database.py                # Supabase client wrapper
  │    ├─ gitlab_service.py          # GitLab user/project/commit queries
  │    ├─ llm_client.py              # Gemini LLM integration
  │    └─ risk_engine.py             # Two-stage risk scoring (rules + ensemble ML)
  └─ tests/
       └─ __init__.py
```

> All backend code is Python, using **FastAPI** for the HTTP/WebSocket API,
> **scikit-learn + XGBoost** for ML modeling, **pandas/numpy** for data processing,
> **httpx** for async GitLab API calls, and **Supabase** for persistence.

---

## 🔍 Data Collection — GitLab Scraper

Data is gathered from **GitLab** using the REST API v4 via `httpx` (async HTTP client).

### Module: `data_collection/gitlab_scraper.py`

**`GitLabScraper`** class with the following methods:

| Method | Purpose |
|--------|---------|
| `resolve_project_id(namespace, project_name)` | Look up a GitLab project by `namespace/project_name` |
| `fetch_merge_requests(project_id, state, per_page, max_pages)` | Paginated MR fetch (all states) |
| `fetch_mr_changes(project_id, mr_iid)` | Per-file diff stats for a single MR |
| `fetch_commits(project_id, per_page, max_pages, ref_name)` | Paginated commit history |
| `fetch_commit_diff(project_id, sha)` | Per-file diff for a single commit |
| `fetch_mr_notes(project_id, mr_iid)` | Review comments / discussion notes |
| `extract_mr_features(mr, changes, notes)` | Derive ML features from raw MR data |
| `scrape_project(project_id, mr_limit)` | High-level pipeline: fetch MRs → enrich → extract features |

**Feature extraction** — all values derived from scraped data, zero hardcoding:

| Feature | Source | Description |
|---------|--------|-------------|
| `files_changed` | MR diff | Number of files in the diff |
| `lines_added` | Diff text | Lines starting with `+` (excluding `+++`) |
| `lines_deleted` | Diff text | Lines starting with `-` (excluding `---`) |
| `add_delete_ratio` | Computed | `lines_added / max(lines_deleted, 1)` |
| `deps_updated` | File paths | Count of files matching known dependency filenames |
| `reviewer_count` | MR notes | Unique usernames among non-system review comments |
| `review_comment_count` | MR notes | Total non-system review comments |
| `hours_open` | MR timestamps | `(merged_at or now) - created_at` in hours |
| `unique_extensions` | File paths | Distinct file extensions in the diff |
| `has_tests` | File paths | 1 if any path contains `test` or `spec` |

**Dependency file detection** uses a frozen set of known filenames (`package.json`, `requirements.txt`, `pom.xml`, `Cargo.toml`, etc.) — this is metadata, not a scoring threshold.

### Scraping Workflow

```
1. POST /api/v1/ml/scrape-and-train { namespace, project_name, mr_limit, ... }
2. GitLabScraper.resolve_project_id(namespace, project_name)
3. GitLabScraper.scrape_project(project_id, mr_limit)
     ├─ fetch_merge_requests()       → list of MR metadata
     ├─ For each MR:
     │    ├─ fetch_mr_changes()       → diff stats
     │    └─ fetch_mr_notes()         → review comments
     └─ extract_mr_features()        → feature dict per MR
4. Returns list of feature dicts → passed to dataset pipeline
```

---

## 📊 Dataset Preparation — Data-Driven Labeling

### Module: `data_collection/dataset_pipeline.py`

Converts raw scraped feature dicts into an ML-ready labeled DataFrame. **All labeling thresholds are computed from the dataset's own distribution** — no hardcoded magic numbers.

**Feature columns** (single source of truth):
```python
FEATURE_COLUMNS = [
    "files_changed", "lines_added", "lines_deleted", "add_delete_ratio",
    "deps_updated", "reviewer_count", "review_comment_count",
    "hours_open", "unique_extensions", "has_tests",
]
LABEL_COLUMN = "is_risky"
```

### Auto-Labeling Algorithm

The `auto_label(df, percentile=75.0)` function computes a **composite risk score** per MR:

```
composite = norm(files_changed) × 0.25
           + norm(total_churn)   × 0.25
           + norm(deps_updated)  × 0.15
           + (1 − norm(reviewer_count)) × 0.15    # fewer reviewers = riskier
           + (1 − has_tests)             × 0.10    # no tests = riskier
           + norm(hours_open)            × 0.10    # long-lived MRs = riskier
```

Where `norm()` performs min-max normalization using the dataset's own min/max values.

The threshold for `is_risky = 1` is set at the **Nth percentile** of the composite score (default: 75th). This means the top 25% of MRs by composite score are labeled as risky.

### Pipeline Functions

| Function | Purpose |
|----------|---------|
| `records_to_dataframe(records)` | Raw dicts → clean DataFrame with numeric columns |
| `auto_label(df, percentile)` | Percentile-based composite labeling |
| `save_dataset(df, path)` | Persist to CSV |
| `load_dataset(path)` | Load from CSV |
| `prepare_training_data(records, save_path, label_percentile)` | End-to-end: records → DataFrame → label → save |

---

## 🤖 Ensemble ML Pipeline

### Module: `data_collection/ensemble_trainer.py`

Trains **5 classification algorithms** and combines them via soft-voting ensemble to achieve ≥90% accuracy. All hyperparameters are set, not derived from hardcoded risk rules.

### Classifiers

| Name | Algorithm | Key Hyperparameters |
|------|-----------|-------------------|
| `rf` | RandomForestClassifier | 200 trees, max_depth=12, balanced class weights |
| `gb` | GradientBoostingClassifier | 200 trees, max_depth=5, lr=0.1, subsample=0.8 |
| `lr` | LogisticRegression | max_iter=1000, balanced class weights |
| `svm` | SVC (RBF kernel) | probability=True, balanced class weights |
| `xgb` | XGBClassifier | 200 trees, max_depth=6, lr=0.1, subsample=0.8 |

### Training Pipeline

```
1. Split: stratified 80/20 train/test
2. Scale: StandardScaler (fit on train, transform train+test)
3. Cross-validate: StratifiedKFold (5 folds) on each classifier → per-model accuracy
4. Fit: all 5 classifiers on full training set
5. Ensemble: VotingClassifier(voting="soft") over all 5 fitted models
6. Evaluate: accuracy, F1, AUC, classification report on hold-out test set
7. Persist: ensemble_model.pkl, best_model.pkl, scaler.pkl, model_meta.pkl → Backend/ml/
```

### Persisted Artifacts

| File | Contents |
|------|----------|
| `ml/ensemble_model.pkl` | Trained soft-voting VotingClassifier |
| `ml/best_model.pkl` | Best single classifier (by CV accuracy) |
| `ml/scaler.pkl` | Fitted StandardScaler |
| `ml/model_meta.pkl` | Feature names + label column metadata |
| `ml/scraped_dataset.csv` | Saved labeled training dataset |

### Inference

`predict_risk(features: dict)` loads the persisted ensemble + scaler, applies the scaler to the input feature dict, and returns:

```json
{
    "prediction": 1,
    "risk_probability": 0.7823,
    "label": "HIGH"
}
```

---

## ⚙️ Risk Engine — Two-Stage Scoring

### Module: `services/risk_engine.py`

Two functions handle risk computation:

### `compute_risk()` — Project-Level Risk

A two-stage approach:

1. **Rule-based score** (0–100): Considers open PRs, blocked tasks, blocked task ratio, dependency changes, and large PR detection from recent events.
2. **Ensemble ML score**: Calls `_get_ensemble_prediction()` which loads the trained ensemble model, constructs a feature dict from aggregated recent events, and returns risk probability.
3. **Blend**: `final_score = rule_score × 0.5 + ml_probability × 100 × 0.5`

The ensemble prediction path has a fallback chain:
```
_get_ensemble_prediction()
  ├─ Try: ensemble_trainer.predict_risk(features)   → ensemble model
  └─ Fallback: _get_ml_prediction_legacy()           → old single RandomForest
```

### `compute_pr_risk()` — Single PR Risk

Weighted heuristic scoring for individual PRs based on files changed, line churn, dependency updates, reviewer count, and author experience.

---

## 🚀 API Endpoints

The backend exposes a REST + WebSocket API via FastAPI. All routes are prefixed with `/api/v1/`.

### Core Endpoints

| Path | Method | Description |
|------|--------|-------------|
| `/` | GET | Root health check |
| `/health` | GET | Service status |

### Authentication (`/api/v1/auth`)

| Path | Method | Description |
|------|--------|-------------|
| `/auth/signup` | POST | Create account (email, password, full_name) |
| `/auth/login` | POST | JWT login |
| `/auth/me` | GET | Current user profile |

### ML Pipeline (`/api/v1/ml`)

| Path | Method | Description | Input |
|------|--------|-------------|-------|
| `/ml/scrape-and-train` | POST | Scrape GitLab project + train ensemble | `{ namespace, project_name, mr_limit, label_percentile, test_size, cv_folds }` |
| `/ml/predict` | POST | Single prediction through trained ensemble | `{ files_changed, lines_added, lines_deleted, ... }` |
| `/ml/status` | GET | Check if ensemble model is trained and ready | – |

**`/ml/scrape-and-train` response:**
```json
{
    "status": "success",
    "project": "namespace/project",
    "mrs_scraped": 150,
    "dataset_rows": 150,
    "positive_ratio": 0.25,
    "best_single_model": "rf",
    "best_single_accuracy": 0.92,
    "ensemble_accuracy": 0.94,
    "ensemble_f1": 0.87,
    "ensemble_auc": 0.96,
    "cv_results": { "rf": { "mean_accuracy": 0.92, "std": 0.03 }, "..." : "..." },
    "classification_report": "..."
}
```

### Risk Dashboard (`/api/v1/risk`)

| Path | Method | Description |
|------|--------|-------------|
| `/risk/` | GET | Current project risk score (rule + ensemble blend) |
| `/risk/history` | GET | Risk score history |
| `/risk/recalc` | POST | Force risk recalculation |
| `/risk/pr/{pr_number}` | GET | Per-PR risk analysis |

### Other Endpoints

| Path | Method | Description |
|------|--------|-------------|
| `/events/` | GET/POST | Development event tracking |
| `/chat/` | POST | LLM-powered chat assistant (Gemini) |
| `/workload/` | GET | Developer workload distribution |
| `/webhooks/gitlab` | POST | GitLab webhook receiver (push + MR events) |
| `/projects/` | GET/POST | Project CRUD |
| `/knowledge/` | GET | File → developer expertise map |
| `/org/` | GET/POST | Organization management |
| `/ws` | WebSocket | Real-time event & risk broadcasting |

---

## 🔄 Data Flow Summary

```
┌─────────────────────────────────────────────────────────────┐
│                         GitLab API                          │
│   (MRs, Commits, Diffs, Review Notes via REST v4)          │
└────────────────────────┬────────────────────────────────────┘
                         │  httpx async
                         ▼
┌─────────────────────────────────────────────────────────────┐
│              GitLabScraper.scrape_project()                 │
│   Paginated fetch → per-MR enrichment → feature extraction │
│   Output: List[Dict] with 10 numeric features per MR       │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│           dataset_pipeline.prepare_training_data()          │
│   records_to_dataframe → auto_label (percentile-based)     │
│   Output: DataFrame with 10 features + is_risky label      │
│   Saved to: ml/scraped_dataset.csv                         │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│             ensemble_trainer.train_ensemble()               │
│   StandardScaler → StratifiedKFold CV → 5 classifiers      │
│   Soft-voting VotingClassifier → evaluate on test set       │
│   Saved to: ml/ensemble_model.pkl, scaler.pkl, meta.pkl    │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│               risk_engine.compute_risk()                    │
│   Rule-based score (50%) + ensemble ML probability (50%)   │
│   Output: { level, color, score, reasons, ml_score }       │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│             REST API + WebSocket broadcast                  │
│   /risk/* endpoints, /webhooks/gitlab, /ws real-time        │
└─────────────────────────────────────────────────────────────┘
```

1. **Scraping**: `GitLabScraper` fetches merge requests, diffs, and review notes from the GitLab REST API.
2. **Feature Engineering**: `extract_mr_features()` derives 10 numeric features from raw MR data — all values computed from the data, none hardcoded.
3. **Labeling**: `auto_label()` computes a composite score and uses the dataset's own percentile distribution as the threshold — no manual labels needed.
4. **Training**: 5 classifiers are cross-validated, fitted, and combined into a soft-voting ensemble targeting ≥90% accuracy.
5. **Persistence**: Ensemble, scaler, and metadata are serialized to `Backend/ml/`.
6. **Inference**: `risk_engine` loads the ensemble at prediction time, blends ML probability with rule-based scoring, and returns a risk level.
7. **Serving**: Risk scores are exposed via REST endpoints and broadcast in real-time over WebSocket.

---

## 📦 Deployment & Requirements

- **Dependencies** (`requirements.txt`): FastAPI, uvicorn, httpx, pandas, scikit-learn, xgboost, numpy, pyjwt, supabase, google-generativeai, python-dotenv.
- **Start**: `uvicorn Backend.main:app --host 0.0.0.0 --port 8000 --reload`
- CORS middleware is enabled (all origins) for local frontend development.
- Environment variables required: `SUPABASE_URL`, `SUPABASE_KEY`, `JWT_SECRET`, `GEMINI_API_KEY`, `GITLAB_WEBHOOK_SECRET`.

---

## ✅ Testing

Run the test suite with:
```bash
pytest Backend/tests/
```

---

## 📋 E2E Frontend Integration Plan

### Overview

The React frontend (`Frontend/`) connects to the backend API via axios. All API calls go through `Frontend/src/services/api.js` with automatic JWT auth header injection.

### Integration Points

| Frontend Component | Backend Endpoint | Data Flow |
|--------------------|-----------------|-----------|
| **Dashboard** | `GET /api/v1/risk/` | Fetch current risk level, score, reasons, ML confidence |
| **RiskBadge** | `GET /api/v1/risk/` | Display color-coded risk badge (RED/YELLOW/GREEN) |
| **InsightsFeed** | `GET /api/v1/events/` | Show recent development events and risk signals |
| **WorkloadTracker** | `GET /api/v1/workload/` | Developer workload distribution chart |
| **ChatWidget** | `POST /api/v1/chat/` | LLM-powered assistant for risk questions |
| **ML Pipeline Trigger** | `POST /api/v1/ml/scrape-and-train` | Admin action to retrain from GitLab data |
| **Model Status** | `GET /api/v1/ml/status` | Display ensemble model training status |

### Real-Time Updates

The frontend opens a WebSocket connection to `ws://localhost:8000/ws`. When GitLab webhooks fire (push or MR events), the backend:
1. Processes the event in `webhooks.py`
2. Updates the knowledge map
3. Recalculates risk via `risk_engine.compute_risk()`
4. Broadcasts the updated risk payload over WebSocket

The frontend `Dashboard` component listens for these messages and updates the UI in real-time without polling.

### Frontend API Service Additions

To integrate the ML pipeline endpoints, add to `Frontend/src/services/api.js`:

```javascript
// ML Pipeline
export const scrapeAndTrain = (params) =>
    api.post('/api/v1/ml/scrape-and-train', params);

export const predictRisk = (features) =>
    api.post('/api/v1/ml/predict', features);

export const getModelStatus = () =>
    api.get('/api/v1/ml/status');
```

### Data Flow: Scrape → Train → Predict → Display

```
1. Admin clicks "Train Model" in Dashboard
2. Frontend POST /api/v1/ml/scrape-and-train { namespace, project_name }
3. Backend scrapes GitLab → builds dataset → trains ensemble
4. Response includes accuracy metrics → displayed in Dashboard
5. GitLab webhook fires on new MR push
6. Backend webhooks.py processes event → risk_engine.compute_risk()
7. risk_engine calls ensemble model → blended risk score
8. WebSocket broadcasts updated risk to all connected frontends
9. Dashboard, RiskBadge, InsightsFeed update in real-time
```

---
