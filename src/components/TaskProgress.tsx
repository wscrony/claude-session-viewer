import type { TaskSummary } from "@shared/types";

export function TaskProgress({ tasks }: { tasks?: TaskSummary }) {
  if (!tasks || tasks.total === 0) return null;

  const pct = Math.round((tasks.completed / tasks.total) * 100);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-mono text-text-secondary">Tasks</span>
        <span className="text-xs font-mono text-text-secondary">
          {tasks.completed}/{tasks.total}
        </span>
      </div>
      <div className="progress-track h-1.5">
        <div
          className="progress-fill bg-accent-emerald"
          style={{ width: `${pct}%` }}
        />
      </div>
      {tasks.tasks.length > 0 && (
        <ul className="space-y-0.5 mt-2">
          {tasks.tasks.slice(0, 6).map((t) => (
            <li key={t.id} className="flex items-start gap-1.5 text-xs">
              <span className="mt-0.5 shrink-0">
                {t.status === "completed" ? (
                  <span className="text-accent-emerald">&#10003;</span>
                ) : t.status === "in_progress" ? (
                  <span className="text-accent-amber">&#9654;</span>
                ) : (
                  <span className="text-text-muted">&#9675;</span>
                )}
              </span>
              <span
                className={
                  t.status === "completed"
                    ? "text-text-muted line-through"
                    : "text-text-secondary"
                }
              >
                {t.content}
              </span>
            </li>
          ))}
          {tasks.tasks.length > 6 && (
            <li className="text-xs text-text-muted pl-4">
              +{tasks.tasks.length - 6} more
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
