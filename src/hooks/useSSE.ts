import { useState, useEffect, useRef, useCallback } from "react";
import type { DashboardData } from "@shared/types";

const INITIAL_DATA: DashboardData = {
  cmuxProjects: [],
  standaloneSessions: [],
  stats: {
    totalActiveSessions: 0,
    totalCmuxWorkspaces: 0,
    totalTokensUsed: 0,
    totalToolCalls: 0,
  },
  lastUpdated: 0,
};

export function useSSE() {
  const [data, setData] = useState<DashboardData>(INITIAL_DATA);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const esRef = useRef<EventSource | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Fetch once via REST as immediate fallback
  const fetchOnce = useCallback(() => {
    fetch("/api/dashboard")
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d: DashboardData) => {
        setData(d);
        setError(null);
      })
      .catch((err) => {
        setError(`Failed to fetch: ${err.message}`);
      });
  }, []);

  const connect = useCallback(() => {
    if (esRef.current) {
      esRef.current.close();
    }

    const es = new EventSource("/api/events");
    esRef.current = es;

    es.onopen = () => {
      setConnected(true);
      setError(null);
    };

    es.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data);
        if (parsed.type === "heartbeat") return;
        if (parsed.data) {
          setData(parsed.data);
        }
      } catch {
        // ignore parse errors
      }
    };

    es.onerror = () => {
      setConnected(false);
      es.close();
      esRef.current = null;
      // Auto-reconnect after 3s
      reconnectTimer.current = setTimeout(() => {
        setError("SSE disconnected. Reconnecting...");
        connect();
      }, 3000);
    };
  }, []);

  useEffect(() => {
    // Immediately fetch data via REST, don't wait for SSE
    fetchOnce();
    // Then establish SSE for real-time updates
    connect();

    return () => {
      esRef.current?.close();
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
    };
  }, [connect, fetchOnce]);

  return { data, connected, error, refresh: fetchOnce };
}
