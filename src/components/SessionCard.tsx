import type { ClaudeSession } from "@shared/types";
import { StatusDot } from "./StatusDot";
import { BranchTag } from "./BranchTag";
import { TokenBadge } from "./TokenBadge";

function timeAgo(ts: number): string {
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ${mins % 60}m ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function formatDuration(startedAt: number): string {
  const diff = Date.now() - startedAt;
  const mins = Math.floor(diff / 60_000);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m`;
}

function shortId(id: string): string {
  return id.slice(0, 6);
}

function projectName(p: string): string {
  const match = p.match(/\/Projects\/([^/]+)/);
  if (match) return match[1];
  const parts = p.split("/").filter(Boolean);
  return parts[parts.length - 1] ?? p;
}

function shortPath(p: string): string {
  const homeMatch = p.match(/^(\/Users\/[^/]+)/);
  const shortened = homeMatch ? "~" + p.slice(homeMatch[1].length) : p;
  // After project name, show subpath
  const projMatch = shortened.match(/(\/Projects\/[^/]+)(\/.*)?$/);
  if (projMatch && projMatch[2]) {
    return "..." + projMatch[2];
  }
  return shortened;
}

interface SessionCardProps {
  session: ClaudeSession;
  isSelected?: boolean;
  onSelect?: (sessionId: string, cwd: string) => void;
}

export function SessionCard({ session, isSelected, onSelect }: SessionCardProps) {
  const isActive = session.status === "active";

  return (
    <button
      type="button"
      aria-label={`Session ${shortId(session.sessionId)}, ${session.status}${session.gitBranch ? `, branch ${session.gitBranch}` : ""}`}
      className={`session-card rounded-lg p-3 cursor-pointer text-left w-full ${
        isSelected
          ? "bg-surface-3 border-accent-emerald/40"
          : isActive
            ? "bg-surface-2/80 animate-glow-emerald"
            : "bg-surface-1"
      }`}
      onClick={() => onSelect?.(session.sessionId, session.cwd)}
    >
      {/* Header Row */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <StatusDot status={session.status} />
          <span className="text-sm font-mono font-medium text-text-primary">
            #{shortId(session.sessionId)}
          </span>
          {session.model && (
            <span className="tag bg-surface-3 text-accent-cyan text-[10px]">
              {session.model.replace("claude-", "").replace(/-\d+$/, "")}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <TokenBadge usage={session.tokenUsage} />
          {isActive && (
            <span className="text-xs font-mono text-accent-emerald">
              {formatDuration(session.startedAt)}
            </span>
          )}
        </div>
      </div>

      {/* Info Row */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="tag bg-surface-3 text-text-primary text-[10px] font-medium">
          {projectName(session.cwd)}
        </span>
        <BranchTag branch={session.gitBranch} />
        {session.cmuxWorkspace && (
          <span className="tag bg-accent-indigo-dim text-accent-indigo/70 text-[10px]">
            {session.cmuxWorkspace.workspaceName}
          </span>
        )}
      </div>
      {/* Subpath (only if deeper than project root) */}
      {shortPath(session.cwd) !== projectName(session.cwd) && (
        <div className="mt-1 text-[10px] text-text-muted font-mono truncate" title={session.cwd}>
          {shortPath(session.cwd)}
        </div>
      )}

      {/* Activity */}
      {session.lastActivity && (
        <div className="mt-1.5 text-[10px] text-text-muted font-mono">
          Last activity: {timeAgo(session.lastActivity)}
        </div>
      )}
    </button>
  );
}
