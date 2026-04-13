import type { DashboardData, SessionStatus } from "@shared/types";
import { AlertsPanel } from "./AlertsPanel";

export type FilterMode = "all" | "active" | "cmux" | "standalone";

interface SidebarProps {
  data: DashboardData;
  connected: boolean;
  filter: FilterMode;
  onFilterChange: (f: FilterMode) => void;
  onRefresh: () => void;
  onSessionSelect?: (sessionId: string, cwd: string) => void;
  page?: "dashboard" | "analytics";
  onPageChange?: (page: "dashboard" | "analytics") => void;
}

function countByStatus(
  data: DashboardData,
  status: SessionStatus
): number {
  let count = 0;
  for (const p of data.cmuxProjects) {
    for (const ws of p.workspaces) {
      count += ws.sessions.filter((s) => s.status === status).length;
    }
  }
  count += data.standaloneSessions.filter((s) => s.status === status).length;
  return count;
}

function countAllSessions(data: DashboardData): number {
  let count = data.standaloneSessions.length;
  for (const p of data.cmuxProjects) {
    for (const ws of p.workspaces) {
      count += ws.sessions.length;
    }
  }
  return count;
}

function countCmuxSessions(data: DashboardData): number {
  let count = 0;
  for (const p of data.cmuxProjects) {
    for (const ws of p.workspaces) {
      count += ws.sessions.length;
    }
  }
  return count;
}

