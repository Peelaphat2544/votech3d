"""Runtime path and vendored bambulabs_api bootstrap helpers."""

from __future__ import annotations

import sys
from pathlib import Path


def get_bundle_root() -> Path:
    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        return Path(getattr(sys, "_MEIPASS"))
    return Path(__file__).resolve().parent


def ensure_bambulabs_api_on_path() -> None:
    root = get_bundle_root()
    candidates = [
        root,
        root.parent / "bambulabs_api-main",
        Path(__file__).resolve().parent.parent / "bambulabs_api-main",
    ]
    for candidate in candidates:
        if (candidate / "bambulabs_api").is_dir():
            text = str(candidate)
            if text not in sys.path:
                sys.path.insert(0, text)


def resource_path(relative_path: str) -> Path:
    return get_bundle_root() / relative_path
