from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, Field


class WorkloadMember(BaseModel):
    member_name: str = Field(min_length=1, max_length=120)
    task_count: int = Field(default=0, ge=0)
    blocked_count: int = Field(default=0, ge=0)
    pr_count: int = Field(default=0, ge=0)
    expertise_score: float = Field(default=0.0, ge=0.0)


class WorkloadMemberResponse(WorkloadMember):
    id: Optional[str] = None
    updated_at: Optional[datetime] = None


class WorkloadUpdate(BaseModel):
    task_count: Optional[int] = Field(default=None, ge=0)
    blocked_count: Optional[int] = Field(default=None, ge=0)
    pr_count: Optional[int] = Field(default=None, ge=0)
    expertise_score: Optional[float] = Field(default=None, ge=0.0)


class WorkloadSummary(BaseModel):
    total_members: int
    total_tasks: int
    total_blocked: int
    total_prs: int
    avg_tasks_per_member: float
    risk_indicator: str


class ProjectCreate(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    description: Optional[str] = None
    repository_url: Optional[str] = None
    sprint_number: int = Field(default=1, ge=1)


class ProjectUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=160)
    description: Optional[str] = None
    sprint_number: Optional[int] = Field(default=None, ge=1)
    status: Optional[str] = None
    risk_level: Optional[str] = None


class ProjectResponse(BaseModel):
    id: str
    name: str
    description: Optional[str] = None
    repository_url: Optional[str] = None
    sprint_number: int = 1
    status: str = "active"
    risk_level: str = "LOW"
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    task_count: int = 0
    blocked_count: int = 0


class TaskCreate(BaseModel):
    title: str = Field(min_length=1, max_length=240)
    description: Optional[str] = None
    assignee: Optional[str] = None
    priority: str = "medium"
    project_id: Optional[str] = None
    deadline: Optional[datetime] = None


class TaskUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=240)
    description: Optional[str] = None
    assignee: Optional[str] = None
    status: Optional[str] = None
    is_blocked: Optional[bool] = None
    priority: Optional[str] = None
    deadline: Optional[datetime] = None


class TaskResponse(BaseModel):
    id: str
    title: str
    description: Optional[str] = None
    assignee: Optional[str] = None
    status: str = "open"
    is_blocked: bool = False
    priority: str = "medium"
    project_id: Optional[str] = None
    deadline: Optional[datetime] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


class KnowledgeEntry(BaseModel):
    developer: str
    file_path: str
    commit_count: int = Field(default=0, ge=0)
    lines_owned: int = Field(default=0, ge=0)
    tech_stack: List[str] = Field(default_factory=list)
    expertise_score: float = Field(default=0.0, ge=0.0)
    last_commit_at: Optional[datetime] = None


class ReviewerSuggestion(BaseModel):
    developer: str
    expertise_score: float
    commit_count: int
    reason: str
