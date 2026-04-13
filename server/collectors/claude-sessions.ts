import fs from "fs";
import path from "path";
import type { ClaudeSession, SessionStatus } from "../../shared/types.js";

const CLAUDE_DIR = path.join(process.env.HOME ?? "~", ".claude");
const SESSIONS_DIR = path.join(CLAUDE_DIR, "sessions");

/** How many bytes to read from the tail of a JSONL file for enrichment */
const TAIL_BYTES = 32_000;

interface RawSessionFile {
  pid: number;
  sessionId: string;
  cwd: string;
  startedAt: number;
  kind: string;
  entrypoint: string;
}

interface EnrichmentCache {
  gitBranch?: string;
  model?: string;
  lastActivity?: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  /** file size at time of caching, used to detect changes */
  fileSize: number;
  /** path to the JSONL file */
  filePath: string;
}

/** In-memory cache: sessionId → enrichment data */
const enrichmentCache = new Map<string, EnrichmentCache>();

/** Check if a process is still running */
function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** Read all Claude Code session files from ~/.claude/sessions/ */
export function collectClaudeSessions(): ClaudeSession[] {
  if (!fs.existsSync(SESSIONS_DIR)) return [];

  const files = fs.readdirSync(SESSIONS_DIR).filter((f) => f.endsWith(".json"));
  const sessions: ClaudeSession[] = [];

  for (const file of files) {
    try {
      const raw: RawSessionFile = JSON.parse(
        fs.readFileSync(path.join(SESSIONS_DIR, file), "utf-8")
      );

      const alive = isProcessAlive(raw.pid);
      const status: SessionStatus = alive ? "active" : "ended";

      sessions.push({
        pid: raw.pid,
        sessionId: raw.sessionId,
        cwd: raw.cwd,
        startedAt: raw.startedAt,
        kind: raw.kind,
        entrypoint: raw.entrypoint,
        status,
      });
    } catch {
      // skip malformed files
    }
  }

  return sessions;
}

/** Find the JSONL file for a session */
function findJsonlFile(session: ClaudeSession): string | null {
  const projectDirName = session.cwd.replace(/\//g, "-");
  const projectDir = path.join(CLAUDE_DIR, "projects", projectDirName);
  if (!fs.existsSync(projectDir)) return null;

  // Direct match
  const direct = path.join(projectDir, `${session.sessionId}.jsonl`);
  if (fs.existsSync(direct)) return direct;

  // Scan for matching file
  const files = fs.readdirSync(projectDir).filter((f) => f.endsWith(".jsonl"));
  for (const file of files) {
    if (file.startsWith(session.sessionId)) {
      return path.join(projectDir, file);
    }
  }
  return null;
}

/**
 * Enrich session with data from its conversation JSONL.
 *
 * Strategy: read the LAST N bytes of the file to get recent branch/model/timestamp,
 * and accumulate token usage incrementally. Uses a cache keyed by file size to avoid
 * re-reading unchanged files.
 */
export function enrichSessionFromConversation(session: ClaudeSession): void {
  const filePath = findJsonlFile(session);
  if (!filePath) return;

  let stat: fs.Stats;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return;
  }

  const cached = enrichmentCache.get(session.sessionId);

  // Cache hit: file hasn't changed
  if (cached && cached.filePath === filePath && cached.fileSize === stat.size) {
    session.gitBranch = cached.gitBranch;
    session.model = cached.model;
    session.lastActivity = cached.lastActivity;
    session.tokenUsage = {
      inputTokens: cached.inputTokens,
      outputTokens: cached.outputTokens,
      cacheReadTokens: cached.cacheReadTokens,
      cacheWriteTokens: cached.cacheWriteTokens,
    };
    return;
  }

  // Cache miss or stale: need to read the file
  // For recent data (branch, model, timestamp): read TAIL only
  // For token totals: if we have a partial cache, read only the NEW bytes

  let lastBranch: string | undefined;
  let lastModel: string | undefined;
  let lastTimestamp: number | undefined;
  let totalInput = cached?.inputTokens ?? 0;
  let totalOutput = cached?.outputTokens ?? 0;
  let totalCacheRead = cached?.cacheReadTokens ?? 0;
  let totalCacheWrite = cached?.cacheWriteTokens ?? 0;

  // Determine read range
  const readStart = cached?.filePath === filePath ? cached.fileSize : 0;
  const fileSize = stat.size;

  if (readStart > 0 && readStart < fileSize) {
    // Incremental: read only new bytes for token accumulation
    const newBytes = readBytesFromFile(filePath, readStart, fileSize - readStart);
    const newLines = newBytes.split("\n").filter((l) => l.trim());
    for (const line of newLines) {
      processLineForEnrichment(line, {
        onBranch: (b) => (lastBranch = b),
        onModel: (m) => (lastModel = m),
        onTimestamp: (t) => (lastTimestamp = t),
        onUsage: (u) => {
          totalInput += u.input;
          totalOutput += u.output;
          totalCacheRead += u.cacheRead;
          totalCacheWrite += u.cacheWrite;
        },
      });
    }
    // For branch/model, also check the last cached values
    if (!lastBranch) lastBranch = cached?.gitBranch;
    if (!lastModel) lastModel = cached?.model;
    if (!lastTimestamp) lastTimestamp = cached?.lastActivity;
  } else {
    // Full read needed — but use tail for branch/model, scan all for tokens
    // Read tail for recent metadata
    const tailStart = Math.max(0, fileSize - TAIL_BYTES);
    const tailContent = readBytesFromFile(filePath, tailStart, fileSize - tailStart);
    const tailLines = tailContent.split("\n").filter((l) => l.trim());

    // Process tail lines (for branch/model/timestamp)
    for (const line of tailLines) {
      processLineForEnrichment(line, {
        onBranch: (b) => (lastBranch = b),
        onModel: (m) => (lastModel = m),
        onTimestamp: (t) => (lastTimestamp = t),
        onUsage: () => {}, // skip — we'll handle tokens below
      });
    }

    // For token totals: scan the entire file but ONLY extract usage fields
    // Use a fast line-by-line scan looking for "usage" keyword
    totalInput = 0;
    totalOutput = 0;
    totalCacheRead = 0;
    totalCacheWrite = 0;
    const fullContent = fs.readFileSync(filePath, "utf-8");
    // Fast scan: only parse lines that contain "usage"
    let pos = 0;
    while (pos < fullContent.length) {
      const nlIdx = fullContent.indexOf("\n", pos);
      const lineEnd = nlIdx === -1 ? fullContent.length : nlIdx;
      const line = fullContent.substring(pos, lineEnd);
      pos = lineEnd + 1;

      // Fast filter: skip lines that can't have usage data
      if (!line.includes('"usage"')) continue;

      try {
        const msg = JSON.parse(line);
        if (msg.type === "assistant" && msg.message?.usage) {
          const u = msg.message.usage;
          totalInput += u.input_tokens ?? 0;
          totalOutput += u.output_tokens ?? 0;
          totalCacheRead += u.cache_read_input_tokens ?? 0;
          totalCacheWrite += u.cache_creation_input_tokens ?? 0;
        }
      } catch {
        // skip
      }
    }
  }

  // Update cache
  enrichmentCache.set(session.sessionId, {
    gitBranch: lastBranch,
    model: lastModel,
    lastActivity: lastTimestamp,
    inputTokens: totalInput,
    outputTokens: totalOutput,
    cacheReadTokens: totalCacheRead,
    cacheWriteTokens: totalCacheWrite,
    fileSize,
    filePath,
  });

  // Apply to session
  session.gitBranch = lastBranch;
  session.model = lastModel;
  session.lastActivity = lastTimestamp;
  session.tokenUsage = {
    inputTokens: totalInput,
    outputTokens: totalOutput,
    cacheReadTokens: totalCacheRead,
    cacheWriteTokens: totalCacheWrite,
  };
}

