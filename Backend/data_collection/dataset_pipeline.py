"""Dataset pipeline — converts scraped GitLab data to ML-ready DataFrames.

All thresholds for labeling are computed from the data distribution itself
(percentile-based), not hardcoded.
"""

from __future__ import annotations

import os
from typing import Any, Dict, List, Optional

import numpy as np
import pandas as pd


# The feature columns used by all models. Single source of truth.
FEATURE_COLUMNS = [
    "files_changed",
    "lines_added",
    "lines_deleted",
    "add_delete_ratio",
    "deps_updated",
    "reviewer_count",
    "review_comment_count",
    "hours_open",
    "unique_extensions",
    "has_tests",
]

LABEL_COLUMN = "is_risky"


def records_to_dataframe(records: List[Dict[str, Any]]) -> pd.DataFrame:
    """Convert raw scraped feature dicts to a clean DataFrame."""
    df = pd.DataFrame(records)



    for col in FEATURE_COLUMNS:
        if col not in df.columns:
            df[col] = 0
        df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0)

    return df


def auto_label(df: pd.DataFrame, percentile: float = 75.0) -> pd.DataFrame:
    """Label merge requests as risky using a data-driven composite score.

    Uses percentile-based thresholds computed from the dataset itself — no
    hardcoded magic numbers. The composite score weighs:
      files_changed, total_churn, deps_updated, reviewer_count (inverse),
      has_tests (inverse).
    """
    df = df.copy()

    total_churn = df["lines_added"] + df["lines_deleted"]

    # Normalize each signal to 0-1 using the dataset's own min/max
    def _norm(series: pd.Series) -> pd.Series:
        mn, mx = series.min(), series.max()
        if mx == mn:
            return pd.Series(np.zeros(len(series)), index=series.index)
        return (series - mn) / (mx - mn)

    composite = (
        _norm(df["files_changed"]) * 0.25
        + _norm(total_churn) * 0.25
        + _norm(df["deps_updated"]) * 0.15
        + (1 - _norm(df["reviewer_count"])) * 0.15  # fewer reviewers = riskier
        + (1 - df["has_tests"].astype(float)) * 0.10  # no tests = riskier
        + _norm(df["hours_open"]) * 0.10  # long-lived MRs = riskier
    )

    threshold = np.percentile(composite, percentile)
    df[LABEL_COLUMN] = (composite >= threshold).astype(int)

    return df


def save_dataset(df: pd.DataFrame, path: str) -> str:
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    df.to_csv(path, index=False)
    return path


def load_dataset(path: str) -> pd.DataFrame:
    return pd.read_csv(path)


def prepare_training_data(
    records: List[Dict[str, Any]],
    save_path: Optional[str] = None,
    label_percentile: float = 75.0,
) -> pd.DataFrame:
    """End-to-end: records → DataFrame → auto-label → (optionally save)."""
    df = records_to_dataframe(records)
    df = auto_label(df, percentile=label_percentile)
    if save_path:
        save_dataset(df, save_path)
    return df
