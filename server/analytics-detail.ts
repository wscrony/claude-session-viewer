import fs from "fs";
import path from "path";
import type { DashboardData, ClaudeSession } from "../shared/types.js";
import { calculateCost } from "./pricing.js";

const CLAUDE_DIR = path.join(process.env.HOME ?? "~", ".claude");

export interface AnalyticsData {
  costByDay: Array<{ date: string; cost: number }>;
  toolFrequency: Array<{ name: string; count: number }>;
  hourlyActivity: number[]; // 24 slots
  topSessionsByCost: Array<{
    sessionId: string;
    project: string;
    cost: number;
    model: string;
    tokens: number;
  }>;
  sessionsByProject: Array<{ project: string; count: number; cost: number }>;
}

function getAllSessions(data: DashboardData): (ClaudeSession & { project: string })[] {
  const all: (ClaudeSession & { project: string })[] = [];
  for (const p of data.cmuxProjects) {
    for (const ws of p.workspaces) {
      for (const s of ws.sessions) {
        all.push({ ...s, project: p.name });
      }
    }
  }
  for (const s of data.standaloneSessions) {
    const match = s.cwd.match(/\/Projects\/([^/]+)/);
    all.push({ ...s, project: match?.[1] ?? "other" });
  }
  return all;
}

export function computeDetailedAnalytics(data: DashboardData): AnalyticsData {
  const allSessions = getAllSessions(data);

  // ── Cost by day (last 7 days) ──
  const costByDay: Array<{ date: string; cost: number }> = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().slice(0, 10);
    const dayStart = new Date(dateStr).getTime();
    const dayEnd = dayStart + 86_400_000;

    let dayCost = 0;
    for (const s of allSessions) {
      if (s.startedAt >= dayStart && s.startedAt < dayEnd) {
        dayCost += calculateCost(s.tokenUsage, s.model);
      }
    }
    costByDay.push({ date: dateStr.slice(5), cost: dayCost }); // "04-13"
  }

  // ── Tool frequency (scan recent JSONL files) ──
  const toolCounts = new Map<string, number>();
  const projectsDir = path.join(CLAUDE_DIR, "projects");

  // Only scan active sessions' JSONL files for tool counts
  for (const s of allSessions.filter((s) => s.status === "active").slice(0, 10)) {
    const dirName = s.cwd.replace(/\//g, "-");
    const jsonlPath = path.join(projectsDir, dirName, `${s.sessionId}.jsonl`);
    if (!fs.existsSync(jsonlPath)) continue;

    try {
      const content = fs.readFileSync(jsonlPath, "utf-8");
      // Fast scan for tool_use entries
      let pos = 0;
      while (pos < content.length) {
        const idx = content.indexOf('"tool_use"', pos);
        if (idx === -1) break;
        // Find the "name" field near this tool_use
        const nameIdx = content.indexOf('"name"', idx);
        if (nameIdx === -1 || nameIdx - idx > 200) {
          pos = idx + 10;
          continue;
        }
        const nameMatch = content.substring(nameIdx, nameIdx + 50).match(/"name"\s*:\s*"([^"]+)"/);
        if (nameMatch) {
          const name = nameMatch[1];
          toolCounts.set(name, (toolCounts.get(name) ?? 0) + 1);
        }
        pos = nameIdx + 10;
      }
    } catch {
      // skip
    }
  }

  const toolFrequency = Array.from(toolCounts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 12);

  // ── Hourly activity ──
  const hourlyActivity = new Array(24).fill(0);
  for (const s of allSessions) {
    if (s.lastActivity) {
      const hour = new Date(s.lastActivity).getHours();
      hourlyActivity[hour]++;
    }
    const startHour = new Date(s.startedAt).getHours();
    hourlyActivity[startHour]++;
  }

  // ── Top sessions by cost ──
  const topSessionsByCost = allSessions
    .map((s) => ({
      sessionId: s.sessionId,
      project: s.project,
      cost: calculateCost(s.tokenUsage, s.model),
      model: s.model ?? "unknown",
      tokens: s.tokenUsage
        ? s.tokenUsage.inputTokens + s.tokenUsage.outputTokens
        : 0,
    }))
    .filter((s) => s.cost > 0)
    .sort((a, b) => b.cost - a.cost)
    .slice(0, 10);

  // ── Sessions by project ──
  const projectMap = new Map<string, { count: number; cost: number }>();
  for (const s of allSessions) {
    const p = projectMap.get(s.project) ?? { count: 0, cost: 0 };
    p.count++;
    p.cost += calculateCost(s.tokenUsage, s.model);
    projectMap.set(s.project, p);
  }
  const sessionsByProject = Array.from(projectMap.entries())
    .map(([project, v]) => ({ project, ...v }))
    .sort((a, b) => b.cost - a.cost);

  return {
    costByDay,
    toolFrequency,
    hourlyActivity,
    topSessionsByCost,
    sessionsByProject,
  };
}
