import { useCallback, useEffect, useRef, useState } from "react";
import { api, apiErrorMessage, isLikelyCrmCredentialError } from "./api";
import { EMPTY_ANALYTICS } from "./constants";
import ConnectionBanner from "./components/ConnectionBanner";
import CrmConfigForm from "./components/CrmConfigForm";
import CrmCredentialsAlert from "./components/CrmCredentialsAlert";
import AppSidebar from "./components/layout/AppSidebar";
import UnifiedDashboard from "./components/dashboard/UnifiedDashboard";
import AllLeadsView from "./components/AllLeadsView";
import LeadDetailModal from "./components/LeadDetailModal";

export default function App() {
  const [analytics, setAnalytics] = useState(EMPTY_ANALYTICS);
  const [apiError, setApiError] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const fetchInFlight = useRef(false);
  const [allLeads, setAllLeads] = useState([]);
  const [view, setView] = useState("dashboard");
  const [selectedLeadId, setSelectedLeadId] = useState(null);
  const [leadDetail, setLeadDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(null);
  const [fetchQuantity, setFetchQuantity] = useState(50);
  const [lookupId, setLookupId] = useState("");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [crmConfigured, setCrmConfigured] = useState(null);
  const [crmHealth, setCrmHealth] = useState({
    warning: null,
    failedFields: [],
    connectionOk: null,
  });
  const [crmHealthChecking, setCrmHealthChecking] = useState(false);
  const [crmAlertDismissed, setCrmAlertDismissed] = useState(false);

  const applyCrmConfig = useCallback((data) => {
    if (!data) return;
    setCrmConfigured(Boolean(data.configured));
    const hasProblem =
      data.configured && data.connection_ok === false && data.warning;
    setCrmHealth({
      warning: hasProblem ? data.warning : null,
      failedFields: data.failed_fields || [],
      connectionOk: data.connection_ok ?? null,
    });
    if (hasProblem) {
      setCrmAlertDismissed(false);
    }
  }, []);

  const fetchCrmConfig = useCallback(async (verify = false) => {
    setCrmHealthChecking(true);
    try {
      const res = await api.get("/config/crm", {
        params: verify ? { verify: true } : {},
      });
      applyCrmConfig(res.data);
      return res.data;
    } catch (err) {
      console.error(err);
      setCrmConfigured(false);
      setCrmHealth({
        warning: apiErrorMessage(err),
        failedFields: [],
        connectionOk: false,
      });
      setCrmAlertDismissed(false);
      return null;
    } finally {
      setCrmHealthChecking(false);
    }
  }, [applyCrmConfig]);

  const setCredentialWarningFromError = useCallback((err) => {
    if (!isLikelyCrmCredentialError(err)) return;
    setCrmHealth({
      warning: apiErrorMessage(err),
      failedFields: ["api_key", "secret_key", "origin", "base_url"],
      connectionOk: false,
    });
    setCrmAlertDismissed(false);
    fetchCrmConfig(true);
  }, [fetchCrmConfig]);

  const fetchAnalytics = useCallback(async () => {
    if (fetchInFlight.current) return;
    fetchInFlight.current = true;
    try {
      const res = await api.get("/analytics");
      setAnalytics(res.data);
      setApiError(null);
    } catch (err) {
      console.error(err);
      setApiError(apiErrorMessage(err));
      setAnalytics((prev) => ({
        ...EMPTY_ANALYTICS,
        status: prev?.status ?? EMPTY_ANALYTICS.status,
        ml_status: prev?.ml_status ?? EMPTY_ANALYTICS.ml_status,
        churn_status: prev?.churn_status ?? EMPTY_ANALYTICS.churn_status,
      }));
    } finally {
      fetchInFlight.current = false;
      setAnalyticsLoading(false);
    }
  }, []);

  const fetchAllLeads = async () => {
    try {
      const res = await api.get("/leads");
      setAllLeads(res.data.leads || []);
      setApiError(null);
    } catch (err) {
      console.error(err);
      setApiError(apiErrorMessage(err));
      setCredentialWarningFromError(err);
      setAllLeads([]);
    }
  };

  const openLeadDetail = useCallback(async (leadId) => {
    setSelectedLeadId(leadId);
    setLeadDetail(null);
    setDetailError(null);
    setDetailLoading(true);

    try {
      const res = await api.get(`/leads/${leadId}`);
      setLeadDetail(res.data);
    } catch (err) {
      setDetailError(
        err.response?.data?.detail || err.message || "Failed to load lead"
      );
      setCredentialWarningFromError(err);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const closeLeadDetail = () => {
    setSelectedLeadId(null);
    setLeadDetail(null);
    setDetailError(null);
  };

  const goToAllLeads = () => {
    setView("all-leads");
    fetchAllLeads();
  };

  const startScraping = async (quantityOverride) => {
    const quantity = Math.min(
      1000,
      Math.max(1, quantityOverride ?? fetchQuantity ?? 50)
    );
    setFetchQuantity(quantity);
    try {
      await api.post("/start-sync", { quantity });
      setApiError(null);
      fetchAnalytics();
      if (view === "all-leads") {
        fetchAllLeads();
      }
    } catch (err) {
      console.error(err);
      setApiError(apiErrorMessage(err));
      setCredentialWarningFromError(err);
    }
  };

  const scoreLeadById = async () => {
    const id = lookupId.trim();
    if (!id) return;

    setLookupLoading(true);
    setDetailError(null);

    try {
      await api.post(`/score/${encodeURIComponent(id)}`);
      await fetchAnalytics();
      if (view === "all-leads") {
        await fetchAllLeads();
      }
      await openLeadDetail(id);
    } catch (err) {
      setSelectedLeadId(id);
      setLeadDetail(null);
      setDetailError(
        err.response?.data?.detail || err.message || "Failed to score lead"
      );
      setCredentialWarningFromError(err);
    } finally {
      setLookupLoading(false);
    }
  };

  const syncRunning = analytics?.status?.running ?? false;
  const initialCrmCheckDone = useRef(false);

  // Initial load only — do not reset the active tab when the user navigates
  useEffect(() => {
    fetchCrmConfig(false).then((config) => {
      if (!initialCrmCheckDone.current) {
        initialCrmCheckDone.current = true;
        if (config && !config.configured) {
          setView("settings");
        }
      }
    });
    fetchAnalytics();
  }, [fetchAnalytics, fetchCrmConfig]);

  useEffect(() => {
    const interval = setInterval(() => {
      fetchAnalytics();
      fetchCrmConfig(false);
      if (view === "all-leads") {
        fetchAllLeads();
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [view, fetchAnalytics, fetchCrmConfig]);

  return (
    <div className="min-h-screen flex text-slate-900">
      <AppSidebar
        view={view}
        setView={setView}
        goToAllLeads={goToAllLeads}
        apiError={apiError}
        crmConfigured={crmConfigured}
        status={analytics.status}
      />

      <main className="flex-1 p-4 md:p-8 min-w-0 max-w-[1600px]">
        <nav className="md:hidden flex gap-2 mb-4 overflow-x-auto pb-1">
          {[
            ["dashboard", "Dashboard"],
            ["all-leads", "All Leads"],
            ["settings", "Settings"],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() =>
                id === "all-leads" ? goToAllLeads() : setView(id)
              }
              className={`shrink-0 px-4 py-2 rounded-xl text-sm font-semibold ${
                view === id
                  ? "bg-blue-600 text-white"
                  : "bg-white border border-blue-200 text-blue-800"
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        <ConnectionBanner
          message={apiError}
          onRetry={() => {
            fetchAnalytics();
            fetchCrmConfig(true);
            if (view === "all-leads") fetchAllLeads();
          }}
        />

        {!crmAlertDismissed &&
          (crmHealth.warning ||
            (crmConfigured === false && view !== "settings")) && (
          <CrmCredentialsAlert
            warning={
              crmConfigured === false && view !== "settings"
                ? "CRM is not configured. Enter your API key, secret key, base URL, and origin before syncing leads."
                : crmHealth.warning
            }
            failedFields={
              crmConfigured === false
                ? ["api_key", "secret_key", "origin", "base_url"]
                : crmHealth.failedFields
            }
            checking={crmHealthChecking}
            onOpenSettings={() => {
              setView("settings");
              setCrmAlertDismissed(false);
            }}
            onDismiss={
              crmHealth.connectionOk === false ? undefined : () => setCrmAlertDismissed(true)
            }
          />
        )}

        {crmConfigured === false && view !== "settings" && crmAlertDismissed && (
          <div className="mb-6 rounded-2xl border border-blue-200 bg-blue-50/90 px-5 py-4 text-blue-900 shadow-sm">
            <p className="text-sm font-medium">
              CRM credentials are not set. Open CRM Settings to connect before
              syncing leads.
            </p>
            <button
              type="button"
              onClick={() => setView("settings")}
              className="mt-3 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 shadow-md"
            >
              Open CRM Settings
            </button>
          </div>
        )}

        {view === "settings" ? (
          <CrmConfigForm
            onConfigured={(config) => {
              applyCrmConfig(config);
              if (config?.connection_ok !== false) {
                setView("dashboard");
              }
            }}
          />
        ) : view === "dashboard" ? (
          <UnifiedDashboard
            analytics={analytics}
            analyticsLoading={analyticsLoading}
            fetchQuantity={fetchQuantity}
            onQuantityChange={setFetchQuantity}
            onStartSync={startScraping}
            syncRunning={syncRunning}
            onShowAllLeads={goToAllLeads}
            lookupId={lookupId}
            onLookupIdChange={setLookupId}
            onLookupSubmit={scoreLeadById}
            lookupLoading={lookupLoading}
            onRowClick={openLeadDetail}
            onViewAllLeads={goToAllLeads}
          />
        ) : (
          <AllLeadsView
            leads={allLeads}
            onBack={() => setView("dashboard")}
            onSelectLead={openLeadDetail}
          />
        )}
      </main>

      {selectedLeadId && (
        <LeadDetailModal
          lead={leadDetail}
          loading={detailLoading}
          error={detailError}
          onClose={closeLeadDetail}
        />
      )}
    </div>
  );
}
