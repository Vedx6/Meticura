"""Risk Engine - two-stage scoring (rules + ensemble ML)."""

import os
import pickle
from typing import Any, Dict, List, Optional

import numpy as np


def compute_risk(
    open_prs: int = 0,
    blocked_tasks: int = 0,
    total_tasks: int = 0,
    recent_events: Optional[List[Dict[str, Any]]] = None,
) -> dict:
    """Compute project-level risk and return normalized risk payload."""
    reasons = []

    if open_prs > 2 and blocked_tasks > 3:
        level = "HIGH"
        score = min(85 + (open_prs * 2) + (blocked_tasks * 3), 100)
        reasons.append(
            f"{open_prs} open PRs with {blocked_tasks} blocked tasks - critical bottleneck"
        )
    elif open_prs > 1 or blocked_tasks > 1:
        level = "MEDIUM"
        score = min(max(35 + (open_prs * 8) + (blocked_tasks * 10), 35), 64)
        if open_prs > 1:
            reasons.append(f"{open_prs} open PRs require attention")
        if blocked_tasks > 1:
            reasons.append(f"{blocked_tasks} blocked tasks slowing sprint")
    else:
        level = "LOW"
        score = min(max(5 + (open_prs * 5) + (blocked_tasks * 5), 0), 34)

    if total_tasks > 0:
        blocked_ratio = blocked_tasks / total_tasks
        if blocked_ratio > 0.3:
            reasons.append(f"{int(blocked_ratio * 100)}% of tasks are blocked")
            score = min(score + 15, 100)

    recent_events = recent_events or []
    if recent_events:
        dep_changes = sum(1 for event in recent_events if event.get("dependencies_changed"))
        if dep_changes > 0:
            reasons.append(f"{dep_changes} dependency changes detected")
            score = min(score + dep_changes * 8, 100)

        large_prs = sum(
            1
            for event in recent_events
            if event.get("lines_added", 0) + event.get("lines_deleted", 0) > 500
        )
        if large_prs > 0:
            reasons.append(f"{large_prs} large PR(s) with 500+ line changes")
            score = min(score + large_prs * 5, 100)

    ml_score = _get_ensemble_prediction(open_prs, blocked_tasks, total_tasks, recent_events)
    if ml_score is not None:
        score = int(score * 0.5 + ml_score * 100 * 0.5)
        reasons.append(f"Ensemble ML confidence: {ml_score:.2f}")

    if score >= 65:
        level = "HIGH"
    elif score >= 35:
        level = "MEDIUM"
    else:
        level = "LOW"

    color = {"HIGH": "RED", "MEDIUM": "YELLOW", "LOW": "GREEN"}[level]

    return {
        "level": level,
        "color": color,
        "score": score,
        "reasons": reasons,
        "ml_score": ml_score,
    }


def compute_pr_risk(
    files_changed: int = 0,
    lines_added: int = 0,
    lines_deleted: int = 0,
    dependencies_updated: bool = False,
    reviewer_count: int = 0,
    author_experience: float = 0.5,
) -> dict:
    """Compute risk for a single PR using weighted heuristics."""
    score = 0
    reasons = []

    if files_changed > 20:
        score += 25
        reasons.append(f"{files_changed} files changed - very large PR")
    elif files_changed > 10:
        score += 15
        reasons.append(f"{files_changed} files changed - large PR")
    elif files_changed > 5:
        score += 8

    total_lines = lines_added + lines_deleted
    if total_lines > 1000:
        score += 25
        reasons.append(f"{total_lines} total line changes")
    elif total_lines > 500:
        score += 15
    elif total_lines > 100:
        score += 8

    if dependencies_updated:
        score += 20
        reasons.append("Dependency files modified - risk of breaking changes")

    if reviewer_count == 0:
        score += 15
        reasons.append("No reviewers assigned")
    elif reviewer_count < 2:
        score += 5

    if author_experience < 0.3:
        score += 15
        reasons.append("Author has low experience score")
    elif author_experience < 0.6:
        score += 8

    score = min(score, 100)
    if score >= 65:
        level = "HIGH"
    elif score >= 35:
        level = "MEDIUM"
    else:
        level = "LOW"

    color = {"HIGH": "RED", "MEDIUM": "YELLOW", "LOW": "GREEN"}[level]
    return {"level": level, "color": color, "score": score, "reasons": reasons}


