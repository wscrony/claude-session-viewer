import type { SessionStatus } from "@shared/types";

const config: Record<SessionStatus, { color: string; glow: string; label: string }> = {
  active: {
    color: "bg-accent-emerald",
    glow: "shadow-[0_0_8px_#00d4aa66]",
    label: "Active",
  },
  waiting: {
    color: "bg-accent-amber",
    glow: "shadow-[0_0_8px_#f0a03066]",
    label: "Waiting",
  },
  ended: {
    color: "bg-text-muted",
    glow: "",
    label: "Ended",
  },
};

export function StatusDot({
  status,
  showLabel = false,
}: {
  status: SessionStatus;
  showLabel?: boolean;
}) {
  const c = config[status];
  return (
    <span className="inline-flex items-center gap-1.5" role="status">
      <span
        aria-label={c.label}
        className={`inline-block w-2 h-2 rounded-full ${c.color} ${c.glow} ${
          status === "active" ? "status-dot-active" : ""
        }`}
      />
      {showLabel && (
        <span className="text-xs font-mono text-text-secondary">{c.label}</span>
      )}
    </span>
  );
}
