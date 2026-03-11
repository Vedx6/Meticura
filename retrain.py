"""Retrain models on scraped dataset and print results."""
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import pandas as pd
from Backend.data_collection.dataset_pipeline import FEATURE_COLUMNS, LABEL_COLUMN
from Backend.data_collection.ensemble_trainer import train_ensemble

df = pd.read_csv("Backend/ml/scraped_dataset.csv")
for col in FEATURE_COLUMNS:
    df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0)
df[LABEL_COLUMN] = pd.to_numeric(df[LABEL_COLUMN], errors="coerce").fillna(0).astype(int)

print(f"Dataset: {len(df)} rows, {int(df[LABEL_COLUMN].sum())} risky")
print(f"Features: {FEATURE_COLUMNS}")
print()

results = train_ensemble(df)

print("=== Training Results ===")
print(f"Best single model: {results['best_single_name']} ({results['best_single_accuracy']})")
print(f"Ensemble accuracy: {results['ensemble_accuracy']}")
print(f"Ensemble F1:       {results['ensemble_f1']}")
print(f"Ensemble AUC:      {results['ensemble_auc']}")
print()
print("CV Results:")
for name, cv in results["cv_results"].items():
    pm = results["per_model_metrics"].get(name, {})
    print(f"  {name}: CV={cv['mean_accuracy']:.4f} Test={pm.get('test_accuracy',0):.4f} F1={pm.get('test_f1',0):.4f}")
print()
print(results["classification_report"])
print(f"Saved: {results['accuracy_csv_path']}")
print(f"Saved: {results['confusion_json_path']}")

import json
print("\nConfusion Matrices:")
print(json.dumps(results["confusion_matrices"], indent=2))
