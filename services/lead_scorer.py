from typing import Any, Dict

from adapters.field_extractor import FieldExtractor
from adapters.signal_cleaner import SignalCleaner
from core_contracts.feature_quality import FeatureQualityLayer
from intelligence.signal_builder import SignalBuilder
from rules_engine.rule_parser import RuleParser
from rules_engine.rule_executor import RuleExecutor
from scoring.fusion_layer import FusionLayer
from services.churn_service import score_with_churn
from services.ml_service import record_completed_lead, score_with_ml


def _lead_display_fields(lead: Dict[str, Any]) -> Dict[str, str]:
    lead_id = str(
        lead.get("sf_id")
        or lead.get("id")
        or lead.get("_id")
        or "unknown"
    )
    company_name = (
        lead.get("sf_company_name")
        or lead.get("company_name")
        or lead.get("company")
        or lead.get("sf_company")
        or "Unknown Company"
    )
    lead_name = (
        lead.get("sf_first_name")
        or lead.get("name")
        or lead.get("full_name")
        or lead.get("sf_name")
        or "Unknown Lead"
    )
    return {
        "lead_id": lead_id,
        "name": lead_name,
        "company": company_name,
    }


def score_lead(lead: Dict[str, Any]) -> Dict[str, Any]:
    """
    Run the full scoring pipeline on one CRM lead record.
    """
    display = _lead_display_fields(lead)

    extractor = FieldExtractor()
    cleaner = SignalCleaner()
    quality_layer = FeatureQualityLayer()
    signal_builder = SignalBuilder()
    fusion = FusionLayer()
    rules = RuleParser().load_rules("rules.json")
    executor = RuleExecutor()

    observations = extractor.extract_all_fields(lead)
    observations = cleaner.clean(observations)
    quality = quality_layer.compute(observations)
    signals = signal_builder.build(observations, quality)
    triggers = executor.debug_execute(signals, rules)
    result = fusion.compute(triggers, quality)

    rule_score = result.get("final_score", 0)
    label = result.get("classification", "Cold Lead")
    breakdown = result.get("breakdown", "")

    ml_out = score_with_ml(observations, rule_score, label, lead=lead)
    churn_out = score_with_churn(
        observations,
        rule_score,
        label,
        lead=lead,
        ml_conversion_score=ml_out.get("ml_score"),
    )
    record_completed_lead(
        lead_id=display["lead_id"],
        observations=observations,
        rule_score=rule_score,
        label=label,
        lead=lead,
    )

    ml_explanation = ml_out.get("ml_reasoning") or ""
    if ml_out.get("ml_warning"):
        ml_explanation = f"{ml_out['ml_warning']}\n\n{ml_explanation}".strip()

    churn_explanation = churn_out.get("churn_reasoning") or ""
    if churn_out.get("churn_warning"):
        churn_explanation = f"{churn_out['churn_warning']}\n\n{churn_explanation}".strip()

    return {
        **display,
        "score": rule_score,
        "label": label,
        "breakdown": breakdown,
        "ml_score": ml_out.get("ml_score"),
        "ml_probability": ml_out.get("ml_probability"),
        "ml_label": ml_out.get("ml_label"),
        "ml_confidence_level": ml_out.get("ml_confidence_level", "Low"),
        "ml_reasoning": ml_out.get("ml_reasoning"),
        "ml_warning": ml_out.get("ml_warning"),
        "ml_active": ml_out.get("ml_active", False),
        "churn_score": churn_out.get("churn_score"),
        "churn_probability": churn_out.get("churn_probability"),
        "churn_label": churn_out.get("churn_label"),
        "churn_confidence_level": churn_out.get("churn_confidence_level", "Low"),
        "churn_reasoning": churn_out.get("churn_reasoning"),
        "churn_warning": churn_out.get("churn_warning"),
        "churn_active": churn_out.get("churn_active", False),
        "crm_payload": {
            "ai_lead_score_test": rule_score,
            "ai_label_test": label,
            "ai_confidence_test": int(rule_score),
            "ai_explanation_test": breakdown,
            "ml_conversion_probability": ml_out.get("ml_probability"),
            "ml_score": ml_out.get("ml_score"),
            "ml_label": ml_out.get("ml_label"),
            "ml_confidence_level": ml_out.get("ml_confidence_level", "Low"),
            "ml_explanation_test": ml_explanation,
            "ml_warning": ml_out.get("ml_warning"),
            "churn_risk_probability": churn_out.get("churn_probability"),
            "churn_score": churn_out.get("churn_score"),
            "churn_label": churn_out.get("churn_label"),
            "churn_confidence_level": churn_out.get("churn_confidence_level", "Low"),
            "churn_explanation_test": churn_explanation,
            "churn_warning": churn_out.get("churn_warning"),
        },
    }
