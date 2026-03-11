"""Check dataset and train ensemble to report accuracy."""
import os
import sys
import pandas as pd
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from Backend.data_collection.dataset_pipeline import FEATURE_COLUMNS, LABEL_COLUMN

dataset_path = os.path.join("Backend", "ml", "scraped_dataset.csv")

if os.path.exists(dataset_path):
    df = pd.read_csv(dataset_path)
    print(f"Dataset found: {len(df)} rows")
    risky = int(df["is_risky"].sum())
    print(f"Risky count: {risky} / {len(df)}")
else:
    print("No scraped dataset found, generating synthetic data...")
    from Backend.ml.seed_data import generate_training_data
    from Backend.data_collection.dataset_pipeline import auto_label, FEATURE_COLUMNS

    df = generate_training_data(1000)
    # Ensure all needed feature columns exist
    for col in FEATURE_COLUMNS:
        if col not in df.columns:
            if col == "review_comment_count":
                df[col] = np.random.randint(0, 10, len(df))
            elif col == "hours_open":
                df[col] = np.random.exponential(48, len(df))
            elif col == "unique_extensions":
                df[col] = np.random.randint(1, 8, len(df))
            elif col == "has_tests":
                df[col] = np.random.choice([0, 1], len(df), p=[0.3, 0.7])
            else:
                df[col] = 0
    df = auto_label(df)
    risky = int(df["is_risky"].sum())
    print(f"Generated: {len(df)} rows, {risky} risky")

from Backend.data_collection.ensemble_trainer import train_ensemble

print("\n=== Training ensemble (5 classifiers + soft voting) ===\n")
results = train_ensemble(df, test_size=0.2, cv_folds=5)

print("=" * 60)
print("TRAINING RESULTS")
print("=" * 60)
print(f"Total samples:         {results['samples_total']}")
print(f"Train / Test:          {results['samples_train']} / {results['samples_test']}")
print(f"Positive ratio:        {results['positive_ratio']:.2%}")
print()
print("--- Per-Model Cross-Validation Accuracy ---")
for name, cv in results["cv_results"].items():
    label = {
        "rf": "Random Forest",
        "gb": "Gradient Boosting",
        "lr": "Logistic Regression",
        "svm": "SVM (RBF)",
        "xgb": "XGBoost",
    }.get(name, name)
    print(f"  {label:25s}: accuracy={cv['mean_accuracy']:.4f}  (+/- {cv['std']:.4f})")
print()
print(f"Best single model:     {results['best_single_name']} ({results['best_single_accuracy']:.2%})")
print()
print("--- Ensemble (Soft Voting) ---")
print(f"  Accuracy:  {results['ensemble_accuracy']:.2%}")
print(f"  F1 Score:  {results['ensemble_f1']:.2%}")
print(f"  AUC-ROC:   {results['ensemble_auc']:.4f}")
print()
print("Classification Report:")
print(results["classification_report"])
print(f"Models saved to: {results['ensemble_path']}")
