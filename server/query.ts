import fs from "fs";
import path from "path";
import { spawn, type ChildProcess } from "child_process";
import readline from "readline";
import { buildDashboardData } from "./linker.js";
import { computeCosts } from "./analytics.js";

const CLAUDE_DIR = path.join(process.env.HOME ?? "~", ".claude");

// ── Full-text search across JSONL files ──

export interface SearchResult {
  sessionId: string;
  cwd: string;
  timestamp: string;
  type: string;
  content: string;
}

export function searchConversations(
  query: string,
  maxResults = 20
): SearchResult[] {
  const results: SearchResult[] = [];
  const queryLower = query.toLowerCase();
  const projectsDir = path.join(CLAUDE_DIR, "projects");

  if (!fs.existsSync(projectsDir)) return results;

  const projectDirs = fs.readdirSync(projectsDir).filter((d) => {
    try {
      return fs.statSync(path.join(projectsDir, d)).isDirectory();
    } catch {
      return false;
    }
  });

  for (const projDir of projectDirs) {
    const fullDir = path.join(projectsDir, projDir);
    const jsonlFiles = fs
      .readdirSync(fullDir)
      .filter((f) => f.endsWith(".jsonl"));

    for (const file of jsonlFiles) {
      const sessionId = file.replace(".jsonl", "");
      const cwd = projDir.replace(/-/g, "/");
      const filePath = path.join(fullDir, file);

      try {
        const content = fs.readFileSync(filePath, "utf-8");
        if (!content.toLowerCase().includes(queryLower)) continue;

        const lines = content.split("\n");
        for (const line of lines) {
          if (!line.toLowerCase().includes(queryLower)) continue;

          try {
            const msg = JSON.parse(line);
            let text = "";

            if (
              msg.type === "user" &&
              typeof msg.message?.content === "string"
            ) {
              text = msg.message.content;
            } else if (
              msg.type === "assistant" &&
              Array.isArray(msg.message?.content)
            ) {
              for (const item of msg.message.content) {
                if (item.type === "text") text += item.text + " ";
              }
            }

            if (text.toLowerCase().includes(queryLower)) {
              results.push({
                sessionId,
                cwd,
                timestamp: msg.timestamp ?? "",
                type: msg.type ?? "",
                content: extractSnippet(text, queryLower, 150),
              });
              if (results.length >= maxResults) return results;
            }
          } catch {
            // skip
          }
        }
      } catch {
        // skip
      }
    }
  }

  return results;
}

function extractSnippet(text: string, query: string, maxLen: number): string {
  const idx = text.toLowerCase().indexOf(query);
  if (idx === -1) return text.slice(0, maxLen);
  const start = Math.max(0, idx - 40);
  const end = Math.min(text.length, start + maxLen);
  return (
    (start > 0 ? "\u2026" : "") +
    text.slice(start, end) +
    (end < text.length ? "\u2026" : "")
  );
}

// ── Claude Bridge (persistent Python process using ClaudeWrapper) ──

class ClaudeBridge {
  private proc: ChildProcess | null = null;
  private rl: readline.Interface | null = null;
  private ready = false;
  private pendingResolve: ((answer: string) => void) | null = null;
  private bridgePath: string;

  constructor() {
    this.bridgePath = path.join(
      path.dirname(new URL(import.meta.url).pathname),
      "claude-bridge.py"
    );
  }

  /** Start the Python bridge process */
  start(): void {
    if (this.proc) return;

    this.proc = spawn("python3", [this.bridgePath], {
      stdio: ["pipe", "pipe", "pipe"],
    });

    this.rl = readline.createInterface({ input: this.proc.stdout! });

    this.rl.on("line", (line) => {
      try {
        const data = JSON.parse(line);
        if (data.status === "ready") {
          this.ready = true;
          console.log("\x1b[36m[CSV]\x1b[0m Claude bridge ready");
          return;
        }
        if (data.answer && this.pendingResolve) {
          const resolve = this.pendingResolve;
          this.pendingResolve = null;
          resolve(data.answer);
        }
      } catch {
        // ignore
      }
    });

    this.proc.stderr?.on("data", (chunk) => {
      const msg = chunk.toString().trim();
      if (msg) console.error("\x1b[33m[bridge]\x1b[0m", msg);
    });

    this.proc.on("exit", (code) => {
      console.log(`\x1b[36m[CSV]\x1b[0m Claude bridge exited (code=${code})`);
      this.proc = null;
      this.ready = false;
      if (this.pendingResolve) {
        this.pendingResolve("Bridge process exited unexpectedly.");
        this.pendingResolve = null;
      }
    });
  }

  /** Send a query to the bridge */
  query(question: string, context: string): Promise<string> {
    if (!this.proc || !this.ready) {
      return Promise.resolve("Claude bridge not ready. Restart the server.");
    }

    return new Promise((resolve) => {
      this.pendingResolve = resolve;

      // Timeout after 30s
      const timer = setTimeout(() => {
        if (this.pendingResolve === resolve) {
          this.pendingResolve = null;
          resolve("Query timed out (30s).");
        }
      }, 30_000);

      const payload = JSON.stringify({ question, context }) + "\n";
      this.proc!.stdin!.write(payload, () => {
        // Written. Wait for response via readline.
      });

      // Clear timeout when resolved
      const originalResolve = resolve;
      this.pendingResolve = (answer: string) => {
        clearTimeout(timer);
        originalResolve(answer);
      };
    });
  }
}

// Singleton bridge
const bridge = new ClaudeBridge();

/** Initialize the bridge (call once at server start) */
export function startClaudeBridge(): void {
  bridge.start();
}

/** Build session context for Claude queries */
function buildSessionContext(): string {
  const data = buildDashboardData();
  const costs = computeCosts(data);

  const lines: string[] = [];
  lines.push(
    `현재: ${data.stats.totalActiveSessions} active, ${data.stats.totalCmuxWorkspaces} workspaces`
  );
  lines.push(
    `비용: today=$${costs.totalToday.toFixed(2)}, week=$${costs.totalWeek.toFixed(2)}, all=$${costs.totalAll.toFixed(2)}`
  );
  lines.push(
    `프로젝트: ${data.cmuxProjects.map((p) => `${p.name}(${p.workspaces.length}ws)`).join(", ")}`
  );
  lines.push("");

  const allSessions = data.cmuxProjects.flatMap((p) =>
    p.workspaces.flatMap((ws) =>
      ws.sessions.map((s) => ({ ...s, project: p.name, workspace: ws.name }))
    )
  );

  for (const s of allSessions.slice(0, 30)) {
    const tokens = s.tokenUsage
      ? `${s.tokenUsage.inputTokens + s.tokenUsage.outputTokens}tok`
      : "-";
    const dur =
      s.status === "active"
        ? `${Math.floor((Date.now() - s.startedAt) / 60000)}m`
        : "ended";
    lines.push(
      `#${s.sessionId.slice(0, 6)} ${s.project}/${s.workspace} ${s.status} ${s.gitBranch ?? ""} ${s.model ?? ""} ${tokens} ${dur}`
    );
  }

  return lines.join("\n");
}

/** Ask Claude about sessions via the bridge */
export async function askClaudeAboutSessions(
  question: string
): Promise<string> {
  const context = buildSessionContext();
  return bridge.query(question, context);
}
