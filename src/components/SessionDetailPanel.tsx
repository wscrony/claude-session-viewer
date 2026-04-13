import { useState, useEffect, useRef } from "react";
import { useSessionDetail } from "../hooks/useSessionDetail";
import { UnifiedTimeline } from "./detail/UnifiedTimeline";
import { ToolTimeline } from "./detail/ToolTimeline";
import { ConversationFlow } from "./detail/ConversationFlow";
import { GitActivity } from "./detail/GitActivity";

type Tab = "timeline" | "tools" | "conversation" | "git";

interface SessionDetailPanelProps {
  sessionId: string;
  cwd: string;
  onClose: () => void;
}

export function SessionDetailPanel({
  sessionId,
  cwd,
  onClose,
}: SessionDetailPanelProps) {
  const { detail, loading, error } = useSessionDetail(sessionId, cwd);
  const [tab, setTab] = useState<Tab>("timeline");
  const panelRef = useRef<HTMLDivElement>(null);

  // Escape key closes panel
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose]);

  // Focus panel on open, reset tab
  useEffect(() => {
    panelRef.current?.focus();
    setTab("timeline");
  }, [sessionId]);

  // Derive project name from cwd
  const projectName = cwd.match(/\/Projects\/([^/]+)/)?.[1] ?? cwd.split("/").pop() ?? "";

  const tabs: { key: Tab; label: string; count?: number }[] = [
    { key: "timeline", label: "Timeline" },
    { key: "tools", label: "Tools", count: detail?.toolTimeline.length },
    { key: "conversation", label: "Chat", count: detail?.conversationFlow.filter(c => c.type === "user-text" || c.type === "assistant-text").length },
    { key: "git", label: "Git", count: detail?.gitActivity.length },
  ];

  return (
    <aside
      ref={panelRef}
      tabIndex={-1}
      role="complementary"
      aria-label="Session detail"
      className="w-full lg:w-[480px] xl:w-[540px] shrink-0 h-screen border-l border-border bg-surface-1/95 backdrop-blur-sm flex flex-col animate-slide-in-right outline-none"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold">
              {projectName}
            </h2>
            <span className="text-[10px] font-mono text-text-muted">
              #{sessionId.slice(0, 8)}
            </span>
          </div>
          <p className="text-[10px] font-mono text-text-muted truncate mt-0.5" title={cwd}>
            {cwd.replace(/^\/Users\/[^/]+/, "~")}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close detail panel"
          className="shrink-0 w-7 h-7 rounded flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-surface-3 transition-colors"
        >
          {"\u2715"}
        </button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-border shrink-0" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`flex-1 px-2 py-2 text-[11px] font-mono transition-colors relative ${
              tab === t.key
                ? "text-text-primary"
                : "text-text-muted hover:text-text-secondary"
            }`}
          >
            {t.label}
            {t.count !== undefined && t.count > 0 && (
              <span className="ml-0.5 text-[9px] text-text-muted">
                {t.count}
              </span>
            )}
            {tab === t.key && (
              <span className="absolute bottom-0 left-2 right-2 h-px bg-accent-emerald" />
            )}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-4" role="tabpanel">
        {loading && (
          <div className="space-y-3" aria-busy="true" aria-label="Loading session detail">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-12 bg-surface-2 animate-pulse rounded" />
            ))}
          </div>
        )}

        {error && (
          <div role="alert" className="text-center py-8 text-accent-red text-sm">
            {error}
          </div>
        )}

        {!loading && !error && detail && (
          <>
            {tab === "timeline" && <UnifiedTimeline detail={detail} />}
            {tab === "tools" && <ToolTimeline entries={detail.toolTimeline} />}
            {tab === "conversation" && <ConversationFlow entries={detail.conversationFlow} />}
            {tab === "git" && <GitActivity entries={detail.gitActivity} />}
          </>
        )}
      </div>
    </aside>
  );
}
