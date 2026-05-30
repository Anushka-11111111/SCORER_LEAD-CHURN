import json
import logging
import threading
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple

import joblib

from ml_pipeline.churn_model_registry import get_active_churn_model
from ml_pipeline.config import CHURN_TRAINING_CONFIG, TRAINING_STATE_FILE
from ml_pipeline.feature_store import prepare_features
from ml_pipeline.train_churn_model import run_churn_training
from services.ml_service import count_completed_leads, extract_ml_features

logger = logging.getLogger(__name__)

_pipeline_cache = None
_active_version: Optional[str] = None
_training_lock = threading.Lock()
_training_in_progress = False

# Rigid caps: strong leads cannot be labeled high churn
CHURN_CAP_HOT = 28.0       # rule score >= 80
CHURN_CAP_WARM = 48.0      # rule score >= 50
CHURN_FLOOR_COLD = 42.0    # rule score < 50


def _load_state() -> dict:
    if not TRAINING_STATE_FILE.exists():
        return {}
    try:
        return json.loads(TRAINING_STATE_FILE.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}


def _save_state(state: dict) -> None:
    TRAINING_STATE_FILE.parent.mkdir(parents=True, exist_ok=True)
    TRAINING_STATE_FILE.write_text(json.dumps(state, indent=2), encoding="utf-8")


def _confidence_level(probability: float) -> str:
    distance = abs(0.5 - probability)
    if distance >= 0.35:
        return "High"
    if distance >= 0.15:
        return "Medium"
    return "Low"


def _churn_label(score: float) -> str:
    if score >= 70:
        return "High Churn Risk"
    if score >= 40:
        return "Medium Churn Risk"
    return "Low Churn Risk"


def _normalize_label(label: str) -> str:
    return (label or "").lower()


def is_cold_lead(rule_score: float, label: str) -> bool:
    """Churn prediction runs only on cold leads (rule score below 50)."""
    if rule_score < 50:
        return True
    return "cold" in _normalize_label(label)


def _rule_churn_baseline(rule_score: float, label: str) -> float:
    """Primary churn estimate from lead quality — inverse of rule score."""
    normalized = _normalize_label(label)
    if rule_score >= 80 or "hot" in normalized:
        return 18.0
    if rule_score >= 50 or "warm" in normalized:
        return 38.0
    if rule_score >= 30:
        return 58.0
    return 72.0


def _engagement_adjustment(features: Dict[str, Any]) -> float:
    """Small nudge from activity signals (bounded)."""
    delta = 0.0
    age = features.get("days_since_first_contact", 0)
    budget = features.get("estimated_budget", 0)

    if age >= 45:
        delta += 12.0
    elif age >= 30:
        delta += 8.0
    elif age <= 7:
        delta -= 6.0

    if budget >= 100_000:
        delta -= 5.0
    elif 0 < budget < 30_000:
        delta += 5.0

    return max(-10.0, min(15.0, delta))


def _apply_rigid_caps(
    churn_score: float,
    rule_score: float,
    ml_score: Optional[float],
) -> Tuple[float, List[str]]:
    """Enforce consistency: hot/high-conversion leads stay low churn."""
    notes: List[str] = []
    score = churn_score

    if rule_score >= 80:
        if score > CHURN_CAP_HOT:
            notes.append(
                f"Capped at {CHURN_CAP_HOT:.0f} because rule score is Hot (≥80) — "
                "high-quality leads cannot be high churn."
            )
            score = CHURN_CAP_HOT
    elif rule_score >= 50:
        if score > CHURN_CAP_WARM:
            notes.append(
                f"Capped at {CHURN_CAP_WARM:.0f} because rule score is Warm (50–79)."
            )
            score = CHURN_CAP_WARM
    else:
        if score < CHURN_FLOOR_COLD:
            notes.append(
                f"Raised to {CHURN_FLOOR_COLD:.0f} because rule score is Cold (<50) — "
                "weak leads carry higher baseline churn risk."
            )
            score = CHURN_FLOOR_COLD

    if ml_score is not None and ml_score >= 75 and score > 22:
        notes.append(
            "Further reduced because ML conversion probability is strong (≥75)."
        )
        score = min(score, 22.0)
    elif ml_score is not None and ml_score >= 60 and rule_score >= 80 and score > 25:
        score = min(score, 25.0)

    if ml_score is not None and ml_score < 35 and rule_score < 50 and score < 55:
        notes.append("Increased slightly due to weak ML conversion on a cold lead.")
        score = max(score, 55.0)

    return round(max(0.0, min(100.0, score)), 1), notes


