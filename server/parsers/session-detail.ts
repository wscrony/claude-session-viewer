import fs from "fs";
import path from "path";
import readline from "readline";
import type {
  SessionDetail,
  ToolTimelineEntry,
  ConversationEntry,
  GitActivityEntry,
} from "../../shared/types.js";

const CLAUDE_DIR = path.join(process.env.HOME ?? "~", ".claude");

/** Truncate string to max length with ellipsis */
function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return s.slice(0, max - 1) + "\u2026";
}

/** Extract a human-readable summary from tool input */
function summarizeToolInput(
  name: string,
  input: Record<string, unknown>
): string {
  switch (name) {
    case "Bash":
      return truncate(String(input.command ?? ""), 120);
    case "Read":
      return String(input.file_path ?? "");
    case "Write":
    case "Edit":
      return String(input.file_path ?? "");
    case "Glob":
      return String(input.pattern ?? "");
    case "Grep":
      return truncate(
        `${input.pattern ?? ""}${input.path ? ` in ${input.path}` : ""}`,
        120
      );
    case "Agent":
      return truncate(
        String(input.description ?? input.prompt ?? ""),
        120
      );
    case "WebSearch":
      return truncate(String(input.query ?? ""), 120);
    case "WebFetch":
      return truncate(String(input.url ?? ""), 120);
    default: {
      const vals = Object.values(input);
      if (vals.length > 0 && typeof vals[0] === "string") {
        return truncate(vals[0], 80);
      }
      return "";
    }
  }
}

/** Extract commit message from a git commit command string */
function extractCommitMessage(cmd: string): string {
  // Pattern 1: HEREDOC — git commit -m "$(cat <<'EOF'\nMessage\nEOF\n)"
  const heredocMatch = cmd.match(
    /git commit.*-m\s+"\$\(cat\s+<<'?EOF'?\s*\n([\s\S]*?)\n\s*EOF/
  );
  if (heredocMatch) {
    // Get first non-empty line as the message
    const lines = heredocMatch[1]
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("Co-Authored-By"));
    return lines[0] ?? "commit";
  }

  // Pattern 2: Simple -m "message" or -m 'message'
  const simpleMatch = cmd.match(/-m\s+["']([^"'\n]+)["']/);
  if (simpleMatch) return simpleMatch[1];

  // Pattern 3: -m followed by unquoted text
  const unquotedMatch = cmd.match(/-m\s+(\S[^\n&|;]+)/);
  if (unquotedMatch) return unquotedMatch[1].trim();

  return "";
}

