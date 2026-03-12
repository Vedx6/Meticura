"""PR Priority Predictor — runtime inference for the priority model.

Loads the trained stacked ensemble and scaler, predicts a priority
score (0–1) for a single PR feature dict. Thread-safe lazy loading.
"""

from __future__ import annotations

import json
import os
import pickle
from typing import Any, Dict, List, Optional

import numpy as np

_MODEL = None
_SCALER = None
_FEATURES: Optional[Dict[str, Any]] = None
_LOAD_ATTEMPTED = False

_MODEL_DIR = os.path.dirname(__file__)


def _load() -> None:
    """Lazy-load model artifacts from disk."""
    global _MODEL, _SCALER, _FEATURES, _LOAD_ATTEMPTED
    if _LOAD_ATTEMPTED:
        return
    _LOAD_ATTEMPTED = True

    model_path = os.path.join(_MODEL_DIR, "pr_priority_model.pkl")
    scaler_path = os.path.join(_MODEL_DIR, "pr_priority_scaler.pkl")
    features_path = os.path.join(_MODEL_DIR, "pr_priority_features.json")

    for path in (model_path, scaler_path, features_path):
        if not os.path.exists(path):
            print(f"PR Priority model not found at {path} — predictions disabled.")
            return

    try:
        with open(model_path, "rb") as f:
            _MODEL = pickle.load(f)
        with open(scaler_path, "rb") as f:
            _SCALER = pickle.load(f)
        with open(features_path, "r") as f:
            _FEATURES = json.load(f)
        print(f"PR Priority model loaded ({_FEATURES.get('training_samples', '?')} training samples)")
    except Exception as exc:
        print(f"Failed to load PR Priority model: {exc}")
        _MODEL = None
        _SCALER = None
        _FEATURES = None


def predict_priority(features: Dict[str, float]) -> Optional[float]:
    """Return priority score 0–1, or None if model unavailable."""
    if _MODEL is None:
        _load()
    if _MODEL is None or _SCALER is None or _FEATURES is None:
        return None

    columns: List[str] = _FEATURES["columns"]
    row = [features.get(col, 0.0) for col in columns]
    X = _SCALER.transform([row])
    score = _MODEL.predict(X)[0]
    return float(np.clip(score, 0.0, 1.0))


def get_feature_columns() -> List[str]:
    """Return the feature column names expected by the model."""
    if _FEATURES is None:
        _load()
    if _FEATURES is None:
        return []
    return list(_FEATURES["columns"])


def is_model_available() -> bool:
    """Check whether the priority model is loaded."""
    if _MODEL is None:
        _load()
    return _MODEL is not None


def reload_model() -> bool:
    """Force-reload from disk (after retraining)."""
    global _MODEL, _SCALER, _FEATURES, _LOAD_ATTEMPTED
    _MODEL = None
    _SCALER = None
    _FEATURES = None
    _LOAD_ATTEMPTED = False
    _load()
    return _MODEL is not None
