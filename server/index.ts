import express from "express";
import cors from "cors";
import fs from "fs";
import { watch } from "chokidar";
import path from "path";
import type { Request, Response } from "express";
import { buildDashboardData } from "./linker.js";
import { parseSessionDetail } from "./parsers/session-detail.js";
import { computeAlerts, computeCosts, computePatterns } from "./analytics.js";
import { searchConversations, askClaudeAboutSessions, startClaudeBridge } from "./query.js";
import { computeDetailedAnalytics } from "./analytics-detail.js";

const app = express();
const STATIC_DIR = process.env.CSV_STATIC_DIR;
const PORT = STATIC_DIR
  ? parseInt(process.env.CSV_PORT ?? "3456", 10)
  : 3457; // dev mode: API on 3457, Vite on 3456

app.use(cors({ origin: STATIC_DIR ? `http://localhost:${PORT}` : `http://localhost:3456` }));

// Production: serve static files
if (STATIC_DIR) {
  app.use(express.static(STATIC_DIR));
}
app.use(express.json());

// ── SSE Clients ──
const sseClients = new Set<Response>();

function broadcast() {
  const data = buildDashboardData();
  const payload = JSON.stringify({
    type: "session-update",
    data,
    timestamp: Date.now(),
  });
  for (const client of sseClients) {
    client.write(`data: ${payload}\n\n`);
  }
}

// ── Routes ──

app.get("/api/dashboard", (_req: Request, res: Response) => {
  const data = buildDashboardData();
  res.json(data);
});

app.get("/api/sessions/:sessionId/detail", async (req: Request, res: Response) => {
  const sessionId = String(req.params.sessionId ?? "");
  const cwd = String(req.query.cwd ?? "");

  // Input validation: prevent path traversal
  if (!/^[a-zA-Z0-9_-]+$/.test(sessionId)) {
    res.status(400).json({ error: "Invalid session ID format" });
    return;
  }

  if (!cwd) {
    res.status(400).json({ error: "cwd query parameter is required" });
    return;
  }

  try {
    const detail = await parseSessionDetail(sessionId, cwd);
    if (!detail) {
      res.status(404).json({ error: "Session JSONL not found" });
      return;
    }
    res.json(detail);
  } catch (err) {
    res.status(500).json({ error: "Failed to parse session detail" });
  }
});

// ── Analytics endpoints ──

app.get("/api/alerts", (_req: Request, res: Response) => {
  const data = buildDashboardData();
  res.json(computeAlerts(data));
});

app.get("/api/costs", (_req: Request, res: Response) => {
  const data = buildDashboardData();
  res.json(computeCosts(data));
});

app.get("/api/patterns", (_req: Request, res: Response) => {
  const data = buildDashboardData();
  res.json(computePatterns(data));
});

app.get("/api/analytics", (_req: Request, res: Response) => {
  const data = buildDashboardData();
  res.json(computeDetailedAnalytics(data));
});

// ── Search & Query ──

app.get("/api/search", (req: Request, res: Response) => {
  const q = String(req.query.q ?? "");
  if (!q) {
    res.status(400).json({ error: "q parameter required" });
    return;
  }
  const results = searchConversations(q);
  res.json(results);
});

app.post("/api/query", async (req: Request, res: Response) => {
  const { question } = req.body as { question?: string };
  if (!question) {
    res.status(400).json({ error: "question field required" });
    return;
  }
  try {
    const answer = await askClaudeAboutSessions(question);
    res.json({ answer });
  } catch {
    res.status(500).json({ error: "Query failed" });
  }
});

app.get("/api/events", (req: Request, res: Response) => {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });

  // Send initial data
  const data = buildDashboardData();
  res.write(
    `data: ${JSON.stringify({ type: "initial", data, timestamp: Date.now() })}\n\n`
  );

  sseClients.add(res);

  // Heartbeat
  const heartbeat = setInterval(() => {
    res.write(
      `data: ${JSON.stringify({ type: "heartbeat", timestamp: Date.now() })}\n\n`
    );
  }, 30_000);

  req.on("close", () => {
    sseClients.delete(res);
    clearInterval(heartbeat);
  });
});

// ── SPA fallback (production) ──
if (STATIC_DIR) {
  app.get("/{*path}", (_req: Request, res: Response) => {
    res.sendFile(path.join(STATIC_DIR, "index.html"));
  });
}

// ── File Watchers ──
const CLAUDE_DIR = path.join(process.env.HOME ?? "~", ".claude");
const CMUX_DIR = path.join(process.env.HOME ?? "~", ".cmux");

const watcher = watch(
  [
    path.join(CLAUDE_DIR, "sessions"),
    path.join(CLAUDE_DIR, "todos"),
  ],
  {
    ignoreInitial: true,
    depth: 1,
    awaitWriteFinish: { stabilityThreshold: 500 },
  }
);

// Watch cmux session file
const CMUX_SESSION_FILE = path.join(
  process.env.HOME ?? "~",
  "Library/Application Support/cmux/session-com.cmuxterm.app.json"
);
try {
  if (fs.existsSync(CMUX_SESSION_FILE)) {
    watcher.add(CMUX_SESSION_FILE);
  }
} catch {
  // cmux not installed
}

let debounceTimer: ReturnType<typeof setTimeout> | null = null;

watcher.on("all", () => {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(broadcast, 800);
});

// ── Start ──
app.listen(PORT, "127.0.0.1", () => {
  console.log(`\x1b[36m[CSV]\x1b[0m Server running on http://localhost:${PORT}`);
  console.log(`\x1b[36m[CSV]\x1b[0m Watching: ${CLAUDE_DIR}/sessions, ${CMUX_DIR}/sessions`);
  startClaudeBridge();
});
