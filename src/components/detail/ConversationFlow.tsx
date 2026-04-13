import { useState } from "react";
import type { ConversationEntry } from "@shared/types";

function formatTime(ts: string): string {
  if (!ts) return "";
  return new Date(ts).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

const TYPE_CONFIG: Record<
  ConversationEntry["type"],
  { label: string; color: string; bg: string }
> = {
  "user-text": {
    label: "User",
    color: "text-accent-amber",
    bg: "bg-accent-amber-dim",
  },
  "assistant-text": {
    label: "Assistant",
    color: "text-accent-emerald",
    bg: "bg-accent-emerald-dim",
  },
  "assistant-thinking": {
    label: "Thinking",
    color: "text-text-muted",
    bg: "bg-surface-3",
  },
  "tool-group": {
    label: "Tools",
    color: "text-accent-cyan",
    bg: "bg-surface-3",
  },
  system: {
    label: "System",
    color: "text-text-muted",
    bg: "bg-surface-2",
  },
};

function CollapsibleContent({ content, maxLength = 300 }: { content: string; maxLength?: number }) {
  const [expanded, setExpanded] = useState(false);
  const needsCollapse = content.length > maxLength;

  return (
    <div>
      <p className="text-xs text-text-secondary whitespace-pre-wrap break-words leading-relaxed">
        {needsCollapse && !expanded ? content.slice(0, maxLength) + "\u2026" : content}
      </p>
      {needsCollapse && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setExpanded(!expanded); }}
          className="text-[10px] font-mono text-accent-indigo hover:text-accent-indigo/80 mt-1"
        >
          {expanded ? "Show less" : "Show more"}
        </button>
      )}
    </div>
  );
}

interface ConversationFlowProps {
  entries: ConversationEntry[];
  maxVisible?: number;
}

export function ConversationFlow({ entries, maxVisible = 80 }: ConversationFlowProps) {
  const [showThinking, setShowThinking] = useState(false);

  const filtered = showThinking
    ? entries
    : entries.filter((e) => e.type !== "assistant-thinking");

  const visible = filtered.slice(0, maxVisible);
  const hasMore = filtered.length > maxVisible;

  if (entries.length === 0) {
    return (
      <div role="status" className="text-center py-12 text-text-muted text-sm">
        No conversation data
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
        <span className="text-[10px] font-mono text-text-muted ml-auto">
          {filtered.length} messages
        </span>
      </div>

      {/* Messages */}
      <div className="space-y-2" role="log" aria-label="Conversation flow">
        {visible.map((entry) => {
          const config = TYPE_CONFIG[entry.type];

          return (
            <div key={entry.uuid} className={`rounded p-2.5 ${config.bg} border border-border/50`}>
              <div className="flex items-center gap-2 mb-1">
                <span className={`text-[10px] font-mono font-medium ${config.color}`}>
                  {config.label}
                </span>
                {entry.model && (
                  <span className="text-[9px] font-mono text-text-muted">
                    {entry.model.replace("claude-", "")}
                  </span>
                )}
                <span className="text-[10px] font-mono text-text-muted ml-auto">
                  {formatTime(entry.timestamp)}
                </span>
              </div>

              {entry.type === "tool-group" && entry.toolUses ? (
                <div className="space-y-1">
                  {entry.toolUses.map((tool, i) => (
                    <div
                      key={`${tool.id}-${i}`}
                      className="flex items-start gap-2 text-[11px] font-mono"
                    >
                      <span className={`shrink-0 ${tool.success ? "text-accent-emerald" : "text-accent-red"}`}>
                        {tool.success ? "\u2713" : "\u2717"}
                      </span>
                      <span className="text-text-primary font-medium">{tool.name}</span>
                      <span className="text-text-secondary break-all">{tool.inputSummary}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <CollapsibleContent content={entry.content} />
              )}
            </div>
          );
        })}
        {hasMore && (
          <div className="text-center py-2 text-xs text-text-muted font-mono">
            +{filtered.length - maxVisible} more messages
          </div>
        )}
      </div>
    </div>
  );
}
