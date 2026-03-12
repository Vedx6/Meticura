"""Tests for the PR Priority ML model — training and inference pipeline.

Run:  pytest Backend/tests/test_pr_priority_model.py -v
"""

import numpy as np
import pytest


class TestSyntheticDataGeneration:
    def test_generates_correct_rows(self):
        from Backend.ml.pr_priority_trainer import _generate_priority_data

        df = _generate_priority_data(n_samples=50)
        assert len(df) == 50

    def test_all_feature_columns_present(self):
        from Backend.ml.pr_priority_trainer import _generate_priority_data, PRIORITY_FEATURE_COLUMNS

        df = _generate_priority_data(n_samples=20)
        for col in PRIORITY_FEATURE_COLUMNS:
            assert col in df.columns, f"Missing column: {col}"

    def test_values_are_non_negative(self):
        from Backend.ml.pr_priority_trainer import _generate_priority_data

        df = _generate_priority_data(n_samples=100)
        for col in df.select_dtypes(include=[np.number]).columns:
            assert (df[col] >= 0).all(), f"Negative values in {col}"


class TestLabelComputation:
    def test_labels_bounded(self):
        from Backend.ml.pr_priority_trainer import _generate_priority_data, _compute_priority_labels

        df = _generate_priority_data(n_samples=300)
        labels = _compute_priority_labels(df)
        assert all(0 <= v <= 1 for v in labels)

    def test_labels_variance(self):
        from Backend.ml.pr_priority_trainer import _generate_priority_data, _compute_priority_labels

        df = _generate_priority_data(n_samples=500)
        labels = _compute_priority_labels(df)
        # Should have some spread
        assert np.std(labels) > 0.05


class TestEndToEndTraining:
    def test_train_produces_metrics(self):
        from Backend.ml.pr_priority_trainer import train_priority_model

        metrics = train_priority_model(min_samples=200)
        assert "r2" in metrics
        assert "mae" in metrics
        assert metrics["r2"] > -1  # Should be reasonable
        assert metrics["mae"] < 1.0

    def test_predictor_works_after_training(self):
        from Backend.ml.pr_priority_trainer import train_priority_model
        from Backend.ml.pr_priority_predictor import predict_priority, reload_model, is_model_available

        train_priority_model(min_samples=200)
        reload_model()
        assert is_model_available()

        score = predict_priority({
            "lines_added": 200,
            "lines_deleted": 50,
            "files_changed": 10,
            "commits": 5,
            "hours_open": 48,
            "review_comments": 3,
            "has_conflicts": 0,
            "is_draft": 0,
            "dependencies_changed": 1,
            "test_files_changed": 2,
            "unique_extensions": 3,
            "max_file_changes": 80,
            "description_length": 200,
            "ci_failures": 0,
            "labels_count": 2,
            "author_experience": 0.7,
            "reviewer_load": 3,
            "review_comment_count": 3,
        })
        assert score is not None
        assert 0 <= score <= 1

    def test_predictor_handles_missing_features(self):
        from Backend.ml.pr_priority_predictor import predict_priority, reload_model

        reload_model()
        # Partial features — should still return a score (fills missing with 0)
        score = predict_priority({
            "lines_added": 100,
            "files_changed": 5,
        })
        # May return None or a score depending on model availability
        if score is not None:
            assert 0 <= score <= 1
