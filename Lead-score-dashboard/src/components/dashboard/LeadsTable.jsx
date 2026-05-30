import { ChevronRight } from "lucide-react";

function scoreBadgeClass(score) {
  if (score >= 80) return "bg-red-100 text-red-600 ring-1 ring-red-200";
  if (score >= 50) return "bg-yellow-100 text-yellow-800 ring-1 ring-yellow-200";
  return "bg-blue-100 text-blue-700 ring-1 ring-blue-200";
}

function churnBadgeClass(score) {
  if (score >= 70) return "bg-orange-100 text-orange-800 ring-1 ring-orange-200";
  if (score >= 40) return "bg-amber-50 text-amber-800 ring-1 ring-amber-200";
  return "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200";
}

const shellThemes = {
  blue: "bg-[#dbeafe] border-blue-200/50",
  orange: "bg-gradient-to-br from-orange-50 to-amber-50 border-orange-200/60",
  slate: "bg-slate-50 border-slate-200/80",
};

export default function LeadsTable({
  variant = "lead",
  theme = "blue",
  title,
  subtitle,
  leads = [],
  onRowClick,
  footer,
  compact = false,
  showRank = false,
}) {
  const isChurn = variant === "churn";
  const isFull = variant === "full";
  const shell = shellThemes[theme] || shellThemes.blue;
  const rankCol = showRank ? 1 : 0;
  const colSpan = (isFull ? 8 : isChurn ? 6 : 7) + rankCol;

  return (
    <div className={`rounded-3xl shadow-sm border ${compact ? "p-5 mb-0" : "p-6 mb-8"} ${shell}`}>
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2 mb-4">
        <div>
          <h2 className={`font-bold text-slate-900 ${compact ? "text-xl" : "text-2xl md:text-3xl"}`}>
            {title}
          </h2>
          {subtitle && (
            <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>
          )}
        </div>
        {!compact && (
          <div className="bg-white/90 px-4 py-2 rounded-2xl shadow-sm border border-white text-sm font-semibold text-slate-600">
            Click a row for details
          </div>
        )}
      </div>

      <div className="overflow-auto rounded-2xl">
        <table className="w-full border-separate border-spacing-y-2 min-w-[560px]">
          <thead>
            <tr className="text-left text-slate-600 text-sm">
              {showRank && (
                <th className="pb-2 pl-2 font-semibold w-12 text-center">#</th>
              )}
              <th className="pb-2 pl-2 font-semibold">Lead ID</th>
              <th className="pb-2 font-semibold">Name</th>
              <th className="pb-2 font-semibold">Company</th>
              {isFull ? (
                <>
                  <th className="pb-2 font-semibold">Rule</th>
                  <th className="pb-2 font-semibold">ML</th>
                  <th className="pb-2 font-semibold">Churn</th>
                  <th className="pb-2 font-semibold">Status</th>
                </>
              ) : isChurn ? (
                <>
                  <th className="pb-2 font-semibold">Churn Risk</th>
                  <th className="pb-2 font-semibold">Risk Level</th>
                  <th className="pb-2 font-semibold">Rule Score</th>
                </>
              ) : (
                <>
                  <th className="pb-2 font-semibold">Rule Score</th>
                  <th className="pb-2 font-semibold">Status</th>
                  <th className="pb-2 font-semibold">ML Conversion</th>
                </>
              )}
              <th className="pb-2 w-8" />
            </tr>
          </thead>
          <tbody>
            {leads.length === 0 ? (
              <tr>
                <td
                  colSpan={colSpan}
                  className="text-center py-14 text-slate-500 bg-white rounded-2xl shadow-sm"
                >
                  {isChurn
                    ? "No cold leads with churn scores yet. Sync CRM data first."
                    : "No leads scored yet. Run CRM Sync to load leads."}
                </td>
              </tr>
            ) : (
              leads.map((lead, index) => {
                const rank = lead.rank ?? index + 1;
                return (
                  <tr
                    key={`${lead.lead_id}-${rank}`}
                    onClick={() => onRowClick(lead.lead_id)}
                    className="group bg-white shadow-sm cursor-pointer hover:shadow-md hover:ring-2 hover:ring-blue-400/60 transition-all duration-200"
                  >
                    {showRank && (
                      <td className="p-4 rounded-l-2xl text-center">
                        <span
                          className={`inline-flex items-center justify-center w-8 h-8 rounded-lg text-sm font-bold ${
                            isChurn
                              ? "bg-orange-50 text-orange-700"
                              : "bg-blue-50 text-blue-700"
                          }`}
                        >
                          {rank}
                        </span>
                      </td>
                    )}
                    <td
                      className={`p-4 font-mono text-sm text-slate-600 ${
                        showRank ? "" : "rounded-l-2xl"
                      }`}
                    >
                      {lead.lead_id}
                    </td>
                    <td className="font-medium text-slate-900">{lead.name}</td>
                    <td className="text-slate-600">{lead.company}</td>
                    {isFull ? (
                      <>
                        <td>
                          <span
                            className={`inline-block px-2 py-1 rounded-lg text-sm font-bold ${scoreBadgeClass(lead.score)}`}
                          >
                            {lead.score}
                          </span>
                        </td>
                        <td>
                          {lead.ml_active && lead.ml_score != null ? (
                            <span className="font-bold text-blue-700 bg-blue-50 px-2 py-1 rounded-lg text-sm">
                              {lead.ml_score}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td>
                          {lead.churn_active && lead.churn_score != null ? (
                            <span
                              className={`font-bold px-2 py-1 rounded-lg text-sm ${churnBadgeClass(lead.churn_score)}`}
                            >
                              {lead.churn_score}
                            </span>
                          ) : (
                            <span className="text-slate-400 text-xs">N/A</span>
                          )}
                        </td>
                        <td className="text-sm text-slate-600">{lead.label}</td>
                      </>
                    ) : isChurn ? (
                      <>
                        <td>
                          {lead.churn_active && lead.churn_score != null ? (
                            <span
                              className={`inline-block px-3 py-1.5 rounded-xl font-bold text-sm ${churnBadgeClass(lead.churn_score)}`}
                            >
                              {lead.churn_score}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="text-sm font-medium text-slate-700">
                          {lead.churn_label || "—"}
                        </td>
                        <td>
                          <span
                            className={`inline-block px-2 py-1 rounded-lg text-sm font-semibold ${scoreBadgeClass(lead.score)}`}
                          >
                            {lead.score}
                          </span>
                        </td>
                      </>
                    ) : (
                      <>
                        <td>
                          <span
                            className={`inline-block px-3 py-1.5 rounded-xl font-bold text-sm ${scoreBadgeClass(lead.score)}`}
                          >
                            {lead.score}
                          </span>
                        </td>
                        <td>
                          <span className="text-sm font-medium text-slate-700">
                            {lead.label}
                          </span>
                        </td>
                        <td>
                          {lead.ml_active && lead.ml_score != null ? (
                            <span className="inline-flex font-bold text-blue-700 bg-blue-50 px-3 py-1 rounded-xl text-sm">
                              {lead.ml_score}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      </>
                    )}
                    <td className="rounded-r-2xl pr-3">
                      <ChevronRight
                        size={18}
                        className="text-slate-300 group-hover:text-blue-600 transition-colors"
                      />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      {footer}
    </div>
  );
}
