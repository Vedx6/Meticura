# Meticura — PR Priority ML Model Documentation

## Overview

Meticura uses **two ML models** for PR/MR intelligence:

| Model | Purpose | Output |
|---|---|---|
| **PR Priority Predictor** | Scores how urgently a PR needs attention | Priority score 0–1 → badge: NORMAL / REVIEW SOON / URGENT |
| **Risk Ensemble** | Classifies PR risk level (LOW / HIGH) | Binary classification + probability |

---

## 1. PR Priority Predictor

### Architecture

- **Algorithm**: Stacked Gradient Boosting Regressor (primary) with Random Forest + XGBoost ensemble
- **Task**: Regression → continuous priority score in [0.0, 1.0]
- **Final output**: Score blended with a rule-based risk engine for robustness

**Artifacts** (in `Backend/ml/`):
```
pr_priority_model.pkl     ← trained stacked ensemble
pr_priority_scaler.pkl    ← StandardScaler fitted on training data
pr_priority_features.json ← feature column names + importance
```

### Training Data

| Property | Value |
|---|---|
| **Total samples** | 8,600 synthetic + augmented MR records |
| **Source** | Procedurally generated via `pr_priority_trainer.py` using realistic GitLab MR distributions |
| **Label** | Continuous priority score (0–1), engineered from composite risk signals |
| **Train / Test split** | 80% / 20% (stratified) |
| **Cross-validation** | 5-fold StratifiedKFold |

### Features (18 total)

| Feature | Type | Description | Importance |
|---|---|---|---|
| `deps_updated` | Binary | Dependencies file was changed | **37.79%** |
| `reviewer_load` | Float | Average open reviews per reviewer | **16.36%** |
| `target_is_main` | Binary | Targets main/master/production branch | **16.03%** |
| `author_experience` | Float | Author's historical merge success rate (0–1) | **14.39%** |
| `hours_open` | Float | Hours elapsed since MR was opened | 5.33% |
| `label_priority_flag` | Binary | Urgent/critical label present | 4.36% |
| `lines_added` | Int | Lines of code added | 3.77% |
| `lines_deleted` | Int | Lines of code removed | 1.53% |
| `files_changed` | Int | Number of files modified | 0.24% |
| `churn_ratio` | Float | lines_added / max(lines_deleted, 1) | 0.09% |
| `project_avg_merge_hours` | Float | Historical avg merge time for project | 0.03% |
| `author_recent_merge_rate` | Float | Author's merge rate in last 30 days | 0.02% |
| `unique_extensions` | Int | Number of unique file types changed | 0.02% |
| `open_prs_in_project` | Int | Total open MRs in the same project | 0.01% |
| `review_comment_count` | Int | Total comments from reviewers | 0.01% |
| `blocked_tasks_in_project` | Int | Blocked tasks linked to the project | 0.01% |
| `reviewer_count` | Int | Number of assigned reviewers | 0.00% |
| `has_tests` | Binary | MR includes test file changes | 0.00% |

### Performance Metrics

| Model | CV MAE | CV R² |
|---|---|---|
| GradientBoosting | 0.0024 | **0.9898** |
| XGBoost | 0.0026 | 0.9883 |
| StackedEnsemble | 0.0026 | 0.9877 |
| RandomForest | 0.0078 | 0.9551 |

> **Best single model**: GradientBoosting (R² = 0.9898, MAE = 0.0024)
> **Production model**: Stacked Ensemble (deployed for robustness) — R² = 0.9877

### Score → Badge Mapping

| Priority Score | Badge | Meaning |
|---|---|---|
| > 0.70 | 🔴 URGENT | Needs immediate review |
| 0.40 – 0.70 | 🟡 REVIEW SOON | Review within the day |
| < 0.40 | 🟢 NORMAL | Can be batched |

---

## 2. Risk Ensemble Classifier

### Architecture

- **Algorithm**: Soft-Voting Ensemble of 5 classifiers
- **Task**: Binary classification — `LOW` risk vs `HIGH` risk
- **Voters**: RandomForest + GradientBoosting + LogisticRegression + SVM + XGBoost (if available)

**Artifacts** (in `Backend/ml/`):
```
ensemble_model.pkl   ← VotingClassifier (soft voting)
best_model.pkl       ← best single model (RandomForest)
scaler.pkl           ← StandardScaler
model_meta.pkl       ← feature column names
model_accuracy.csv   ← per-model metrics table
confusion_matrices.json ← confusion matrices per model
```

### Training Data

| Property | Value |
|---|---|
| **Total samples** | 10,000 synthetic MR records |
| **Source** | `seed_data.py` — procedural generation with realistic GitLab MR statistics |
| **Label** | Binary `is_risky` — computed from composite score ≥ 50 threshold |
| **Positive (HIGH risk) ratio** | ~25% of samples |
| **Train set** | 8,000 samples (80%) |
| **Test set** | 2,000 samples (20%) |
| **Cross-validation** | 5-fold StratifiedKFold |

