"""ML Pipeline Router — scrape GitLab, train ensemble, check model status."""

from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter(prefix="/ml", tags=["ML Pipeline"])


class ScrapeTrainRequest(BaseModel):
    gitlab_token: Optional[str] = None
    namespace: str
    project_name: str
    mr_limit: int = 200
    label_percentile: float = 75.0
    test_size: float = 0.2
    cv_folds: int = 5


class PredictRequest(BaseModel):
    files_changed: float = 0
    lines_added: float = 0
    lines_deleted: float = 0
    deps_updated: float = 0
    reviewer_count: float = 0
    review_comment_count: float = 0
    hours_open: float = 0
    unique_extensions: float = 0
    has_tests: float = 0


@router.post("/scrape-and-train")
async def scrape_and_train(req: ScrapeTrainRequest):
    """Scrape a GitLab project and train the ensemble model end-to-end."""
    from ..data_collection.gitlab_scraper import GitLabScraper
    from ..data_collection.dataset_pipeline import prepare_training_data
    from ..data_collection.ensemble_trainer import train_ensemble

    scraper = GitLabScraper(token=req.gitlab_token)
    project_id = await scraper.resolve_project_id(req.namespace, req.project_name)
    if project_id is None:
        raise HTTPException(status_code=404, detail=f"Project {req.namespace}/{req.project_name} not found on GitLab")

    records = await scraper.scrape_project(project_id, mr_limit=req.mr_limit)
    if len(records) < 20:
        raise HTTPException(status_code=422, detail=f"Only {len(records)} MRs scraped — need at least 20 for training")

    import os
    save_path = os.path.join(os.path.dirname(__file__), "..", "ml", "scraped_dataset.csv")
    df = prepare_training_data(records, save_path=save_path, label_percentile=req.label_percentile)

    results = train_ensemble(df, test_size=req.test_size, cv_folds=req.cv_folds)

    return {
        "status": "success",
        "project": f"{req.namespace}/{req.project_name}",
        "mrs_scraped": len(records),
        "dataset_rows": results["samples_total"],
        "positive_ratio": results["positive_ratio"],
        "best_single_model": results["best_single_name"],
        "best_single_accuracy": results["best_single_accuracy"],
        "ensemble_accuracy": results["ensemble_accuracy"],
        "ensemble_f1": results["ensemble_f1"],
        "ensemble_auc": results["ensemble_auc"],
        "cv_results": results["cv_results"],
        "classification_report": results["classification_report"],
    }


@router.post("/predict")
async def predict_risk(req: PredictRequest):
    """Run a single prediction through the trained ensemble."""
    from ..data_collection.ensemble_trainer import predict_risk as _predict

    features = req.model_dump()
    features["add_delete_ratio"] = round(
        features["lines_added"] / max(features["lines_deleted"], 1), 2
    )

    result = _predict(features)
    if result is None:
        raise HTTPException(status_code=503, detail="No trained model available. Run /ml/scrape-and-train first.")

    return result


@router.get("/status")
async def model_status():
    """Check if an ensemble model is trained and ready."""
    from ..data_collection.ensemble_trainer import load_ensemble

    loaded = load_ensemble()
    if loaded is None:
        return {"trained": False, "message": "No ensemble model found. Run /ml/scrape-and-train first."}

    _, _, features = loaded
    return {
        "trained": True,
        "features": features,
        "message": "Ensemble model is loaded and ready for predictions.",
    }
