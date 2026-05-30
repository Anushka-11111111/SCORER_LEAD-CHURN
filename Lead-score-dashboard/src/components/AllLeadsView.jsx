import { ArrowLeft, Search } from "lucide-react";
import { useMemo, useState } from "react";
import LeadsTable from "./dashboard/LeadsTable";

export default function AllLeadsView({ leads, onBack, onSelectLead }) {
  const [query, setQuery] = useState("");

  const sorted = useMemo(
    () => [...leads].sort((a, b) => (b.score ?? 0) - (a.score ?? 0)),
    [leads]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sorted;
    return sorted.filter(
      (lead) =>
        String(lead.lead_id).toLowerCase().includes(q) ||
        (lead.name || "").toLowerCase().includes(q) ||
        (lead.company || "").toLowerCase().includes(q)
    );
  }, [sorted, query]);

  return (
    <div>
      <header className="rounded-3xl bg-gradient-to-r from-slate-50 to-blue-50 border border-slate-200 p-6 mb-6">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-2 bg-white border border-blue-200 text-blue-700 px-4 py-2 rounded-xl font-semibold hover:bg-blue-50"
          >
            <ArrowLeft size={18} />
            Dashboard
          </button>
          <div>
            <h1 className="text-3xl font-bold text-slate-900">All leads</h1>
            <p className="text-slate-600 text-sm mt-1">
              {filtered.length} of {leads.length} · rule, ML, and churn scores
            </p>
          </div>
        </div>
      </header>

      <div className="mb-6 relative max-w-md">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
        <input
          type="text"
          placeholder="Search name, company, or ID…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full pl-11 pr-4 py-3 rounded-2xl border border-slate-200 bg-white outline-none focus:ring-2 focus:ring-blue-400"
        />
      </div>

      <LeadsTable
        variant="full"
        theme="slate"
        title="Full lead list"
        leads={filtered}
        onRowClick={onSelectLead}
      />
    </div>
  );
}
