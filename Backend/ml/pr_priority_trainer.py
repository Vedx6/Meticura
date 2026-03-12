"""PR Priority ML Training Pipeline — stacked regression ensemble.

Trains a dedicated model that outputs a continuous priority score (0–1)
for ranking pull requests in a review queue. Separate from the binary
risk classifier in ensemble_trainer.py.

Usage:
    python -m Backend.ml.pr_priority_trainer
"""

from __future__ import annotations

import json
import os
import pickle
from typing import Any, Dict, List, Tuple

import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor, StackingRegressor
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import KFold, cross_val_score, train_test_split
from sklearn.preprocessing import StandardScaler

try:
    from xgboost import XGBRegressor
    _HAS_XGB = True
except ImportError:
    _HAS_XGB = False

# 18 features used by the priority model
PRIORITY_FEATURE_COLUMNS: List[str] = [
    "files_changed",
    "lines_added",
    "lines_deleted",
    "churn_ratio",
    "deps_updated",
    "has_tests",
    "reviewer_count",
    "review_comment_count",
    "hours_open",
    "unique_extensions",
    "author_experience",
    "reviewer_load",
    "target_is_main",
    "label_priority_flag",
    "project_avg_merge_hours",
    "author_recent_merge_rate",
    "blocked_tasks_in_project",
    "open_prs_in_project",
]

_MODEL_DIR = os.path.join(os.path.dirname(__file__))


def _generate_priority_data(n_samples: int = 8000) -> pd.DataFrame:
    """Generate synthetic training data with priority labels."""
    rng = np.random.default_rng(42)
    rows: List[Dict[str, Any]] = []

    for _ in range(n_samples):
        files_changed = max(1, int(rng.lognormal(mean=1.5, sigma=1.0)))
        files_changed = min(files_changed, 500)

        lines_added = max(0, int(files_changed * rng.integers(5, 80) + rng.normal(0, 50)))
        lines_deleted = max(0, int(lines_added * rng.uniform(0.1, 1.2) + rng.normal(0, 20)))
        churn_ratio = round(lines_added / max(lines_deleted, 1), 2)

        deps_updated = int(rng.random() < 0.15)
        has_tests = int(rng.random() < 0.40)

        reviewer_count = int(rng.choice([0, 1, 1, 2, 2, 3]))
        review_comment_count = max(0, int(reviewer_count * rng.integers(0, 5) + rng.integers(0, 3)))

        hours_open = round(max(0.1, float(rng.lognormal(mean=3.0, sigma=1.5))), 1)
        hours_open = min(hours_open, 5000.0)

        unique_extensions = max(1, min(int(rng.lognormal(0.5, 0.7)), 20))
        author_experience = round(float(rng.beta(2, 2)), 3)
        reviewer_load = int(rng.choice([0, 1, 2, 3, 4, 5, 6, 7, 8], p=[0.1, 0.15, 0.2, 0.2, 0.15, 0.1, 0.05, 0.03, 0.02]))
        target_is_main = int(rng.random() < 0.35)
        label_priority_flag = int(rng.random() < 0.08)
        project_avg_merge_hours = round(max(1.0, float(rng.lognormal(3.0, 0.8))), 1)
        author_recent_merge_rate = round(float(rng.beta(5, 2)), 3)
        blocked_tasks_in_project = int(rng.choice([0, 0, 0, 1, 1, 2, 3, 4, 5]))
        open_prs_in_project = int(rng.choice([0, 1, 2, 3, 4, 5, 6, 7, 8, 10]))

        rows.append({
            "files_changed": files_changed,
            "lines_added": lines_added,
            "lines_deleted": lines_deleted,
            "churn_ratio": churn_ratio,
            "deps_updated": deps_updated,
            "has_tests": has_tests,
            "reviewer_count": reviewer_count,
            "review_comment_count": review_comment_count,
            "hours_open": hours_open,
            "unique_extensions": unique_extensions,
            "author_experience": author_experience,
            "reviewer_load": reviewer_load,
            "target_is_main": target_is_main,
            "label_priority_flag": label_priority_flag,
            "project_avg_merge_hours": project_avg_merge_hours,
            "author_recent_merge_rate": author_recent_merge_rate,
            "blocked_tasks_in_project": blocked_tasks_in_project,
            "open_prs_in_project": open_prs_in_project,
        })

    return pd.DataFrame(rows)


