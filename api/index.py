"""Vercel serverless entrypoint for the ResolveAI FastAPI backend.

The backend package (`app`) lives in `backend/` and imports the sibling
`ai_engine` package from the repo root, so both directories are added to
`sys.path` before the FastAPI app is imported.
"""

import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = REPO_ROOT / "backend"

for path in (str(BACKEND_DIR), str(REPO_ROOT)):
    if path not in sys.path:
        sys.path.insert(0, path)

from app.main import app  # noqa: E402

__all__ = ["app"]
