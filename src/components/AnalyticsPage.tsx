import { useState, useEffect, useCallback } from "react";

interface AnalyticsData {
  costByDay: Array<{ date: string; cost: number }>;
  toolFrequency: Array<{ name: string; count: number }>;
  hourlyActivity: number[];
  topSessionsByCost: Array<{
    sessionId: string;
    project: string;
    cost: number;
    model: string;
    tokens: number;
  }>;
  sessionsByProject: Array<{ project: string; count: number; cost: number }>;
}

// ── SVG Bar Chart ──
function BarChart({
  data,
  labelKey,
  valueKey,
  color = "#00d4aa",
  height = 160,
}: {
  data: Array<Record<string, unknown>>;
  labelKey: string;
  valueKey: string;
  color?: string;
  height?: number;
}) {
  if (data.length === 0) return null;
  const maxVal = Math.max(...data.map((d) => Number(d[valueKey]) || 0), 0.01);
  const barWidth = Math.max(12, Math.min(40, 500 / data.length - 4));

  return (
    <svg
      width="100%"
      height={height}
      viewBox={`0 0 ${data.length * (barWidth + 4) + 20} ${height}`}
      className="overflow-visible"
    >
      {data.map((d, i) => {
        const val = Number(d[valueKey]) || 0;
        const barH = (val / maxVal) * (height - 30);
        const x = i * (barWidth + 4) + 10;
        const y = height - 20 - barH;
        return (
          <g key={i}>
            <rect
              x={x}
              y={y}
              width={barWidth}
              height={barH}
              rx={2}
              fill={color}
              opacity={0.8}
            >
              <title>{`${d[labelKey]}: ${val.toFixed ? val.toFixed(2) : val}`}</title>
            </rect>
            <text
              x={x + barWidth / 2}
              y={height - 6}
              textAnchor="middle"
              className="fill-text-muted text-[9px] font-mono"
            >
              {String(d[labelKey])}
            </text>
            {val > 0 && (
              <text
                x={x + barWidth / 2}
                y={y - 4}
                textAnchor="middle"
                className="fill-text-secondary text-[9px] font-mono"
              >
                {typeof val === "number" && val < 100
                  ? `$${val.toFixed(1)}`
                  : String(Math.round(val))}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

// ── Horizontal Bar Chart ──
function HBarChart({
  data,
  color = "#22d3ee",
}: {
  data: Array<{ name: string; count: number }>;
  color?: string;
}) {
  if (data.length === 0) return <p className="text-text-muted text-xs">No data</p>;
  const maxVal = Math.max(...data.map((d) => d.count), 1);

  return (
    <div className="space-y-1.5">
      {data.map((d) => (
        <div key={d.name} className="flex items-center gap-2">
          <span className="text-[11px] font-mono text-text-secondary w-16 shrink-0 text-right">
            {d.name}
          </span>
          <div className="flex-1 h-4 bg-surface-3 rounded overflow-hidden">
            <div
              className="h-full rounded"
              style={{
                width: `${(d.count / maxVal) * 100}%`,
                backgroundColor: color,
                opacity: 0.7,
              }}
            />
          </div>
          <span className="text-[10px] font-mono text-text-muted w-8 shrink-0">
            {d.count}
          </span>
        </div>
      ))}
    </div>
  );
}

// ── Activity Heatmap ──
function ActivityHeatmap({ hours }: { hours: number[] }) {
  const maxVal = Math.max(...hours, 1);

  return (
    <div className="flex gap-0.5 items-end h-16">
      {hours.map((val, h) => {
        const intensity = val / maxVal;
        return (
          <div
            key={h}
            className="flex-1 rounded-sm relative group"
            style={{
              height: `${Math.max(4, intensity * 100)}%`,
              backgroundColor: `rgba(0, 212, 170, ${0.15 + intensity * 0.7})`,
            }}
            title={`${h}:00 — ${val} events`}
          >
            {h % 6 === 0 && (
              <span className="absolute -bottom-4 left-1/2 -translate-x-1/2 text-[8px] font-mono text-text-muted">
                {h}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ── Main Page ──
export function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/analytics")
      .then((r) => r.json())
      .then((d) => {
        setData(d);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <main className="flex-1 overflow-auto grid-bg noise-overlay p-6">
        <div className="space-y-4" aria-busy="true">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-48 bg-surface-2 animate-pulse rounded-lg" />
          ))}
        </div>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="flex-1 overflow-auto grid-bg noise-overlay p-6">
        <p className="text-text-muted">Failed to load analytics</p>
      </main>
    );
  }

  return (
    <main className="flex-1 overflow-auto grid-bg noise-overlay" role="region" aria-label="Analytics">
      <div className="p-4 sm:p-6 space-y-6 animate-fade-in max-w-5xl">
        <h2 className="text-lg font-semibold tracking-tight">Analytics</h2>

        {/* Insights — AI-powered recommendations */}
        <InsightsSection />

        {/* Row 1: Cost + Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Cost by Day */}
          <section className="bg-surface-1 border border-border rounded-lg p-4">
            <h3 className="text-xs font-mono text-text-muted uppercase tracking-wider mb-3">
              Cost — Last 7 Days
            </h3>
            <BarChart
              data={data.costByDay}
              labelKey="date"
              valueKey="cost"
              color="#f0a030"
            />
          </section>

          {/* Activity Heatmap */}
          <section className="bg-surface-1 border border-border rounded-lg p-4">
            <h3 className="text-xs font-mono text-text-muted uppercase tracking-wider mb-3">
              Activity by Hour
            </h3>
            <div className="pt-2 pb-6">
              <ActivityHeatmap hours={data.hourlyActivity} />
            </div>
          </section>
        </div>

        {/* Row 2: Tools + Projects */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Tool Usage */}
          <section className="bg-surface-1 border border-border rounded-lg p-4">
            <h3 className="text-xs font-mono text-text-muted uppercase tracking-wider mb-3">
              Tool Usage (Active Sessions)
            </h3>
            <HBarChart data={data.toolFrequency} color="#22d3ee" />
          </section>

          {/* Projects */}
          <section className="bg-surface-1 border border-border rounded-lg p-4">
            <h3 className="text-xs font-mono text-text-muted uppercase tracking-wider mb-3">
              Cost by Project
            </h3>
            <HBarChart
              data={data.sessionsByProject.map((p) => ({
                name: p.project.slice(0, 12),
                count: Math.round(p.cost * 100) / 100,
              }))}
              color="#f0a030"
            />
          </section>
        </div>

        {/* Row 3: Top Sessions Table */}
        <section className="bg-surface-1 border border-border rounded-lg p-4">
          <h3 className="text-xs font-mono text-text-muted uppercase tracking-wider mb-3">
            Top Sessions by Cost
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="text-text-muted text-left border-b border-border">
                  <th className="pb-2 pr-4">Session</th>
                  <th className="pb-2 pr-4">Project</th>
                  <th className="pb-2 pr-4">Model</th>
                  <th className="pb-2 pr-4 text-right">Tokens</th>
                  <th className="pb-2 text-right">Cost</th>
                </tr>
              </thead>
              <tbody>
                {data.topSessionsByCost.map((s) => (
                  <tr
                    key={s.sessionId}
                    className="border-b border-border/30 hover:bg-surface-2/50"
                  >
                    <td className="py-2 pr-4 text-text-secondary">
                      #{s.sessionId.slice(0, 6)}
                    </td>
                    <td className="py-2 pr-4 text-text-primary">
                      {s.project}
                    </td>
                    <td className="py-2 pr-4 text-accent-cyan">
                      {s.model.replace("claude-", "").replace(/-\d+$/, "")}
                    </td>
                    <td className="py-2 pr-4 text-right text-text-secondary">
                      {s.tokens > 1_000_000
                        ? `${(s.tokens / 1_000_000).toFixed(1)}M`
                        : `${(s.tokens / 1_000).toFixed(0)}K`}
                    </td>
                    <td className="py-2 text-right text-accent-amber font-medium">
                      ${s.cost.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}

// ── Insights Section (AI-generated recommendations) ──

const INSIGHT_QUERIES = [
  "현재 가장 시급하게 확인해야 할 세션과 그 이유를 간단히 알려줘 (3줄 이내)",
  "비용 최적화 관점에서 어떤 세션을 정리하거나 종료해야 하는지 추천해줘 (3줄 이내)",
  "현재 진행 중인 프로젝트들의 상태를 한 줄씩 요약해줘",
];

const INSIGHT_TITLES = [
  "Urgent Attention",
  "Cost Optimization",
  "Project Status",
];

const INSIGHT_ICONS = ["\u26A0", "\u{1F4B0}", "\u{1F4CB}"];
const INSIGHT_COLORS = [
  "border-l-accent-amber",
  "border-l-accent-emerald",
  "border-l-accent-indigo",
];

function InsightsSection() {
  const [insights, setInsights] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const loadInsights = useCallback(async () => {
    setLoading(true);
    const results: string[] = [];

    for (const q of INSIGHT_QUERIES) {
      try {
        const res = await fetch("/api/query", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question: q }),
        });
        const data = await res.json();
        results.push(data.answer ?? "No response");
      } catch {
        results.push("Failed to load");
      }
    }

    setInsights(results);
    setLoading(false);
    setLoaded(true);
  }, []);

  return (
    <section className="bg-surface-1 border border-border rounded-lg p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs font-mono text-text-muted uppercase tracking-wider">
          AI Insights
        </h3>
        <button
          type="button"
          onClick={loadInsights}
          disabled={loading}
          className="text-[10px] font-mono text-accent-emerald hover:text-accent-emerald/80 disabled:opacity-50 transition-colors"
        >
          {loading ? "Analyzing..." : loaded ? "Refresh" : "Load Insights"}
        </button>
      </div>

      {!loaded && !loading && (
        <p className="text-xs text-text-muted italic">
          Click "Load Insights" to get AI-powered recommendations
        </p>
      )}

      {loading && (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-16 bg-surface-2 animate-pulse rounded" />
          ))}
        </div>
      )}

      {loaded && !loading && (
        <div className="space-y-3">
          {insights.map((text, i) => (
            <div
              key={i}
              className={`border-l-2 ${INSIGHT_COLORS[i]} rounded bg-surface-2/50 p-3`}
            >
              <div className="flex items-center gap-1.5 mb-1.5">
                <span className="text-sm">{INSIGHT_ICONS[i]}</span>
                <span className="text-[11px] font-mono font-medium text-text-primary">
                  {INSIGHT_TITLES[i]}
                </span>
              </div>
              <p className="text-xs text-text-secondary whitespace-pre-wrap leading-relaxed">
                {text}
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