def _get_ensemble_prediction(
    open_prs: int,
    blocked_tasks: int,
    total_tasks: int,
    recent_events: List[Dict[str, Any]],
) -> Optional[float]:
    """Load trained ensemble model and return probability of high risk."""
    try:
        from ..data_collection.ensemble_trainer import predict_risk as _ensemble_predict
    except ImportError:
        return _get_ml_prediction_legacy(open_prs, blocked_tasks, total_tasks, recent_events)

    avg_files = 0.0
    avg_lines_added = 0.0
    avg_lines_deleted = 0.0
    dep_changes = 0
    review_comments = 0
    avg_hours = 0.0
    if recent_events:
        avg_files = float(np.mean([len(e.get("files_changed", [])) for e in recent_events]))
        avg_lines_added = float(np.mean([e.get("lines_added", 0) for e in recent_events]))
        avg_lines_deleted = float(np.mean([e.get("lines_deleted", 0) for e in recent_events]))
        dep_changes = sum(1 for e in recent_events if e.get("dependencies_changed"))

    features = {
        "files_changed": avg_files,
        "lines_added": avg_lines_added,
        "lines_deleted": avg_lines_deleted,
        "add_delete_ratio": avg_lines_added / max(avg_lines_deleted, 1),
        "deps_updated": dep_changes,
        "reviewer_count": open_prs,
        "review_comment_count": review_comments,
        "hours_open": avg_hours,
        "unique_extensions": 0,
        "has_tests": 0,
    }

    result = _ensemble_predict(features)
    if result is not None:
        return result["risk_probability"]
    # Fallback to legacy single model
    return _get_ml_prediction_legacy(open_prs, blocked_tasks, total_tasks, recent_events)


def _get_ml_prediction_legacy(
    open_prs: int,
    blocked_tasks: int,
    total_tasks: int,
    recent_events: List[Dict[str, Any]],
) -> Optional[float]:
    """Legacy: load old single RandomForest from ml/model.pkl."""
    model_path = os.path.join(os.path.dirname(__file__), "..", "ml", "model.pkl")
    if not os.path.exists(model_path):
        return None

    try:
        with open(model_path, "rb") as model_file:
            model = pickle.load(model_file)

        avg_files = 0.0
        avg_lines_added = 0.0
        avg_lines_deleted = 0.0
        dep_changes = 0
        if recent_events:
            avg_files = float(np.mean([len(e.get("files_changed", [])) for e in recent_events]))
            avg_lines_added = float(np.mean([e.get("lines_added", 0) for e in recent_events]))
            avg_lines_deleted = float(np.mean([e.get("lines_deleted", 0) for e in recent_events]))
            dep_changes = sum(1 for e in recent_events if e.get("dependencies_changed"))

        import pandas as pd

        feature_names = [
            "files_changed",
            "lines_added",
            "lines_deleted",
            "add_delete_ratio",
            "deps_updated",
            "reviewer_count",
            "experience_score",
            "test_coverage_delta",
        ]
        features = pd.DataFrame(
            [[
                avg_files,
                avg_lines_added,
                avg_lines_deleted,
                avg_lines_added / max(avg_lines_deleted, 1),
                dep_changes,
                open_prs,
                0.5,
                0.0,
            ]],
            columns=feature_names,
        )

        return float(model.predict_proba(features)[0][1])
    except Exception as exc:
        print(f"ML prediction failed: {exc}")
        return None
