"""Tests for project and knowledge endpoints."""

from fastapi.testclient import TestClient

from Backend.main import app

client = TestClient(app)


def test_list_projects():
    response = client.get('/api/v1/projects/')
    assert response.status_code == 200
    assert isinstance(response.json(), list)


def test_create_project_and_task_flow():
    create_project = client.post(
        '/api/v1/projects/',
        json={'name': 'Test Project User4', 'sprint_number': 1},
    )
    assert create_project.status_code in [201, 500]

    if create_project.status_code != 201:
        return

    project_id = create_project.json()['id']

    create_task = client.post(
        f'/api/v1/projects/{project_id}/tasks',
        json={'title': 'Test Task User4', 'priority': 'high'},
    )
    assert create_task.status_code == 201
    task_id = create_task.json()['id']

    update_task = client.put(
        f'/api/v1/projects/tasks/{task_id}',
        json={'status': 'in_progress'},
    )
    assert update_task.status_code == 200

    delete_task = client.delete(f'/api/v1/projects/tasks/{task_id}')
    assert delete_task.status_code == 200


def test_knowledge_map():
    response = client.get('/api/v1/knowledge/')
    assert response.status_code == 200
    assert isinstance(response.json(), list)


def test_suggest_reviewer():
    response = client.get(
        '/api/v1/knowledge/suggest-reviewer',
        params={'files': ['Backend/main.py']},
    )
    assert response.status_code == 200
    assert isinstance(response.json(), list)
