#!/usr/bin/env python3
"""Retrain the PR Priority model.

Usage:
    python retrain_priority.py            # train with synthetic data
    python retrain_priority.py --scraped  # prefer scraped data if available
"""

import argparse
import sys
import os

# Ensure project root is on path
sys.path.insert(0, os.path.dirname(__file__))


def main():
    parser = argparse.ArgumentParser(description="Retrain PR priority model")
    parser.add_argument("--scraped", action="store_true", help="Use scraped data if available")
    parser.add_argument("--samples", type=int, default=5000, help="Minimum synthetic sample count")
    args = parser.parse_args()

    from Backend.ml.pr_priority_trainer import train_priority_model

    print("=" * 50)
    print(" PR Priority Model Training")
    print("=" * 50)

    metrics = train_priority_model(min_samples=args.samples)

    print()
    print("Training complete!")
    print(f"  R²:       {metrics.get('r2', 'N/A')}")
    print(f"  MAE:      {metrics.get('mae', 'N/A')}")
    print(f"  Spearman: {metrics.get('spearman_corr', 'N/A')}")
    print(f"  CV R²:    {metrics.get('cv_r2_mean', 'N/A')} ± {metrics.get('cv_r2_std', 'N/A')}")

    # Try to reload in-process predictor
    try:
        from Backend.ml.pr_priority_predictor import reload_model
        reload_model()
        print("  Model reloaded in predictor cache.")
    except Exception:
        pass

    print("=" * 50)


if __name__ == "__main__":
    main()
