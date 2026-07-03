from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "models"
UPLOAD_DIR = BASE_DIR / "uploads"
DB_PATH = DATA_DIR / "filey.sqlite3"
TEXT_INDEX_PATH = DATA_DIR / "text.index"
IMAGE_INDEX_PATH = DATA_DIR / "image.index"

CATEGORIES = [
    "Education",
    "Projects",
    "Work",
    "Career",
    "Finance",
    "Personal Images",
]

ALLOWED_TEXT_EXTENSIONS = {".pdf", ".docx", ".txt", ".md", ".csv", ".py", ".js", ".jsx", ".ts", ".tsx", ".json"}
ALLOWED_IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".bmp"}
CHUNK_SIZE = 500
CHUNK_OVERLAP = 80
MAX_PREVIEW_CHARS = 420
DEFAULT_CLASSIFIER_CSV = BASE_DIR / "sample_data" / "training_samples.csv"
