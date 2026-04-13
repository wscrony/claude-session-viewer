# Claude Session Viewer — Specification

## 1. Objective

**What**: A real-time dashboard for monitoring, inspecting, and managing Claude Code sessions across standalone and cmux workspaces.

**Who**: Developers running multiple Claude Code agents in parallel — via cmux, terminal tabs, or any workflow. The tool should work out-of-the-box for any Claude Code user, with enhanced features for cmux users.

**Why**: Claude Code stores rich session data locally (`~/.claude/`) but provides no unified view across sessions. When running 3-10+ agents simultaneously, developers lose track of what each agent is doing, how much context/tokens are being consumed, and which workspace each session belongs to.

**Success criteria**:
- A developer runs `npx claude-session-viewer` and sees all active/recent sessions in under 3 seconds
- cmux workspaces are automatically detected and sessions are grouped by workspace
- Clicking a session reveals the full tool-use timeline, conversation flow, and git activity
- Session control (kill) is available with confirmation
- Token cost tracking across sessions is visible at a glance

---

## 2. Features

### 2.1 Core Dashboard (Implemented)

| Feature | Status | Description |
|---------|--------|-------------|
| Session discovery | Done | Read `~/.claude/sessions/*.json`, detect active via PID check |
| Session cards | Done | Status dot, model, branch, tokens, duration, last activity |
| cmux workspace linking | Done | Match session cwd to `~/.cmux/sessions/` workspace paths |
| Real-time updates | Done | SSE from backend + Chokidar file watchers |
| Sidebar with filters | Done | All / Active / cmux / Standalone filters, project tree |
| Responsive layout | Done | Mobile sidebar toggle, adaptive grid |

### 2.2 Session Detail Panel (Implemented)

| Feature | Status | Description |
|---------|--------|-------------|
| Tool Timeline | Done | Chronological tool calls with name, input summary, duration, success/error |
| Conversation Flow | Done | User/assistant/system messages with collapse, thinking toggle |
| Git Activity | Done | Branch changes and git commit detection |
| Slide-out panel | Done | Right panel with tabs, Escape to close |

### 2.3 Session Control (TODO)

| Feature | Priority | Description |
|---------|----------|-------------|
| Kill session | P1 | Send SIGTERM to session PID with confirmation dialog |
| Open in terminal | P2 | Launch terminal at session's cwd (macOS `open -a Terminal`) |
| Copy session ID | P2 | Click-to-copy session UUID |
| Restart session | P3 | Kill + re-launch with same cwd (requires Claude Code CLI invocation) |

**Boundaries**:
- Kill requires explicit user confirmation (modal with session ID + cwd shown)
- Never send SIGKILL as first action; SIGTERM first, SIGKILL only if offered after 5s timeout
- Never auto-restart sessions without user action

### 2.4 History & Analytics (TODO)

| Feature | Priority | Description |
|---------|----------|-------------|
| Session history | P1 | List past sessions (from JSONL files), sortable by date/project/tokens |
| Token cost tracking | P1 | Per-session and aggregate cost (using model pricing table) |
| Daily/weekly summary | P2 | Token usage over time, sessions per day chart |
| Session search | P2 | Full-text search across session conversations |
| Stats cache | P3 | Read/extend `~/.claude/stats-cache.json` for fast aggregation |

**Model pricing** (embedded, updatable):
```
claude-opus-4-6:     input $15/MTok, output $75/MTok
claude-sonnet-4-6:   input $3/MTok,  output $15/MTok
claude-haiku-4-5:    input $0.80/MTok, output $4/MTok
```

Cache read tokens are priced at 10% of input; cache write at 25% of input.

### 2.5 cmux Deep Integration (TODO)

| Feature | Priority | Description |
|---------|----------|-------------|
| Workspace detection | Done | Read `~/.cmux/sessions/` directories |
| Branch per workspace | Done | Git worktree detection, branch display |
| cmux hooks | P1 | Hook into cmux events via `CMUX_SOCKET_PATH` env var |
| Workspace health | P2 | Show workspace git status (clean/dirty/conflicts) |
| Cross-workspace view | P2 | Visualize which branches are checked out across all workspaces |

### 2.6 Obsidian Export (TODO)

**Recommendation**: Obsidian 연동은 **파일 기반 export**가 가장 실용적. 실시간 sync는 Obsidian이 file watcher 충돌을 일으킬 수 있고, 복잡도 대비 이점이 적음.

| Feature | Priority | Description |
|---------|----------|-------------|
| Export to vault | P2 | CLI command: `claude-session-viewer export --vault ~/ObsidianVault` |
| Dataview frontmatter | P2 | Each session → `.md` file with YAML frontmatter for Dataview queries |
| Kanban board | P3 | Generate kanban-plugin-compatible markdown file |
| Incremental sync | P3 | Only update changed sessions since last export |

