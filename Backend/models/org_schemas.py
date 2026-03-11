"""Schemas for organization, team management, and AI insights."""
from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field


# ── Organization ──────────────────────────────────────────────
class OrgCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    gitlab_org: Optional[str] = None
    gitlab_url: Optional[str] = None  # Self-hosted GitLab base URL e.g. https://gitlab.company.com


class OrgResponse(BaseModel):
    id: str
    name: str
    slug: str
    gitlab_org: Optional[str] = None
    gitlab_url: Optional[str] = None
    created_at: Optional[datetime] = None
    member_count: int = 0


# ── Team Member Management ───────────────────────────────────
class AddMemberRequest(BaseModel):
    email: str
    full_name: str
    gitlab_username: str
    role: str = Field(default="member", pattern="^(admin|manager|member)$")
    password: str = Field(..., min_length=8)


class UpdateMemberRequest(BaseModel):
    full_name: Optional[str] = None
    gitlab_username: Optional[str] = None
    role: Optional[str] = Field(default=None, pattern="^(admin|manager|member)$")
    is_active: Optional[bool] = None


class MemberResponse(BaseModel):
    id: str
    email: str
    full_name: Optional[str] = None
    role: str = "member"
    gitlab_username: Optional[str] = None
    avatar_url: Optional[str] = None
    is_active: bool = True
    gitlab_data: Optional[Dict[str, Any]] = None
    created_at: Optional[datetime] = None


class MemberGitLabStats(BaseModel):
    username: str
    avatar_url: Optional[str] = None
    public_repos: int = 0
    followers: int = 0
    total_commits: int = 0
    top_languages: List[str] = []
    recent_repos: List[Dict[str, Any]] = []
    contributions: Dict[str, Any] = {}


# ── Task Assignment ──────────────────────────────────────────
class TaskAssignRequest(BaseModel):
    assignee: str
    reason: Optional[str] = None


class TaskReassignRequest(BaseModel):
    new_assignee: str
    reason: Optional[str] = None


class AssignmentHistoryEntry(BaseModel):
    id: str
    task_id: str
    previous_assignee: Optional[str] = None
    new_assignee: str
    reason: Optional[str] = None
    assigned_by: str
    created_at: Optional[datetime] = None


# ── AI Insights ──────────────────────────────────────────────
class InsightResponse(BaseModel):
    id: str
    insight_type: str
    title: str
    summary: str
    details: Dict[str, Any] = {}
    severity: str = "info"
    is_read: bool = False
    created_at: Optional[datetime] = None


class InsightGenerateRequest(BaseModel):
    force: bool = False
