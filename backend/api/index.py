"""Vercel serverless entrypoint – exposes the FastAPI ``app``."""

import os
import sys

# Make the backend root importable (database.py, models.py, routers/, ...)
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import app  # noqa: E402,F401
