from typing import Optional, List
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from ..services.document_service import DocumentService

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
