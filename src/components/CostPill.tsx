import { useState, useEffect } from "react";

interface CostData {
  totalToday: number;
  totalWeek: number;
  totalAll: number;
}

export function CostPill() {
  const [costs, setCosts] = useState<CostData | null>(null);
  const [showDetail, setShowDetail] = useState(false);

  useEffect(() => {
    fetch("/api/costs")
      .then((r) => r.json())
      .then(setCosts)
      .catch(() => {});

    const interval = setInterval(() => {
      fetch("/api/costs")
        .then((r) => r.json())
        .then(setCosts)
        .catch(() => {});
    }, 60_000);
    return () => clearInterval(interval);
  }, []);

  if (!costs) return null;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setShowDetail(!showDetail)}
        className="flex items-center gap-2 px-3 py-1.5 rounded bg-surface-2/60 border border-border hover:border-border-hover transition-colors"
      >
        <span className="text-sm font-mono font-bold text-accent-amber">
          ${costs.totalToday.toFixed(2)}
        </span>
        <span className="text-[10px] uppercase tracking-wider text-text-muted">
          Today
        </span>
      </button>

      {/* Dropdown */}
      {showDetail && (
        <>
          <button
            type="button"
            className="fixed inset-0 z-40"
            onClick={() => setShowDetail(false)}
            aria-label="Close cost detail"
          />
          <div className="absolute top-full right-0 mt-1 z-50 w-48 bg-surface-2 border border-border rounded-lg shadow-xl shadow-black/30 p-3 space-y-2 animate-fade-in">
            <div className="flex justify-between text-xs">
              <span className="text-text-muted">Today</span>
              <span className="font-mono text-accent-amber font-medium">
                ${costs.totalToday.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-text-muted">This week</span>
              <span className="font-mono text-text-primary">
                ${costs.totalWeek.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between text-xs border-t border-border pt-2">
              <span className="text-text-muted">All time</span>
              <span className="font-mono text-text-primary font-medium">
                ${costs.totalAll.toFixed(2)}
              </span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