**Exported markdown format**:
```markdown
---
session_id: abc123
status: completed
project: EduDBMS
branch: feat/hw7
model: claude-opus-4-6
started: 2026-04-13T10:00:00Z
ended: 2026-04-13T11:30:00Z
tokens_in: 234000
tokens_out: 67000
cost_usd: 8.55
tools_used: 42
cmux_workspace: EduDBMS-hw7
---

# Session abc123 — EduDBMS/feat/hw7

## Summary
- 42 tool calls over 1h 30m
- Primary activities: code implementation, testing
- Branch: feat/hw7

## Tool Timeline
| Time | Tool | Input | Duration | Status |
|------|------|-------|----------|--------|
| 10:02 | Bash | npm test | 3.2s | ok |
| ... | | | | |
```

### 2.7 Claude Code Hooks (TODO)

Custom hooks installed in `~/.claude/settings.json` for richer real-time data:

| Hook Event | Data Captured |
|------------|--------------|
| `PreToolUse` | Tool name, input, cmux workspace ID |
| `PostToolUse` | Duration, success, output summary |
| `SessionStart` | Session ID, cwd, cmux context |
| `Stop` | Session end, final token count |

**Install command**: `claude-session-viewer hooks install`
**Uninstall command**: `claude-session-viewer hooks uninstall`

Hooks are optional — the dashboard works without them (file-watching mode), but hooks enable:
- Sub-second tool-use updates (vs 800ms debounce on file watch)
- cmux workspace ID in real-time (vs cwd-matching heuristic)
- "Waiting for user" status detection

---

## 3. Architecture

```
┌──────────────────────────────────────────────────┐
│                   Browser UI                      │
│         React + TypeScript + Tailwind             │
│  Sidebar │ Dashboard │ Detail Panel               │
└──────────┬───────────────────────────────────────┘
           │ SSE + REST
┌──────────▼───────────────────────────────────────┐
│              Express Server (:3457)               │
│  /api/dashboard     GET   → DashboardData         │
│  /api/events        SSE   → real-time updates     │
│  /api/sessions/:id  GET   → SessionDetail         │
│  /api/sessions/:id  DELETE→ kill session (SIGTERM) │
│  /api/export        POST  → Obsidian export       │
└──────────┬───────────────────────────────────────┘
           │ Filesystem read + Chokidar watch
┌──────────▼───────────────────────────────────────┐
│              Data Sources                         │
│  ~/.claude/sessions/*.json    active sessions     │
│  ~/.claude/projects/**/*.jsonl conversations      │
│  ~/.claude/todos/*.json       task lists          │
│  ~/.claude/stats-cache.json   aggregated stats    │
│  ~/.cmux/sessions/            cmux workspaces     │
└──────────────────────────────────────────────────┘
```

### Key Design Decisions

1. **Read-only by default**: The dashboard only reads from `~/.claude/`. The only write action is session kill (SIGTERM to PID), which requires confirmation.

2. **No database**: All data comes from Claude Code's existing local files. No SQLite, no Redis. Keeps the tool zero-config.

3. **On-demand detail loading**: Session detail (JSONL parsing) happens per-request, not pre-computed. This keeps the SSE broadcast lightweight.

4. **Streaming JSONL parser**: Uses `readline` on a read stream for large files. No `readFileSync`.

5. **SSE over WebSocket**: Simpler, auto-reconnect, sufficient for one-way push updates.

---

## 4. Project Structure

```
claude-session-viewer/
├── package.json
├── tsconfig.json               # Frontend (React)
├── tsconfig.server.json        # Backend (Node)
├── vite.config.ts              # Vite + proxy to :3457
├── tailwind.config.ts
├── index.html
├── SPEC.md                     # This file
│
├── shared/                     # Shared between frontend & backend
│   └── types.ts                # All TypeScript interfaces
│
├── server/                     # Express backend
│   ├── index.ts                # Server entry, routes, SSE, watchers
│   ├── linker.ts               # Link sessions ↔ workspaces, build DashboardData
│   ├── collectors/
│   │   ├── claude-sessions.ts  # Read ~/.claude/sessions/, enrich from JSONL
│   │   └── cmux-workspaces.ts  # Read ~/.cmux/sessions/, git worktree detection
│   ├── parsers/
│   │   └── session-detail.ts   # Streaming JSONL → SessionDetail
│   └── actions/                # TODO
│       ├── kill-session.ts     # SIGTERM with PID check
│       └── export-obsidian.ts  # Markdown export to vault
│
├── src/                        # React frontend
│   ├── main.tsx
│   ├── App.tsx                 # Root: sidebar + dashboard + detail panel
│   ├── index.css               # Tailwind + custom animations
│   ├── hooks/
│   │   ├── useSSE.ts           # SSE connection with REST fallback
│   │   └── useSessionDetail.ts # Fetch session detail on demand
│   └── components/
│       ├── Sidebar.tsx         # Filters, project tree, stats
│       ├── Dashboard.tsx       # Session cards grid
│       ├── SessionCard.tsx     # Individual session card
│       ├── SessionDetailPanel.tsx # Slide-out panel with tabs
│       ├── StatusDot.tsx
│       ├── BranchTag.tsx
│       ├── TokenBadge.tsx
│       ├── TaskProgress.tsx
│       └── detail/
│           ├── ToolTimeline.tsx
│           ├── ConversationFlow.tsx
│           └── GitActivity.tsx
│
├── cli/                        # TODO: CLI entry point
│   └── index.ts                # `npx claude-session-viewer` entry
│
└── dist/                       # Build output (gitignored)
```

