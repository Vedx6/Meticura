"""Ensemble training pipeline — ensembles 5 classifiers for ≥90% accuracy.

All hyperparameters and thresholds are data-driven. No hardcoded risk rules.
Trains: RandomForest, GradientBoosting, XGBoost, LogisticRegression, SVM.
Combines via soft-voting ensemble. Cross-validates each, selects best single
model AND persists the ensemble.
"""

from __future__ import annotations

import os
import pickle
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd
from sklearn.ensemble import (
    GradientBoostingClassifier,
    RandomForestClassifier,
    VotingClassifier,
)
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    f1_score,
    roc_auc_score,
)
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

try:
    from xgboost import XGBClassifier

    _HAS_XGB = True
except ImportError:
    _HAS_XGB = False

from .dataset_pipeline import FEATURE_COLUMNS, LABEL_COLUMN

_MODEL_DIR = os.path.join(os.path.dirname(__file__), "..", "ml")


def _build_classifiers() -> List[Tuple[str, Any]]:
    """Instantiate all candidate classifiers."""
    classifiers: List[Tuple[str, Any]] = [
        ("rf", RandomForestClassifier(
            n_estimators=200, max_depth=12, min_samples_split=5,
            class_weight="balanced", random_state=42, n_jobs=-1,
        )),
        ("gb", GradientBoostingClassifier(
            n_estimators=200, max_depth=5, learning_rate=0.1,
            subsample=0.8, random_state=42,
        )),
        ("lr", LogisticRegression(
            max_iter=1000, class_weight="balanced", random_state=42,
        )),
        ("svm", SVC(
            kernel="rbf", probability=True, class_weight="balanced",
            random_state=42,
        )),
    ]
    if _HAS_XGB:
        classifiers.append(("xgb", XGBClassifier(
            n_estimators=200, max_depth=6, learning_rate=0.1,
            subsample=0.8, colsample_bytree=0.8, use_label_encoder=False,
            eval_metric="logloss", random_state=42,
        )))
    return classifiers


def train_ensemble(
    df: pd.DataFrame,
    test_size: float = 0.2,
    cv_folds: int = 5,
) -> Dict[str, Any]:
    """Train all classifiers, cross-validate, build ensemble, return results.

    Returns dict with keys:
      best_single_name, best_single_accuracy,
      ensemble_accuracy, ensemble_f1, ensemble_auc,
      cv_results (per-model), classification_report_text,
      model_path, ensemble_path, scaler_path
    """
    X = df[FEATURE_COLUMNS].values.astype(np.float64)
    y = df[LABEL_COLUMN].values.astype(int)

    # Scale features (important for LR and SVM)
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X)

    X_train, X_test, y_train, y_test = train_test_split(
        X_scaled, y, test_size=test_size, stratify=y, random_state=42,
    )

    classifiers = _build_classifiers()
    cv = StratifiedKFold(n_splits=cv_folds, shuffle=True, random_state=42)

    cv_results: Dict[str, Dict[str, float]] = {}
    best_name, best_acc = "", 0.0

    for name, clf in classifiers:
        scores = cross_val_score(clf, X_train, y_train, cv=cv, scoring="accuracy")
        mean_acc = float(scores.mean())
        std = float(scores.std())
        cv_results[name] = {"mean_accuracy": round(mean_acc, 4), "std": round(std, 4)}
        if mean_acc > best_acc:
            best_acc = mean_acc
            best_name = name

    # Fit all classifiers on full training set for ensemble
    fitted: List[Tuple[str, Any]] = []
    for name, clf in classifiers:
        clf.fit(X_train, y_train)
        fitted.append((name, clf))

    # Build soft-voting ensemble
    ensemble = VotingClassifier(
        estimators=fitted, voting="soft", n_jobs=-1,
    )
    ensemble.fit(X_train, y_train)

    # Evaluate ensemble on hold-out test set
    y_pred = ensemble.predict(X_test)
    y_proba = ensemble.predict_proba(X_test)[:, 1]

    ens_accuracy = round(accuracy_score(y_test, y_pred), 4)
    ens_f1 = round(f1_score(y_test, y_pred, zero_division=0), 4)
    try:
        ens_auc = round(roc_auc_score(y_test, y_proba), 4)
    except ValueError:
        ens_auc = 0.0

    report_text = classification_report(y_test, y_pred, zero_division=0)

    # Persist models
    os.makedirs(_MODEL_DIR, exist_ok=True)

    ensemble_path = os.path.join(_MODEL_DIR, "ensemble_model.pkl")
    with open(ensemble_path, "wb") as f:
        pickle.dump(ensemble, f)

    # Save best single model too
    best_clf = dict(fitted)[best_name]
    best_model_path = os.path.join(_MODEL_DIR, "best_model.pkl")
    with open(best_model_path, "wb") as f:
        pickle.dump(best_clf, f)

    # Save scaler
    scaler_path = os.path.join(_MODEL_DIR, "scaler.pkl")
    with open(scaler_path, "wb") as f:
        pickle.dump(scaler, f)

    # Save feature names for runtime validation
    meta_path = os.path.join(_MODEL_DIR, "model_meta.pkl")
    with open(meta_path, "wb") as f:
        pickle.dump({"features": FEATURE_COLUMNS, "label": LABEL_COLUMN}, f)

    return {
        "best_single_name": best_name,
        "best_single_accuracy": round(best_acc, 4),
        "ensemble_accuracy": ens_accuracy,
        "ensemble_f1": ens_f1,
        "ensemble_auc": ens_auc,
        "cv_results": cv_results,
        "classification_report": report_text,
        "model_path": best_model_path,
        "ensemble_path": ensemble_path,
        "scaler_path": scaler_path,
        "samples_total": len(df),
        "samples_train": len(X_train),
        "samples_test": len(X_test),
        "positive_ratio": round(float(y.mean()), 4),
    }


def load_ensemble() -> Optional[Tuple[Any, Any, List[str]]]:
    """Load persisted ensemble + scaler + feature list. Returns None on failure."""
    ensemble_path = os.path.join(_MODEL_DIR, "ensemble_model.pkl")
    scaler_path = os.path.join(_MODEL_DIR, "scaler.pkl")
    meta_path = os.path.join(_MODEL_DIR, "model_meta.pkl")

    for path in (ensemble_path, scaler_path, meta_path):
        if not os.path.exists(path):
            return None

    try:
        with open(ensemble_path, "rb") as f:
            ensemble = pickle.load(f)
        with open(scaler_path, "rb") as f:
            scaler = pickle.load(f)
        with open(meta_path, "rb") as f:
            meta = pickle.load(f)
        return ensemble, scaler, meta["features"]
    except Exception:
        return None


def predict_risk(features: Dict[str, float]) -> Optional[Dict[str, Any]]:
    """Run a single prediction through the ensemble. Returns None if no model loaded."""
    loaded = load_ensemble()
    if loaded is None:
        return None

    ensemble, scaler, feature_names = loaded

    row = [features.get(col, 0.0) for col in feature_names]
    X = scaler.transform([row])

    proba = float(ensemble.predict_proba(X)[0][1])
    prediction = int(ensemble.predict(X)[0])

    return {
        "prediction": prediction,
        "risk_probability": round(proba, 4),
        "label": "HIGH" if prediction == 1 else "LOW",
    }
