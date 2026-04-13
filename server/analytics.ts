import type { DashboardData, ClaudeSession } from "../shared/types.js";
import { calculateCost } from "./pricing.js";

// ── Types ──

export interface Alert {
  id: string;
  level: "info" | "warn" | "error";
  title: string;
  detail: string;
  sessionId?: string;
  cwd?: string;
  timestamp: number;
}

export interface CostSummary {
  totalToday: number;
  totalWeek: number;
  totalAll: number;
  bySession: Array<{
    sessionId: string;
    cwd: string;
    model?: string;
    cost: number;
  }>;
  byModel: Record<string, number>;
}

export interface WorkflowPattern {
  topTools: Array<{ name: string; count: number }>;
  totalSessions: number;
  activeSessions: number;
  avgTokensPerSession: number;
}

// ── Alerts ──

export function computeAlerts(data: DashboardData): Alert[] {
  const alerts: Alert[] = [];
  const now = Date.now();

  const allSessions: ClaudeSession[] = [];
  for (const p of data.cmuxProjects) {
    for (const ws of p.workspaces) {
      allSessions.push(...ws.sessions);

      // Workspace-level alerts from cmux status
      if (ws.claudeStatus === "Needs input") {
        const idleSessions = ws.sessions.filter((s) => s.status === "active");
        const oldest = idleSessions.reduce(
          (min, s) =>
            s.lastActivity && s.lastActivity < min ? s.lastActivity : min,
          now
        );
        const idleMins = Math.floor((now - oldest) / 60_000);
        if (idleMins > 30) {
          alerts.push({
            id: `idle-${ws.id}`,
            level: "warn",
            title: `${ws.name} waiting for input`,
            detail: `${idleMins}m idle`,
            sessionId: idleSessions[0]?.sessionId,
            cwd: idleSessions[0]?.cwd,
            timestamp: oldest,
          });
        }
      }
    }
  }
  allSessions.push(...data.standaloneSessions);

  // High token usage alert
  for (const s of allSessions) {
    if (!s.tokenUsage) continue;
    const cost = calculateCost(s.tokenUsage, s.model);
    if (cost > 5) {
      alerts.push({
        id: `cost-${s.sessionId}`,
        level: cost > 15 ? "error" : "warn",
        title: `High cost: $${cost.toFixed(2)}`,
        detail: `Session #${s.sessionId.slice(0, 6)}`,
        sessionId: s.sessionId,
        cwd: s.cwd,
        timestamp: s.lastActivity ?? s.startedAt,
      });
    }
  }

  // Long-running session alert
  for (const s of allSessions) {
    if (s.status !== "active") continue;
    const runMins = Math.floor((now - s.startedAt) / 60_000);
    if (runMins > 240) {
      alerts.push({
        id: `long-${s.sessionId}`,
        level: "info",
        title: `Running ${Math.floor(runMins / 60)}h ${runMins % 60}m`,
        detail: `Session #${s.sessionId.slice(0, 6)}`,
        sessionId: s.sessionId,
        cwd: s.cwd,
        timestamp: s.startedAt,
      });
    }
  }

  // Sort by level priority, then timestamp
  const levelOrder = { error: 0, warn: 1, info: 2 };
  alerts.sort(
    (a, b) => levelOrder[a.level] - levelOrder[b.level] || b.timestamp - a.timestamp
  );

  return alerts.slice(0, 8);
}

// ── Cost Summary ──

export function computeCosts(data: DashboardData): CostSummary {
  const allSessions: ClaudeSession[] = [];
  for (const p of data.cmuxProjects) {
    for (const ws of p.workspaces) {
      allSessions.push(...ws.sessions);
    }
  }
  allSessions.push(...data.standaloneSessions);

  const now = Date.now();
  const todayStart = new Date().setHours(0, 0, 0, 0);
  const weekStart = todayStart - 6 * 86_400_000;

  let totalToday = 0;
  let totalWeek = 0;
  let totalAll = 0;
  const byModel: Record<string, number> = {};
  const bySession: CostSummary["bySession"] = [];

  for (const s of allSessions) {
    const cost = calculateCost(s.tokenUsage, s.model);
    totalAll += cost;
    if (s.startedAt >= todayStart) totalToday += cost;
    if (s.startedAt >= weekStart) totalWeek += cost;

    const model = s.model ?? "unknown";
    byModel[model] = (byModel[model] ?? 0) + cost;

    if (cost > 0) {
      bySession.push({
        sessionId: s.sessionId,
        cwd: s.cwd,
        model: s.model,
        cost,
      });
    }
  }

  bySession.sort((a, b) => b.cost - a.cost);

  return { totalToday, totalWeek, totalAll, bySession, byModel };
}

// ── Workflow Patterns ──

export function computePatterns(data: DashboardData): WorkflowPattern {
  const allSessions: ClaudeSession[] = [];
  for (const p of data.cmuxProjects) {
    for (const ws of p.workspaces) {
      allSessions.push(...ws.sessions);
    }
  }
  allSessions.push(...data.standaloneSessions);

  let totalTokens = 0;
  for (const s of allSessions) {
    if (s.tokenUsage) {
      totalTokens += s.tokenUsage.inputTokens + s.tokenUsage.outputTokens;
    }
  }

  return {
    topTools: [], // filled by session detail endpoint if needed
    totalSessions: allSessions.length,
    activeSessions: allSessions.filter((s) => s.status === "active").length,
    avgTokensPerSession:
      allSessions.length > 0
        ? Math.round(totalTokens / allSessions.length)
        : 0,
  };
}
