import type { GitActivityEntry } from "@shared/types";

function formatTime(ts: string): string {
  if (!ts) return "";
  return new Date(ts).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDate(ts: string): string {
  if (!ts) return "";
  const d = new Date(ts);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return "Today";
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

export function GitActivity({ entries }: { entries: GitActivityEntry[] }) {
  if (entries.length === 0) {
    return (
      <div role="status" className="text-center py-12 text-text-muted">
        <div className="text-2xl mb-3 opacity-30">&#9673;</div>
        <p className="text-sm">No git activity detected</p>
        <p className="text-xs mt-1">Branch changes and commits will appear here</p>
      </div>
    );
  }

  // Group entries by date
  const grouped = new Map<string, GitActivityEntry[]>();
  for (const entry of entries) {
    const date = formatDate(entry.timestamp);
    if (!grouped.has(date)) grouped.set(date, []);
    grouped.get(date)!.push(entry);
  }

  return (
    <div className="space-y-4" role="list" aria-label="Git activity timeline">
      {Array.from(grouped.entries()).map(([date, dayEntries]) => (
        <div key={date}>
          {/* Date header */}
          <div className="flex items-center gap-2 mb-2">
            <span className="text-[10px] font-mono font-medium text-text-muted uppercase tracking-wider">
              {date}
            </span>
            <div className="flex-1 h-px bg-border" />
            <span className="text-[10px] font-mono text-text-muted">
              {dayEntries.length} event{dayEntries.length !== 1 ? "s" : ""}
            </span>
          </div>

          {/* Entries */}
          <div className="space-y-1.5">
            {dayEntries.map((entry, i) => (
              <div
                key={`${entry.timestamp}-${i}`}
                role="listitem"
                className="flex gap-3 items-start group"
              >
                {/* Icon */}
                <div className="shrink-0 mt-0.5">
                  {entry.event === "git-commit" ? (
                    <span className="inline-flex w-5 h-5 rounded-full items-center justify-center bg-accent-emerald/15 text-accent-emerald text-[10px] border border-accent-emerald/25">
                      C
                    </span>
                  ) : (
                    <span className="inline-flex w-5 h-5 rounded-full items-center justify-center bg-accent-indigo/15 text-accent-indigo text-[10px] border border-accent-indigo/25">
                      B
                    </span>
                  )}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  {entry.event === "git-commit" ? (
                    <>
                      <div className="text-xs text-text-primary leading-snug">
                        {entry.detail || "commit"}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-[10px] font-mono text-accent-indigo/70">
                          {entry.branch}
                        </span>
                        <span className="text-[10px] font-mono text-text-muted">
                          {formatTime(entry.timestamp)}
                        </span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="font-mono text-text-muted">
                          {entry.previousBranch}
                        </span>
                        <span className="text-accent-indigo">{"\u2192"}</span>
                        <span className="font-mono font-medium text-accent-indigo">
                          {entry.branch}
                        </span>
                      </div>
                      <div className="text-[10px] font-mono text-text-muted mt-0.5">
                        {formatTime(entry.timestamp)}
                      </div>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
