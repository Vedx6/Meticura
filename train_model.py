"""Scrape public GitLab projects and generate synthetic data to build a 10k-row
dataset, then train the ensemble model."""
import asyncio
import os
import random
import sys
import time
import traceback

import numpy as np
import pandas as pd

# Ensure repo root is on path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

TARGET_ROWS = 10_000

# Large list of popular public GitLab projects (namespace, project_name)
GITLAB_PROJECTS = [
    ("fdroid", "fdroidclient"),
    ("inkscape", "inkscape"),
    ("gnome", "gnome-shell"),
    ("gnome", "gtk"),
    ("gnome", "mutter"),
    ("gnome", "glib"),
    ("gnome", "gnome-software"),
    ("gnome", "epiphany"),
    ("gnome", "nautilus"),
    ("gnome", "gnome-builder"),
    ("gnome", "gnome-control-center"),
    ("gnome", "evolution"),
    ("gnome", "gedit"),
    ("gnome", "gnome-calendar"),
    ("gnome", "gnome-maps"),
    ("gnome", "gnome-terminal"),
    ("gnome", "gnome-weather"),
    ("gnome", "gnome-clocks"),
    ("gnome", "totem"),
    ("gnome", "cheese"),
    ("gnome", "gnome-session"),
    ("gnome", "gdm"),
    ("gnome", "yelp"),
    ("gnome", "gnome-settings-daemon"),
    ("gnome", "gnome-online-accounts"),
    ("gnome", "gnome-music"),
    ("gnome", "eog"),
    ("gnome", "file-roller"),
    ("gnome", "evince"),
    ("gnome", "gnome-calculator"),
    ("gnome", "gnome-system-monitor"),
    ("gnome", "vte"),
    ("gnome", "libadwaita"),
    ("fdroid", "fdroidserver"),
    ("fdroid", "fdroiddata"),
    ("wireshark", "wireshark"),
    ("tortoisegit", "tortoisegit"),
    ("CalcProgrammer1", "OpenRGB"),
    ("postmarketOS", "pmaports"),
    ("graphviz", "graphviz"),
    ("libreoffice", "core"),
    ("rpm-software-management", "dnf"),
    ("mailman", "mailman"),
    ("xfce", "xfwm4"),
    ("gitlab-org", "gitlab-runner"),
    ("gitlab-org", "cli"),
    ("gitlab-org", "gitaly"),
    ("pages", "hugo"),
]

# Per-project MR scrape limit — balanced for coverage / speed
MR_LIMIT_PER_PROJECT = 200


def _generate_synthetic_rows(n: int, real_df: pd.DataFrame) -> pd.DataFrame:
    """Generate n synthetic rows whose distributions mimic the real scraped data."""
    from Backend.data_collection.dataset_pipeline import FEATURE_COLUMNS

    rng = np.random.default_rng(42)

    # Learn distributions from real data (if available)
    if len(real_df) > 20:
        stats = {}
        for col in FEATURE_COLUMNS:
            if col in real_df.columns:
                vals = real_df[col].dropna().values.astype(float)
                stats[col] = {
                    "mean": float(np.mean(vals)),
                    "std": max(float(np.std(vals)), 0.1),
                    "min": float(np.min(vals)),
                    "max": float(np.max(vals)),
                    "p25": float(np.percentile(vals, 25)),
                    "p75": float(np.percentile(vals, 75)),
                }
    else:
        stats = {}

    rows = []
    for _ in range(n):
        # files_changed: log-normal distribution (most MRs touch few files)
        s = stats.get("files_changed", {"mean": 8, "std": 15})
        files_changed = max(1, int(rng.lognormal(mean=1.5, sigma=1.0)))
        files_changed = min(files_changed, 500)

        # lines_added: correlated with files_changed
        base_add = files_changed * rng.integers(5, 80)
        lines_added = max(0, int(base_add + rng.normal(0, 50)))

        # lines_deleted: usually fewer than added
        ratio = rng.uniform(0.1, 1.2)
        lines_deleted = max(0, int(lines_added * ratio + rng.normal(0, 20)))

        add_delete_ratio = round(lines_added / max(lines_deleted, 1), 2)

        # deps_updated: rare event (~15% chance)
        deps_updated = int(rng.random() < 0.15)

        # reviewer_count
        reviewer_count = int(rng.choice([0, 0, 1, 1, 1, 2, 2, 3, 4, 5],
                                         p=[0.15, 0.10, 0.25, 0.15, 0.10,
                                            0.10, 0.05, 0.05, 0.03, 0.02]))

        # review_comment_count: correlated with reviewer_count
        review_comment_count = max(0, int(reviewer_count * rng.integers(0, 5)
                                          + rng.integers(0, 3)))

        # hours_open: log-normal (most closed quickly, some long-lived)
        hours_open = round(max(0.1, float(rng.lognormal(mean=3.0, sigma=1.5))), 1)
        hours_open = min(hours_open, 10000.0)

        # unique_extensions
        unique_extensions = max(1, min(int(rng.lognormal(0.5, 0.7)), 20))

        # has_tests: ~40% have tests
        has_tests = int(rng.random() < 0.40)

        rows.append({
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
        })

    return pd.DataFrame(rows)


