import fs from "fs";
import path from "path";
import type { CmuxProject, CmuxWorkspace } from "../../shared/types.js";

/**
 * cmux stores session state in:
 *   ~/Library/Application Support/cmux/session-com.cmuxterm.app.json
 *
 * Structure: { windows: [{ tabManager: { workspaces: [...] } }] }
 * Each workspace has: currentDirectory, customTitle, gitBranch, panels, statusEntries
 */

const CMUX_SESSION_PATHS = [
  path.join(
    process.env.HOME ?? "~",
    "Library/Application Support/cmux/session-com.cmuxterm.app.json"
  ),
  // Fallback locations
  path.join(process.env.HOME ?? "~", ".cmux/sessions.json"),
];

interface CmuxRawWorkspace {
  currentDirectory?: string;
  customTitle?: string;
  gitBranch?: { branch?: string; isDirty?: boolean };
  isPinned?: boolean;
  statusEntries?: Array<{
    key?: string;
    value?: string;
    color?: string;
    icon?: string;
    timestamp?: number;
  }>;
  panels?: Array<Record<string, unknown>>;
}

/** Discover cmux workspaces from the session file */
export function collectCmuxWorkspaces(): CmuxProject[] {
  let sessionPath: string | null = null;
  for (const p of CMUX_SESSION_PATHS) {
    if (fs.existsSync(p)) {
      sessionPath = p;
      break;
    }
  }
  if (!sessionPath) return [];

  try {
    const raw = JSON.parse(fs.readFileSync(sessionPath, "utf-8"));
    const windows = raw?.windows;
    if (!Array.isArray(windows)) return [];

    // Group workspaces by project (derive project name from cwd)
    const projectMap = new Map<string, CmuxProject>();

    for (const window of windows) {
      const workspaces: CmuxRawWorkspace[] =
        window?.tabManager?.workspaces ?? [];

      for (let i = 0; i < workspaces.length; i++) {
        const ws = workspaces[i];
        const cwd = ws.currentDirectory ?? "";
        const title = ws.customTitle || path.basename(cwd) || `workspace-${i}`;
        const branch =
          typeof ws.gitBranch === "object" ? ws.gitBranch?.branch : undefined;
        const isDirty =
          typeof ws.gitBranch === "object"
            ? ws.gitBranch?.isDirty ?? false
            : false;

        // Extract Claude Code status from statusEntries
        const claudeStatus = ws.statusEntries?.find(
          (s) => s.key === "claude_code"
        );

        // Derive project name from cwd
        // e.g., /Users/wshan/Documents/claude/Projects/EduDBMS/website/client → EduDBMS
        const projectName = deriveProjectName(cwd);

        if (!projectMap.has(projectName)) {
          projectMap.set(projectName, {
            name: projectName,
            path: "",
            workspaces: [],
          });
        }

        const project = projectMap.get(projectName)!;
        if (!project.path) {
          project.path = deriveProjectRoot(cwd);
        }

        const workspace: CmuxWorkspace = {
          id: `cmux-${i}-${title.replace(/\s+/g, "-").toLowerCase()}`,
          name: title,
          path: cwd,
          branch: branch || undefined,
          isDirty,
          claudeStatus: claudeStatus?.value,
          sessions: [],
        };

        project.workspaces.push(workspace);
      }
    }

    return Array.from(projectMap.values());
  } catch {
    return [];
  }
}

/** Derive the project name from a cwd path */
function deriveProjectName(cwd: string): string {
  // Pattern: .../Projects/<ProjectName>/...
  const match = cwd.match(/\/Projects\/([^/]+)/);
  if (match) return match[1];

  // Fallback: second-to-last directory component
  const parts = cwd.split("/").filter(Boolean);
  return parts.length >= 2 ? parts[parts.length - 2] : parts[parts.length - 1] ?? "unknown";
}

/** Get the project root from cwd */
function deriveProjectRoot(cwd: string): string {
  const match = cwd.match(/^(.*\/Projects\/[^/]+)/);
  if (match) return match[1];
  return cwd;
}

/** Check if a given cwd belongs to any cmux workspace */
export function findCmuxWorkspace(
  cwd: string,
  projects: CmuxProject[]
): { projectName: string; workspace: CmuxWorkspace } | null {
  // Exact match first
  for (const project of projects) {
    for (const ws of project.workspaces) {
      if (ws.path && cwd === ws.path) {
        return { projectName: project.name, workspace: ws };
      }
    }
  }
  // Then prefix match
  for (const project of projects) {
    for (const ws of project.workspaces) {
      if (ws.path && cwd.startsWith(ws.path + "/")) {
        return { projectName: project.name, workspace: ws };
      }
    }
  }
  // Reverse: workspace cwd is under the session's cwd
  for (const project of projects) {
    for (const ws of project.workspaces) {
      if (ws.path && ws.path.startsWith(cwd + "/")) {
        return { projectName: project.name, workspace: ws };
      }
    }
  }
  return null;
}
