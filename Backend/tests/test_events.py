"""Tests for event processing and event endpoints."""

from fastapi.testclient import TestClient

from Backend.main import app
from Backend.services.event_service import EventService

client = TestClient(app)


def test_parse_push_event():
    svc = EventService()
    payload = {
        "ref": "refs/heads/main",
        "pusher": {"name": "alice"},
        "repository": {"full_name": "meticura/platform"},
        "commits": [
            {"message": "feat: add auth", "added": ["auth.py"], "modified": [], "removed": []}
        ],
    }
    result = svc.parse_push_event(payload)
    assert result["event_type"] == "push"
    assert result["author"] == "alice"
    assert "auth.py" in result["files_changed"]


def test_parse_pr_event():
    svc = EventService()
    payload = {
        "action": "opened",
        "repository": {"full_name": "meticura/platform"},
        "pull_request": {
            "title": "Add feature X",
            "user": {"login": "bob"},
            "head": {"ref": "feat/x"},
            "additions": 100,
            "deletions": 20,
        },
    }
    result = svc.parse_pull_request_event(payload)
    assert result["event_type"] == "pull_request"
    assert result["author"] == "bob"
    assert result["lines_added"] == 100


def test_events_endpoint():
    response = client.get('/api/v1/events/')
    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)


def test_webhook_events_endpoint():
    response = client.get('/api/v1/webhooks/events')
    assert response.status_code == 200
    assert "events" in response.json()
