import {
  X,
  Flame,
  Snowflake,
  BrainCircuit,
  TrendingDown,
  AlertTriangle,
} from "lucide-react";

function scoreTone(score) {
  if (score >= 80) return "hot";
  if (score >= 50) return "warm";
  return "cold";
}

function churnTone(score) {
  if (score >= 70) return "high";
  if (score >= 40) return "medium";
  return "low";
}

const toneStyles = {
  hot: "bg-red-50 text-red-800 border-red-200",
  warm: "bg-amber-50 text-amber-900 border-amber-200",
  cold: "bg-blue-50 text-blue-800 border-blue-200",
};

const churnToneStyles = {
  high: "bg-orange-50 text-orange-900 border-orange-200",
  medium: "bg-amber-50 text-amber-900 border-amber-200",
  low: "bg-emerald-50 text-emerald-800 border-emerald-200",
};

export default function LeadDetailModal({ lead, loading, error, onClose }) {
  const mlActive = lead?.ml_active && lead?.ml_score != null;
  const churnActive = lead?.churn_active && lead?.churn_score != null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100">
          <div>
            <p className="text-sm text-slate-500">Lead profile</p>
            <h2 className="text-2xl font-bold text-slate-900">
              {loading ? "Loading…" : lead?.name || "Lead"}
            </h2>
            {lead?.company && (
              <p className="text-slate-500 text-sm mt-0.5">{lead.company}</p>
            )}
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-slate-100" aria-label="Close">
            <X size={22} />
          </button>
        </div>

        <div className="overflow-y-auto p-6 space-y-5">
          {loading && <p className="text-center text-slate-500 py-10">Loading from CRM…</p>}
          {error && <p className="text-center text-red-600 py-10">{error}</p>}

          {!loading && !error && lead && (
            <>
              {(lead.ml_warning || lead.churn_warning) && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 flex gap-2">
                  <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                  <p>{[lead.ml_warning, lead.churn_warning].filter(Boolean).join(" ")}</p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <ScoreCard
                  label="Rule score"
                  value={lead.score}
                  meta={lead.label}
                  className={toneStyles[scoreTone(lead.score)]}
                />
                <ScoreCard
                  label="ML conversion"
                  value={mlActive ? lead.ml_score : "—"}
                  meta={mlActive ? `${lead.ml_label} · ${lead.ml_confidence_level}` : "Not ready"}
                  className="bg-blue-50 text-blue-900 border-blue-200"
                  icon={<BrainCircuit size={16} />}
                />
                <ScoreCard
                  label="Churn risk"
                  value={churnActive ? lead.churn_score : "N/A"}
                  meta={
                    churnActive
                      ? lead.churn_label
                      : lead.score >= 50
                        ? "Cold leads only"
                        : "Not scored"
                  }
                  className={
                    churnActive
                      ? churnToneStyles[churnTone(lead.churn_score)]
                      : "bg-slate-50 border-slate-200 text-slate-500"
                  }
                  icon={<TrendingDown size={16} />}
                />
              </div>

              <Section title="Rule breakdown" tone="blue">
                {lead.breakdown || "No breakdown available."}
              </Section>
              <Section title="ML reasoning" tone="blue">
                {lead.ml_reasoning || "Available after ML training."}
              </Section>
              {lead.score < 50 ? (
                <Section title="Churn explanation" tone="orange">
                  {lead.churn_reasoning || "Churn applies to cold leads only."}
                </Section>
              ) : (
                <Section title="Churn" tone="orange">
                  Churn prediction is not applied to warm or hot leads. Focus on conversion metrics above.
                </Section>
              )}

              {lead.crm_details?.length > 0 && (
                <div>
                  <h3 className="font-semibold text-slate-900 mb-3">CRM fields</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {lead.crm_details.map((row) => (
                      <div key={row.label} className="rounded-xl bg-slate-50 px-3 py-2.5 border border-slate-100">
                        <p className="text-[10px] uppercase tracking-wide text-slate-400">{row.label}</p>
                        <p className="text-sm font-medium text-slate-800 mt-0.5 break-words">{row.value}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <p className="text-xs text-slate-400 flex items-center gap-1.5">
                {lead.score >= 80 ? <Flame size={14} className="text-red-500" /> : <Snowflake size={14} />}
                ID {lead.lead_id}
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function ScoreCard({ label, value, meta, className, icon }) {
  return (
    <div className={`rounded-2xl border p-4 ${className}`}>
      <p className="text-xs font-semibold uppercase tracking-wide opacity-70 flex items-center gap-1">
        {icon}
        {label}
      </p>
      <p className="text-3xl font-bold mt-1">{value}</p>
      {meta && <p className="text-xs mt-1 opacity-80">{meta}</p>}
    </div>
  );
}

function Section({ title, children, tone }) {
  const bg = tone === "orange" ? "bg-orange-50/50 border-orange-100" : "bg-slate-50 border-slate-100";
  return (
    <div className={`rounded-2xl border p-4 ${bg}`}>
      <h3 className="font-semibold text-slate-900 mb-2">{title}</h3>
      <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">{children}</p>
    </div>
  );
}
