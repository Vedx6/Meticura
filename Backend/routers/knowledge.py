"""Knowledge map router for expertise profiles, reviewer suggestions, and GitLab stats."""

from typing import List, Optional

from fastapi import APIRouter, Depends, Query

from ..core.config import settings
from ..models.workload_schemas import KnowledgeEntry, ReviewerSuggestion
from ..routers.auth import get_current_user
from ..services.db_manager import get_db, get_user_org_id
from ..services.gitlab_integration import GitLabIntegration
from ..services.knowledge_service import KnowledgeService

router = APIRouter(prefix="/knowledge", tags=["Knowledge Map"])


@router.get("/", response_model=List[KnowledgeEntry])
async def get_knowledge_map(
    developer: Optional[str] = None,
    current_user: dict = Depends(get_current_user),
):
    service = KnowledgeService()
    entries = await service.get_expertise_map(developer)

    # Auto-sync from GitLab when the local DB knowledge_map is empty
    if not entries and not developer:
        org_id = get_user_org_id(current_user["email"])
        entries = await _sync_knowledge_from_gitlab(org_id)

    return entries


@router.get("/suggest-reviewer", response_model=List[ReviewerSuggestion])
async def suggest_reviewers(
    files: List[str] = Query(..., description="List of changed file paths"),
    exclude: Optional[str] = Query(None, description="Author to exclude from suggestions"),
):
    service = KnowledgeService()
    return await service.suggest_reviewers(files, exclude_author=exclude)


def _get_org_members(org_id: Optional[str]) -> List[dict]:
    db = get_db()
    if not db or not org_id:
        return []
    try:
        result = (
            db.table("users")
            .select("id, email, full_name, gitlab_username, role")
            .eq("org_id", org_id)
            .execute()
        )
        return result.data or []
    except Exception:
        return []


def _get_org_gitlab_org(org_id: Optional[str]) -> Optional[str]:
    db = get_db()
    if db and org_id:
        try:
            result = db.table("organizations").select("gitlab_org").eq("id", org_id).limit(1).execute()
            if result.data and result.data[0].get("gitlab_org"):
                return result.data[0]["gitlab_org"]
        except Exception:
            pass
    return settings.GITLAB_ORG or None


def _get_org_gitlab_url(org_id: Optional[str]) -> Optional[str]:
    db = get_db()
    if db and org_id:
        try:
            result = db.table("organizations").select("gitlab_url").eq("id", org_id).limit(1).execute()
            if result.data and result.data[0].get("gitlab_url"):
                return result.data[0]["gitlab_url"]
        except Exception:
            pass
    return None


def _get_org_gitlab_project(org_id: Optional[str]) -> Optional[str]:
    db = get_db()
    if db and org_id:
        try:
            result = db.table("organizations").select("gitlab_project").eq("id", org_id).limit(1).execute()
            if result.data and result.data[0].get("gitlab_project"):
                return result.data[0]["gitlab_project"]
        except Exception:
            pass
    return None


async def _sync_knowledge_from_gitlab(org_id: Optional[str]) -> List[dict]:
    """Fetch contributor data from GitLab, upsert into knowledge_map, and return entries."""
    gitlab_org = _get_org_gitlab_org(org_id)
    if not gitlab_org:
        return []

    db = get_db()
    gl = GitLabIntegration(base_url=_get_org_gitlab_url(org_id))
    entries: List[dict] = []

    try:
        projects = await gl.get_org_projects(
            gitlab_org, limit=5, project=_get_org_gitlab_project(org_id),
        )
        for proj in projects[:5]:
            contributors = await gl.get_project_contributors(proj["id"])
            for c in contributors[:20]:
                name = c.get("name") or c.get("email", "unknown")
                commit_count = int(c.get("commits", 0))
                additions = int(c.get("additions", 0))

                entry = {
                    "developer": name,
                    "file_path": proj.get("full_path") or proj.get("name", "unknown"),
                    "commit_count": commit_count,
                    "lines_owned": additions,
                    "tech_stack": [],
                    "expertise_score": min(round(commit_count / 50.0 * 0.4 + additions / 5000.0 * 0.3 + 0.3, 3), 1.0),
                    "last_commit_at": None,
                }
                entries.append(entry)

                # Persist to DB so future requests hit cache
                if db:
                    try:
                        db.table("knowledge_map").upsert(
                            entry,
                            on_conflict="developer,file_path",
                        ).execute()
                    except Exception:
                        pass
    except Exception:
        pass

    return entries


@router.get("/gitlab-stats")
async def get_gitlab_knowledge(current_user: dict = Depends(get_current_user)):
    """Fetch GitLab contributor stats and ML risk profiles for all team members."""
    org_id = get_user_org_id(current_user["email"])
    members = _get_org_members(org_id)

    gitlab_usernames = [m["gitlab_username"] for m in members if m.get("gitlab_username")]
    if not gitlab_usernames:
        return {"profiles": [], "project_stats": []}

    gl = GitLabIntegration(base_url=_get_org_gitlab_url(org_id))

    # 1. Per-member ML risk profiles
    profiles = await gl.get_team_knowledge(gitlab_usernames)

    # Enrich with full_name from DB
    username_to_name = {
        m["gitlab_username"]: m.get("full_name", m.get("email", ""))
        for m in members if m.get("gitlab_username")
    }
    for profile in profiles:
        profile["full_name"] = username_to_name.get(profile["gitlab_username"], profile["gitlab_username"])

    # 2. Per-project contributor + language stats
    project_stats = []
    gitlab_org = _get_org_gitlab_org(org_id)
    if gitlab_org:
        projects = await gl.get_org_projects(
            gitlab_org, limit=5, project=_get_org_gitlab_project(org_id),
        )
        for proj in projects[:5]:
            contributors = await gl.get_project_contributors(proj["id"])
            languages = await gl.get_project_languages(proj["id"])
            project_stats.append({
                "project_id": proj["id"],
                "project_name": proj["name"],
                "web_url": proj.get("web_url"),
                "contributors": contributors[:10],
                "languages": languages,
            })

    return {"profiles": profiles, "project_stats": project_stats}


@router.post("/sync")
async def sync_knowledge(current_user: dict = Depends(get_current_user)):
    """Force a re-sync of expertise data from GitLab into the knowledge_map table."""
    org_id = get_user_org_id(current_user["email"])
    entries = await _sync_knowledge_from_gitlab(org_id)
    return {"synced": len(entries), "message": f"Synced {len(entries)} entries from GitLab"}
