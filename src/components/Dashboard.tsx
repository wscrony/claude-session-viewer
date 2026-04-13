import type { DashboardData, ClaudeSession } from "@shared/types";
import type { FilterMode } from "./Sidebar";
import { SessionCard } from "./SessionCard";
import { CommandBar } from "./CommandBar";
import { CostPill } from "./CostPill";

interface DashboardProps {
  data: DashboardData;
  filter: FilterMode;
  connected: boolean;
  selectedSessionId?: string | null;
  onSessionSelect?: (sessionId: string, cwd: string) => void;
}

function formatTokens(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000) return (n / 1_000).toFixed(1) + "K";
  return String(n);
}

export function Dashboard({ data, filter, connected, selectedSessionId, onSessionSelect }: DashboardProps) {
  // Filter logic
  const showCmux = filter === "all" || filter === "cmux" || filter === "active";
  const showStandalone =
    filter === "all" || filter === "standalone" || filter === "active";

  const filterSessions = (sessions: ClaudeSession[]) => {
    if (filter === "active") {
      return sessions.filter((s) => s.status === "active");
    }
    return sessions;
  };

  // Loading skeleton — only show when we have no data at all
  if (data.lastUpdated === 0) {
    return (
      <main className="flex-1 overflow-auto grid-bg noise-overlay">
        <div className="p-6 space-y-6" aria-busy="true" aria-label="Loading sessions">
          <div className="h-8 w-48 bg-surface-2 animate-pulse rounded" />
          <div className="flex gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-10 w-36 bg-surface-2 animate-pulse rounded" />
            ))}
          </div>
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-surface-1 animate-pulse rounded-lg" />
          ))}
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1 overflow-auto grid-bg noise-overlay" role="region" aria-label="Session dashboard">
      <div className="p-4 sm:p-6 space-y-6 animate-fade-in">
        {/* Top Bar: Title + Command Bar + Stats */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-4">
            <h2 className="text-lg font-semibold tracking-tight shrink-0">
              Mission Control
            </h2>
            <div className="flex-1 max-w-md">
              <CommandBar onSessionSelect={onSessionSelect} />
            </div>
            <div className="flex items-center gap-2 sm:gap-3 ml-auto flex-wrap shrink-0">
              {[
                {
                  label: "Sessions",
                  value: data.stats.totalActiveSessions,
                  color: "text-accent-emerald",
                },
                {
                  label: "Workspaces",
                  value: data.stats.totalCmuxWorkspaces,
                  color: "text-accent-indigo",
                },
            ].map((stat) => (
              <div
                key={stat.label}
                className="flex items-center gap-2 px-3 py-1.5 rounded bg-surface-2/60 border border-border"
              >
                <span className={`text-sm font-mono font-bold ${stat.color}`}>
                  {stat.value}
                </span>
                <span className="text-[10px] uppercase tracking-wider text-text-muted">
                  {stat.label}
                </span>
              </div>
            ))}
              <CostPill />
            </div>
          </div>
        </div>

        {/* cmux Project Groups */}
        {showCmux &&
          data.cmuxProjects.map((project) => {
            const hasVisibleSessions = project.workspaces.some(
              (ws) => filterSessions(ws.sessions).length > 0
            );
            // In 'active' filter, skip projects with no active sessions
            if (filter === "active" && !hasVisibleSessions) return null;

            return (
              <section key={project.name} className="animate-slide-in">
                {/* Project Header */}
                <div className="flex items-center gap-3 mb-3">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-accent-indigo/15 border border-accent-indigo/25">
                      <span className="text-accent-indigo text-[10px]">&#9632;</span>
                    </span>
                    <h3 className="text-sm font-semibold">{project.name}</h3>
                    <span className="tag bg-accent-indigo-dim text-accent-indigo border border-accent-indigo/20">
                      cmux
                    </span>
                  </div>
                  {project.path && (
                    <span className="text-[10px] font-mono text-text-muted">
                      {project.path}
                    </span>
                  )}
                </div>

                {/* Workspaces */}
                <div className="space-y-3 pl-2 border-l-2 border-accent-indigo/15 ml-2">
                  {project.workspaces.map((ws) => {
                    const sessions = filterSessions(ws.sessions);
                    if (filter === "active" && sessions.length === 0)
                      return null;

                    return (
                      <div key={ws.id}>
                        {/* Workspace Header */}
                        <div className="flex items-center gap-2 pl-3 mb-2">
                          <span
                            className={`w-2 h-2 rounded-sm ${
                              ws.claudeStatus === "Running"
                                ? "bg-accent-emerald status-dot-active"
                                : ws.claudeStatus === "Needs input"
                                  ? "bg-accent-amber"
                                  : sessions.some((s) => s.status === "active")
                                    ? "bg-accent-emerald"
                                    : "bg-surface-4"
                            }`}
                          />
                          <span className="text-xs font-mono font-medium text-text-primary">
                            {ws.name}
                          </span>
                          {ws.branch && (
                            <span className="tag bg-accent-indigo-dim text-accent-indigo/70 text-[10px]">
                              <svg
                                width="10"
                                height="10"
                                viewBox="0 0 16 16"
                                fill="none"
                              >
                                <circle
                                  cx="5"
                                  cy="4"
                                  r="2"
                                  stroke="currentColor"
                                  strokeWidth="1.5"
                                />
                                <circle
                                  cx="11"
                                  cy="12"
                                  r="2"
                                  stroke="currentColor"
                                  strokeWidth="1.5"
                                />
                                <path
                                  d="M5 6v2c0 2.2 1.8 4 4 4h2"
                                  stroke="currentColor"
                                  strokeWidth="1.5"
                                  strokeLinecap="round"
                                />
                              </svg>
                              {ws.branch}
                            </span>
                          )}
                          {ws.claudeStatus && (
                            <span className={`text-[10px] font-mono ${
                              ws.claudeStatus === "Running"
                                ? "text-accent-emerald"
                                : ws.claudeStatus === "Needs input"
                                  ? "text-accent-amber"
                                  : "text-text-muted"
                            }`}>
                              {ws.claudeStatus}
                            </span>
                          )}
                          <span className="text-[10px] text-text-muted font-mono ml-auto">
                            {sessions.length} session
                            {sessions.length !== 1 ? "s" : ""}
                          </span>
                        </div>

                        {/* Sessions */}
                        <div className="grid gap-2 pl-3">
                          {sessions.length > 0 ? (
                            sessions.map((s) => (
                              <SessionCard key={s.sessionId} session={s} isSelected={selectedSessionId === s.sessionId} onSelect={onSessionSelect} />
                            ))
                          ) : (
                            <div className="text-xs text-text-muted italic pl-1 py-1">
                              No sessions
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}

        {/* Standalone Sessions */}
        {showStandalone && data.standaloneSessions.length > 0 && (
          <section className="animate-slide-in">
            <div className="flex items-center gap-3 mb-3">
              <h3 className="text-sm font-semibold text-text-secondary">
                Standalone Sessions
              </h3>
              <span className="text-[10px] font-mono text-text-muted">
                Not linked to cmux
              </span>
            </div>

            <div className="grid gap-2">
              {filterSessions(data.standaloneSessions).map((s) => (
                <SessionCard key={s.sessionId} session={s} isSelected={selectedSessionId === s.sessionId} onSelect={onSessionSelect} />
              ))}
            </div>
          </section>
        )}

        {/* Empty State */}
        {data.cmuxProjects.length === 0 &&
          data.standaloneSessions.length === 0 && (
            <div role="status" className="flex flex-col items-center justify-center py-20 text-text-muted">
              <div className="w-16 h-16 rounded-full bg-surface-2 flex items-center justify-center mb-4">
                <span className="text-2xl opacity-30">&#9670;</span>
              </div>
              <p className="text-sm">No sessions detected</p>
              <p className="text-xs mt-1">
                Start a Claude Code session to see it here
              </p>
            </div>
          )}
      </div>
    </main>
  );
}
