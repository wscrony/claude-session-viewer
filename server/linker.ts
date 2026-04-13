import type {
  ClaudeSession,
  CmuxProject,
  DashboardData,
  DashboardStats,
} from "../shared/types.js";
import {
  collectClaudeSessions,
  enrichSessionFromConversation,
  collectSessionTodos,
} from "./collectors/claude-sessions.js";
import {
  collectCmuxWorkspaces,
  findCmuxWorkspace,
} from "./collectors/cmux-workspaces.js";

/** Build the full dashboard state by linking sessions to workspaces */
export function buildDashboardData(): DashboardData {
  // 1. Collect raw data
  const sessions = collectClaudeSessions();
  const cmuxProjects = collectCmuxWorkspaces();

  // 2. Enrich sessions with conversation data (only for active/recent)
  for (const session of sessions) {
    // Only enrich active sessions or recently ended (< 1 hour ago)
    const isRecent =
      session.status === "active" ||
      Date.now() - session.startedAt < 3600_000;
    if (isRecent) {
      enrichSessionFromConversation(session);
      const todos = collectSessionTodos(session.sessionId);
      if (todos) session.taskSummary = todos;
    }
  }

  // 3. Link sessions to cmux workspaces
  const standaloneSessions: ClaudeSession[] = [];

  for (const session of sessions) {
    const match = findCmuxWorkspace(session.cwd, cmuxProjects);
    if (match) {
      session.cmuxWorkspace = {
        projectName: match.projectName,
        workspaceId: match.workspace.id,
        workspaceName: match.workspace.name,
      };
      match.workspace.sessions.push(session);
    } else {
      standaloneSessions.push(session);
    }
  }

  // 4. Sort: active first, then by startedAt desc
  const sortSessions = (a: ClaudeSession, b: ClaudeSession) => {
    if (a.status !== b.status) {
      const order: Record<string, number> = {
        active: 0,
        waiting: 1,
        ended: 2,
      };
      return (order[a.status] ?? 2) - (order[b.status] ?? 2);
    }
    return b.startedAt - a.startedAt;
  };

  for (const project of cmuxProjects) {
    for (const ws of project.workspaces) {
      ws.sessions.sort(sortSessions);
    }
  }
  standaloneSessions.sort(sortSessions);

  // 5. Compute stats
  const allSessions = sessions;
  const activeSessions = allSessions.filter((s) => s.status === "active");
  let totalTokens = 0;
  for (const s of allSessions) {
    if (s.tokenUsage) {
      totalTokens +=
        s.tokenUsage.inputTokens + s.tokenUsage.outputTokens;
    }
  }

  const stats: DashboardStats = {
    totalActiveSessions: activeSessions.length,
    totalCmuxWorkspaces: cmuxProjects.reduce(
      (sum, p) => sum + p.workspaces.length,
      0
    ),
    totalTokensUsed: totalTokens,
    totalToolCalls: 0, // TODO: count from conversations
  };

  return {
    cmuxProjects,
    standaloneSessions,
    stats,
    lastUpdated: Date.now(),
  };
}