def _build_churn_reasoning(
    features: Dict[str, Any],
    rule_score: float,
    label: str,
    churn_score: float,
    ml_score: Optional[float],
    rule_notes: List[str],
    used_ml: bool,
) -> str:
    parts: List[str] = []

    normalized = _normalize_label(label)
    if rule_score >= 80 or "hot" in normalized:
        parts.append(
            "Rule score is Hot — churn risk stays low by policy; engaged hot leads rarely churn."
        )
    elif rule_score >= 50:
        parts.append(
            "Rule score is Warm — moderate churn ceiling applies until engagement improves."
        )
    else:
        parts.append(
            "Rule score is Cold — baseline churn risk is elevated; prioritize follow-up."
        )

    if ml_score is not None:
        if ml_score >= 70:
            parts.append(f"ML conversion score ({ml_score:.0f}) supports lower churn.")
        elif ml_score < 40:
            parts.append(f"ML conversion score ({ml_score:.0f}) adds retention concern.")

    age = features.get("days_since_first_contact", 0)
    if age >= 30:
        parts.append(f"No contact for {age} days increases disengagement risk.")
    elif age <= 7:
        parts.append("Recent activity lowers short-term churn risk.")

    if used_ml:
        parts.append("ML signals were blended at 20% weight; rule alignment governs the final score.")
    else:
        parts.append("Score uses rule-aligned churn logic (ML churn model not active yet).")

    for note in rule_notes:
        parts.append(note)

    parts.append(f"Final churn risk: {churn_score:.1f}/100 (higher = more likely to go cold).")
    return " ".join(parts)


def _training_warning(completed: int, model_loaded: bool) -> Optional[str]:
    min_train = CHURN_TRAINING_CONFIG["min_labeled_samples"]
    min_mature = CHURN_TRAINING_CONFIG["min_mature_samples"]

    if completed < min_train:
        return (
            f"Churn ML refinement pending ({completed}/{min_train} leads). "
            "Churn scores apply to cold leads only."
        )
    if not model_loaded:
        return (
            "Churn ML model is training. Scores use rule-aligned logic for now."
        )
    if completed < min_mature:
        return (
            f"Churn model maturing ({completed}/{min_mature} leads). "
            "Scores are rule-governed with light ML input."
        )
    return None


def get_churn_status() -> Dict[str, Any]:
    completed = count_completed_leads()
    active = get_active_churn_model()
    model_loaded = active is not None
    warning = _training_warning(completed, model_loaded)

    return {
        "completed_leads": completed,
        "training_threshold": CHURN_TRAINING_CONFIG["min_labeled_samples"],
        "mature_threshold": CHURN_TRAINING_CONFIG["min_mature_samples"],
        "model_loaded": model_loaded,
        "model_version": active["version"] if active else None,
        "training_in_progress": _training_in_progress,
        "warning": warning,
        "ready_for_training": completed >= CHURN_TRAINING_CONFIG["min_labeled_samples"],
        "mature": completed >= CHURN_TRAINING_CONFIG["min_mature_samples"],
    }


def _get_pipeline():
    global _pipeline_cache, _active_version

    active = get_active_churn_model()
    if not active:
        _pipeline_cache = None
        _active_version = None
        return None

    if active["version"] != _active_version:
        _pipeline_cache = joblib.load(active["path"])
        _active_version = active["version"]
        logger.info("Loaded churn model %s", active["version"])

    return _pipeline_cache


