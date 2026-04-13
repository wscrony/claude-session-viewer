import { useState, useCallback } from "react";
import { useSSE } from "./hooks/useSSE";
import { Sidebar, type FilterMode } from "./components/Sidebar";
import { Dashboard } from "./components/Dashboard";
import { AnalyticsPage } from "./components/AnalyticsPage";
import { SessionDetailPanel } from "./components/SessionDetailPanel";

type Page = "dashboard" | "analytics";

export default function App() {
  const { data, connected, error, refresh } = useSSE();
  const [filter, setFilter] = useState<FilterMode>("all");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [page, setPage] = useState<Page>("dashboard");
  const [selectedSession, setSelectedSession] = useState<{
    sessionId: string;
    cwd: string;
  } | null>(null);

  const handleSessionSelect = useCallback(
    (sessionId: string, cwd: string) => {
      if (selectedSession?.sessionId === sessionId) {
        setSelectedSession(null);
      } else {
        setSelectedSession({ sessionId, cwd });
        setPage("dashboard"); // switch to dashboard if on analytics
      }
    },
    [selectedSession]
  );

  const handleCloseDetail = useCallback(() => {
    setSelectedSession(null);
  }, []);

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Mobile sidebar toggle */}
      <button
        type="button"
        aria-label={sidebarOpen ? "Close sidebar" : "Open sidebar"}
        className="fixed top-3 left-3 z-50 lg:hidden w-8 h-8 rounded bg-surface-2 border border-border flex items-center justify-center text-text-secondary hover:text-text-primary transition-colors"
        onClick={() => setSidebarOpen(!sidebarOpen)}
      >
        <span className="text-sm">{sidebarOpen ? "\u2715" : "\u2630"}</span>
      </button>

      {/* Sidebar */}
      <div
        className={`${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        } fixed lg:relative lg:translate-x-0 z-40 transition-transform duration-200 ease-out`}
      >
        <Sidebar
          data={data}
          connected={connected}
          filter={filter}
          onFilterChange={(f) => { setFilter(f); setPage("dashboard"); }}
          onRefresh={refresh}
          onSessionSelect={handleSessionSelect}
          page={page}
          onPageChange={setPage}
        />
      </div>

      {/* Mobile backdrop */}
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close sidebar"
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main content */}
      {page === "dashboard" ? (
        <Dashboard
          data={data}
          filter={filter}
          connected={connected}
          selectedSessionId={selectedSession?.sessionId}
          onSessionSelect={handleSessionSelect}
        />
      ) : (
        <AnalyticsPage />
      )}

      {/* Detail panel */}
      {selectedSession && page === "dashboard" && (
        <SessionDetailPanel
          sessionId={selectedSession.sessionId}
          cwd={selectedSession.cwd}
          onClose={handleCloseDetail}
        />
      )}

      {/* Error toast */}
      {error && (
        <div
          role="alert"
          className="fixed bottom-4 right-4 px-4 py-2 rounded-lg bg-accent-red-dim border border-accent-red/30 text-accent-red text-xs font-mono animate-slide-in"
        >
          {error}
        </div>
      )}
    </div>
  );
}
