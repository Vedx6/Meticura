from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from ..routers.auth import get_current_user
from ..services.db_manager import get_db, get_user_org_id
from ..services.document_service import DocumentService
from ..services.gitlab_integration import GitLabIntegration

router = APIRouter(prefix="/documents", tags=["Documents"])
_svc = DocumentService()


class DocCreate(BaseModel):
    title: str
    content: str
    author: str = "Anonymous"
    tags: List[str] = []


class DocUpdate(BaseModel):
    title: Optional[str] = None
    content: Optional[str] = None
    tags: Optional[List[str]] = None


@router.get("/")
async def list_documents(tag: Optional[str] = None, search: Optional[str] = None, limit: int = 50):
    docs = await _svc.list(tag=tag, search=search, limit=limit)
    return {"documents": docs}


# ── GitLab Docs Integration (must be BEFORE /{doc_id}) ──────


def _get_org_gitlab_org(org_id: Optional[str]) -> Optional[str]:
    db = get_db()
    if not db or not org_id:
        return None
    try:
        result = db.table("organizations").select("gitlab_org").eq("id", org_id).limit(1).execute()
        if result.data:
            return result.data[0].get("gitlab_org")
    except Exception:
        pass
    return None


def _get_org_gitlab_project(org_id: Optional[str]) -> Optional[str]:
    db = get_db()
    if not db or not org_id:
        return None
    try:
        result = db.table("organizations").select("gitlab_project").eq("id", org_id).limit(1).execute()
        if result.data:
            return result.data[0].get("gitlab_project")
    except Exception:
        pass
    return None


@router.get("/gitlab-docs")
async def get_gitlab_docs(
    project_id: Optional[int] = None,
    current_user: dict = Depends(get_current_user),
):
    """Fetch README and wiki pages from GitLab org projects."""
    org_id = get_user_org_id(current_user["email"])
    gl = GitLabIntegration()
    docs = []

    if project_id:
        # Single project
        readme = await gl.get_project_readme(project_id)
        if readme:
            docs.append({
                "type": "readme",
                "title": f"README — Project {project_id}",
                "content": readme["content"],
                "source": "gitlab",
                "project_id": project_id,
            })
        wiki_pages = await gl.get_project_wiki_pages(project_id)
        for page in wiki_pages:
            docs.append({
                "type": "wiki",
                "title": page["title"],
                "content": page["content"],
                "source": "gitlab",
                "project_id": project_id,
                "slug": page["slug"],
            })
    else:
        # Org-level: fetch from first few projects
        gitlab_org = _get_org_gitlab_org(org_id)
        if gitlab_org:
            projects = await gl.get_org_projects(
                gitlab_org, limit=5,
                project=_get_org_gitlab_project(org_id),
            )
            for proj in projects[:5]:
                readme = await gl.get_project_readme(proj["id"])
                if readme:
                    docs.append({
                        "type": "readme",
                        "title": f"README — {proj['name']}",
                        "content": readme["content"],
                        "source": "gitlab",
                        "project_id": proj["id"],
                        "project_name": proj["name"],
                    })
                wiki_pages = await gl.get_project_wiki_pages(proj["id"])
                for page in wiki_pages[:3]:
                    docs.append({
                        "type": "wiki",
                        "title": f"{page['title']} — {proj['name']}",
                        "content": page["content"],
                        "source": "gitlab",
                        "project_id": proj["id"],
                        "project_name": proj["name"],
                        "slug": page["slug"],
                    })

    return {"documents": docs, "source": "gitlab"}


# ── CRUD routes (after gitlab-docs to avoid path conflict) ──


@router.get("/{doc_id}")
async def get_document(doc_id: str):
    doc = await _svc.get(doc_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    return doc


@router.post("/")
async def create_document(body: DocCreate):
    doc = await _svc.create(title=body.title, content=body.content, author=body.author, tags=body.tags)
    return doc


@router.put("/{doc_id}")
async def update_document(doc_id: str, body: DocUpdate):
    doc = await _svc.update(doc_id, title=body.title, content=body.content, tags=body.tags)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    return doc


@router.delete("/{doc_id}")
async def delete_document(doc_id: str):
    ok = await _svc.delete(doc_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Document not found")
    return {"deleted": True}
