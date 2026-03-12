"""PR Analysis Router — priority scoring, reallocation, and analytics.

Self-contained router. Does NOT modify any existing files.
Register via: ``app.include_router(router, prefix=settings.API_V1_PREFIX)``
"""

from __future__ import annotations

import logging
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query

from ..models.pr_analysis_schemas import (
    ModelInfo,
    PRAnalyticsStats,
    PRPriorityDetail,
    PRPriorityEntry,
    ReallocationSuggestion,
    ScorePRRequest,
)
from ..services.pr_analysis_service import PRAnalysisService
from ..services.reallocation_engine import ReallocationEngine

_log = logging.getLogger("pr_analysis.router")

router = APIRouter(prefix="/pr-analysis", tags=["PR Analysis"])


# ── Helpers ──────────────────────────────────────────────────

def _get_db_client():
    """Return a DB client compatible with both current and future branches."""
    try:
        from ..services.db_manager import get_db
        return get_db()
    except Exception:
        pass
    try:
        from ..services.database import SupabaseService
        svc = SupabaseService()
        return svc.get_client() if svc.client else None
    except Exception:
        return None


def _get_current_user_safe():
    """Import auth dependency lazily to avoid import failures."""
    try:
        from ..routers.auth import get_current_user
        return get_current_user
    except Exception:
        async def _noop_user():
            return {}
        return _noop_user


def _get_org_id(user: Dict[str, Any]) -> Optional[str]:
    """Resolve org_id from user dict."""
    try:
        from ..services.db_manager import get_user_org_id
        return get_user_org_id(user.get("email", ""))
    except Exception:
        return None


_analysis_service = PRAnalysisService()
_reallocation_engine = ReallocationEngine()


# ── Endpoints ────────────────────────────────────────────────


@router.get(
    "/queue",
    response_model=List[PRPriorityEntry],
    summary="Get prioritized PR queue",
)
async def get_priority_queue(
    limit: int = Query(20, ge=1, le=100),
    user: Dict[str, Any] = Depends(_get_current_user_safe()),
):
    """Return PRs ordered by priority score (highest first)."""
    org_id = _get_org_id(user)
    return await _analysis_service.get_priority_queue(org_id=org_id, limit=limit)


@router.get(
    "/detail/{pr_number}",
    response_model=PRPriorityDetail,
    summary="Get detailed priority breakdown for a PR",
)
async def get_pr_detail(
    pr_number: int,
    repository: str = Query(""),
    user: Dict[str, Any] = Depends(_get_current_user_safe()),
):
    """Detailed view of a single PR including score components."""
    org_id = _get_org_id(user)
    result = await _analysis_service.get_pr_detail(pr_number, repository=repository, org_id=org_id)
    if not result:
        raise HTTPException(status_code=404, detail="PR not found")
    return result


@router.post(
    "/score",
    response_model=PRPriorityEntry,
    summary="Score a single PR on-demand",
)
async def score_single_pr(
    body: ScorePRRequest,
    user: Dict[str, Any] = Depends(_get_current_user_safe()),
):
    """Compute / refresh the priority score for a single PR."""
    org_id = _get_org_id(user)
    pr_data = body.model_dump()
    result = await _analysis_service.score_pr(
        pr_data=pr_data,
        org_id=org_id,
    )
    if not result:
        raise HTTPException(status_code=404, detail="Could not score PR — not found or no data")
    return result


@router.post(
    "/score-all",
    summary="Rescore all open PRs",
)
async def score_all_prs(
    user: Dict[str, Any] = Depends(_get_current_user_safe()),
):
    """Batch-rescore every open PR for the organization."""
    org_id = _get_org_id(user)
    result = await _analysis_service.score_all_open_prs(org_id=org_id)
    count = result.get("scored", 0) if isinstance(result, dict) else int(result or 0)
    return {"message": f"Scored {count} open PRs", "count": count}


@router.get(
    "/stats",
    response_model=PRAnalyticsStats,
    summary="Analytics summary for PR priorities",
)
async def get_stats(
    user: Dict[str, Any] = Depends(_get_current_user_safe()),
):
    """Aggregate stats: total, urgent, distribution, trend data."""
    org_id = _get_org_id(user)
    return await _analysis_service.get_stats(org_id=org_id)


