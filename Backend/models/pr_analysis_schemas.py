"""Pydantic schemas for PR Priority Analysis & Reallocation."""

from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field


class PRPriorityEntry(BaseModel):
    """Summary entry for the priority queue listing."""

    pr_number: int
    pr_title: Optional[str] = None
    pr_url: Optional[str] = None
    repository: str
    author: Optional[str] = None
    reviewers: List[str] = Field(default_factory=list)
    priority_score: float
    priority_badge: str
    risk_level: str = "LOW"
    risk_score: float = 0.0
    hours_open: float = 0.0
    files_changed: int = 0
    has_reallocation: bool = False
    scored_at: Optional[datetime] = None


class PRPriorityDetail(BaseModel):
    """Full priority breakdown for a single PR."""

    pr_number: int
    pr_title: Optional[str] = None
    pr_url: Optional[str] = None
    repository: str
    author: Optional[str] = None
    reviewers: List[str] = Field(default_factory=list)
    priority_score: float
    priority_badge: str
    risk_level: str = "LOW"
    risk_score: float = 0.0
    ml_priority_probability: Optional[float] = None
    breakdown: Dict[str, float] = Field(default_factory=dict)
    reasons: List[str] = Field(default_factory=list)
    features_snapshot: Dict[str, Any] = Field(default_factory=dict)
    reallocation: Optional[Dict[str, Any]] = None
    scored_at: Optional[datetime] = None


class ReallocationSuggestion(BaseModel):
    """A single reallocation recommendation."""

    id: str
    pr_number: int
    repository: str
    reallocation_type: str
    current_assignee: Optional[str] = None
    suggested_assignee: Optional[str] = None
    reason: str = ""
    ai_explanation: Optional[str] = None
    confidence: float = 0.0
    created_at: Optional[datetime] = None


class PRAnalyticsStats(BaseModel):
    """Aggregate statistics for the PR analysis dashboard."""

    total_open_prs: int = 0
    urgent_count: int = 0
    review_soon_count: int = 0
    normal_count: int = 0
    avg_priority_score: float = 0.0
    avg_hours_open: float = 0.0
    top_bottleneck_reviewers: List[Dict[str, Any]] = Field(default_factory=list)
    priority_trend_7d: List[Dict[str, Any]] = Field(default_factory=list)
    reallocation_acceptance_rate: Optional[float] = None


class ModelInfo(BaseModel):
    """Current ML model metadata."""

    model_name: str = "none"
    model_version: str = "none"
    is_available: bool = False
    is_active: bool = False
    accuracy: Optional[float] = None
    f1_score: Optional[float] = None
    feature_count: int = 0
    training_samples: Optional[int] = None
    feature_columns: List[str] = Field(default_factory=list)
    trained_at: Optional[datetime] = None


class ScorePRRequest(BaseModel):
    """Request body for on-demand PR scoring."""

    pr_number: int
    repository: str
    files_changed: int = 0
    lines_added: int = 0
    lines_deleted: int = 0
    dependencies_changed: bool = False
    has_tests: bool = False
    reviewer_count: int = 0
    review_comment_count: int = 0
    hours_open: float = 0.0
    author: Optional[str] = None
    target_branch: Optional[str] = None
    labels: List[str] = Field(default_factory=list)
    pr_title: Optional[str] = None
    pr_url: Optional[str] = None
    reviewers: List[str] = Field(default_factory=list)
