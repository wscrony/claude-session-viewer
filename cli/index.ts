#!/usr/bin/env node

/**
 * Claude Session Viewer CLI
 *
 * Usage:
 *   npx claude-session-viewer          # start dashboard on :3456
 *   npx claude-session-viewer --port 8080
 *   npx claude-session-viewer --open   # auto-open browser
 */

import { execSync, fork } from "child_process";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

// Parse args
const args = process.argv.slice(2);
let port = 3456;
let autoOpen = false;

for (let i = 0; i < args.length; i++) {
  if (args[i] === "--port" && args[i + 1]) {
    port = parseInt(args[i + 1], 10);
    i++;
  }
  if (args[i] === "--open" || args[i] === "-o") {
    autoOpen = true;
  }
  if (args[i] === "--help" || args[i] === "-h") {
    console.log(`
Claude Session Viewer — Real-time dashboard for Claude Code sessions

Usage:
  claude-session-viewer [options]

Options:
  --port <number>   Set port (default: 3456)
  --open, -o        Auto-open browser
  --help, -h        Show this help
`);
    process.exit(0);
  }
}

// Check if dist/ exists (production) or run dev mode
const distDir = path.join(ROOT, "dist");
const hasDist = fs.existsSync(path.join(distDir, "index.html"));

if (hasDist) {
  // Production: run server that serves static files
  process.env.CSV_PORT = String(port);
  process.env.CSV_STATIC_DIR = distDir;
  import("../server/index.js").then(() => {
    console.log(`\n  Claude Session Viewer: http://localhost:${port}\n`);
    if (autoOpen) {
      try {
        execSync(`open http://localhost:${port}`);
      } catch {
        // not macOS, try xdg-open
        try {
          execSync(`xdg-open http://localhost:${port}`);
        } catch {
          // ignore
        }
      }
    }
  });
} else {
  console.log("No dist/ found. Run 'npm run build' first, or use 'npm run dev' for development.");
  process.exit(1);
}