def _compute_priority_labels(df: pd.DataFrame) -> pd.Series:
    """Compute composite priority score 0–1 using percentile-based weighting."""
    def _norm(series: pd.Series) -> pd.Series:
        mn, mx = series.min(), series.max()
        if mx == mn:
            return pd.Series(np.zeros(len(series)), index=series.index)
        return (series - mn) / (mx - mn)

    total_churn = df["lines_added"] + df["lines_deleted"]

    composite = (
        _norm(total_churn) * 0.25
        + _norm(df["hours_open"]) * 0.20
        + _norm(df["files_changed"]) * 0.15
        + df["deps_updated"].astype(float) * 0.10
        + (1.0 - df["author_experience"]) * 0.10
        + _norm(df["reviewer_load"]) * 0.10
        + df["target_is_main"].astype(float) * 0.05
        + df["label_priority_flag"].astype(float) * 0.05
    )

    return composite.clip(0.0, 1.0).round(4)


def _try_load_scraped_data() -> pd.DataFrame | None:
    """Attempt to load the existing scraped dataset and adapt columns."""
    scraped_path = os.path.join(_MODEL_DIR, "scraped_dataset.csv")
    if not os.path.exists(scraped_path):
        return None
    try:
        df = pd.read_csv(scraped_path)
        if len(df) < 50:
            return None

        # Map existing columns to priority feature set
        for col in PRIORITY_FEATURE_COLUMNS:
            if col not in df.columns:
                if col == "churn_ratio":
                    df[col] = df["lines_added"] / df["lines_deleted"].replace(0, 1)
                elif col in ("author_experience", "author_recent_merge_rate"):
                    df[col] = 0.5
                elif col in ("reviewer_load", "blocked_tasks_in_project", "open_prs_in_project"):
                    df[col] = 0
                elif col == "target_is_main":
                    df[col] = 0
                elif col == "label_priority_flag":
                    df[col] = 0
                elif col == "project_avg_merge_hours":
                    df[col] = 24.0
                else:
                    df[col] = 0
            df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0)

        return df[PRIORITY_FEATURE_COLUMNS]
    except Exception as e:
        print(f"Could not load scraped data: {e}")
        return None


