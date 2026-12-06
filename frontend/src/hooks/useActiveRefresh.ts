"use client";

import { useCallback, useEffect, useState } from "react";
import { pollRetryDelay, shouldRetryRequest } from "@/lib/api";

/** Refresh active work serially; hidden tabs neither fetch nor keep stale requests alive. */
export function useActiveRefresh(
  load: (signal: AbortSignal) => Promise<boolean>,
  fallbackError: string,
) {
  const [loading, setLoading] = useState(true);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const refresh = useCallback(() => {
    setLoading(true);
    setSlow(false);
    setError(null);
    setRefreshKey((value) => value + 1);
  }, []);

  useEffect(() => {
    let alive = true;
    let needed = true;
    let attempt = 0;
    let controller: AbortController | null = null;
    let timer: number | undefined;
    let slowTimer: number | undefined;
    let received = false;
    const run = async () => {
      if (!alive || document.hidden || controller || !needed) return;
      const request = new AbortController();
      controller = request;
      if (!received)
        slowTimer = window.setTimeout(() => {
          if (alive && !request.signal.aborted) setSlow(true);
        }, 8000);
      try {
        const active = await load(request.signal);
        if (!alive || request.signal.aborted) return;
        needed = active;
        attempt = 0;
        received = true;
        setLoading(false);
        setSlow(false);
        setError(null);
      } catch (failure) {
        if (!alive || request.signal.aborted) return;
        needed = shouldRetryRequest(failure);
        attempt += 1;
        setLoading(false);
        setSlow(false);
        setError(failure instanceof Error ? failure.message : fallbackError);
      } finally {
        const interrupted = request.signal.aborted;
        request.abort();
        window.clearTimeout(slowTimer);
        if (controller === request) controller = null;
        if (alive && needed && !document.hidden)
          timer = window.setTimeout(
            () => void run(),
            interrupted ? 0 : pollRetryDelay(attempt, 4000),
          );
      }
    };
    const visibility = () => {
      window.clearTimeout(timer);
      if (document.hidden) controller?.abort();
      else void run();
    };
    timer = window.setTimeout(() => void run(), 0);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      alive = false;
      controller?.abort();
      window.clearTimeout(timer);
      window.clearTimeout(slowTimer);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [load, fallbackError, refreshKey]);

  return { loading, slow, error, refresh };
}
