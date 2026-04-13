import { useState } from "react";
import type {
  SessionDetail,
  ToolTimelineEntry,
  ConversationEntry,
  GitActivityEntry,
} from "@shared/types";

// ── Merge all events into a single sorted stream ──

type TimelineEvent =
  | { kind: "user"; ts: number; data: ConversationEntry }
  | { kind: "assistant"; ts: number; data: ConversationEntry }
  | { kind: "thinking"; ts: number; data: ConversationEntry }
  | { kind: "tools"; ts: number; data: ConversationEntry }
  | { kind: "system"; ts: number; data: ConversationEntry }
  | { kind: "git"; ts: number; data: GitActivityEntry };

function buildTimeline(detail: SessionDetail): TimelineEvent[] {
  const events: TimelineEvent[] = [];

  for (const entry of detail.conversationFlow) {
    const ts = new Date(entry.timestamp).getTime();
    if (!ts) continue;
    switch (entry.type) {
      case "user-text":
        events.push({ kind: "user", ts, data: entry });
        break;
      case "assistant-text":
        events.push({ kind: "assistant", ts, data: entry });
        break;
      case "assistant-thinking":
        events.push({ kind: "thinking", ts, data: entry });
        break;
      case "tool-group":
        events.push({ kind: "tools", ts, data: entry });
        break;
      case "system":
        events.push({ kind: "system", ts, data: entry });
        break;
    }
  }

  for (const entry of detail.gitActivity) {
    const ts = new Date(entry.timestamp).getTime();
    if (ts) events.push({ kind: "git", ts, data: entry });
  }

  events.sort((a, b) => a.ts - b.ts);
  return events;
}

// ── Formatting helpers ──

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function truncateContent(s: string, max: number): { text: string; truncated: boolean } {
  if (s.length <= max) return { text: s, truncated: false };
  return { text: s.slice(0, max), truncated: true };
}

// ── Kind styling ──

const KIND_STYLE: Record<
  TimelineEvent["kind"],
  { label: string; color: string; railColor: string; icon: string }
> = {
  user: {
    label: "User",
    color: "text-accent-amber",
    railColor: "bg-accent-amber",
    icon: "\u25B6",
  },
  assistant: {
    label: "Claude",
    color: "text-accent-emerald",
    railColor: "bg-accent-emerald",
    icon: "\u25C6",
  },
  thinking: {
    label: "Thinking",
    color: "text-text-muted",
    railColor: "bg-surface-4",
    icon: "\u2026",
  },
  tools: {
    label: "Tools",
    color: "text-accent-cyan",
    railColor: "bg-accent-cyan",
    icon: "\u2699",
  },
  system: {
    label: "System",
    color: "text-text-muted",
    railColor: "bg-surface-4",
    icon: "\u2022",
  },
  git: {
    label: "Git",
    color: "text-accent-indigo",
    railColor: "bg-accent-indigo",
    icon: "\u2022",
  },
};

// ── Tool icons ──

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
  return `${Math.floor(ms / 60_000)}m${Math.round((ms % 60_000) / 1000)}s`;
}

// ── Tool Group (inline, compact) ──