def invalidate_churn_cache() -> None:
    global _pipeline_cache, _active_version
    _pipeline_cache = None
    _active_version = None


def _compute_churn_score(
    observations: Dict[str, Any],
    rule_score: float,
    label: str,
    lead: Optional[Dict[str, Any]],
    ml_conversion_score: Optional[float],
) -> Tuple[float, bool, List[str]]:
    features = extract_ml_features(observations, lead)
    baseline = _rule_churn_baseline(rule_score, label)
    score = baseline + _engagement_adjustment(features)
    used_ml = False
    rule_notes: List[str] = []

    completed = count_completed_leads()
    pipeline = _get_pipeline() if completed >= CHURN_TRAINING_CONFIG["min_labeled_samples"] else None

    if pipeline is not None:
        try:
            frame = prepare_features(features)
            ml_churn_prob = float(pipeline.predict_proba(frame)[0][1]) * 100
            score = 0.8 * score + 0.2 * ml_churn_prob
            used_ml = True
        except Exception as exc:
            logger.warning("Churn ML blend skipped: %s", exc)

    score, rule_notes = _apply_rigid_caps(score, rule_score, ml_conversion_score)
    return score, used_ml, rule_notes


def score_with_churn(
    observations: Dict[str, Any],
    rule_score: float,
    label: str,
    lead: Optional[Dict[str, Any]] = None,
    ml_conversion_score: Optional[float] = None,
) -> Dict[str, Any]:
    completed = count_completed_leads()
    pipeline = _get_pipeline() if completed >= CHURN_TRAINING_CONFIG["min_labeled_samples"] else None
    warning = _training_warning(completed, pipeline is not None)

    if not is_cold_lead(rule_score, label):
        return {
            "churn_score": None,
            "churn_probability": None,
            "churn_label": None,
            "churn_confidence_level": "Low",
            "churn_reasoning": (
                "Churn prediction applies only to cold leads (rule score below 50). "
                f"This lead is scored {rule_score:.0f} ({label}) — retention risk is tracked elsewhere."
            ),
            "churn_warning": warning,
            "churn_active": False,
        }

    try:
        churn_score, used_ml, rule_notes = _compute_churn_score(
            observations,
            rule_score,
            label,
            lead,
            ml_conversion_score,
        )
        probability = churn_score / 100.0

        return {
            "churn_score": churn_score,
            "churn_probability": round(churn_score, 1),
            "churn_label": _churn_label(churn_score),
            "churn_confidence_level": _confidence_level(probability),
            "churn_reasoning": _build_churn_reasoning(
                extract_ml_features(observations, lead),
                rule_score,
                label,
                churn_score,
                ml_conversion_score,
                rule_notes,
                used_ml,
            ),
            "churn_warning": warning,
            "churn_active": True,
        }
    except Exception as exc:
        logger.warning("Churn scoring failed: %s", exc)
        return {
            "churn_score": None,
            "churn_probability": None,
            "churn_label": None,
            "churn_confidence_level": "Low",
            "churn_reasoning": f"Churn prediction failed: {exc}",
            "churn_warning": warning or "Churn prediction failed.",
            "churn_active": False,
        }


def maybe_trigger_churn_training() -> None:
    completed = count_completed_leads()
    if completed < CHURN_TRAINING_CONFIG["min_labeled_samples"]:
        return

    state = _load_state()
    last_count = int(state.get("last_churn_training_count", 0))
    if last_count == completed and _get_pipeline() is not None:
        return

    def _train():
        global _training_in_progress
        with _training_lock:
            if _training_in_progress:
                return
            _training_in_progress = True
        try:
            result = run_churn_training()
            if result:
                invalidate_churn_cache()
                state = _load_state()
                state["last_churn_training_at"] = datetime.utcnow().isoformat()
                state["last_churn_training_count"] = completed
                _save_state(state)
                logger.info("Churn training finished: %s", result["version"])
        finally:
            _training_in_progress = False

    thread = threading.Thread(target=_train, daemon=True)
    thread.start()
