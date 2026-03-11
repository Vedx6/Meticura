"""Generate synthetic training data for the risk prediction model."""

import random

import numpy as np
import pandas as pd


def generate_training_data(n_samples: int = 10000) -> pd.DataFrame:
    """Generate realistic synthetic MR-risk data matching the ensemble feature schema."""
    rng = np.random.default_rng(42)
    data = []

    for _ in range(n_samples):
        # files_changed: log-normal (most MRs touch few files)
        files_changed = max(1, int(rng.lognormal(mean=1.5, sigma=1.0)))
        files_changed = min(files_changed, 500)

        # lines_added / lines_deleted: correlated with files_changed
        lines_added = max(0, int(files_changed * rng.integers(5, 80) + rng.normal(0, 50)))
        lines_deleted = max(0, int(lines_added * rng.uniform(0.1, 1.2) + rng.normal(0, 20)))
        add_delete_ratio = round(lines_added / max(lines_deleted, 1), 2)

        # deps_updated: rare (~15%)
        deps_updated = int(rng.random() < 0.15)

        # reviewer_count
        reviewer_count = int(rng.choice(
            [0, 0, 1, 1, 1, 2, 2, 3, 4, 5],
            p=[0.15, 0.10, 0.25, 0.15, 0.10, 0.10, 0.05, 0.05, 0.03, 0.02],
        ))

        # review_comment_count
        review_comment_count = max(0, int(reviewer_count * rng.integers(0, 5) + rng.integers(0, 3)))

        # hours_open: log-normal
        hours_open = round(max(0.1, float(rng.lognormal(mean=3.0, sigma=1.5))), 1)
        hours_open = min(hours_open, 10000.0)

        # unique_extensions
        unique_extensions = max(1, min(int(rng.lognormal(0.5, 0.7)), 20))

        # has_tests: ~40%
        has_tests = int(rng.random() < 0.40)

        # Composite risk score (data-driven proxy)
        risk_score = 0
        if files_changed > 20:
            risk_score += 25
        elif files_changed > 10:
            risk_score += 15
        if lines_added + lines_deleted > 500:
            risk_score += 20
        if deps_updated:
            risk_score += 20
        if reviewer_count == 0:
            risk_score += 15
        if not has_tests:
            risk_score += 10
        if hours_open > 200:
            risk_score += 10

        risk_score += random.randint(-10, 10)
        risk_score = max(0, min(100, risk_score))
        is_risky = 1 if risk_score >= 50 else 0

        data.append({
            "files_changed": files_changed,
            "lines_added": lines_added,
            "lines_deleted": lines_deleted,
            "add_delete_ratio": add_delete_ratio,
            "deps_updated": deps_updated,
            "reviewer_count": reviewer_count,
            "review_comment_count": review_comment_count,
            "hours_open": hours_open,
            "unique_extensions": unique_extensions,
            "has_tests": has_tests,
            "is_risky": is_risky,
        })

    return pd.DataFrame(data)


if __name__ == "__main__":
    df = generate_training_data(10000)
    df.to_csv("training_data.csv", index=False)
    print(f"Generated {len(df)} samples. Risky: {df['is_risky'].sum()}")
