# AI & ML Setup Guide

## Overview

Meticura includes two trained ML models and a Google Gemini LLM integration:

1. **Risk Ensemble Classifier** — 5-model ensemble (RandomForest, GradientBoosting, XGBoost, LogisticRegression, SVM) for binary risk classification of merge requests
2. **PR Priority Predictor** — Stacked regression ensemble (GradientBoosting + RandomForest → Ridge meta-learner) for continuous priority scoring (0–1)
3. **Gemini AI Chat** — Google Gemini LLM for conversational AI assistant, report generation, and insights

---

## Tech Stack

| Technology | Version | Purpose |
|-----------|---------|---------|
| scikit-learn | latest | Ensemble classifiers, preprocessing, evaluation |
| XGBoost | latest | Gradient boosting classifier & regressor |
| pandas | latest | Data manipulation & feature engineering |
| NumPy | latest | Numerical operations |
| Google Generative AI | latest | Gemini LLM integration |

---

## Project Structure

```
Backend/
├── ml/
│   ├── train.py                   # Basic RandomForest risk model trainer
│   ├── seed_data.py               # Synthetic data generator (10k+ samples)
│   ├── pr_priority_trainer.py     # Stacked priority model trainer
│   ├── pr_priority_predictor.py   # Priority model inference (lazy-loaded)
│   ├── pr_priority_features.json  # Feature metadata for priority model
│   ├── pr_priority_accuracy.csv   # Priority model performance metrics
│   ├── model_accuracy.csv         # Risk model performance metrics
│   ├── confusion_matrices.json    # Confusion matrices for all models
│   ├── scraped_dataset.csv        # Training dataset (generated)
│   └── models/                    # Saved model artifacts (.pkl)
├── data_collection/
│   ├── gitlab_scraper.py          # GitLab REST API scraper
│   ├── dataset_pipeline.py        # Raw data → ML-ready DataFrame
│   └── ensemble_trainer.py        # 5-classifier ensemble pipeline
├── services/
│   ├── llm_client.py              # Gemini LLM client
│   ├── risk_engine.py             # Two-stage risk scoring (rules + ML)
│   └── pr_analysis_service.py     # PR analysis orchestration
└── routers/
    ├── ml_pipeline.py             # ML training/prediction API endpoints
    └── pr_analysis.py             # PR scoring API endpoints

# Root-level training scripts
train_model.py                     # Full pipeline: scrape GitLab → train ensemble
retrain.py                         # Retrain risk ensemble on existing dataset
retrain_priority.py                # Retrain PR priority model
check_and_train.py                 # Check dataset, train & report accuracy
parallel_scrape.py                 # Parallel GitLab MR scraper
```

---

## Prerequisites

- **Python 3.10+** with virtual environment activated
- Backend dependencies installed (`pip install -r Backend/requirements.txt`)
- (Optional) **GitLab Token** for scraping real MR data
- (Required for AI chat) **Gemini API Key**

---

## Model 1: Risk Ensemble Classifier

### What It Does

Classifies merge requests as **HIGH / MEDIUM / LOW risk** using a soft-voting ensemble of 5 classifiers. Outputs risk level + confidence scores.

### Features (10 inputs)

| Feature | Type | Description |
|---------|------|-------------|
| `files_changed` | int | Number of files modified |
| `lines_added` | int | Lines of code added |
| `lines_deleted` | int | Lines of code deleted |
| `add_delete_ratio` | float | Ratio of additions to deletions |
| `deps_updated` | binary | Whether dependencies were modified |
| `reviewer_count` | int | Number of assigned reviewers |
| `review_comment_count` | int | Total review comments |
| `hours_open` | float | Hours since MR was opened |
| `unique_extensions` | int | Number of distinct file types |
| `has_tests` | binary | Whether test files are included |

### Training

**Option A — Quick train with synthetic data:**

```bash
python check_and_train.py
```

This generates 1,000 synthetic samples if no dataset exists, or uses the existing `Backend/ml/scraped_dataset.csv`.

**Option B — Full pipeline (scrape real GitLab data + train):**

```bash
python train_model.py
```

This scrapes MR data from 35+ public GitLab projects (targeting 10,000 rows), auto-labels using percentile-based thresholds, and trains the ensemble.

**Option C — Retrain on existing dataset:**

```bash
python retrain.py
```

Uses the existing `Backend/ml/scraped_dataset.csv` without re-scraping.

### Output Artifacts

| File | Description |
|------|-------------|
| `Backend/ml/models/ensemble_model.pkl` | Soft-voting ensemble (5 classifiers) |
| `Backend/ml/models/best_model.pkl` | Best single classifier |
| `Backend/ml/models/scaler.pkl` | StandardScaler for feature normalization |
| `Backend/ml/models/model_meta.pkl` | Feature list metadata |
| `Backend/ml/model_accuracy.csv` | Per-model accuracy table |
| `Backend/ml/confusion_matrices.json` | Confusion matrices |

### Performance

