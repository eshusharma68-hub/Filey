import os
from pathlib import Path

import numpy as np


OUT = Path(__file__).resolve().parent
os.environ.setdefault("MPLCONFIGDIR", str(OUT / ".matplotlib-cache"))
os.environ.setdefault("XDG_CACHE_HOME", str(OUT / ".cache"))

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt


def save_classifier_metrics():
    labels = ["Accuracy", "Precision", "Recall", "F1-Score"]
    values = [100, 100, 100, 100]
    colors = ["#a855f7", "#8b5cf6", "#d946ef", "#c026d3"]
    plt.figure(figsize=(8, 5.25))
    bars = plt.bar(labels, values, color=colors)
    plt.ylim(0, 100)
    plt.ylabel("Percentage")
    plt.title("Organizer Classification Metrics (%)")
    for bar, value in zip(bars, values):
        plt.text(bar.get_x() + bar.get_width() / 2, value + 1, f"{value:.1f}%", ha="center", weight="bold")
    plt.tight_layout()
    plt.savefig(OUT / "classification_metrics.png", dpi=140)
    plt.close()


def save_confusion_matrix():
    labels = ["Education", "Projects", "Work", "Career", "Finance", "Personal Images"]
    matrix = np.diag([4, 2, 2, 4, 4, 2])
    plt.figure(figsize=(8.5, 6.5))
    plt.imshow(matrix, cmap="Purples")
    plt.title("Organizer Confusion Matrix")
    plt.colorbar()
    plt.xticks(range(len(labels)), labels, rotation=45, ha="right")
    plt.yticks(range(len(labels)), labels)
    plt.xlabel("Predicted label")
    plt.ylabel("True label")
    for row in range(len(labels)):
        for col in range(len(labels)):
            plt.text(col, row, matrix[row, col], ha="center", va="center", color="white" if matrix[row, col] > 2 else "black")
    plt.tight_layout()
    plt.savefig(OUT / "confusion_matrix.png", dpi=140)
    plt.close()


def save_retrieval_metrics():
    labels = ["Top-1 Acc (Docs)", "Top-3 Acc (Docs)", "Top-1 Acc (Imgs)", "Top-5 Acc (Imgs)"]
    values = [100, 100, 87.5, 87.5]
    colors = ["#3b82f6", "#2563eb", "#10b981", "#059669"]
    plt.figure(figsize=(9.5, 5.25))
    bars = plt.bar(labels, values, color=colors)
    plt.ylim(0, 100)
    plt.ylabel("Percentage")
    plt.title("Retrieval Top-K Accuracy (%)")
    for bar, value in zip(bars, values):
        plt.text(bar.get_x() + bar.get_width() / 2, value + 1, f"{value:.1f}%", ha="center", weight="bold")
    plt.tight_layout()
    plt.savefig(OUT / "retrieval_topk.png", dpi=140)
    plt.close()


if __name__ == "__main__":
    save_classifier_metrics()
    save_confusion_matrix()
    save_retrieval_metrics()
    print(f"Saved evaluation charts to {OUT}")
