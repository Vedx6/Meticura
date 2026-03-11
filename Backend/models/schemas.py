from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any
from datetime import datetime


# ─── Chat (USER 2 imports these) ────────────────────────────────
class Message(BaseModel):
    role: str
    content: str

class ChatRequest(BaseModel):
    messages: List[Message]
    context: Optional[str] = ""

class ChatResponse(BaseModel):
    response: str
    usage_stats: Optional[dict] = None


# ─── GitHub Events (USER 3 imports these) ────────────────────────
class GitHubEvent(BaseModel):
    type: str
    actor: str
    repo: str
    summary: str
    timestamp: str


# ─── Risk Engine (USER 3 imports these) ──────────────────────────
class RiskResult(BaseModel):
    level: str
    color: str
    score: int
    reasons: List[str]


# ─── Workload & Projects (USER 4 imports these) ─────────────────
class WorkloadMember(BaseModel):
    member_name: str
    task_count: int = 0
    blocked_count: int = 0
    pr_count: int = 0

class WorkloadUpdate(BaseModel):
    members: List[WorkloadMember]

class ProjectCreate(BaseModel):
    name: str
    sprint_number: Optional[int] = 1

class ProjectResponse(BaseModel):
    id: str
    name: str
    sprint_number: Optional[int] = None
    status: str = "active"
    risk_level: str = "LOW"
    created_at: Optional[datetime] = None

class TaskResponse(BaseModel):
    id: str
    title: str
    assignee: Optional[str] = None
    status: str = "open"
    is_blocked: bool = False


# ─── Legacy (backward compat) ───────────────────────────────────
class UserBase(BaseModel):
    username: str
    email: str
    role: str

class User(UserBase):
    id: str
    created_at: datetime

class ProjectBase(BaseModel):
    name: str
    description: Optional[str] = None
    repository_url: str

class Project(ProjectBase):
    id: str
    owner_id: str
    risk_score: float = 0.0
    created_at: datetime

class SprintInsight(BaseModel):
    project_id: str
    sprint_id: str
    risk_assessment: str
    bottlenecks: List[str]
    developer_health: Dict[str, str]
    prediction_meta: Dict[str, Any]
    generated_at: datetime = Field(default_factory=datetime.now)
