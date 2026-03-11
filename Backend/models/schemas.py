from pydantic import BaseModel, Field
from typing import Optional, List, Dict
from datetime import datetime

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