def train_priority_model(
    min_samples: int = 5000,
    test_size: float = 0.2,
    cv_folds: int = 5,
) -> Dict[str, Any]:
    """Train the stacked regression ensemble for PR priority scoring.

    Returns a dict with model paths and evaluation metrics.
    """
    print("=" * 60)
    print("PR PRIORITY MODEL — Training Pipeline")
    print("=" * 60)

    # ── Data ──────────────────────────────────────────────
    scraped = _try_load_scraped_data()
    synthetic = _generate_priority_data(max(min_samples, 8000))

    if scraped is not None and len(scraped) > 0:
        print(f"Loaded {len(scraped)} rows from scraped_dataset.csv")
        combined = pd.concat([scraped, synthetic], ignore_index=True)
    else:
        print("No scraped data available — using synthetic data only")
        combined = synthetic

    print(f"Total training samples: {len(combined)}")

    # ── Labels ────────────────────────────────────────────
    y = _compute_priority_labels(combined)
    X = combined[PRIORITY_FEATURE_COLUMNS].values.astype(np.float64)

    print(f"Label distribution — mean: {y.mean():.3f}, std: {y.std():.3f}")
    print(f"  URGENT (>0.7):      {(y > 0.7).sum()} ({(y > 0.7).mean()*100:.1f}%)")
    print(f"  REVIEW SOON (0.4-0.7): {((y > 0.4) & (y <= 0.7)).sum()} ({((y > 0.4) & (y <= 0.7)).mean()*100:.1f}%)")
    print(f"  NORMAL (≤0.4):      {(y <= 0.4).sum()} ({(y <= 0.4).mean()*100:.1f}%)")

    # ── Scale ─────────────────────────────────────────────
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X)

    X_train, X_test, y_train, y_test = train_test_split(
        X_scaled, y.values, test_size=test_size, random_state=42,
    )

    # ── Base models ───────────────────────────────────────
    estimators: List[Tuple[str, Any]] = [
        ("gb", GradientBoostingRegressor(
            n_estimators=200, max_depth=6, learning_rate=0.1,
            subsample=0.8, random_state=42,
        )),
        ("rf", RandomForestRegressor(
            n_estimators=150, max_depth=8, min_samples_split=5,
            random_state=42, n_jobs=-1,
        )),
    ]
    if _HAS_XGB:
        estimators.append(("xgb", XGBRegressor(
            n_estimators=200, max_depth=6, learning_rate=0.1,
            subsample=0.8, colsample_bytree=0.8, random_state=42,
        )))

    # ── Cross-validation per base model ───────────────────
    cv = KFold(n_splits=cv_folds, shuffle=True, random_state=42)
    cv_results: Dict[str, Dict[str, float]] = {}

    for name, est in estimators:
        neg_mae = cross_val_score(est, X_train, y_train, cv=cv, scoring="neg_mean_absolute_error")
        r2 = cross_val_score(est, X_train, y_train, cv=cv, scoring="r2")
        cv_results[name] = {
            "cv_mae": round(-neg_mae.mean(), 4),
            "cv_mae_std": round(neg_mae.std(), 4),
            "cv_r2": round(r2.mean(), 4),
            "cv_r2_std": round(r2.std(), 4),
        }
        print(f"\n{name}: CV MAE={cv_results[name]['cv_mae']:.4f} ± {cv_results[name]['cv_mae_std']:.4f}  "
              f"R²={cv_results[name]['cv_r2']:.4f}")

    # ── Stacked ensemble ──────────────────────────────────
    stacker = StackingRegressor(
        estimators=estimators,
        final_estimator=Ridge(alpha=1.0),
        cv=cv_folds,
        n_jobs=-1,
    )
    stacker.fit(X_train, y_train)

    # ── Evaluate ──────────────────────────────────────────
    y_pred = stacker.predict(X_test)
    y_pred = np.clip(y_pred, 0.0, 1.0)

    mae = round(mean_absolute_error(y_test, y_pred), 4)
    rmse = round(np.sqrt(mean_squared_error(y_test, y_pred)), 4)
    r2 = round(r2_score(y_test, y_pred), 4)

    # Spearman rank correlation
    from scipy.stats import spearmanr
    spearman_r, spearman_p = spearmanr(y_test, y_pred)
    spearman_r = round(spearman_r, 4)

    # Bucket classification accuracy
    def _bucket(arr):
        buckets = np.where(arr > 0.7, 2, np.where(arr > 0.4, 1, 0))
        return buckets

    bucket_true = _bucket(y_test)
    bucket_pred = _bucket(y_pred)
    bucket_accuracy = round(np.mean(bucket_true == bucket_pred), 4)

    print(f"\n{'='*60}")
    print(f"STACKED ENSEMBLE — Test Results")
    print(f"  MAE:              {mae}")
    print(f"  RMSE:             {rmse}")
    print(f"  R²:               {r2}")
    print(f"  Spearman ρ:       {spearman_r}")
    print(f"  Bucket Accuracy:  {bucket_accuracy}")
    print(f"{'='*60}")

    # ── Feature importance (from GBR) ─────────────────────
    gb_model = stacker.estimators_[0]
    importances = gb_model.feature_importances_
    feat_importance = sorted(
        zip(PRIORITY_FEATURE_COLUMNS, importances),
        key=lambda x: x[1],
        reverse=True,
    )
    print("\nFeature Importance (GBR):")
    for fname, imp in feat_importance:
        print(f"  {fname:30s} {imp:.4f}")

    # ── Persist ───────────────────────────────────────────
    os.makedirs(_MODEL_DIR, exist_ok=True)

    model_path = os.path.join(_MODEL_DIR, "pr_priority_model.pkl")
    with open(model_path, "wb") as f:
        pickle.dump(stacker, f)

    scaler_path = os.path.join(_MODEL_DIR, "pr_priority_scaler.pkl")
    with open(scaler_path, "wb") as f:
        pickle.dump(scaler, f)

    features_meta = {
        "columns": PRIORITY_FEATURE_COLUMNS,
        "count": len(PRIORITY_FEATURE_COLUMNS),
        "training_samples": len(combined),
        "feature_importance": {name: round(float(imp), 4) for name, imp in feat_importance},
    }
    features_path = os.path.join(_MODEL_DIR, "pr_priority_features.json")
    with open(features_path, "w") as f:
        json.dump(features_meta, f, indent=2)

    # Accuracy CSV
    accuracy_rows = []
    name_map = {"gb": "GradientBoosting", "rf": "RandomForest", "xgb": "XGBoost"}
    for name, _ in estimators:
        cv_m = cv_results.get(name, {})
        accuracy_rows.append({
            "Model": name_map.get(name, name),
            "CV_MAE": cv_m.get("cv_mae", ""),
            "CV_R2": cv_m.get("cv_r2", ""),
        })
    accuracy_rows.append({
        "Model": "StackedEnsemble",
        "CV_MAE": mae,
        "CV_R2": r2,
    })
    acc_csv = os.path.join(_MODEL_DIR, "pr_priority_accuracy.csv")
    pd.DataFrame(accuracy_rows).to_csv(acc_csv, index=False)

    print(f"\nModel saved: {model_path}")
    print(f"Scaler saved: {scaler_path}")
    print(f"Features saved: {features_path}")
    print(f"Accuracy CSV: {acc_csv}")

    return {
        "model_path": model_path,
        "scaler_path": scaler_path,
        "features_path": features_path,
        "mae": mae,
        "rmse": rmse,
        "r2": r2,
        "spearman_r": spearman_r,
        "bucket_accuracy": bucket_accuracy,
        "cv_results": cv_results,
        "training_samples": len(combined),
        "feature_importance": dict(feat_importance),
    }


if __name__ == "__main__":
    train_priority_model()
