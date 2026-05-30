from fastapi import APIRouter

from services.analytics_service import (
    SCRAPED_LEADS,
    SCRAPE_STATUS
)
from services.churn_service import get_churn_status
from services.ml_service import get_ml_status

router = APIRouter()

SCORE_BRACKETS = [
    ("0-19", 0, 19),
    ("20-39", 20, 39),
    ("40-59", 40, 59),
    ("60-79", 60, 79),
    ("80-100", 80, 100),
]

CHURN_BRACKETS = [
    ("Low (0-39)", 0, 39),
    ("Medium (40-69)", 40, 69),
    ("High (70-100)", 70, 100),
]


def _score_distribution(leads: list) -> list:
    distribution = []
    for label, low, high in SCORE_BRACKETS:
        in_bracket = [
            lead for lead in leads
            if low <= lead.get("score", 0) <= high
        ]
        companies = {
            (lead.get("company") or "Unknown Company").strip()
            for lead in in_bracket
        }
        distribution.append({
            "bracket": label,
            "leads": len(in_bracket),
            "companies": len(companies),
        })
    return distribution


def _churn_distribution(leads: list) -> list:
    distribution = []
    for label, low, high in CHURN_BRACKETS:
        in_bracket = [
            lead for lead in leads
            if lead.get("churn_active")
            and lead.get("churn_score") is not None
            and low <= lead.get("churn_score", 0) <= high
        ]
        distribution.append({
            "bracket": label,
            "leads": len(in_bracket),
        })
    return distribution


@router.get("/analytics")
def analytics():

    total = len(SCRAPED_LEADS)

    hot = len([
        x for x in SCRAPED_LEADS
        if x["score"] >= 80
    ])

    warm = len([
        x for x in SCRAPED_LEADS
        if 50 <= x["score"] < 80
    ])

    cold = len([
        x for x in SCRAPED_LEADS
        if x["score"] < 50
    ])

    avg = 0

    if total > 0:
        avg = round(
            sum(x["score"] for x in SCRAPED_LEADS) / total,
            1
        )

    def _with_rank(rows: list) -> list:
        return [{**row, "rank": i} for i, row in enumerate(rows, start=1)]

    top_leads = _with_rank(
        sorted(SCRAPED_LEADS, key=lambda x: x["score"], reverse=True)[:10]
    )

    cold_leads = [
        x for x in SCRAPED_LEADS
        if x.get("score", 0) < 50
    ]

    churn_active_leads = [
        x for x in cold_leads
        if x.get("churn_active") and x.get("churn_score") is not None
    ]
    high_churn = len([
        x for x in churn_active_leads
        if x.get("churn_score", 0) >= 70
    ])
    avg_churn = 0.0
    if churn_active_leads:
        avg_churn = round(
            sum(x.get("churn_score", 0) for x in churn_active_leads)
            / len(churn_active_leads),
            1,
        )

    medium_churn = len([
        x for x in churn_active_leads
        if 40 <= x.get("churn_score", 0) < 70
    ])
    low_churn = len([
        x for x in churn_active_leads
        if x.get("churn_score", 0) < 40
    ])

    top_churn_leads = _with_rank(
        sorted(
            churn_active_leads,
            key=lambda x: x.get("churn_score", 0),
            reverse=True,
        )[:10]
    )

    return {
        "total_leads": total,
        "hot_leads": hot,
        "warm_leads": warm,
        "cold_leads": cold,
        "average_score": avg,
        "top_leads": top_leads,
        "score_distribution": _score_distribution(SCRAPED_LEADS),
        "status": SCRAPE_STATUS,
        "ml_status": get_ml_status(),
        "churn_status": get_churn_status(),
        "high_churn_leads": high_churn,
        "medium_churn_leads": medium_churn,
        "low_churn_leads": low_churn,
        "churn_scored_leads": len(churn_active_leads),
        "average_churn_score": avg_churn,
        "churn_distribution": _churn_distribution(cold_leads),
        "cold_leads_for_churn": len(cold_leads),
        "top_churn_leads": top_churn_leads,
    }