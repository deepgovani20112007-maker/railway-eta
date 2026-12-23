import os
from pathlib import Path

DEFAULT_ARTIFACT_DIR = Path(__file__).resolve().parents[2] / "ml_pipeline" / "artifacts"


def artifact_dir() -> Path:
    return Path(os.getenv("ARTIFACT_DIR", str(DEFAULT_ARTIFACT_DIR)))
