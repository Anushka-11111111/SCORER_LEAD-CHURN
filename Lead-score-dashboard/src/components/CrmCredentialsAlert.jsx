import { AlertTriangle, Settings, X } from "lucide-react";

const FIELD_LABELS = {
  api_key: "API Key",
  secret_key: "Secret Key",
  origin: "Origin",
  base_url: "Base URL",
};

export default function CrmCredentialsAlert({
  warning,
  failedFields = [],
  onOpenSettings,
  onDismiss,
  checking = false,
}) {
  if (!warning) return null;

  const fields = (failedFields || [])
    .map((f) => FIELD_LABELS[f] || f)
    .filter(Boolean);

  return (
    <div
      role="alert"
      className="mb-6 rounded-2xl border-2 border-red-300 bg-red-50 px-5 py-4 text-red-950 shadow-md shadow-red-100/50"
    >
      <div className="flex gap-3">
        <AlertTriangle
          className="shrink-0 text-red-600 mt-0.5"
          size={22}
          aria-hidden
        />
        <div className="flex-1 min-w-0">
          <p className="font-bold text-red-900">
            {checking ? "Checking CRM credentials…" : "CRM credential problem"}
          </p>
          <p className="text-sm mt-1.5 text-red-800 leading-relaxed">{warning}</p>
          {fields.length > 0 && (
            <p className="text-xs mt-2 font-semibold text-red-700">
              Check: {fields.join(" · ")}
            </p>
          )}
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="mt-3 inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 shadow-sm"
            >
              <Settings size={16} />
              Fix in CRM Settings
            </button>
          )}
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="shrink-0 p-1.5 rounded-lg text-red-600 hover:bg-red-100"
            aria-label="Dismiss alert"
          >
            <X size={18} />
          </button>
        )}
      </div>
    </div>
  );
}
