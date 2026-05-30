import {
  BrainCircuit,
  LayoutDashboard,
  List,
  Settings,
  Wifi,
  WifiOff,
  Loader2,
} from "lucide-react";

export default function AppSidebar({
  view,
  setView,
  goToAllLeads,
  apiError,
  crmConfigured,
  status,
}) {
  const syncRunning = status?.running;
  const processed = status?.processed ?? 0;
  const total = status?.total ?? 0;
  const progress = total > 0 ? Math.round((processed / total) * 100) : 0;

  let statusLabel = "Idle";
  let statusTone = "text-slate-500";
  if (apiError) {
    statusLabel = "API offline";
    statusTone = "text-red-600";
  } else if (crmConfigured === false) {
    statusLabel = "CRM not configured";
    statusTone = "text-amber-700";
  } else if (syncRunning) {
    statusLabel = "Sync running…";
    statusTone = "text-blue-700";
  }

  return (
    <aside className="w-[260px] shrink-0 bg-gradient-to-b from-[#dbeafe] to-[#bfdbfe] border-r border-blue-200/80 p-6 hidden md:flex flex-col justify-between">
      <div>
        <div className="flex items-center gap-3 mb-10">
          <div className="bg-gradient-to-br from-blue-600 to-blue-700 p-3 rounded-2xl shadow-lg">
            <BrainCircuit className="text-white" size={26} />
          </div>
          <div>
            <h1 className="font-bold text-xl text-blue-900">TOGILE CRM</h1>
            <p className="text-slate-600 text-xs font-medium">AI Intelligence</p>
          </div>
        </div>

        <nav className="space-y-2">
          <SidebarBtn
            active={view === "dashboard"}
            onClick={() => setView("dashboard")}
            icon={<LayoutDashboard size={18} />}
          >
            Dashboard
          </SidebarBtn>
          <SidebarBtn
            active={view === "all-leads"}
            onClick={goToAllLeads}
            icon={<List size={18} />}
          >
            All Leads
          </SidebarBtn>
          <SidebarBtn
            active={view === "settings"}
            onClick={() => setView("settings")}
            icon={<Settings size={18} />}
          >
            CRM Settings
          </SidebarBtn>
        </nav>
      </div>

      <div className="space-y-4">
        {syncRunning && total > 0 && (
          <div className="rounded-2xl bg-white/80 p-4 border border-blue-100">
            <div className="flex justify-between text-sm mb-2">
              <span className="font-semibold text-blue-800">Sync</span>
              <span className="text-blue-600 font-bold">{progress}%</span>
            </div>
            <div className="h-2 bg-blue-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-600 rounded-full transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="text-xs text-slate-500 mt-2">
              {processed} / {total}
            </p>
          </div>
        )}

        <div className="rounded-2xl bg-white/80 p-4 border border-blue-100">
          <div className="flex items-center gap-2 mb-1">
            {apiError ? (
              <WifiOff size={16} className="text-red-500" />
            ) : syncRunning ? (
              <Loader2 size={16} className="text-blue-600 animate-spin" />
            ) : (
              <Wifi size={16} className="text-blue-600" />
            )}
            <p className="font-semibold text-slate-900">Backend</p>
          </div>
          <p className={`text-sm ${statusTone}`}>{statusLabel}</p>
        </div>
      </div>
    </aside>
  );
}

function SidebarBtn({ active, onClick, children, icon }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full py-3 px-4 rounded-2xl font-semibold transition-all flex items-center gap-3 ${
        active
          ? "bg-blue-600 text-white shadow-md"
          : "bg-white/90 text-slate-800 hover:bg-white border border-blue-100/80"
      }`}
    >
      {icon}
      {children}
    </button>
  );
}
