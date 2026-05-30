export const CHART_TOOLTIP = {
  backgroundColor: "#fff",
  border: "1px solid #e2e8f0",
  borderRadius: "12px",
  boxShadow: "0 8px 24px rgba(15,23,42,0.1)",
};

const themes = {
  blue: {
    card: "bg-[#dbeafe] border-blue-200/50",
    icon: "bg-white/80 text-blue-700",
  },
  orange: {
    card: "bg-gradient-to-br from-orange-50 to-amber-50 border-orange-200/60",
    icon: "bg-white/90 text-orange-700",
  },
};

export default function ChartShell({
  title,
  subtitle,
  icon,
  children,
  className = "",
  theme = "blue",
}) {
  const t = themes[theme] || themes.blue;

  return (
    <div
      className={`rounded-3xl p-6 shadow-sm border ${t.card} ${className}`}
    >
      <div className="flex items-start gap-3 mb-5">
        <div className={`p-2.5 rounded-xl shadow-sm ${t.icon}`}>{icon}</div>
        <div>
          <h2 className="text-xl font-bold text-slate-900">{title}</h2>
          {subtitle && (
            <p className="text-slate-500 text-sm mt-0.5">{subtitle}</p>
          )}
        </div>
      </div>
      <div className="bg-white/70 rounded-2xl p-4 border border-white/80">
        {children}
      </div>
    </div>
  );
}

export function EmptyChart({ message }) {
  return (
    <p className="text-center text-slate-500 py-20 text-sm">{message}</p>
  );
}