# ── Reallocation endpoints ──────────────────────────────────


@router.get(
    "/reallocations",
    response_model=List[ReallocationSuggestion],
    summary="List pending reallocation suggestions",
)
async def get_reallocations(
    user: Dict[str, Any] = Depends(_get_current_user_safe()),
):
    org_id = _get_org_id(user)
    rows = await _reallocation_engine.get_pending_suggestions(org_id=org_id)
    return rows


@router.post(
    "/reallocations/{suggestion_id}/accept",
    summary="Accept a reallocation suggestion",
)
async def accept_reallocation(
    suggestion_id: str,
    user: Dict[str, Any] = Depends(_get_current_user_safe()),
):
    ok = await _reallocation_engine.accept_suggestion(suggestion_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Suggestion not found")
    return {"status": "accepted", "id": suggestion_id}


@router.post(
    "/reallocations/{suggestion_id}/dismiss",
    summary="Dismiss a reallocation suggestion",
)
async def dismiss_reallocation(
    suggestion_id: str,
    user: Dict[str, Any] = Depends(_get_current_user_safe()),
):
    ok = await _reallocation_engine.dismiss_suggestion(suggestion_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Suggestion not found")
    return {"status": "dismissed", "id": suggestion_id}


@router.post(
    "/reallocations/check/{pr_number}",
    response_model=Optional[ReallocationSuggestion],
    summary="Check triggers and suggest reallocation for a PR",
)
async def check_reallocation(
    pr_number: int,
    repository: str = Query(""),
    user: Dict[str, Any] = Depends(_get_current_user_safe()),
):
    """Run trigger checks on a specific PR and return suggestion (if any)."""
    org_id = _get_org_id(user)
    detail = await _analysis_service.get_pr_detail(pr_number, repository=repository, org_id=org_id)
    if not detail:
        raise HTTPException(status_code=404, detail="PR not found")
    suggestion = await _reallocation_engine.check_and_suggest(detail, org_id=org_id)
    return suggestion


# ── Model metadata ───────────────────────────────────────────


@router.get(
    "/model-info",
    response_model=ModelInfo,
    summary="Get current ML model metadata",
)
async def get_model_info(
    user: Dict[str, Any] = Depends(_get_current_user_safe()),
):
    """Return metadata about the trained priority model."""
    try:
        from ..ml.pr_priority_predictor import is_model_available, get_feature_columns
        available = is_model_available()
    except Exception:
        available = False

    feature_columns = []
    trained_at = None
    accuracy = None

    if available:
        try:
            feature_columns = get_feature_columns()
        except Exception:
            pass

        db = _get_db_client()
        if db:
            try:
                result = (
                    db.table("pr_priority_model_meta")
                    .select("*")
                    .order("trained_at", desc=True)
                    .limit(1)
                    .execute()
                )
                if result.data:
                    meta = result.data[0]
                    trained_at = meta.get("trained_at")
                    accuracy = meta.get("metrics", {}).get("r2") or meta.get("metrics", {}).get("spearman")
            except Exception:
                pass

    return ModelInfo(
        model_name="pr_priority_stacking_regressor",
        is_available=available,
        feature_count=len(feature_columns),
        feature_columns=feature_columns,
        trained_at=trained_at,
        accuracy=accuracy,
    )


@router.post(
    "/retrain",
    summary="Trigger model retraining",
)
async def retrain_model(
    user: Dict[str, Any] = Depends(_get_current_user_safe()),
):
    """Trigger an async model retrain. Will reload the model on completion."""
    try:
        from ..ml.pr_priority_trainer import train_priority_model
        metrics = train_priority_model()
        # Reload model in predictor
        try:
            from ..ml.pr_priority_predictor import reload_model
            reload_model()
        except Exception:
            pass
        return {"status": "success", "metrics": metrics}
    except Exception as exc:
        _log.error("Retrain failed: %s", exc)
        raise HTTPException(status_code=500, detail=f"Training failed: {exc}")
