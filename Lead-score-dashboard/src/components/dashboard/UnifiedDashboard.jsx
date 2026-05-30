import {
  Activity,
  Flame,
  Snowflake,
  BrainCircuit,
  TrendingDown,
  Target,
  AlertTriangle,
} from "lucide-react";
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import SyncToolbar from "../SyncToolbar";
import StatCard from "./StatCard";
import LeadsTable from "./LeadsTable";
import ChartShell, { CHART_TOOLTIP, EmptyChart } from "../charts/ChartShell";
import {
  buildLeadTemperaturePie,
  buildChurnRiskPie,
  hotRate,
} from "../../utils/chartHelpers";

export default function UnifiedDashboard({
  analytics,
  analyticsLoading,
  fetchQuantity,
  onQuantityChange,
  onStartSync,
  syncRunning,
  onShowAllLeads,
  lookupId,
  onLookupIdChange,
  onLookupSubmit,
  lookupLoading,
  onRowClick,
  onViewAllLeads,
}) {
  const tempPie = buildLeadTemperaturePie(analytics);
  const churnPie = buildChurnRiskPie(analytics);
  const tempTotal = tempPie.reduce((s, d) => s + d.value, 0);
  const churnTotal = churnPie.reduce((s, d) => s + d.value, 0);
  const hotPct = hotRate(analytics);
  const modelNote = [
    analytics.ml_status?.warning,
    analytics.churn_status?.warning,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-50 via-[#eef4ff] to-blue-50 border border-slate-200/80 p-8 mb-8 shadow-sm">
        <div className="absolute -right-20 -top-20 h-72 w-72 rounded-full bg-blue-400/10 blur-3xl" />
        <div className="absolute -left-16 bottom-0 h-48 w-48 rounded-full bg-orange-300/10 blur-3xl" />
        <div className="relative flex flex-col xl:flex-row xl:items-end xl:justify-between gap-6">
          <div>
            <p className="text-blue-700 font-semibold text-sm uppercase tracking-widest mb-2">
              CRM intelligence
            </p>
            <h1 className="text-4xl md:text-[2.75rem] font-bold text-slate-900 tracking-tight leading-tight">
              Lead & Churn Overview
            </h1>
            <p className="text-slate-600 mt-3 max-w-2xl text-lg">
              Rule scores, ML conversion, and rule-aligned churn risk in one place
            </p>
            {analyticsLoading && (
              <p className="text-sm text-blue-600 font-medium mt-2 animate-pulse">
                Updating live data…
              </p>
            )}
          </div>
          <SyncToolbar
            fetchQuantity={fetchQuantity}
            onQuantityChange={onQuantityChange}
            onStartSync={onStartSync}
            syncDisabled={syncRunning}
            onShowAllLeads={onShowAllLeads}
            lookupId={lookupId}
            onLookupIdChange={onLookupIdChange}
            onLookupSubmit={onLookupSubmit}
            lookupLoading={lookupLoading}
          />
        </div>
      </header>

      {modelNote && (
        <div className="mb-6 flex gap-3 rounded-2xl border border-amber-200/80 bg-amber-50/90 px-5 py-3.5 text-sm text-amber-950">
          <AlertTriangle className="shrink-0 mt-0.5 text-amber-600" size={18} />
          <p>{modelNote}</p>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 mb-8">
        <StatCard
          title="Total Leads"
          value={analytics.total_leads}
          subtitle="Synced"
          icon={<Activity size={24} />}
          accent="blue"
        />
        <StatCard
          title="Hot"
          value={analytics.hot_leads}
          subtitle="Rule ≥ 80"
          icon={<Flame size={24} />}
          accent="yellow"
          trend={hotPct > 0 ? `${hotPct}%` : null}
        />
        <StatCard
          title="Avg Rule"
          value={analytics.average_score ?? 0}
          subtitle="0–100 scale"
          icon={<Target size={24} />}
          accent="blue"
        />
        <StatCard
          title="ML Ready"
          value={analytics.ml_status?.model_loaded ? "Yes" : "—"}
          subtitle={`${analytics.ml_status?.completed_leads ?? 0} trained`}
          icon={<BrainCircuit size={24} />}
          accent="slate"
        />
        <StatCard
          title="High Churn"
          value={analytics.high_churn_leads ?? 0}
          subtitle="Risk ≥ 70"
          icon={<TrendingDown size={24} />}
          accent="orange"
        />
        <StatCard
          title="Cold"
          value={analytics.cold_leads}
          subtitle="Rule below 50"
          icon={<Snowflake size={24} />}
          accent="sky"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        <ChartShell
          title="Pipeline mix"
          subtitle="Hot, warm, and cold by rule score"
          icon={<Flame size={18} />}
          theme="blue"
        >
          <div className="relative h-[240px]">
            {tempTotal === 0 ? (
              <EmptyChart message="Sync leads to see pipeline breakdown" />
            ) : (
              <ResponsiveContainer width="100%" height={240}>
                <PieChart>
                  <Pie
                    data={tempPie}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={88}
                    paddingAngle={3}
                    label={({ name, percent }) =>
                      percent > 0.05 ? `${name} ${(percent * 100).toFixed(0)}%` : ""
                    }
                  >
                    {tempPie.map((e) => (
                      <Cell key={e.name} fill={e.fill} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={CHART_TOOLTIP} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </ChartShell>

        <ChartShell
          title="Churn risk mix"
          subtitle="Cold leads only — who is most likely to drop off"
          icon={<TrendingDown size={18} />}
          theme="orange"
        >
          <div className="relative h-[240px]">
            {churnTotal === 0 ? (
              <EmptyChart message="Churn bands appear after leads are scored" />
            ) : (
              <ResponsiveContainer width="100%" height={240}>
                <PieChart>
                  <Pie
                    data={churnPie}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={88}
                    paddingAngle={3}
                    label={({ name, percent }) =>
                      percent > 0.05 ? `${name.split(" ")[0]} ${(percent * 100).toFixed(0)}%` : ""
                    }
                  >
                    {churnPie.map((e) => (
                      <Cell key={e.name} fill={e.fill} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={CHART_TOOLTIP} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </ChartShell>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-4">
        <LeadsTable
          variant="lead"
          theme="blue"
          title="Top 10 leads"
          subtitle="Highest rule scores"
          leads={analytics.top_leads || []}
          onRowClick={onRowClick}
          compact
          showRank
        />
        <LeadsTable
          variant="churn"
          theme="orange"
          title="Top 10 churn risks"
          subtitle="Cold leads only (rule score below 50)"
          leads={analytics.top_churn_leads || []}
          onRowClick={onRowClick}
          compact
          showRank
        />
      </div>

      {analytics.total_leads > 10 && (
        <div className="text-center mb-8">
          <button
            type="button"
            onClick={onViewAllLeads}
            className="text-blue-700 font-semibold hover:underline"
          >
            View all {analytics.total_leads} leads →
          </button>
        </div>
      )}
    </>
  );
}
