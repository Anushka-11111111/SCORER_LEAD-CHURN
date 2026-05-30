import logging
import threading
import time
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FuturesTimeoutError
from typing import Any, Dict, List, Optional

from integrations.crm_client import CRMClient

logger = logging.getLogger(__name__)

_CACHE_TTL_SECONDS = 45
_HEALTH_CHECK_TIMEOUT_SECONDS = 20.0
_CRM_REQUEST_TIMEOUT_SECONDS = 15.0
_cache_lock = threading.Lock()
_cache: Dict[str, Any] = {"checked_at": 0.0, "result": None}


def _classify_failure(response: Dict[str, Any]) -> Dict[str, Any]:
    status = response.get("status_code")
    message = str(
        response.get("message")
        or response.get("error")
        or response.get("detail")
        or ""
    )
    lowered = message.lower()

    if status in (401, 403) or any(
        phrase in lowered
        for phrase in (
            "unauthorized",
            "forbidden",
            "invalid api",
            "invalid key",
            "invalid secret",
            "authentication",
            "api-key",
            "secret-key",
        )
    ):
        return {
            "connection_ok": False,
            "warning": (
                "Your API key or secret key is incorrect or not authorized. "
                "Open CRM Settings and verify both keys from your Togile account."
            ),
            "failed_fields": ["api_key", "secret_key"],
        }

    if "origin" in lowered or "cors" in lowered or "allowed origin" in lowered:
        return {
            "connection_ok": False,
            "warning": (
                "The Origin URL appears incorrect. Use the exact Togile app URL "
                "(for example https://your-workspace.togile.com) with no trailing path."
            ),
            "failed_fields": ["origin"],
        }

    if status == 404 or (
        "not found" in lowered
        and "lead" not in lowered
        and "/api/" in lowered
    ):
        return {
            "connection_ok": False,
            "warning": (
                "The Base URL could not be reached or the API path was not found. "
                "Check that it points to your CRM server (e.g. https://test-server.togile.com)."
            ),
            "failed_fields": ["base_url"],
        }

    if any(
        phrase in lowered
        for phrase in (
            "connect",
            "connection refused",
            "timeout",
            "timed out",
            "name or service not known",
            "failed to establish",
            "network",
        )
    ):
        return {
            "connection_ok": False,
            "warning": (
                "Cannot connect to the CRM server. Check your Base URL and network access."
            ),
            "failed_fields": ["base_url"],
        }

    if status == 400 and not lowered:
        return {
            "connection_ok": False,
            "warning": (
                "CRM rejected the request (400). Verify API key, secret key, and origin."
            ),
            "failed_fields": ["api_key", "secret_key", "origin"],
        }

    if status in (502, 503, 504):
        return {
            "connection_ok": False,
            "warning": (
                f"The CRM server returned {status} (bad gateway or unavailable). "
                "Check that the base URL is correct and the CRM service is online, then try again."
            ),
            "failed_fields": ["base_url"],
        }

    detail = message.strip() or "CRM connection failed."
    return {
        "connection_ok": False,
        "warning": (
            f"{detail} Please verify your API key, secret key, origin, and base URL in CRM Settings."
        ),
        "failed_fields": ["api_key", "secret_key", "origin", "base_url"],
    }


def _verify_crm_credentials_impl(creds: Dict[str, str]) -> Dict[str, Any]:
    """Test CRM credentials against the leads API (runs in worker thread)."""
    client = CRMClient(
        base_url=creds["base_url"],
        api_key=creds["api_key"],
        secret_key=creds["secret_key"],
        origin=creds["origin"],
        timeout=_CRM_REQUEST_TIMEOUT_SECONDS,
    )

    try:
        response = client.fetch_leads_table(page=1, quantity=1)
    except Exception as exc:
        logger.warning("CRM health check error: %s", exc)
        return _classify_failure({"error": str(exc)})

    if isinstance(response, dict) and response.get("success", False):
        return {
            "connection_ok": True,
            "warning": None,
            "failed_fields": [],
        }

    if not isinstance(response, dict):
        return _classify_failure({"error": "Unexpected CRM response"})

    return _classify_failure(response)


def verify_crm_credentials(creds: Dict[str, str]) -> Dict[str, Any]:
    """Test credentials with a hard timeout so API routes never hang."""
    with ThreadPoolExecutor(max_workers=1) as executor:
        future = executor.submit(_verify_crm_credentials_impl, creds)
        try:
            return future.result(timeout=_HEALTH_CHECK_TIMEOUT_SECONDS)
        except FuturesTimeoutError:
            logger.warning("CRM health check timed out after %ss", _HEALTH_CHECK_TIMEOUT_SECONDS)
            return {
                "connection_ok": False,
                "warning": (
                    "CRM connection timed out. Check the base URL, network, and that "
                    "the CRM server is reachable, then use Test connection again."
                ),
                "failed_fields": ["base_url"],
            }
        except Exception as exc:
            logger.warning("CRM health check failed: %s", exc)
            return _classify_failure({"error": str(exc)})


def get_cached_crm_health() -> Optional[Dict[str, Any]]:
    """Last health result without calling the CRM (safe for fast dashboard loads)."""
    with _cache_lock:
        if _cache["result"] is not None:
            return dict(_cache["result"])
    return None


def check_crm_health(
    creds: Optional[Dict[str, str]],
    *,
    force: bool = False,
) -> Dict[str, Any]:
    """Return connection health; uses cache unless force=True."""
    if not creds:
        return {
            "connection_ok": False,
            "warning": "CRM is not configured. Add API key, secret key, base URL, and origin.",
            "failed_fields": ["api_key", "secret_key", "origin", "base_url"],
        }

    now = time.time()
    with _cache_lock:
        if (
            not force
            and _cache["result"] is not None
            and (now - _cache["checked_at"]) < _CACHE_TTL_SECONDS
        ):
            return dict(_cache["result"])

    result = verify_crm_credentials(creds)
    with _cache_lock:
        _cache["result"] = result
        _cache["checked_at"] = now
    return dict(result)


def peek_crm_health(creds: Optional[Dict[str, str]]) -> Dict[str, Any]:
    """
    Fast status for GET /config/crm — never blocks on live CRM unless cache exists.
    Use verify=true or POST test to run a live check.
    """
    if not creds:
        return {
            "connection_ok": False,
            "warning": "CRM is not configured. Add API key, secret key, base URL, and origin.",
            "failed_fields": ["api_key", "secret_key", "origin", "base_url"],
        }

    cached = get_cached_crm_health()
    if cached is not None:
        return cached

    return {
        "connection_ok": None,
        "warning": None,
        "failed_fields": [],
        "health_pending": True,
    }


def invalidate_crm_health_cache() -> None:
    with _cache_lock:
        _cache["result"] = None
        _cache["checked_at"] = 0.0


def health_from_http_status(status_code: int, detail: str = "") -> Optional[Dict[str, Any]]:
    """Map API route failures to credential warnings for the UI."""
    lowered = (detail or "").lower()
    if status_code == 412:
        return {
            "connection_ok": False,
            "warning": detail or "CRM is not configured.",
            "failed_fields": ["api_key", "secret_key", "origin", "base_url"],
        }
    if status_code in (400, 401, 403):
        return _classify_failure({"status_code": status_code, "message": detail})
    if status_code == 404 and any(
        word in lowered for word in ("crm", "lead", "config", "credential")
    ):
        return _classify_failure({"status_code": status_code, "message": detail})
    return None