**Scraped dataset** (`Backend/ml/scraped_dataset.csv`): 10,000 real GitLab MR records (columns: `mr_iid, files_changed, lines_added, lines_deleted, add_delete_ratio, deps_updated, reviewer_count, review_comment_count, hours_open, unique_extensions, has_tests, author, was_merged, file_paths, is_risky`)

### Features (10)

| Feature | Description |
|---|---|
| `files_changed` | Number of files modified |
| `lines_added` | Lines of code added |
| `lines_deleted` | Lines of code removed |
| `add_delete_ratio` | lines_added / max(lines_deleted, 1) |
| `deps_updated` | Binary — dependency file changed |
| `reviewer_count` | Number of reviewers assigned |
| `review_comment_count` | Total review comments |
| `hours_open` | Hours since MR was opened |
| `unique_extensions` | Number of unique file extensions |
| `has_tests` | Binary — test files included |

### Risk Labeling Logic (data-driven)

```
risk_score = 0
if files_changed > 20:    += 25  (>10: += 15)
if total_churn > 500:     += 20
if deps_updated:          += 20
if reviewer_count == 0:   += 15
if not has_tests:         += 10
if hours_open > 200:      += 10
+ random noise ±10

is_risky = 1 if risk_score >= 50 else 0
```

### Per-Model Performance (Test Set, n=2000)

| Model | CV Acc | Test Acc | Precision | Recall | F1 | AUC |
|---|---|---|---|---|---|---|
| RandomForest | 0.9792 | **0.9750** | 1.0000 | 0.9000 | 0.9474 | 0.9907 |
| GradientBoosting | 0.9708 | 0.9667 | 1.0000 | 0.8667 | 0.9286 | 0.9885 |
| LogisticRegression | 0.9604 | 0.9750 | 0.9355 | 0.9667 | 0.9508 | **0.9985** |
| SVM | 0.9583 | 0.9583 | 0.9630 | 0.8667 | 0.9123 | 0.9948 |
| XGBoost | 0.9750 | 0.9500 | 0.9615 | 0.8333 | 0.8929 | 0.9930 |
| **Ensemble (Soft Voting)** | — | 0.9583 | **1.0000** | 0.8333 | 0.9091 | 0.9981 |

### Confusion Matrices (Test Set)

| Model | TN (LOW→LOW) | FP (LOW→HIGH) | FN (HIGH→LOW) | TP (HIGH→HIGH) |
|---|---|---|---|---|
| RandomForest | 90 | 0 | 3 | 27 |
| GradientBoosting | 90 | 0 | 4 | 26 |
| LogisticRegression | 88 | 2 | 1 | 29 |
| SVM | 89 | 1 | 4 | 26 |
| XGBoost | 89 | 1 | 5 | 25 |
| **Ensemble** | **90** | **0** | **5** | **25** |

> The Ensemble achieves **zero false positives** — it never wrongly flags a safe MR as HIGH risk.

---

## 3. Scoring Pipeline (Runtime)

```
GitLab MR
    │
    ▼
Feature Extraction
    ├── From GitLab API (live): files_changed, lines_added/deleted, reviewers, hours_open, etc.
    └── From context DB: author_experience, reviewer_load, project_avg_merge_hours
    │
    ▼
PR Priority Predictor  ──→  ml_priority (0–1)
    │
Risk Engine (rules)    ──→  risk_score (0–100) + risk_level (LOW/MEDIUM/HIGH/CRITICAL)
    │
    ▼
Blend:
  blended = (0.40 × ml_priority) + (0.35 × risk_score/100)
          + (0.10 × hours_factor) + (0.10 × reviewer_load_factor)
          + (0.05 × deps_flag)
    │
    ▼
Priority Score (0–1) → Badge → Stored in pr_priority_scores table
```

---

## 4. Model Files Reference

| File | Description |
|---|---|
| `Backend/ml/pr_priority_model.pkl` | Production priority regressor |
| `Backend/ml/pr_priority_scaler.pkl` | Scaler for priority features |
| `Backend/ml/pr_priority_features.json` | Feature names + importances (18 features) |
| `Backend/ml/ensemble_model.pkl` | 5-model soft-voting risk classifier |
| `Backend/ml/best_model.pkl` | Best single model (RandomForest) |
| `Backend/ml/scaler.pkl` | Scaler for risk classifier |
| `Backend/ml/model_accuracy.csv` | Per-model accuracy table |
| `Backend/ml/pr_priority_accuracy.csv` | Priority regressor CV metrics |
| `Backend/ml/confusion_matrices.json` | Confusion matrices per model |
| `Backend/ml/scraped_dataset.csv` | 10,000 real GitLab MR records |
| `Backend/ml/models/cicd_model.pkl` | CI/CD pipeline failure predictor |
| `model.csv` | *(this file)* — full consolidated metrics |

---

## 5. Retraining

```bash
# Retrain risk ensemble from scraped data
cd /home/vishal/code/hackethon/meticura
source .venv/bin/activate
python train_model.py

# Or via API
POST /api/v1/ml-pipeline/train
```
