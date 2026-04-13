import type { ToolTimelineEntry } from "@shared/types";

const TOOL_ICONS: Record<string, string> = {
  Bash: "\u2318",       // terminal
  Read: "\u25B7",       // play/open
  Write: "\u270E",      // pencil
  Edit: "\u270E",       // pencil
  Glob: "\u2731",       // asterisk
  Grep: "\u2315",       // search
  Agent: "\u2B21",      // hexagon
  WebSearch: "\u2315",  // search
  WebFetch: "\u21E9",   // download
  Skill: "\u2726",      // star
};

const TOOL_COLORS: Record<string, string> = {
  Bash: "text-accent-amber",
  Read: "text-accent-cyan",
  Write: "text-accent-emerald",
  Edit: "text-accent-emerald",
  Glob: "text-accent-indigo",
  Grep: "text-accent-indigo",
  Agent: "text-purple-400",
};

function formatDuration(ms: number | null): string {
  if (ms === null) return "";
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`;
}

function formatTime(ts: string): string {
  if (!ts) return "";
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

interface ToolTimelineProps {
  entries: ToolTimelineEntry[];
  maxVisible?: number;
}

export function ToolTimeline({ entries, maxVisible = 60 }: ToolTimelineProps) {
  const visible = entries.slice(0, maxVisible);
  const hasMore = entries.length > maxVisible;

  if (entries.length === 0) {
    return (
      <div role="status" className="text-center py-12 text-text-muted text-sm">
        No tool calls in this session
      </div>
    );
  }

  return (
    <div className="space-y-0" role="list" aria-label="Tool call timeline">
      {visible.map((entry, i) => {
        const icon = TOOL_ICONS[entry.name] ?? "\u25CB";
        const color = TOOL_COLORS[entry.name] ?? "text-text-secondary";

        return (
          <div
            key={`${entry.id}-${i}`}
            role="listitem"
            className="flex gap-3 group"
          >
            {/* Timeline rail */}
            <div className="flex flex-col items-center shrink-0 w-6">
              <span
                className={`w-5 h-5 rounded flex items-center justify-center text-[10px] ${color} bg-surface-3 border border-border group-hover:border-border-hover transition-colors`}
              >
                {icon}
              </span>
              {i < visible.length - 1 && (
                <div className="w-px flex-1 bg-border min-h-[16px]" />
              )}
            </div>

            {/* Content */}
            <div className="flex-1 pb-3 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-mono font-medium text-text-primary">
                  {entry.name}
                </span>
                {!entry.success && (
                  <span className="tag bg-accent-red-dim text-accent-red text-[10px]">
                    error
                  </span>
                )}
                {entry.durationMs !== null && (
                  <span className="text-[10px] font-mono text-text-muted">
                    {formatDuration(entry.durationMs)}
                  </span>
                )}
                <span className="text-[10px] font-mono text-text-muted ml-auto shrink-0">
                  {formatTime(entry.timestamp)}
                </span>
              </div>
              {entry.inputSummary && (
                <p className="text-[11px] font-mono text-text-secondary mt-0.5 break-all line-clamp-2">
                  {entry.inputSummary}
                </p>
              )}
            </div>
          </div>
        );
      })}
      {hasMore && (
        <div className="text-center py-2 text-xs text-text-muted font-mono">
          +{entries.length - maxVisible} more tool calls
        </div>
      )}
    </div>
  );
}
