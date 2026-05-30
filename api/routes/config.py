from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from integrations.crm_client import CRMClient
from services.crm_config_store import (
    CRMNotConfiguredError,
    get_crm_config_status,
    get_crm_credentials,
    set_crm_credentials,
)
from services.crm_health import (
    check_crm_health,
    invalidate_crm_health_cache,
    peek_crm_health,
    verify_crm_credentials,
)

import logging

logger = logging.getLogger(__name__)

router = APIRouter(tags=["Config"])


class CrmConfigRequest(BaseModel):
    base_url: str = Field(..., min_length=1, description="CRM API base URL")
    api_key: str = Field(default="", description="CRM API key")
    secret_key: str = Field(default="", description="CRM secret key")
    origin: str = Field(..., min_length=1, description="CRM origin header value")


def _resolve_credentials(body: CrmConfigRequest) -> dict:
    existing = get_crm_credentials() or {}
    api_key = body.api_key.strip() or existing.get("api_key", "")
    secret_key = body.secret_key.strip() or existing.get("secret_key", "")

    if not api_key or not secret_key:
        raise HTTPException(
            status_code=400,
            detail="API key and secret key are required.",
        )

    return {
        "base_url": body.base_url,
        "api_key": api_key,
        "secret_key": secret_key,
        "origin": body.origin,
    }


@router.get("/config/crm")
def get_crm_config(verify: bool = False):
    try:
        status = get_crm_config_status()
        if status.get("configured"):
            creds = get_crm_credentials()
            if verify:
                health = check_crm_health(creds, force=True)
            else:
                health = peek_crm_health(creds)
            status.update(health)
        else:
            status.update(
                {
                    "connection_ok": False,
                    "warning": (
                        "CRM is not configured. Enter your API key, secret key, "
                        "base URL, and origin in CRM Settings."
                    ),
                    "failed_fields": ["api_key", "secret_key", "origin", "base_url"],
                }
            )
        return status
    except Exception as exc:
        logger.exception("GET /config/crm failed")
        raise HTTPException(
            status_code=500,
            detail=f"Could not load CRM settings: {exc}",
        ) from exc


@router.get("/config/crm/verify")
def verify_crm_config():
    creds = get_crm_credentials()
    if not creds:
        raise HTTPException(
            status_code=412,
            detail="CRM is not configured.",
        )
    invalidate_crm_health_cache()
    return check_crm_health(creds, force=True)


@router.post("/config/crm")
def save_crm_config(body: CrmConfigRequest):
    try:
        values = _resolve_credentials(body)
        set_crm_credentials(**values)
        invalidate_crm_health_cache()
        health = check_crm_health(values, force=True)
        return {
            "message": "CRM configuration saved",
            **get_crm_config_status(),
            **health,
        }
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("POST /config/crm failed")
        raise HTTPException(
            status_code=500,
            detail=f"Could not save CRM settings: {exc}",
        ) from exc


@router.post("/config/crm/test")
def test_crm_config(body: CrmConfigRequest):
    try:
        values = _resolve_credentials(body)
        invalidate_crm_health_cache()
        health = check_crm_health(values, force=True)

        if not health.get("connection_ok"):
            raise HTTPException(status_code=400, detail=health.get("warning"))

        return {
            "message": "CRM connection successful",
            "success": True,
            **health,
        }
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("POST /config/crm/test failed")
        raise HTTPException(
            status_code=500,
            detail=f"CRM connection test failed: {exc}",
        ) from exc


def require_crm_client() -> CRMClient:
    try:
        return CRMClient.from_settings()
    except CRMNotConfiguredError as exc:
        raise HTTPException(status_code=412, detail=str(exc)) from exc
