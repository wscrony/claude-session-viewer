import { useState, useEffect, useRef, useCallback } from "react";

interface SearchResult {
  sessionId: string;
  cwd: string;
  timestamp: string;
  type: string;
  content: string;
}

interface CommandBarProps {
  onSessionSelect?: (sessionId: string, cwd: string) => void;
}

/** Render AI answer with clickable #session_id links */
function AiAnswer({
  text,
  onSessionClick,
}: {
  text: string;
  onSessionClick?: (id: string) => void;
}) {
  // Split on session ID pattern (#xxxxxx)
  const parts = text.split(/(#[0-9a-f]{6})/gi);
  return (
    <div className="text-xs text-text-primary whitespace-pre-wrap leading-relaxed">
      {parts.map((part, i) => {
        if (/^#[0-9a-f]{6}$/i.test(part)) {
          return (
            <button
              key={i}
              type="button"
              onClick={() => onSessionClick?.(part.slice(1))}
              className="text-accent-emerald hover:text-accent-emerald/80 underline underline-offset-2 font-medium"
            >
              {part}
            </button>
          );
        }
        // Bold **text**
        const boldParts = part.split(/\*\*([^*]+)\*\*/g);
        return boldParts.map((bp, j) =>
          j % 2 === 1 ? (
            <strong key={`${i}-${j}`} className="font-semibold text-text-primary">
              {bp}
            </strong>
          ) : (
            <span key={`${i}-${j}`}>{bp}</span>
          )
        );
      })}
    </div>
  );
}

export function CommandBar({ onSessionSelect }: CommandBarProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<"search" | "ask">("search");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [aiAnswer, setAiAnswer] = useState("");
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Cmd+K to open
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setOpen(true);
        setTimeout(() => inputRef.current?.focus(), 50);
      }
      if (e.key === "Escape" && open) {
        setOpen(false);
        setQuery("");
        setResults([]);
        setAiAnswer("");
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [open]);

  // Find session cwd by partial session ID from dashboard data
  const findSessionCwd = useCallback(
    async (partialId: string): Promise<string> => {
      try {
        const res = await fetch("/api/dashboard");
        const data = await res.json();
        const allSessions = [
          ...data.standaloneSessions,
          ...data.cmuxProjects.flatMap((p: { workspaces: Array<{ sessions: Array<{ sessionId: string; cwd: string }> }> }) =>
            p.workspaces.flatMap((ws: { sessions: Array<{ sessionId: string; cwd: string }> }) => ws.sessions)
          ),
        ];
        const match = allSessions.find((s: { sessionId: string }) =>
          s.sessionId.startsWith(partialId)
        );
        return match?.cwd ?? "";
      } catch {
        return "";
      }
    },
    []
  );

  const handleSessionIdClick = useCallback(
    async (partialId: string) => {
      const cwd = await findSessionCwd(partialId);
      if (cwd) {
        // Find full session ID
        const res = await fetch("/api/dashboard");
        const data = await res.json();
        const allSessions = [
          ...data.standaloneSessions,
          ...data.cmuxProjects.flatMap((p: { workspaces: Array<{ sessions: Array<{ sessionId: string; cwd: string }> }> }) =>
            p.workspaces.flatMap((ws: { sessions: Array<{ sessionId: string; cwd: string }> }) => ws.sessions)
          ),
        ];
        const match = allSessions.find((s: { sessionId: string }) =>
          s.sessionId.startsWith(partialId)
        );
        if (match) {
          onSessionSelect?.(match.sessionId, match.cwd);
          setOpen(false);
        }
      }
    },
    [findSessionCwd, onSessionSelect]
  );

  const handleSubmit = useCallback(async () => {
    if (!query.trim()) return;

    const cleanQuery = query.replace(/^(ask:|[?])\s*/, "");
    const hasQuestionMark = query.includes("?") || query.includes("\uFF1F");
    const hasQuestionWords =
      /^(what|how|why|which|when|show|list|find|가장|제일|어떤|얼마|언제|왜|뭐|무엇|몇|보여|찾아|알려|비교|분석|요약|추천|시급|중요|비싼)/i.test(
        cleanQuery
      );
    const isExplicitAsk = query.startsWith("ask:") || query.startsWith("?");
    const isAsk = isExplicitAsk || hasQuestionMark || hasQuestionWords;

    setLoading(true);
    setAiAnswer("");
    setResults([]);

    try {
      if (isAsk) {
        setMode("ask");
        const res = await fetch("/api/query", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question: cleanQuery }),
        });
        const data = await res.json();
        setAiAnswer(data.answer ?? data.error ?? "No response");
      } else {
        setMode("search");
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(cleanQuery)}`
        );
        const data = await res.json();
        const searchResults = Array.isArray(data) ? data : [];

        if (searchResults.length === 0) {
          setMode("ask");
          const aiRes = await fetch("/api/query", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ question: cleanQuery }),
          });
          const aiData = await aiRes.json();
          setAiAnswer(
            aiData.answer ?? aiData.error ?? "No results found."
          );
        } else {
          setResults(searchResults);
        }
      }
    } catch {
      setAiAnswer("Request failed");
    } finally {
      setLoading(false);
    }
  }, [query]);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          setTimeout(() => inputRef.current?.focus(), 50);
        }}
        className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface-2/60 border border-border hover:border-border-hover text-text-muted text-xs font-mono transition-colors cursor-text"
      >
        <span className="opacity-50">&#8984;K</span>
        <span>Search or ask...</span>
      </button>
    );
  }

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm"
        onClick={() => {
          setOpen(false);
          setQuery("");
          setResults([]);
          setAiAnswer("");
        }}
      />

      {/* Modal */}
      <div className="fixed top-[12%] left-1/2 -translate-x-1/2 z-50 w-full max-w-[640px] animate-fade-in">
        <div className="bg-surface-1 border border-border rounded-xl shadow-2xl shadow-black/40 overflow-hidden">
          {/* Input */}
          <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
            <span className="text-text-muted text-sm">{"\u2315"}</span>
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSubmit();
              }}
              placeholder="Search or ask anything..."
              className="flex-1 bg-transparent text-sm text-text-primary font-mono outline-none placeholder:text-text-muted"
              aria-label="Search or ask about sessions"
            />
            {loading && (
              <div className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-accent-emerald animate-pulse" />
                <span className="text-[10px] font-mono text-accent-emerald animate-pulse">
                  {mode === "ask" ? "Asking Claude..." : "Searching..."}
                </span>
              </div>
            )}
          </div>

          {/* Loading state */}
          {loading && (
            <div className="px-4 py-6 flex flex-col items-center gap-2">
              <div className="flex gap-1">
                <span className="w-2 h-2 rounded-full bg-accent-emerald/60 animate-bounce" style={{ animationDelay: "0ms" }} />
                <span className="w-2 h-2 rounded-full bg-accent-emerald/60 animate-bounce" style={{ animationDelay: "150ms" }} />
                <span className="w-2 h-2 rounded-full bg-accent-emerald/60 animate-bounce" style={{ animationDelay: "300ms" }} />
              </div>
              <span className="text-[11px] font-mono text-text-muted">
                {mode === "ask" ? "Claude에게 질의 중..." : "검색 중..."}
              </span>
            </div>
          )}

          {/* Hints */}
          {!results.length && !aiAnswer && !loading && (
            <div className="px-4 py-3 text-[11px] text-text-muted font-mono space-y-1">
              <p>질문하면 AI가 답하고, 키워드면 대화를 검색합니다</p>
              <p className="opacity-60">
                "제일 비싼 세션은?", "오늘 뭐 했어?", "vector index"
              </p>
            </div>
          )}

          {/* AI Answer */}
          {aiAnswer && !loading && (
            <div className="px-4 py-3 max-h-[400px] overflow-auto">
              <div className="text-[10px] font-mono text-accent-emerald mb-2">
                Claude
              </div>
              <AiAnswer
                text={aiAnswer}
                onSessionClick={handleSessionIdClick}
              />
            </div>
          )}

          {/* Search Results */}
          {results.length > 0 && !loading && (
            <div className="max-h-[350px] overflow-auto">
              <div className="px-4 py-1.5 text-[10px] font-mono text-text-muted border-b border-border/50">
                {results.length} results
              </div>
              {results.map((r, i) => (
                <button
                  key={`${r.sessionId}-${i}`}
                  type="button"
                  className="w-full text-left px-4 py-2.5 hover:bg-surface-2 transition-colors border-b border-border/50 last:border-0"
                  onClick={() => {
                    onSessionSelect?.(r.sessionId, r.cwd);
                    setOpen(false);
                    setQuery("");
                    setResults([]);
                  }}
                >
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-[10px] font-mono text-accent-emerald">
                      #{r.sessionId.slice(0, 6)}
                    </span>
                    <span className="text-[10px] font-mono text-accent-indigo">
                      {r.type}
                    </span>
                    {r.timestamp && (
                      <span className="text-[10px] font-mono text-text-muted ml-auto">
                        {new Date(r.timestamp).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-text-secondary line-clamp-2">
                    {r.content}
                  </p>
                </button>
              ))}
            </div>
          )}

          {/* Footer */}
          <div className="px-4 py-2 border-t border-border flex items-center gap-3 text-[10px] font-mono text-text-muted">
            <span>Enter to search</span>
            <span>Esc to close</span>
            {(results.length > 0 || aiAnswer) && (
              <span className="ml-auto">Click session ID to navigate</span>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
