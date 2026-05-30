import axios from "axios";

/** Uses Vite proxy (/api -> backend) in dev; override with VITE_API_URL if needed. */
export const API_BASE = import.meta.env.VITE_API_URL || "/api";

export const api = axios.create({
  baseURL: API_BASE,
  timeout: 10000,
  headers: { "Content-Type": "application/json" },
});

/** CRM test/save can take up to ~20s while the backend probes the CRM server. */
export const crmApi = axios.create({
  baseURL: API_BASE,
  timeout: 35000,
  headers: { "Content-Type": "application/json" },
});

export function apiErrorMessage(err) {
  if (err.code === "ECONNABORTED") {
    return "Request timed out. Is the backend running on port 8000?";
  }
  if (err.response?.data?.detail) {
    const d = err.response.data.detail;
    return typeof d === "string" ? d : JSON.stringify(d);
  }
  if (err.response?.status === 502) {
    return (
      "Bad gateway (502). The UI could not reach the Python backend, or the backend could not reach your CRM. " +
      "Confirm uvicorn is running on port 8000, then check your CRM base URL."
    );
  }
  if (err.message === "Network Error") {
    return (
      "Cannot reach the API. Run the backend with: uvicorn app:app --reload --port 8000. " +
      "Run the UI with: cd Lead-score-dashboard && npm run dev (open http://localhost:5173, not port 8000)."
    );
  }
  return err.message || "Request failed";
}

/** True when the error likely indicates bad CRM credentials */
export function isLikelyCrmCredentialError(err) {
  const status = err.response?.status;
  const detail = apiErrorMessage(err).toLowerCase();
  if (status === 412) return true;
  if (status === 401 || status === 403) return true;
  if (
    status === 400 &&
    /api key|secret|origin|crm|credential|unauthorized|forbidden/.test(detail)
  ) {
    return true;
  }
  return false;
}
