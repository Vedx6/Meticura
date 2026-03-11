"""Generate synthetic training data for the risk prediction model."""

import random

import pandas as pd


def generate_training_data(n_samples: int = 500) -> pd.DataFrame:
    data = []
    for _ in range(n_samples):
        files_changed = random.randint(1, 50)
        lines_added = random.randint(1, 2000)
        lines_deleted = random.randint(0, 1000)
        deps_updated = random.choice([0, 0, 0, 0, 1])
        reviewer_count = random.randint(0, 5)
        experience = round(random.uniform(0.1, 1.0), 2)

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
        if experience < 0.3:
            risk_score += 10

        risk_score += random.randint(-10, 10)
        risk_score = max(0, min(100, risk_score))
        is_risky = 1 if risk_score >= 50 else 0

        data.append(
            {
                "files_changed": files_changed,
                "lines_added": lines_added,
                "lines_deleted": lines_deleted,
                "add_delete_ratio": round(lines_added / max(lines_deleted, 1), 2),
                "deps_updated": deps_updated,
                "reviewer_count": reviewer_count,
                "experience_score": experience,
                "test_coverage_delta": round(random.uniform(-10, 10), 1),
                "is_risky": is_risky,
            }
        )

    return pd.DataFrame(data)


if __name__ == "__main__":
    df = generate_training_data()
    df.to_csv("training_data.csv", index=False)
    print(f"Generated {len(df)} samples. Risky: {df['is_risky'].sum()}")
