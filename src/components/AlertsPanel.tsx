import { useState, useEffect, useCallback } from "react";

interface Alert {
  id: string;
  level: "info" | "warn" | "error";
  title: string;
  detail: string;
  sessionId?: string;
  cwd?: string;
}

const LEVEL_STYLE = {
  error: { border: "border-l-accent-red", icon: "\u26A0", color: "text-accent-red" },
  warn: { border: "border-l-accent-amber", icon: "\u25CF", color: "text-accent-amber" },
  info: { border: "border-l-accent-cyan", icon: "\u2139", color: "text-accent-cyan" },
};

interface AlertsPanelProps {
  onSessionSelect?: (sessionId: string, cwd: string) => void;
}

export function AlertsPanel({ onSessionSelect }: AlertsPanelProps) {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [collapsed, setCollapsed] = useState(false);

  const fetchAlerts = useCallback(() => {
    fetch("/api/alerts")
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data)) setAlerts(data);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetchAlerts();
    const interval = setInterval(fetchAlerts, 30_000);
    return () => clearInterval(interval);
  }, [fetchAlerts]);

  if (alerts.length === 0) return null;

  return (
    <div className="px-3 py-2">
      <button
        type="button"
        onClick={() => setCollapsed(!collapsed)}
        className="w-full flex items-center justify-between text-[9px] uppercase tracking-widest text-text-muted px-2 mb-1"
      >
        <span>
          Alerts{" "}
          <span className="text-accent-amber">({alerts.length})</span>
        </span>
        <span className="text-[10px]">{collapsed ? "\u25B6" : "\u25BC"}</span>
      </button>

      {!collapsed && (
        <div className="space-y-1">
          {alerts.slice(0, 5).map((alert) => {
            const style = LEVEL_STYLE[alert.level];
            return (
              <button
                key={alert.id}
                type="button"
                onClick={() => {
                  if (alert.sessionId && alert.cwd) {
                    onSessionSelect?.(alert.sessionId, alert.cwd);
                  }
                }}
                className={`w-full text-left px-2 py-1.5 rounded bg-surface-2/50 border-l-2 ${style.border} hover:bg-surface-3 transition-colors`}
              >
                <div className="flex items-center gap-1.5">
                  <span className={`text-[10px] ${style.color}`}>
                    {style.icon}
                  </span>
                  <span className="text-[11px] text-text-primary font-medium truncate">
                    {alert.title}
                  </span>
                </div>
                <div className="text-[10px] text-text-muted font-mono pl-4 truncate">
                  {alert.detail}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
