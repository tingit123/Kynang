"""Shared path constants for Core API Backend."""
from pathlib import Path

SRC_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = SRC_DIR.parent
DATA_DIR = SRC_DIR / "data"
STATIC_DIR = SRC_DIR / "static"
ALLOWED_SKILLS_PATH = DATA_DIR / "allowed_skills.json"
