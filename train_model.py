"""One-shot script: scrape a public GitLab project and train the ensemble."""
import asyncio
import os
import sys

# Ensure repo root is on path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))


async def main():
    from Backend.data_collection.gitlab_scraper import GitLabScraper
    from Backend.data_collection.dataset_pipeline import prepare_training_data
    from Backend.data_collection.ensemble_trainer import train_ensemble

    # Try fdroid/fdroidclient first, fall back to inkscape/inkscape
    candidates = [
        ("fdroid", "fdroidclient"),
        ("inkscape", "inkscape"),
        ("gnome", "gnome-shell"),
    ]

    scraper = GitLabScraper()

    project_id = None
    chosen = None
    for ns, proj in candidates:
        print(f"Trying {ns}/{proj} ...")
        pid = await scraper.resolve_project_id(ns, proj)
        if pid is not None:
            project_id = pid
            chosen = f"{ns}/{proj}"
            break

    if project_id is None:
        print("ERROR: Could not resolve any project on GitLab")
        sys.exit(1)

    print(f"=== Resolved {chosen} -> project_id={project_id} ===")

    print("=== Scraping merge requests (up to 100) ===")
    records = await scraper.scrape_project(project_id, mr_limit=100)
    print(f"Scraped {len(records)} MRs")

    if len(records) < 20:
        print(f"ERROR: Only {len(records)} MRs scraped, need >= 20")
        sys.exit(1)

    print("=== Building dataset ===")
    save_path = os.path.join("Backend", "ml", "scraped_dataset.csv")
    df = prepare_training_data(records, save_path=save_path, label_percentile=75.0)
    risky_count = int(df["is_risky"].sum())
    print(f"Dataset: {len(df)} rows, {risky_count} risky labels")

    print("=== Training ensemble (5 classifiers + soft voting) ===")
    results = train_ensemble(df, test_size=0.2, cv_folds=5)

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
    asyncio.run(main())
