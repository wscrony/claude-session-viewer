// ── Core Data Model ──

export type SessionStatus = "active" | "waiting" | "ended";

export interface ClaudeSession {
  pid: number;
  sessionId: string;
  cwd: string;
  startedAt: number;
  kind: string;
  entrypoint: string;
  status: SessionStatus;
  gitBranch?: string;
  model?: string;
  tokenUsage?: TokenUsage;
  lastActivity?: number;
  taskSummary?: TaskSummary;
  /** Linked cmux workspace, if any */
  cmuxWorkspace?: CmuxWorkspaceRef;
}

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}

export interface TaskSummary {
  total: number;
  completed: number;
  inProgress: number;
  pending: number;
  tasks: TaskItem[];
}

export interface TaskItem {
  id: string;
  content: string;
  status: "pending" | "in_progress" | "completed";
}

// ── cmux ──

export interface CmuxProject {
  name: string;
  path: string;
  workspaces: CmuxWorkspace[];
}

export interface CmuxWorkspace {
  id: string;
  name: string;
  path: string;
  branch?: string;
  isDirty?: boolean;
  claudeStatus?: string; // "Running" | "Needs input" | "Idle"
  sessions: ClaudeSession[];
}

export interface CmuxWorkspaceRef {
  projectName: string;
  workspaceId: string;
  workspaceName: string;
}

// ── Dashboard State ──

export interface DashboardData {
  cmuxProjects: CmuxProject[];
  standaloneSessions: ClaudeSession[];
  stats: DashboardStats;
  lastUpdated: number;
}

export interface DashboardStats {
  totalActiveSessions: number;
  totalCmuxWorkspaces: number;
  totalTokensUsed: number;
  totalToolCalls: number;
}

// ── Session Detail ──

export interface SessionDetail {
  sessionId: string;
  toolTimeline: ToolTimelineEntry[];
  conversationFlow: ConversationEntry[];
  gitActivity: GitActivityEntry[];
}

export interface ToolTimelineEntry {
  id: string;
  name: string;
  inputSummary: string;
  timestamp: string;
  durationMs: number | null;
  success: boolean;
  assistantUuid: string;
}

export interface ConversationEntry {
  uuid: string;
  type: "user-text" | "assistant-text" | "assistant-thinking" | "tool-group" | "system";
  timestamp: string;
  content: string;
  toolUses?: ToolTimelineEntry[];
  model?: string;
}

export interface GitActivityEntry {
  timestamp: string;
  branch: string;
  previousBranch?: string;
  event: "branch-change" | "git-commit";
  detail?: string;
}

// ── SSE Events ──

export type SSEEventType =
  | "initial"
  | "session-update"
  | "session-start"
  | "session-end"
  | "heartbeat";

export interface SSEEvent {
  type: SSEEventType;
  data: DashboardData;
  timestamp: number;
}
