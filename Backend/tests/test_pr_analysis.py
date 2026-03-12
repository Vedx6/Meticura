"""Tests for PR Analysis — service, reallocation engine, router, and ML predictor.

Run:  pytest Backend/tests/test_pr_analysis.py -v
"""

import pytest
from unittest.mock import AsyncMock, MagicMock, patch


# ── Schema tests ─────────────────────────────────────────────

class TestPRAnalysisSchemas:
    def test_pr_priority_entry_defaults(self):
        from Backend.models.pr_analysis_schemas import PRPriorityEntry

        entry = PRPriorityEntry(
            pr_number=42, priority_score=0.85,
            repository="test", priority_badge="NORMAL",
        )
        assert entry.pr_number == 42
        assert entry.priority_score == 0.85
        assert entry.priority_badge == "NORMAL"
        assert entry.repository == "test"

    def test_badge_values(self):
        from Backend.models.pr_analysis_schemas import PRPriorityEntry

        for badge in ("URGENT", "REVIEW SOON", "NORMAL"):
            e = PRPriorityEntry(
                pr_number=1, priority_score=0.5,
                priority_badge=badge, repository="r",
            )
            assert e.priority_badge == badge

    def test_score_pr_request(self):
        from Backend.models.pr_analysis_schemas import ScorePRRequest

        req = ScorePRRequest(pr_number=10, repository="myrepo")
        assert req.pr_number == 10
        assert req.repository == "myrepo"

    def test_model_info_defaults(self):
        from Backend.models.pr_analysis_schemas import ModelInfo

        info = ModelInfo()
        assert info.is_active is False
        assert info.feature_columns == []


# ── Trainer tests ────────────────────────────────────────────

class TestPRPriorityTrainer:
    def test_generate_data(self):
        from Backend.ml.pr_priority_trainer import _generate_priority_data

        df = _generate_priority_data(n_samples=100)
        assert len(df) == 100
        assert "lines_added" in df.columns
        assert "files_changed" in df.columns

    def test_compute_labels(self):
        from Backend.ml.pr_priority_trainer import _generate_priority_data, _compute_priority_labels

        df = _generate_priority_data(n_samples=200)
        labels = _compute_priority_labels(df)
        assert len(labels) == len(df)
        assert all(0 <= v <= 1 for v in labels)


# ── Predictor tests ──────────────────────────────────────────

class TestPRPriorityPredictor:
    def test_model_not_available_initially(self):
        from Backend.ml.pr_priority_predictor import is_model_available
        # May or may not be available depending on whether model was trained,
        # but the function should not raise
        result = is_model_available()
        assert isinstance(result, bool)

    def test_predict_returns_none_when_no_model(self):
        from Backend.ml import pr_priority_predictor as mod

        # Force model unavailable
        original_model = mod._MODEL
        mod._MODEL = None
        mod._SCALER = None
        mod._FEATURES = None
        mod._LOAD_ATTEMPTED = True

        result = mod.predict_priority({"lines_added": 100, "files_changed": 5})
        assert result is None

        # Restore
        mod._MODEL = original_model
        mod._LOAD_ATTEMPTED = False


# ── Service tests ────────────────────────────────────────────

class TestPRAnalysisService:
    def test_blend_scores_no_ml(self):
        from Backend.services.pr_analysis_service import PRAnalysisService

        svc = PRAnalysisService()
        blended, components = svc._blend_scores(
            ml_priority=None,
            risk_score=70.0,
            hours_open=36.0,
            reviewer_load=3,
            deps_flag=True,
        )
        # Without ML: 55% norm_risk + 15% staleness + 10% load + 5% dep
        norm_risk = min(70.0 / 100.0, 1.0)
        staleness = min(36.0 / 72.0, 1.0)
        load_signal = min(3 / 10.0, 1.0)
        expected = 0.55 * norm_risk + 0.15 * staleness + 0.10 * load_signal + 0.05 * 1.0
        assert abs(blended - expected) < 0.01

    def test_blend_scores_with_ml(self):
        from Backend.services.pr_analysis_service import PRAnalysisService

        svc = PRAnalysisService()
        blended, components = svc._blend_scores(
            ml_priority=0.9,
            risk_score=60.0,
            hours_open=24.0,
            reviewer_load=2,
            deps_flag=False,
        )
        norm_risk = min(60.0 / 100.0, 1.0)
        staleness = min(24.0 / 72.0, 1.0)
        load_signal = min(2 / 10.0, 1.0)
        expected = 0.40 * 0.9 + 0.30 * norm_risk + 0.15 * staleness + 0.10 * load_signal + 0.05 * 0.0
        assert abs(blended - expected) < 0.01

    def test_badge_assignment(self):
        from Backend.services.pr_analysis_service import _badge_for

        assert _badge_for(0.85) == "URGENT"
        assert _badge_for(0.55) == "REVIEW SOON"
        assert _badge_for(0.35) == "NORMAL"
        assert _badge_for(0.15) == "NORMAL"


# ── Reallocation engine tests ───────────────────────────────

class TestReallocationEngine:
    def test_check_stale_pr(self):
        from Backend.services.reallocation_engine import ReallocationEngine

        engine = ReallocationEngine()

        # PR open 72h with 0 comments → should trigger
        result = engine._check_stale_pr(
            {"pr_number": 1, "repository": "test"},
            {"hours_open": 72, "review_comment_count": 0},
        )
        assert result is not None
        assert result["reallocation_type"] == "escalate"

        # PR open 72h with comments → should NOT trigger
        result2 = engine._check_stale_pr(
            {"pr_number": 1, "repository": "test"},
            {"hours_open": 72, "review_comment_count": 3},
        )
        assert result2 is None

    def test_check_split_candidate(self):
        from Backend.services.reallocation_engine import ReallocationEngine

        engine = ReallocationEngine()

        # Large PR → should trigger
        result = engine._check_split_candidate(
            {"pr_number": 2, "repository": "test", "author": "alice"},
            {"files_changed": 25, "unique_extensions": 5},
        )
        assert result is not None
        assert result["reallocation_type"] == "split_pr"

        # Small PR → no trigger
        result2 = engine._check_split_candidate(
            {"pr_number": 2, "repository": "test", "author": "alice"},
            {"files_changed": 5, "unique_extensions": 2},
        )
        assert result2 is None

    def test_stale_confidence_scales(self):
        from Backend.services.reallocation_engine import ReallocationEngine

        engine = ReallocationEngine()
        r1 = engine._check_stale_pr({"pr_number": 1, "repository": ""}, {"hours_open": 50, "review_comment_count": 0})
        r2 = engine._check_stale_pr({"pr_number": 1, "repository": ""}, {"hours_open": 200, "review_comment_count": 0})
        assert r1["confidence"] < r2["confidence"]
