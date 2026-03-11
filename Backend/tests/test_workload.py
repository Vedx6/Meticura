"""Tests for workload endpoints."""

from fastapi.testclient import TestClient

from Backend.main import app

client = TestClient(app)


def test_get_workload():
    response = client.get('/api/v1/workload/')
    assert response.status_code == 200
    assert isinstance(response.json(), list)


def test_get_workload_summary():
    response = client.get('/api/v1/workload/summary')
    assert response.status_code == 200
    data = response.json()
    assert 'total_members' in data
    assert 'total_tasks' in data
    assert 'risk_indicator' in data


def test_add_member_and_fetch():
    payload = {
        'member_name': 'TestUser4_Workload',
        'task_count': 3,
        'blocked_count': 0,
        'pr_count': 1,
        'expertise_score': 0.5,
    }

    response = client.post('/api/v1/workload/', json=payload)
    assert response.status_code in [201, 409]

    if response.status_code == 201:
        fetch = client.get('/api/v1/workload/TestUser4_Workload')
        assert fetch.status_code == 200


def test_get_nonexistent_member():
    response = client.get('/api/v1/workload/NonExistentUser12345')
    assert response.status_code == 404