async def main():
    from Backend.data_collection.gitlab_scraper import GitLabScraper
    from Backend.data_collection.dataset_pipeline import (
        prepare_training_data,
        records_to_dataframe,
        auto_label,
        save_dataset,
        FEATURE_COLUMNS,
        LABEL_COLUMN,
    )
    from Backend.data_collection.ensemble_trainer import train_ensemble

    save_path = os.path.join("Backend", "ml", "scraped_dataset.csv")

    # ------------------------------------------------------------------
    # Phase 1: Scrape real data from many GitLab projects
    # ------------------------------------------------------------------
    scraper = GitLabScraper()
    all_records = []

    print(f"=== Phase 1: Scraping from {len(GITLAB_PROJECTS)} public GitLab projects ===")
    print(f"    Target: {TARGET_ROWS} total rows")
    print()

    for idx, (ns, proj) in enumerate(GITLAB_PROJECTS, 1):
        if len(all_records) >= TARGET_ROWS:
            print(f"  Already reached {TARGET_ROWS} scraped rows, stopping scrape.")
            break

        print(f"[{idx}/{len(GITLAB_PROJECTS)}] Trying {ns}/{proj} ...")
        try:
            pid = await scraper.resolve_project_id(ns, proj)
            if pid is None:
                print(f"  -> Could not resolve, skipping.")
                continue

            records = await scraper.scrape_project(
                pid,
                mr_limit=MR_LIMIT_PER_PROJECT,
                include_changes=True,
                include_notes=True,
            )
            all_records.extend(records)
            print(f"  -> Scraped {len(records)} MRs (total so far: {len(all_records)})")
        except Exception as e:
            print(f"  -> Error: {e}, skipping.")
            continue

        # Small delay between projects to respect rate limits
        await asyncio.sleep(1)

    print(f"\n=== Scraped {len(all_records)} real MRs total ===\n")

    # ------------------------------------------------------------------
    # Phase 2: Build real DataFrame
    # ------------------------------------------------------------------
    if all_records:
        real_df = records_to_dataframe(all_records)
    else:
        real_df = pd.DataFrame(columns=FEATURE_COLUMNS)

    # ------------------------------------------------------------------
    # Phase 3: Generate synthetic data to reach TARGET_ROWS
    # ------------------------------------------------------------------
    remaining = max(0, TARGET_ROWS - len(real_df))
    if remaining > 0:
        print(f"=== Phase 2: Generating {remaining} synthetic rows ===")
        syn_df = _generate_synthetic_rows(remaining, real_df)
        combined_df = pd.concat([real_df, syn_df], ignore_index=True)
    else:
        combined_df = real_df.head(TARGET_ROWS)

    # ------------------------------------------------------------------
    # Phase 4: Auto-label and save
    # ------------------------------------------------------------------
    print(f"=== Phase 3: Auto-labeling {len(combined_df)} rows ===")
    combined_df = auto_label(combined_df, percentile=75.0)
    save_dataset(combined_df, save_path)
    risky_count = int(combined_df[LABEL_COLUMN].sum())
    print(f"Dataset saved: {len(combined_df)} rows, {risky_count} risky labels")
    print(f"  -> {save_path}")

    # ------------------------------------------------------------------
    # Phase 5: Train ensemble
    # ------------------------------------------------------------------
    print(f"\n=== Phase 4: Training ensemble (5 classifiers + soft voting) ===")
    results = train_ensemble(combined_df, test_size=0.2, cv_folds=5)

    print()
    print("=" * 60)
    print("TRAINING RESULTS")
    print("=" * 60)
    print(f"Total samples:         {results['samples_total']}")
    print(f"Train / Test:          {results['samples_train']} / {results['samples_test']}")
    print(f"Positive ratio:        {results['positive_ratio']:.2%}")
    print(f"Best single model:     {results['best_single_name']} ({results['best_single_accuracy']:.2%})")
    print(f"Ensemble accuracy:     {results['ensemble_accuracy']:.2%}")
    print(f"Ensemble F1:           {results['ensemble_f1']:.2%}")
    print(f"Ensemble AUC:          {results['ensemble_auc']:.4f}")
    print()
    print("Per-model CV results:")
    for name, cv in results["cv_results"].items():
        print(f"  {name:5s}: mean_acc={cv['mean_accuracy']:.4f}  std={cv['std']:.4f}")
    print()
    print("Classification Report:")
    print(results["classification_report"])
    print()
    print(f"Model saved to: {results['ensemble_path']}")
    print("DONE!")


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except Exception:
        traceback.print_exc()
        sys.exit(1)
