"""Tests for risk engine and risk endpoints."""

from fastapi.testclient import TestClient

from Backend.main import app
from Backend.services.risk_engine import compute_pr_risk, compute_risk

client = TestClient(app)


def test_compute_risk_low():
    result = compute_risk(open_prs=0, blocked_tasks=0, total_tasks=10)
    assert result["level"] == "LOW"
    assert result["color"] == "GREEN"
    assert result["score"] < 35


def test_compute_risk_medium():
    result = compute_risk(open_prs=2, blocked_tasks=0, total_tasks=10)
    assert result["level"] == "MEDIUM"
    assert result["color"] == "YELLOW"


def test_compute_risk_high():
    result = compute_risk(open_prs=5, blocked_tasks=5, total_tasks=10)
    assert result["level"] == "HIGH"
    assert result["color"] == "RED"
    assert result["score"] >= 65


def test_compute_pr_risk_safe():
    result = compute_pr_risk(files_changed=2, lines_added=50, reviewer_count=2, author_experience=0.8)
    assert result["level"] == "LOW"


def test_compute_pr_risk_dangerous():
    result = compute_pr_risk(
        files_changed=25,
        lines_added=2000,
        dependencies_updated=True,
        reviewer_count=0,
        author_experience=0.2,
    )
    assert result["level"] == "HIGH"
    assert len(result["reasons"]) > 0


def test_risk_endpoint():
    response = client.get('/api/v1/risk/')
    assert response.status_code == 200
    data = response.json()
    assert "level" in data
    assert "color" in data
    assert "score" in data


def test_risk_history_endpoint():
    response = client.get('/api/v1/risk/history')
    assert response.status_code == 200
    assert "entries" in response.json()
