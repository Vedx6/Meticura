"""Knowledge map router for expertise profiles and reviewer suggestions."""

from typing import List, Optional

from fastapi import APIRouter, Query

from ..models.workload_schemas import KnowledgeEntry, ReviewerSuggestion
from ..services.knowledge_service import KnowledgeService

router = APIRouter(prefix="/knowledge", tags=["Knowledge Map"])


@router.get("/", response_model=List[KnowledgeEntry])
async def get_knowledge_map(developer: Optional[str] = None):
    service = KnowledgeService()
    return await service.get_expertise_map(developer)


@router.get("/suggest-reviewer", response_model=List[ReviewerSuggestion])
async def suggest_reviewers(
    files: List[str] = Query(..., description="List of changed file paths"),
    exclude: Optional[str] = Query(None, description="Author to exclude from suggestions"),
):
    service = KnowledgeService()
    return await service.suggest_reviewers(files, exclude_author=exclude)
