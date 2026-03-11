"""Projects router for project and task management."""

from typing import List

from fastapi import APIRouter, Depends, HTTPException

from ..models.workload_schemas import (
    ProjectCreate,
    ProjectResponse,
    ProjectUpdate,
    TaskCreate,
    TaskResponse,
    TaskUpdate,
)
from ..routers.auth import get_current_user
from ..services.db_manager import get_user_org_id
from ..services.project_service import ProjectService

router = APIRouter(prefix="/projects", tags=["Projects"])


def _to_model_dict(model, exclude_none: bool = False) -> dict:
    if hasattr(model, "model_dump"):
        return model.model_dump(mode="json", exclude_none=exclude_none)
    return model.dict(exclude_none=exclude_none)


@router.get("/", response_model=List[ProjectResponse])
async def list_projects(current_user: dict = Depends(get_current_user)):
    org_id = get_user_org_id(current_user["email"])
    service = ProjectService(org_id=org_id)
    return await service.get_projects()


@router.post("/", response_model=ProjectResponse, status_code=201)
async def create_project(project: ProjectCreate, current_user: dict = Depends(get_current_user)):
    org_id = get_user_org_id(current_user["email"])
    service = ProjectService(org_id=org_id)
    result = await service.create_project(_to_model_dict(project))
    if not result:
        raise HTTPException(status_code=500, detail="Failed to create project")
    return result


@router.put("/{project_id}", response_model=ProjectResponse)
async def update_project(project_id: str, update: ProjectUpdate):
    service = ProjectService()
    result = await service.update_project(project_id, _to_model_dict(update, exclude_none=True))
    if not result:
        raise HTTPException(status_code=404, detail="Project not found")
    return result


@router.delete("/{project_id}")
async def delete_project(project_id: str):
    service = ProjectService()
    success = await service.delete_project(project_id)
    if not success:
        raise HTTPException(status_code=404, detail="Project not found")
    return {"message": "Project deleted"}


@router.get("/{project_id}/tasks", response_model=List[TaskResponse])
async def list_tasks(project_id: str):
    service = ProjectService()
    return await service.get_tasks(project_id)


@router.post("/{project_id}/tasks", response_model=TaskResponse, status_code=201)
async def create_task(project_id: str, task: TaskCreate):
    service = ProjectService()
    data = _to_model_dict(task)
    data["project_id"] = project_id
    result = await service.create_task(data)
    if not result:
        raise HTTPException(status_code=500, detail="Failed to create task")
    return result


@router.put("/tasks/{task_id}", response_model=TaskResponse)
async def update_task(task_id: str, update: TaskUpdate):
    service = ProjectService()
    result = await service.update_task(task_id, _to_model_dict(update, exclude_none=True))
    if not result:
        raise HTTPException(status_code=404, detail="Task not found")
    return result


@router.delete("/tasks/{task_id}")
async def delete_task(task_id: str):
    service = ProjectService()
    success = await service.delete_task(task_id)
    if not success:
        raise HTTPException(status_code=404, detail="Task not found")
    return {"message": "Task deleted"}