function ToolGroupInline({ tools }: { tools: ToolTimelineEntry[] }) {
  return (
    <div className="space-y-1 mt-1">
      {tools.map((tool, i) => (
        <div
          key={`${tool.id}-${i}`}
          className="flex items-start gap-2 text-[11px] font-mono"
        >
          <span
            className={`shrink-0 ${tool.success ? (TOOL_COLORS[tool.name] ?? "text-text-secondary") : "text-accent-red"}`}
          >
            {tool.success ? "\u2713" : "\u2717"}
          </span>
          <span className="text-text-primary font-medium shrink-0">
            {tool.name}
          </span>
          <span className="text-text-muted break-all flex-1">
            {tool.inputSummary}
          </span>
          {tool.durationMs !== null && (
            <span className="text-text-muted shrink-0 ml-1">
              {formatDuration(tool.durationMs)}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

// ── Git Event (inline) ──

function GitEventInline({ entry }: { entry: GitActivityEntry }) {
  if (entry.event === "git-commit") {
    return (
      <div className="mt-1">
        <span className="text-xs font-mono text-accent-emerald font-medium">
          commit
        </span>
        <span className="text-xs text-text-secondary ml-2">
          {entry.detail || "(no message)"}
        </span>
        <span className="text-[10px] font-mono text-accent-indigo/60 ml-2">
          {entry.branch}
        </span>
      </div>
    );
  }
  return (
    <div className="mt-1 flex items-center gap-1.5 text-xs">
      <span className="font-mono text-text-muted">{entry.previousBranch}</span>
      <span className="text-accent-indigo">{"\u2192"}</span>
      <span className="font-mono font-medium text-accent-indigo">
        {entry.branch}
      </span>
    </div>
  );
}

// ── Main Component ──

interface UnifiedTimelineProps {
  detail: SessionDetail;
  maxVisible?: number;
}

export function UnifiedTimeline({
  detail,
  maxVisible = 100,
}: UnifiedTimelineProps) {
  const [showThinking, setShowThinking] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  const allEvents = buildTimeline(detail);
  const filtered = showThinking
    ? allEvents
    : allEvents.filter((e) => e.kind !== "thinking");
  const visible = filtered.slice(0, maxVisible);
  const hasMore = filtered.length > maxVisible;

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (allEvents.length === 0) {
    return (
      <div role="status" className="text-center py-12 text-text-muted text-sm">
        No activity in this session
      </div>
    );
  }

  return (
    <div>
      {/* Controls */}
      <div className="flex items-center gap-3 mb-3 pb-2 border-b border-border">
        <label className="flex items-center gap-1.5 text-[10px] font-mono text-text-muted cursor-pointer">
          <input
            type="checkbox"
            checked={showThinking}
            onChange={(e) => setShowThinking(e.target.checked)}
            className="rounded border-border bg-surface-3"
          />
          Show thinking
        </label>
        <div className="flex items-center gap-2 ml-auto text-[9px] font-mono text-text-muted">
          <span>{detail.toolTimeline.length} tools</span>
          <span>{"\u2022"}</span>
          <span>{detail.conversationFlow.filter((c) => c.type === "user-text").length} msgs</span>
          <span>{"\u2022"}</span>
          <span>{detail.gitActivity.length} git</span>
        </div>
      </div>

      {/* Timeline */}
      <div className="relative" role="log" aria-label="Session timeline">
        {/* Vertical rail line */}
        <div className="absolute left-[9px] top-0 bottom-0 w-px bg-border" />

        <div className="space-y-1">
          {visible.map((event, i) => {
            const style = KIND_STYLE[event.kind];
            const id = `${event.kind}-${i}`;
            const isExpanded = expandedIds.has(id);

            return (
              <div key={id} className="flex gap-3 relative group">
                {/* Rail dot */}
                <div className="shrink-0 w-5 flex items-start justify-center pt-1 z-10">
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${style.railColor} border-2 border-surface-1 group-hover:scale-125 transition-transform`}
                  />
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0 pb-2">
                  {/* Header */}
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[10px] font-mono font-medium ${style.color}`}
                    >
                      {style.label}
                    </span>
                    <span className="text-[10px] font-mono text-text-muted">
                      {formatTime(event.ts)}
                    </span>
                  </div>

                  {/* Body — depends on kind */}
                  {event.kind === "tools" && (
                    <ToolGroupInline
                      tools={(event.data as ConversationEntry).toolUses ?? []}
                    />
                  )}

                  {event.kind === "git" && (
                    <GitEventInline entry={event.data as GitActivityEntry} />
                  )}

                  {(event.kind === "user" ||
                    event.kind === "assistant" ||
                    event.kind === "thinking" ||
                    event.kind === "system") && (
                    (() => {
                      const content = (event.data as ConversationEntry).content;
                      const { text, truncated } = truncateContent(
                        content,
                        isExpanded ? Infinity : 200
                      );
                      return (
                        <div className="mt-0.5">
                          <p className="text-xs text-text-secondary whitespace-pre-wrap break-words leading-relaxed">
                            {text}
                            {truncated && !isExpanded && "\u2026"}
                          </p>
                          {truncated && (
                            <button
                              type="button"
                              onClick={() => toggleExpand(id)}
                              className="text-[10px] font-mono text-accent-indigo hover:text-accent-indigo/80 mt-0.5"
                            >
                              {isExpanded ? "less" : `+${content.length - 200} chars`}
                            </button>
                          )}
                        </div>
                      );
                    })()
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {hasMore && (
          <div className="text-center py-3 text-xs text-text-muted font-mono">
            +{filtered.length - maxVisible} more events
          </div>
        )}
      </div>
    </div>
  );
}
