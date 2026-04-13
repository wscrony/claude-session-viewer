# Claude Session Viewer

Real-time dashboard for monitoring Claude Code sessions across [cmux](https://cmux.dev) workspaces.

## Features

- **Session Dashboard** — View all active/recent Claude Code sessions with status, branch, model, tokens
- **cmux Integration** — Auto-detects cmux workspaces, groups sessions by project, shows workspace status (Running/Needs input/Idle)
- **Unified Timeline** — Chronological view of user messages, AI responses, tool calls, and git activity in a single stream
- **Natural Language Query** — Ask questions about your sessions ("Which session costs the most?") — powered by Claude CLI
- **Full-text Search** — Search across all conversation histories
- **Cost Tracking** — Per-session and aggregate token cost with model-specific pricing
- **Alerts** — Proactive notifications for idle sessions, high cost, long-running sessions
- **Analytics** — Cost trends, tool usage stats, activity heatmap, AI-powered insights

## Prerequisites

- [Claude Code](https://claude.ai/code) installed and authenticated
- Node.js 18+
- Python 3 (for AI query bridge, optional)
- [cmux](https://cmux.dev) (optional, for workspace integration)

## Quick Start

```bash
# Clone and install
git clone https://github.com/wscrony/claude-session-viewer.git
cd claude-session-viewer
npm install

# Development mode (hot reload)
npm run dev
# Open http://localhost:3456

# Production build
npm run build
npm start
# Or: npm run start:open  (auto-opens browser)
```

## Usage

### Dashboard

The main dashboard shows all Claude Code sessions detected from `~/.claude/sessions/`. Sessions are grouped by cmux workspace if cmux is installed.

- Click a session card to open the detail panel
- Use `Cmd+K` to search or ask questions
- Switch to Analytics tab for charts and AI insights

### Command Bar (`Cmd+K`)

Type naturally — questions go to Claude AI, keywords search conversations:

```
"Which session costs the most?"     → AI answers
"What did I work on today?"         → AI answers
"vector index"                      → searches conversations
```

### Analytics

Click "Analytics" in the sidebar for:
- Cost trend (last 7 days)
- Tool usage frequency
- Activity by hour heatmap
- Top sessions by cost
- AI Insights (click "Load Insights" for recommendations)

## Architecture

```
Browser (:3456)  ←→  Express API (:3457)  ←→  ~/.claude/ (filesystem)
   React/Tailwind      SSE + REST              sessions, projects, todos
                       Chokidar watch          cmux session file
                       Python bridge           Claude CLI (for AI queries)
```

**Data sources read (read-only):**
- `~/.claude/sessions/*.json` — active session registry
- `~/.claude/projects/**/*.jsonl` — conversation logs
- `~/.claude/todos/*.json` — task lists
- `~/Library/Application Support/cmux/session-com.cmuxterm.app.json` — cmux workspaces

No data is written or sent externally. Everything stays local.

## Configuration

| Environment Variable | Default | Description |
|---------------------|---------|-------------|
| `CSV_PORT` | `3456` | Dashboard port |
| `CSV_STATIC_DIR` | - | Path to built frontend (set automatically by CLI) |

## Development

```bash
npm run dev          # Start dev servers (Vite :3456 + Express :3457)
npm run build        # Build frontend to dist/
npm start            # Start production server
```

## License

MIT
