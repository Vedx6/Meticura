"""Tests for chat endpoints."""

from fastapi.testclient import TestClient

from Backend.main import app

client = TestClient(app)


def test_chat_endpoint(monkeypatch):
    """POST /api/v1/chat/ returns a response payload."""
    from Backend.routers import chat as chat_router

    async def fake_chat(messages, context=""):
        return "Meticura is an AI dashboard for sprint and risk insights."

    monkeypatch.setattr(chat_router.llm_client, "chat", fake_chat)

    response = client.post(
        "/api/v1/chat/",
        json={
            "messages": [{"role": "user", "content": "What is Meticura?"}],
            "context": "Test context",
        },
    )

    assert response.status_code == 200
    data = response.json()
    assert "response" in data
    assert len(data["response"]) > 0


def test_chat_empty_messages(monkeypatch):
    """POST /api/v1/chat/ with empty messages is handled."""
    from Backend.routers import chat as chat_router

    async def fake_chat(messages, context=""):
        return "Please provide more details."

    monkeypatch.setattr(chat_router.llm_client, "chat", fake_chat)

    response = client.post(
        "/api/v1/chat/",
        json={
            "messages": [],
        },
    )

    assert response.status_code == 200


def test_suggestions_endpoint(monkeypatch):
    """GET /api/v1/chat/suggestions returns a list."""
    from Backend.routers import chat as chat_router

    monkeypatch.setattr(chat_router, "get_db", lambda: None)

    response = client.get("/api/v1/chat/suggestions")
    assert response.status_code == 200
    assert isinstance(response.json(), list)


def test_chat_history_requires_auth():
    """GET /api/v1/chat/history requires JWT token."""
    response = client.get("/api/v1/chat/history/test_session")
    assert response.status_code == 401