---

## 5. Code Style

- **TypeScript strict mode** everywhere
- **Tabs**: 2-space (Prettier default)
- **Imports**: `@/` for `src/`, `@shared/` for `shared/`
- **React**: Function components only, hooks for state
- **CSS**: Tailwind utility classes, custom CSS only for animations/effects
- **Backend**: Express with typed Request/Response, async handlers
- **No external DB/ORM**: Direct filesystem reads only
- **Naming**:
  - Components: `PascalCase.tsx`
  - Hooks: `useCamelCase.ts`
  - Server modules: `kebab-case.ts`
  - Types: `PascalCase` interfaces, `camelCase` fields
- **Error handling**: Backend returns structured `{ error: string }` JSON with appropriate HTTP status. Frontend shows error states, never blank screens.

---

## 6. Testing Strategy

### Unit Tests (Vitest)
- **JSONL parser**: Feed synthetic JSONL lines, verify extracted timelines/conversations/git events
- **Session linker**: Mock filesystem data, verify cmux↔session linking
- **Input summarizer**: Verify tool name → summary extraction for all tool types
- **Cost calculator**: Verify token-to-USD conversion for each model

### Integration Tests
- **API endpoints**: Supertest against Express server with fixture JSONL files
- **SSE**: Verify event stream delivers correct initial data and updates on file change

### Manual Testing Checklist
- [ ] `npm run dev` starts both servers, dashboard loads at :3456
- [ ] Active sessions show green pulse, ended sessions show gray
- [ ] Click session card → detail panel slides in with tool timeline
- [ ] Switch between Tools / Conversation / Git tabs
- [ ] Escape closes the detail panel
- [ ] Filter buttons work (All / Active / cmux / Standalone)
- [ ] New session started in another terminal appears within 2 seconds
- [ ] Mobile viewport (375px) — sidebar collapses, panel overlays
- [ ] Session kill confirmation dialog appears, kill terminates the process

---

## 7. Deployment & Distribution

**Recommendation**: Publish as an npm package with a CLI entry point.

```bash
# Install globally
npm install -g claude-session-viewer

# Or run directly
npx claude-session-viewer

# With options
npx claude-session-viewer --port 3456
npx claude-session-viewer export --vault ~/ObsidianVault
npx claude-session-viewer hooks install
```

### CLI Commands

| Command | Description |
|---------|-------------|
| `claude-session-viewer` | Start dashboard (default: localhost:3456) |
| `claude-session-viewer --port N` | Custom port |
| `claude-session-viewer export --vault PATH` | Export sessions to Obsidian vault |
| `claude-session-viewer hooks install` | Install Claude Code hooks for richer data |
| `claude-session-viewer hooks uninstall` | Remove hooks |

### Build for Distribution

```bash
npm run build          # Vite builds frontend to dist/
                       # Server is bundled with frontend assets
                       # Single `dist/server.js` serves everything
```

The production build bundles the Vite output into the Express server's static file serving, so only one process runs (no separate Vite dev server).

---

## 8. Boundaries

### Always Do
- Show all sessions visible in `~/.claude/sessions/` regardless of source
- Auto-detect cmux workspaces without user configuration
- Work without cmux installed (graceful degradation)
- Require confirmation for any destructive action (kill, delete)
- Handle large JSONL files without blocking the event loop (streaming)
- Show loading/error/empty states for every data-dependent view

### Ask First About
- Installing hooks into `~/.claude/settings.json` (user must opt in)
- Exporting data to Obsidian (user specifies vault path)
- Any action that writes to the filesystem

### Never Do
- Modify Claude Code conversation files
- Send session data to any external service
- Auto-kill sessions
- Store credentials or API keys
- Require authentication (local-only tool)
- Bundle or depend on Claude Code / cmux as a library

---

## 9. Implementation Phases

### Phase 1: Core Dashboard (DONE)
- [x] Session discovery + cards
- [x] cmux workspace linking
- [x] SSE real-time updates
- [x] Session detail panel (Tools / Conversation / Git)

### Phase 2: Session Control & History
- [ ] Kill session with confirmation
- [ ] Session history list (past sessions from JSONL files)
- [ ] Token cost calculation and display
- [ ] Session search

### Phase 3: CLI & Distribution
- [ ] CLI entry point (`npx claude-session-viewer`)
- [ ] Production build (single-server bundle)
- [ ] `--port` flag, `--open` flag (auto-open browser)

### Phase 4: cmux Deep Integration
- [ ] cmux hooks for real-time workspace events
- [ ] Workspace git status (clean/dirty/conflicts)
- [ ] Cross-workspace branch visualization

### Phase 5: Obsidian Export
- [ ] `export --vault` command
- [ ] Dataview-compatible markdown generation
- [ ] Kanban board export
- [ ] Incremental sync

### Phase 6: Hooks & Enhanced Real-time
- [ ] `hooks install/uninstall` command
- [ ] PreToolUse / PostToolUse event capture
- [ ] "Waiting for user" status detection
- [ ] Sub-second update latency
