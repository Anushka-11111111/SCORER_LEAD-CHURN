import json
import logging
from datetime import datetime

from ml_pipeline.config import CHURN_REGISTRY_FILE, MODELS_DIR

logger = logging.getLogger(__name__)
MODELS_DIR.mkdir(exist_ok=True)


def _read_registry() -> dict:
    if not CHURN_REGISTRY_FILE.exists():
        return {"versions": [], "active_version": None}
    with open(CHURN_REGISTRY_FILE, "r", encoding="utf-8") as f:
        return json.load(f)


def _write_registry(registry: dict) -> None:
    with open(CHURN_REGISTRY_FILE, "w", encoding="utf-8") as f:
        json.dump(registry, f, indent=2)


def register_churn_model(version: str, path: str, metrics: dict) -> dict:
    registry = _read_registry()
    entry = {
        "version": version,
        "path": path,
        "metrics": metrics,
        "created_at": datetime.utcnow().isoformat(),
    }
    registry["versions"].append(entry)
    _write_registry(registry)
    logger.info("Registered churn model %s", version)
    return entry


def activate_churn_model(version: str) -> str:
    registry = _read_registry()
    versions = registry.get("versions", [])
    model = next((v for v in versions if v["version"] == version), None)
    if not model:
        raise ValueError(f"Churn model version {version} not found")
    registry["active_version"] = version
    _write_registry(registry)
    logger.info("Activated churn model %s", version)
    return version


def get_active_churn_model() -> dict | None:
    registry = _read_registry()
    versions = registry.get("versions", [])
    if not versions:
        return None

    active_version = registry.get("active_version")
    if not active_version:
        latest = versions[-1]
        registry["active_version"] = latest["version"]
        _write_registry(registry)
        return latest

    return next((v for v in versions if v["version"] == active_version), None)
