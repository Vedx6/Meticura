"""CI/CD Failure Forecasting Router.

Provides endpoints to:
- Forecast failure probability for an upcoming pipeline run
- Trigger a full analysis (scrape history → train model → forecast)
- Retrieve historical pipeline data with commit-level signal breakdown
- List stored predictions from the DB
- Explicitly retrain the model on a project's pipeline history

All data is pulled live from the GitLab API.  No mock data.
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel

from ..routers.auth import get_current_user
from ..services.cicd_forecaster import CICDForecaster

router = APIRouter(prefix="/cicd", tags=["CI/CD Forecasting"])


# ── Request / response models ─────────────────────────────────────────────────

class AnalyzeRequest(BaseModel):
    project_id: str
    ref: str = "main"
    retrain: bool = True


class TrainRequest(BaseModel):
    project_id: str
    limit: int = 150


# ── Helpers ───────────────────────────────────────────────────────────────────

def _get_db():
    try:
        from ..services.db_manager import get_db
        return get_db()
    except Exception:
        return None


# ── Endpoints ─────────────────────────────────────────────────────────────────

@router.get("/forecast/{project_id:path}")
async def get_failure_forecast(
    project_id: str,
    ref: str = Query("main", description="Branch / ref to forecast"),
    current_user: dict = Depends(get_current_user),
) -> Dict[str, Any]:
    """
    Forecast failure probability for the next pipeline run on `ref`.

    Fetches:
    - Recent pipeline history from GitLab API
    - Commits pushed since the last completed pipeline
    - File-level diff signals (dep changes, config changes, test changes)

    Returns a failure probability score (0.0–1.0) and the contributing signals.
    Uses ML ensemble if a model is trained; falls back to a heuristic otherwise.
    """
    forecaster = CICDForecaster()
    forecast = await forecaster.forecast_next_build(project_id=project_id, ref=ref)
    await forecaster.maybe_notify(forecast)
    return forecast


@router.post("/analyze")
async def analyze_project(
    req: AnalyzeRequest,
    current_user: dict = Depends(get_current_user),
) -> Dict[str, Any]:
    """
    Full end-to-end analysis for a GitLab project:
    1. Fetch historical pipeline results
    2. Extract commit-level signals for each pipeline
    3. Train (or retrain) an ML ensemble on that history
    4. Forecast failure probability for the next build
    5. Persist the prediction to DB
    6. Emit a notification if risk is high

    `retrain=false` skips model training and goes straight to forecasting
    (useful for fast follow-up queries when data hasn't changed much).
    """
    forecaster = CICDForecaster()
    result = await forecaster.run_full_analysis(
        project_id=req.project_id,
        ref=req.ref,
        retrain=req.retrain,
    )
    await forecaster.maybe_notify(result)
    return result


@router.post("/train/{project_id:path}")
async def retrain_model(
    project_id: str,
    req: Optional[TrainRequest] = None,
    current_user: dict = Depends(get_current_user),
) -> Dict[str, Any]:
    """
    Explicitly re-fetch historical pipeline data and retrain the CI/CD
    failure-prediction model.

    Returns training metrics (accuracy, AUC, sample count).
    """
    limit = (req.limit if req else None) or 150
    forecaster = CICDForecaster()
    df = await forecaster.build_training_dataset(project_id=project_id, limit=limit)
    if df.empty:
        raise HTTPException(
            status_code=404,
            detail=(
                f"No historical pipeline data found for project '{project_id}'. "
                "Ensure the project has completed pipelines (success or failed) and "
                "the GITLAB_TOKEN has read access."
            ),
        )
    metrics = forecaster.train_model(df)
    if "error" in metrics:
        raise HTTPException(status_code=422, detail=metrics["error"])
    metrics["training_rows"] = len(df)
    return {"status": "trained", "project_id": project_id, **metrics}


@router.get("/history/{project_id:path}")
async def get_pipeline_history(
    project_id: str,
    ref: Optional[str] = Query(None, description="Filter by branch/ref"),
    limit: int = Query(50, ge=1, le=200),
    current_user: dict = Depends(get_current_user),
) -> Dict[str, Any]:
    """
    Fetch raw pipeline history for a project directly from the GitLab API.

    Each pipeline entry includes:
    - Pipeline metadata (id, ref, sha, status, duration, created_at)
    - Commit signals extracted from the triggering SHA
      (files changed, dependency/config/test flags)
    - History features at the time of that pipeline run

    This is the same data used to build the training dataset.
    """
    forecaster = CICDForecaster()
    all_pips = await forecaster.fetch_pipelines(
        project_id, per_page=100, max_pages=3, ref=ref
    )
    terminal = [
        p for p in all_pips if p.get("status") in ("success", "failed", "canceled")
    ][:limit]

    if not terminal:
        return {
            "project_id": project_id,
            "pipelines": [],
            "summary": {"total": 0, "success": 0, "failed": 0, "failure_rate": 0.0},
        }

    enriched: List[Dict[str, Any]] = []
    for idx, p in enumerate(terminal):
        sha = p.get("sha", "")
        signals: Dict[str, Any] = {}
        if sha:
            signals = await forecaster.extract_commit_signals(project_id, sha)
        history = forecaster.compute_history_features(terminal[idx + 1:])
        enriched.append({
            "pipeline_id": p["id"],
            "ref": p.get("ref", ""),
            "sha": sha,
            "status": p.get("status", ""),
            "duration_secs": p.get("duration"),
            "created_at": p.get("created_at", ""),
            "updated_at": p.get("updated_at", ""),
            "web_url": p.get("web_url", ""),
            "commit_signals": signals,
            "history_at_run": history,
        })

    total = len(terminal)
    success_count = sum(1 for p in terminal if p.get("status") == "success")
    failed_count = total - success_count
    return {
        "project_id": project_id,
        "ref_filter": ref,
        "pipelines": enriched,
        "summary": {
            "total": total,
            "success": success_count,
            "failed": failed_count,
            "failure_rate": round(failed_count / total, 4) if total else 0.0,
        },
    }


@router.get("/predictions")
async def list_predictions(
    project_id: Optional[str] = Query(None, description="Filter by project ID"),
    limit: int = Query(20, ge=1, le=100),
    current_user: dict = Depends(get_current_user),
) -> Dict[str, Any]:
    """
    List stored CI/CD failure predictions from the database.

    Returns the most recent predictions, optionally filtered by project.
    """
    db = _get_db()
    if not db:
        return {"predictions": [], "message": "Database not configured"}
    try:
        q = (
            db.table("cicd_predictions")
            .select("*")
            .order("created_at", desc=True)
            .limit(limit)
        )
        if project_id:
            q = q.eq("project_id", project_id)
        result = q.execute()
        return {"predictions": result.data or []}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"DB error: {exc}")


@router.get("/model/status")
async def model_status(
    current_user: dict = Depends(get_current_user),
) -> Dict[str, Any]:
    """
    Check whether the CI/CD ML model has been trained and is ready.
    Returns model file metadata if available.
    """
    from ..services.cicd_forecaster import _CICD_MODEL_PATH, _CICD_SCALER_PATH
    import pickle

    model_exists = _CICD_MODEL_PATH.exists()
    scaler_exists = _CICD_SCALER_PATH.exists()

    if not model_exists:
        return {
            "trained": False,
            "message": "No CI/CD model trained yet. POST /cicd/analyze to train one.",
        }

    try:
        with open(_CICD_MODEL_PATH, "rb") as fh:
            artifact = pickle.load(fh)
        feature_cols = artifact.get("feature_cols", [])
        data_source  = artifact.get("data_source", "live_gitlab")
        model_label  = "Ensemble (general)" if data_source == "synthetic_baseline" else "Ensemble"
    except Exception:
        return {
            "trained": False,
            "message": "Model artifact exists but could not be loaded (may be corrupt).",
        }

    return {
        "trained": True,
        "model_type": model_label,
        "data_source": data_source,
        "feature_columns": feature_cols,
        "model_path": str(_CICD_MODEL_PATH),
        "scaler_trained": scaler_exists,
    }
