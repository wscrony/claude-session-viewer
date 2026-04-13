import { useState, useEffect, useRef, useCallback } from "react";
import type { SessionDetail } from "@shared/types";

export function useSessionDetail(sessionId: string | null, cwd: string | null) {
  const [detail, setDetail] = useState<SessionDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const fetchDetail = useCallback(async () => {
    if (!sessionId || !cwd) {
      setDetail(null);
      return;
    }

    // Abort any in-flight request
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError(null);

    try {
      const res = await fetch(
        `/api/sessions/${sessionId}/detail?cwd=${encodeURIComponent(cwd)}`,
        { signal: controller.signal }
      );
      if (!res.ok) {
        throw new Error(res.status === 404 ? "Session data not found" : `HTTP ${res.status}`);
      }
      const data: SessionDetail = await res.json();
      if (!controller.signal.aborted) {
        setDetail(data);
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, [sessionId, cwd]);

  useEffect(() => {
    fetchDetail();
    return () => {
      abortRef.current?.abort();
    };
  }, [fetchDetail]);

  return { detail, loading, error, refresh: fetchDetail };
}
