from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, Field


class RiskResult(BaseModel):
    level: str
    color: str
    score: int
    reasons: List[str] = Field(default_factory=list)


class RiskLogEntry(BaseModel):
    id: Optional[str] = None
    pr_count: int = 0
    blocked_count: int = 0
    risk_level: str = "LOW"
    risk_score: int = 0
    ml_score: Optional[float] = None
    reasons: List[str] = Field(default_factory=list)
    triggered_by: str = "manual"
    created_at: Optional[datetime] = None


class RiskHistoryResponse(BaseModel):
    entries: List[RiskLogEntry] = Field(default_factory=list)
    current: Optional[RiskResult] = None


class PRRiskScore(BaseModel):
    pr_number: int
    repository: str
    risk_level: str
    risk_score: int
    priority_score: float
    reasons: List[str] = Field(default_factory=list)
    files_changed: List[str] = Field(default_factory=list)
    author: Optional[str] = None
    created_at: Optional[datetime] = None


class GitHubEventParsed(BaseModel):
    id: Optional[str] = None
    event_type: str
    action: Optional[str] = None
    repository: Optional[str] = None
    author: Optional[str] = None
    branch: Optional[str] = None
    files_changed: List[str] = Field(default_factory=list)
    lines_added: int = 0
    lines_deleted: int = 0
    dependencies_changed: bool = False
    message: Optional[str] = None
    created_at: Optional[datetime] = None


class EventFilterParams(BaseModel):
    event_type: Optional[str] = None
    repository: Optional[str] = None
    author: Optional[str] = None
    limit: int = 50