- **Ensemble accuracy**: ~97.5%
- **Zero false positives** on test set
- **Cross-validated** with 5-fold stratified CV
- Individual model accuracies: RF ~97%, GB ~97%, XGB ~97%, LR ~95%, SVM ~96%

---

## Model 2: PR Priority Predictor

### What It Does

Outputs a continuous **priority score (0–1)** for ranking PRs in a review queue.
Maps to badges: `NORMAL` (< 0.4) → `REVIEW SOON` (0.4–0.7) → `URGENT` (> 0.7).

### Features (18 inputs)

| Feature | Type | Description |
|---------|------|-------------|
| `files_changed` | int | Files modified in the PR |
| `lines_added` | int | Lines added |
| `lines_deleted` | int | Lines deleted |
| `churn_ratio` | float | Ratio of adds to deletes |
| `deps_updated` | binary | Dependency files changed |
| `has_tests` | binary | Test files included |
| `reviewer_count` | int | Assigned reviewers |
| `review_comment_count` | int | Number of review comments |
| `hours_open` | float | Hours since PR opened |
| `unique_extensions` | int | Distinct file types |
| `author_experience` | float | Author's historical merge rate (0–1) |
| `reviewer_load` | float | Current reviewer workload (0–1) |
| `target_is_main` | binary | Targeting main/master branch |
| `label_priority_flag` | binary | Has priority label |
| `project_avg_merge_hours` | float | Project's average merge time |
| `author_recent_merge_rate` | float | Author's recent merge rate |
| `blocked_tasks_in_project` | int | Blocked tasks in the project |
| `open_prs_in_project` | int | Open PRs in the project |

### Training

```bash
python retrain_priority.py

# With options:
python retrain_priority.py --scraped        # Prefer real data if available
python retrain_priority.py --samples 10000  # Minimum synthetic samples
```

Or programmatically:

```python
from Backend.ml.pr_priority_trainer import train_priority_model
metrics = train_priority_model(min_samples=5000)
```

### Output Artifacts

| File | Description |
|------|-------------|
| `Backend/ml/pr_priority_model.pkl` | Stacked ensemble regressor |
| `Backend/ml/pr_priority_scaler.pkl` | StandardScaler |
| `Backend/ml/pr_priority_features.json` | Feature columns + metadata |
| `Backend/ml/pr_priority_accuracy.csv` | Performance metrics |

### Performance

- **R² = 0.9898** (GradientBoosting best single model)
- **MAE = 0.0024**
- Stacked ensemble R² = 0.9877

---

## Gemini AI Integration

### Setup

Set the API key in your `.env`:

```env
GEMINI_API_KEY=your-gemini-api-key
LLM_MODEL=gemini-3-flash-preview
```

### How It's Used

| Feature | Description |
|---------|-------------|
| **AI Chat** | Context-aware conversational assistant for DevOps queries |
| **Sprint Reports** | AI-generated sprint summaries with recommendations |
| **AI Insights** | Proactive suggestions based on project data |
| **Risk Explanations** | Natural language explanations of ML risk scores |

### Client Location

The Gemini client is in `Backend/services/llm_client.py`. It initializes with the API key from environment variables and provides async methods for text generation.

---

## GitLab Data Scraping

### Real-Time API Scraping

For training on real MR data from public GitLab projects:

```bash
# Full pipeline — scrapes 35+ projects, targets 10k rows
python train_model.py

# Parallel scraper — faster, 3 concurrent scrapers
python parallel_scrape.py
```

Configuration in `parallel_scrape.py`:
- **CONCURRENCY**: 3 parallel project scrapers
- **MR_PER_PROJECT**: 300 MRs per project
- **TARGET_ROWS**: 10,000
- **Output**: `Backend/ml/scraped_dataset.csv`

### Scrape Log

Progress is logged to `scrape_log.txt` with project resolution status and row counts.

---

## API Endpoints for ML

### Risk Prediction

```
POST /api/v1/ml/predict
Body: { feature dict with 10 features }
Response: { risk_level, confidence, scores }
```

### PR Priority Scoring

```
POST /api/v1/pr-analysis/score
Body: { PR metadata }
Response: { priority_score, badge, risk_level }
```

### Model Retraining

```
POST /api/v1/pr-analysis/retrain
POST /api/v1/ml/scrape-and-train
```

### Model Status

```
GET /api/v1/ml/status
GET /api/v1/pr-analysis/model-info
```

---

## Quick Start Summary

```bash
# 1. Activate virtual environment
source .venv/bin/activate

# 2. Install dependencies
pip install -r Backend/requirements.txt

# 3. Train risk ensemble (synthetic data)
python check_and_train.py

# 4. Train PR priority model
python retrain_priority.py

# 5. Start backend (models auto-load on first request)
uvicorn Backend.main:app --reload --port 8000

# 6. Test predictions
curl -X POST http://localhost:8000/api/v1/ml/predict \
  -H "Content-Type: application/json" \
  -d '{"files_changed": 15, "lines_added": 500, "lines_deleted": 100, ...}'
```

Models are lazy-loaded at inference time — no restart needed after training.
