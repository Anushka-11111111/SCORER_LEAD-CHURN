/** Lead scoring dashboard datasets */

export function buildLeadTemperaturePie(analytics) {
  return [
    { name: "Hot", value: analytics.hot_leads || 0, fill: "#dc2626" },
    { name: "Warm", value: analytics.warm_leads || 0, fill: "#eab308" },
    { name: "Cold", value: analytics.cold_leads || 0, fill: "#3b82f6" },
  ];
}

export function buildScoreDistribution(analytics) {
  if (analytics.score_distribution?.length > 0) {
    return analytics.score_distribution;
  }
  return [
    { bracket: "0-19", companies: 0, leads: 0 },
    { bracket: "20-39", companies: 0, leads: 0 },
    { bracket: "40-59", companies: 0, leads: 0 },
    { bracket: "60-79", companies: 0, leads: 0 },
    { bracket: "80-100", companies: 0, leads: 0 },
  ];
}

export function buildRuleVsMlData(leads = []) {
  return leads
    .filter((l) => l.ml_active && l.ml_score != null)
    .slice(0, 8)
    .map((l) => ({
      name: (l.name || l.lead_id || "").slice(0, 14),
      rule: l.score ?? 0,
      ml: l.ml_score ?? 0,
      gap: Math.round((l.ml_score ?? 0) - (l.score ?? 0)),
    }));
}

export function buildMlConversionPie(leads = []) {
  const withMl = leads.filter((l) => l.ml_active && l.ml_score != null);
  const high = withMl.filter((l) => l.ml_score >= 70).length;
  const mid = withMl.filter((l) => l.ml_score >= 40 && l.ml_score < 70).length;
  const low = withMl.filter((l) => l.ml_score < 40).length;
  return [
    { name: "High conversion", value: high, fill: "#2563eb" },
    { name: "Moderate", value: mid, fill: "#93c5fd" },
    { name: "Low conversion", value: low, fill: "#cbd5e1" },
  ];
}

export function buildMlProgress(mlStatus) {
  const completed = mlStatus?.completed_leads ?? 0;
  const target = mlStatus?.mature_threshold ?? 10000;
  const trainAt = mlStatus?.training_threshold ?? 100;
  const pct = Math.min(100, Math.round((completed / target) * 100));
  return { completed, target, trainAt, pct };
}

export function hotRate(analytics) {
  const total = analytics.total_leads || 0;
  if (!total) return 0;
  return Math.round(((analytics.hot_leads || 0) / total) * 100);
}

export function mlCoverageRate(leads = []) {
  if (!leads.length) return 0;
  const covered = leads.filter((l) => l.ml_active).length;
  return Math.round((covered / leads.length) * 100);
}

/** Churn risk dashboard datasets */

export function buildChurnRiskPie(analytics) {
  return [
    { name: "High risk", value: analytics.high_churn_leads || 0, fill: "#ea580c" },
    { name: "Medium risk", value: analytics.medium_churn_leads || 0, fill: "#fbbf24" },
    { name: "Low risk", value: analytics.low_churn_leads || 0, fill: "#34d399" },
  ];
}

export function buildChurnDistribution(analytics) {
  if (analytics.churn_distribution?.length > 0) {
    return analytics.churn_distribution;
  }
  return [
    { bracket: "Low (0-39)", leads: 0 },
    { bracket: "Medium (40-69)", leads: 0 },
    { bracket: "High (70-100)", leads: 0 },
  ];
}

export function buildChurnVsRuleScatter(leads = []) {
  return leads
    .filter((l) => l.churn_active && l.churn_score != null)
    .slice(0, 12)
    .map((l) => ({
      name: (l.name || l.lead_id || "").slice(0, 12),
      churn: l.churn_score ?? 0,
      rule: l.score ?? 0,
    }));
}

export function buildAtRiskBar(leads = []) {
  return [...leads]
    .filter((l) => l.churn_active && l.churn_score != null)
    .sort((a, b) => (b.churn_score ?? 0) - (a.churn_score ?? 0))
    .slice(0, 8)
    .map((l) => ({
      name: (l.name || l.lead_id || "").slice(0, 14),
      churn: l.churn_score ?? 0,
    }));
}

export function buildChurnTrainingProgress(churnStatus) {
  const completed = churnStatus?.completed_leads ?? 0;
  const target = churnStatus?.mature_threshold ?? 10000;
  const trainAt = churnStatus?.training_threshold ?? 100;
  const pct = Math.min(100, Math.round((completed / target) * 100));
  return { completed, target, trainAt, pct };
}

export function highChurnRate(analytics) {
  const scored = analytics.churn_scored_leads || 0;
  if (!scored) return 0;
  return Math.round(((analytics.high_churn_leads || 0) / scored) * 100);
}

export function churnCoverageRate(analytics) {
  const total = analytics.total_leads || 0;
  if (!total) return 0;
  return Math.round(((analytics.churn_scored_leads || 0) / total) * 100);
}