export function Sidebar({
  data,
  connected,
  filter,
  onFilterChange,
  onRefresh,
  onSessionSelect,
  page,
  onPageChange,
}: SidebarProps) {
  const active = countByStatus(data, "active");
  const waiting = countByStatus(data, "waiting");
  const ended = countByStatus(data, "ended");
  const total = countAllSessions(data);
  const cmuxCount = countCmuxSessions(data);

  const filters: { key: FilterMode; label: string; count: number }[] = [
    { key: "all", label: "All Sessions", count: total },
    { key: "active", label: "Active", count: active },
    { key: "cmux", label: "cmux Linked", count: cmuxCount },
    { key: "standalone", label: "Standalone", count: data.standaloneSessions.length },
  ];

  return (
    <aside className="w-64 shrink-0 h-screen border-r border-border bg-surface-1/50 flex flex-col">
      {/* Header */}
      <div className="p-4 border-b border-border">
        <div className="flex items-center gap-2 mb-1">
          <div className="w-6 h-6 rounded bg-accent-emerald/20 flex items-center justify-center">
            <span className="text-accent-emerald text-sm">&#9670;</span>
          </div>
          <h1 className="text-sm font-semibold tracking-tight">
            Session Viewer
          </h1>
        </div>
        <div className="flex items-center gap-2 mt-2">
          <span
            className={`inline-block w-1.5 h-1.5 rounded-full ${
              connected ? "bg-accent-emerald" : "bg-accent-red"
            }`}
          />
          <span className="text-[10px] font-mono text-text-muted">
            {connected ? "Connected" : "Disconnected"}
          </span>
        </div>
      </div>

      {/* Page Nav */}
      <div className="flex border-b border-border">
        <button
          type="button"
          onClick={() => onPageChange?.("dashboard")}
          className={`flex-1 px-3 py-2 text-xs font-mono transition-colors ${
            page === "dashboard"
              ? "text-text-primary bg-surface-2/50"
              : "text-text-muted hover:text-text-secondary"
          }`}
        >
          Dashboard
        </button>
        <button
          type="button"
          onClick={() => onPageChange?.("analytics")}
          className={`flex-1 px-3 py-2 text-xs font-mono transition-colors ${
            page === "analytics"
              ? "text-text-primary bg-surface-2/50"
              : "text-text-muted hover:text-text-secondary"
          }`}
        >
          Analytics
        </button>
      </div>

      {/* Stats */}
      <div className="p-4 border-b border-border grid grid-cols-3 gap-2">
        <div className="text-center">
          <div className="text-lg font-mono font-bold text-accent-emerald">
            {active}
          </div>
          <div className="text-[9px] uppercase tracking-wider text-text-muted">
            Active
          </div>
        </div>
        <div className="text-center">
          <div className="text-lg font-mono font-bold text-accent-amber">
            {waiting}
          </div>
          <div className="text-[9px] uppercase tracking-wider text-text-muted">
            Wait
          </div>
        </div>
        <div className="text-center">
          <div className="text-lg font-mono font-bold text-text-muted">
            {ended}
          </div>
          <div className="text-[9px] uppercase tracking-wider text-text-muted">
            Ended
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="p-3 space-y-0.5">
        <div className="text-[9px] uppercase tracking-widest text-text-muted px-2 mb-1">
          Filter
        </div>
        {filters.map((f) => (
          <button
            key={f.key}
            onClick={() => onFilterChange(f.key)}
            className={`w-full text-left px-2 py-1.5 rounded text-xs font-mono transition-colors ${
              filter === f.key
                ? "bg-surface-3 text-text-primary"
                : "text-text-secondary hover:bg-surface-2 hover:text-text-primary"
            }`}
          >
            <span className="flex items-center justify-between">
              {f.label}
              <span className="text-text-muted">{f.count}</span>
            </span>
          </button>
        ))}
      </div>

      {/* cmux Projects Tree */}
      <div className="flex-1 overflow-auto p-3">
        <div className="text-[9px] uppercase tracking-widest text-text-muted px-2 mb-2">
          cmux Projects
        </div>
        {data.cmuxProjects.length === 0 ? (
          <div className="text-xs text-text-muted px-2 italic">
            No cmux workspaces detected
          </div>
        ) : (
          <div className="space-y-2">
            {data.cmuxProjects.map((project) => (
              <div key={project.name}>
                <div className="flex items-center gap-1.5 px-2 py-1 text-xs text-text-secondary">
                  <span className="text-accent-indigo text-[10px]">&#9632;</span>
                  <span className="font-medium">{project.name}</span>
                  <span className="text-[9px] text-text-muted ml-auto">
                    {project.workspaces.length}
                  </span>
                </div>
                <div className="pl-4 tree-line space-y-0.5">
                  {project.workspaces.map((ws) => {
                    const statusColor =
                      ws.claudeStatus === "Running"
                        ? "bg-accent-emerald"
                        : ws.claudeStatus === "Needs input"
                          ? "bg-accent-amber"
                          : ws.claudeStatus === "Idle"
                            ? "bg-text-muted"
                            : ws.sessions.some((s) => s.status === "active")
                              ? "bg-accent-emerald"
                              : "bg-surface-4";
                    const firstSession = ws.sessions[0];
                    return (
                      <button
                        key={ws.id}
                        type="button"
                        onClick={() => {
                          if (firstSession) {
                            onSessionSelect?.(firstSession.sessionId, firstSession.cwd);
                          }
                        }}
                        className="w-full flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-mono text-left hover:bg-surface-2 rounded transition-colors"
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusColor} ${
                            ws.claudeStatus === "Running" ? "status-dot-active" : ""
                          }`}
                        />
                        <span className="text-text-secondary truncate" title={ws.name}>
                          {ws.name}
                        </span>
                        {ws.claudeStatus && (
                          <span className={`text-[8px] shrink-0 ml-auto ${
                            ws.claudeStatus === "Running"
                              ? "text-accent-emerald"
                              : ws.claudeStatus === "Needs input"
                                ? "text-accent-amber"
                                : "text-text-muted"
                          }`}>
                            {ws.claudeStatus === "Needs input" ? "wait" : ws.claudeStatus?.toLowerCase()}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Footer */}
      {/* Alerts */}
      <div className="border-t border-border">
        <AlertsPanel onSessionSelect={onSessionSelect} />
      </div>

      <div className="p-3 border-t border-border">
        <button
          onClick={onRefresh}
          className="w-full px-2 py-1.5 rounded text-xs font-mono text-text-secondary hover:text-text-primary hover:bg-surface-2 transition-colors"
        >
          &#8635; Refresh
        </button>
        <div className="text-[9px] text-text-muted text-center mt-1 font-mono">
          {data.lastUpdated
            ? new Date(data.lastUpdated).toLocaleTimeString()
            : "--:--:--"}
        </div>
      </div>
    </aside>
  );
}