/** Read bytes from a file at a specific offset */
function readBytesFromFile(
  filePath: string,
  start: number,
  length: number
): string {
  const fd = fs.openSync(filePath, "r");
  try {
    const buf = Buffer.alloc(length);
    fs.readSync(fd, buf, 0, length, start);
    return buf.toString("utf-8");
  } finally {
    fs.closeSync(fd);
  }
}

/** Process a single JSONL line for enrichment data */
function processLineForEnrichment(
  line: string,
  callbacks: {
    onBranch: (b: string) => void;
    onModel: (m: string) => void;
    onTimestamp: (t: number) => void;
    onUsage: (u: {
      input: number;
      output: number;
      cacheRead: number;
      cacheWrite: number;
    }) => void;
  }
): void {
  try {
    const msg = JSON.parse(line);
    if (msg.gitBranch) callbacks.onBranch(msg.gitBranch);
    if (msg.timestamp) {
      callbacks.onTimestamp(new Date(msg.timestamp).getTime());
    }
    if (msg.type === "assistant" && msg.message) {
      if (msg.message.model) callbacks.onModel(msg.message.model);
      if (msg.message.usage) {
        const u = msg.message.usage;
        callbacks.onUsage({
          input: u.input_tokens ?? 0,
          output: u.output_tokens ?? 0,
          cacheRead: u.cache_read_input_tokens ?? 0,
          cacheWrite: u.cache_creation_input_tokens ?? 0,
        });
      }
    }
  } catch {
    // skip
  }
}

/** Read todo items for a session from ~/.claude/todos/ */
export function collectSessionTodos(
  sessionId: string
): ClaudeSession["taskSummary"] {
  const todosDir = path.join(CLAUDE_DIR, "todos");
  if (!fs.existsSync(todosDir)) return undefined;

  const files = fs.readdirSync(todosDir).filter((f) => f.includes(sessionId));
  if (files.length === 0) return undefined;

  for (const file of files) {
    try {
      const raw = JSON.parse(
        fs.readFileSync(path.join(todosDir, file), "utf-8")
      );
      if (Array.isArray(raw)) {
        const tasks = raw.map(
          (t: { id?: string; content?: string; status?: string }) => ({
            id: t.id ?? "",
            content: t.content ?? "",
            status: (t.status ?? "pending") as
              | "pending"
              | "in_progress"
              | "completed",
          })
        );
        return {
          total: tasks.length,
          completed: tasks.filter(
            (t: { status: string }) => t.status === "completed"
          ).length,
          inProgress: tasks.filter(
            (t: { status: string }) => t.status === "in_progress"
          ).length,
          pending: tasks.filter(
            (t: { status: string }) => t.status === "pending"
          ).length,
          tasks,
        };
      }
    } catch {
      // skip
    }
  }
  return undefined;
}
