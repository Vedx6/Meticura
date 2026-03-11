"""Train the risk prediction ML model."""

import os
import pickle

from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import classification_report
from sklearn.model_selection import train_test_split

from .seed_data import generate_training_data


def train_model():
    print("Generating training data...")
    df = generate_training_data(10000)

    features = [
        "files_changed",
        "lines_added",
        "lines_deleted",
        "add_delete_ratio",
        "deps_updated",
        "reviewer_count",
        "review_comment_count",
        "hours_open",
        "unique_extensions",
        "has_tests",
    ]

    X = df[features]
    y = df["is_risky"]

    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

    model = RandomForestClassifier(n_estimators=100, random_state=42, max_depth=10)
    model.fit(X_train, y_train)

    y_pred = model.predict(X_test)
    print("\nModel Performance:")
    print(classification_report(y_test, y_pred))

    model_path = os.path.join(os.path.dirname(__file__), "model.pkl")
    with open(model_path, "wb") as model_file:
        pickle.dump(model, model_file)
    print(f"\nModel saved to {model_path}")

    return model


if __name__ == "__main__":
    train_model()