/** Locate the JSONL file for a session */
function findJsonlPath(sessionId: string, cwd: string): string | null {
  const projectDirName = cwd.replace(/\//g, "-");
  const projectDir = path.join(CLAUDE_DIR, "projects", projectDirName);

  // Direct match: sessionId.jsonl
  const directPath = path.join(projectDir, `${sessionId}.jsonl`);
  if (fs.existsSync(directPath)) return directPath;

  // Scan directory for files containing the sessionId
  if (!fs.existsSync(projectDir)) return null;

  const files = fs.readdirSync(projectDir).filter((f) => f.endsWith(".jsonl"));
  for (const file of files) {
    if (file.startsWith(sessionId)) {
      return path.join(projectDir, file);
    }
  }

  return null;
}

/** Parse a JSONL file into SessionDetail (streaming, single pass) */
export async function parseSessionDetail(
  sessionId: string,
  cwd: string
): Promise<SessionDetail | null> {
  const filePath = findJsonlPath(sessionId, cwd);
  if (!filePath) return null;

  const toolTimeline: ToolTimelineEntry[] = [];
  const conversationFlow: ConversationEntry[] = [];
  const gitActivity: GitActivityEntry[] = [];

  // Pending tool uses waiting for their results
  const pendingTools = new Map<
    string,
    { entry: ToolTimelineEntry; timestamp: number }
  >();

  // Pending git commits waiting for tool_result to get the actual output
  const pendingCommits = new Map<
    string,
    { timestamp: string; branch: string; message: string }
  >();

  let currentBranch: string | undefined;
  let sessionMatched = false;

  const rl = readline.createInterface({
    input: fs.createReadStream(filePath, { encoding: "utf-8" }),
    crlfDelay: Infinity,
  });

  for await (const line of rl) {
    if (!line.trim()) continue;

    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(line);
    } catch {
      continue;
    }

    // Only process messages for this session
    if (msg.sessionId && msg.sessionId !== sessionId) {
      if (sessionMatched) break; // past our session's messages
      continue;
    }
    if (msg.sessionId === sessionId) sessionMatched = true;

    const msgType = msg.type as string;
    const timestamp = msg.timestamp as string | undefined;
    const uuid = msg.uuid as string | undefined;
    const gitBranch = msg.gitBranch as string | undefined;

    // Skip noise types
    if (
      msgType === "permission-mode" ||
      msgType === "file-history-snapshot" ||
      msgType === "last-prompt" ||
      msgType === "queue-operation"
    ) {
      continue;
    }

    // Track git branch changes
    if (gitBranch && gitBranch !== currentBranch) {
      if (currentBranch && timestamp) {
        gitActivity.push({
          timestamp,
          branch: gitBranch,
          previousBranch: currentBranch,
          event: "branch-change",
        });
      }
      currentBranch = gitBranch;
    }

    // Process assistant messages
    if (msgType === "assistant") {
      const message = msg.message as Record<string, unknown> | undefined;
      if (!message) continue;

      const content = message.content as Array<Record<string, unknown>> | undefined;
      const model = message.model as string | undefined;
      if (!content || !Array.isArray(content)) continue;

      const turnToolUses: ToolTimelineEntry[] = [];
      let turnText = "";
      let hasThinking = false;
      let thinkingText = "";

      for (const item of content) {
        const itemType = item.type as string;

        if (itemType === "tool_use") {
          const toolEntry: ToolTimelineEntry = {
            id: item.id as string,
            name: item.name as string,
            inputSummary: summarizeToolInput(
              item.name as string,
              (item.input as Record<string, unknown>) ?? {}
            ),
            timestamp: timestamp ?? "",
            durationMs: null,
            success: true, // default, updated when result arrives
            assistantUuid: uuid ?? "",
          };

          toolTimeline.push(toolEntry);
          turnToolUses.push(toolEntry);

          if (timestamp) {
            pendingTools.set(toolEntry.id, {
              entry: toolEntry,
              timestamp: new Date(timestamp).getTime(),
            });
          }

          // Detect git commit in Bash commands
          if (toolEntry.name === "Bash") {
            const cmd = String(
              (item.input as Record<string, unknown>)?.command ?? ""
            );
            if (cmd.includes("git commit")) {
              const commitMsg = extractCommitMessage(cmd);
              // Store pending commit to enrich with tool_result later
              pendingCommits.set(toolEntry.id, {
                timestamp: timestamp ?? "",
                branch: currentBranch ?? "unknown",
                message: commitMsg,
              });
            }
          }
        } else if (itemType === "text") {
          turnText += (item.text as string) ?? "";
        } else if (itemType === "thinking") {
          hasThinking = true;
          thinkingText += (item.thinking as string) ?? "";
        }
      }

      // Add conversation entries
      if (turnText.trim()) {
        conversationFlow.push({
          uuid: uuid ?? "",
          type: "assistant-text",
          timestamp: timestamp ?? "",
          content: turnText.trim(),
          model,
        });
      }

      if (hasThinking && thinkingText.trim()) {
        conversationFlow.push({
          uuid: (uuid ?? "") + "-thinking",
          type: "assistant-thinking",
          timestamp: timestamp ?? "",
          content: thinkingText.trim(),
        });
      }

      if (turnToolUses.length > 0) {
        conversationFlow.push({
          uuid: (uuid ?? "") + "-tools",
          type: "tool-group",
          timestamp: timestamp ?? "",
          content: turnToolUses.map((t) => t.name).join(", "),
          toolUses: turnToolUses,
        });
      }
    }

    // Process user messages
    if (msgType === "user") {
      const message = msg.message as Record<string, unknown> | undefined;
      if (!message) continue;

      const content = message.content;

      // Plain text user message
      if (typeof content === "string") {
        conversationFlow.push({
          uuid: uuid ?? "",
          type: "user-text",
          timestamp: timestamp ?? "",
          content,
        });
      }

      // Array content (may contain tool_result)
      if (Array.isArray(content)) {
        for (const item of content as Array<Record<string, unknown>>) {
          if (item.type === "tool_result") {
            const toolUseId = item.tool_use_id as string;
            const isError = item.is_error as boolean;
            const resultContent = String(item.content ?? "");
            const pending = pendingTools.get(toolUseId);

            if (pending) {
              if (isError) pending.entry.success = false;
              if (timestamp) {
                pending.entry.durationMs =
                  new Date(timestamp).getTime() - pending.timestamp;
              }
              pendingTools.delete(toolUseId);
            }

            // Finalize pending git commit
            const pendingCommit = pendingCommits.get(toolUseId);
            if (pendingCommit && !isError) {
              // Try to extract commit message from output if we didn't get it from command
              let commitMsg = pendingCommit.message;
              if (!commitMsg) {
                // Look for commit message in output like "[main abc1234] Actual message"
                const outputMatch = resultContent.match(
                  /\[[^\]]+\]\s+(.+)/
                );
                if (outputMatch) commitMsg = outputMatch[1];
              }
              if (commitMsg) {
                gitActivity.push({
                  timestamp: pendingCommit.timestamp,
                  branch: pendingCommit.branch,
                  event: "git-commit",
                  detail: commitMsg,
                });
              }
              pendingCommits.delete(toolUseId);
            }
          } else if (item.type === "text") {
            conversationFlow.push({
              uuid: uuid ?? "",
              type: "user-text",
              timestamp: timestamp ?? "",
              content: (item.text as string) ?? "",
            });
          }
        }
      }
    }

    // System messages
    if (msgType === "system") {
      const content = msg.content as string | undefined;
      if (content && timestamp) {
        conversationFlow.push({
          uuid: uuid ?? "",
          type: "system",
          timestamp,
          content: truncate(content, 200),
        });
      }
    }
  }

  return {
    sessionId,
    toolTimeline,
    conversationFlow,
    gitActivity,
  };
}
