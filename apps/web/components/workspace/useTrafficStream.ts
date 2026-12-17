'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { clearLabTraffic, fetchLabTraffic } from '@/lib/api';
import type { LabTrafficEntry } from '@/lib/types';
import { trafficToHistoryEntry, type HistoryEntry, type TrafficStreamMode } from './types';

export interface UseTrafficStreamOptions {
  labId: string;
  launchable: boolean;
  isExamMode: boolean;
  onIframePathChange: (path: string) => void;
}

export function useTrafficStream({
  labId,
  launchable,
  isExamMode,
  onIframePathChange,
}: UseTrafficStreamOptions) {
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [selectedHistoryKey, setSelectedHistoryKey] = useState<string | null>(null);
  const [capturePaused, setCapturePaused] = useState(false);
  const [sseConnected, setSseConnected] = useState(false);
  const latestTrafficIdRef = useRef(0);
  const pollInFlightRef = useRef(false);

  const appendTrafficEntries = useCallback((rawEntries: LabTrafficEntry[], latestId?: number) => {
    if (typeof latestId === 'number' && latestId > latestTrafficIdRef.current) {
      latestTrafficIdRef.current = latestId;
    }
    if (rawEntries.length === 0) return;
    const incoming = rawEntries.map(trafficToHistoryEntry);
    setHistory((prev) => {
      const seen = new Set(prev.map((p) => p.key));
      const merged = [...prev];
      for (const item of incoming) {
        if (!seen.has(item.key)) {
          seen.add(item.key);
          merged.push(item);
        }
      }
      return merged.length > 200 ? merged.slice(merged.length - 200) : merged;
    });
    setSelectedHistoryKey((prev) => prev ?? incoming[incoming.length - 1].key);
  }, []);

  const pollTraffic = useCallback(async () => {
    if (!launchable || pollInFlightRef.current) return;
    pollInFlightRef.current = true;
    try {
      const res = await fetchLabTraffic(labId, latestTrafficIdRef.current);
      appendTrafficEntries(res.entries, res.latestId);
    } catch {
      // Silently ignore transient polling errors while lab initializes
    } finally {
      pollInFlightRef.current = false;
    }
  }, [labId, launchable, appendTrafficEntries]);

  // Primary: real-time SSE stream (<30ms). Fallback: infrequent 4s polling ONLY if SSE errors/disconnects.
  useEffect(() => {
    if (!launchable || capturePaused) {
      setSseConnected(false);
      return;
    }
    let disposed = false;
    let es: EventSource | null = null;
    let fallbackTimer: ReturnType<typeof setInterval> | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const startFallbackPolling = () => {
      if (fallbackTimer || disposed) return;
      void pollTraffic();
      fallbackTimer = setInterval(() => {
        if (document.visibilityState !== 'hidden') void pollTraffic();
      }, 4000);
    };

    const stopFallbackPolling = () => {
      if (fallbackTimer) {
        clearInterval(fallbackTimer);
        fallbackTimer = null;
      }
    };

    const connectSse = () => {
      if (disposed || typeof EventSource === 'undefined') {
        startFallbackPolling();
        return;
      }
      const streamUrl = `/api/labs/${encodeURIComponent(labId)}/traffic/stream?after=${latestTrafficIdRef.current}`;
      es = new EventSource(streamUrl);
      es.onopen = () => {
        if (disposed) return;
        setSseConnected(true);
        stopFallbackPolling();
      };
      es.addEventListener('init', (ev: MessageEvent) => {
        if (disposed) return;
        try {
          const data = JSON.parse(String(ev.data)) as {
            entries?: LabTrafficEntry[];
            latestId?: number;
          };
          setSseConnected(true);
          stopFallbackPolling();
          appendTrafficEntries(Array.isArray(data.entries) ? data.entries : [], data.latestId);
        } catch {
          // Ignore malformed SSE frame
        }
      });
      es.addEventListener('traffic', (ev: MessageEvent) => {
        if (disposed) return;
        try {
          const data = JSON.parse(String(ev.data)) as {
            entry?: LabTrafficEntry;
            latestId?: number;
          };
          setSseConnected(true);
          if (data.entry) appendTrafficEntries([data.entry], data.latestId ?? data.entry.id);
        } catch {
          // Ignore malformed SSE frame
        }
      });
      es.onerror = () => {
        if (disposed) return;
        setSseConnected(false);
        es?.close();
        es = null;
        startFallbackPolling();
        if (!retryTimer) {
          retryTimer = setTimeout(() => {
            retryTimer = null;
            if (!disposed) connectSse();
          }, 12_000);
        }
      };
    };

    connectSse();
    return () => {
      disposed = true;
      es?.close();
      stopFallbackPolling();
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [labId, launchable, capturePaused, appendTrafficEntries, pollTraffic]);

  // Listen to Target App iframe activity postMessages for address bar updates
  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      const data = ev.data as { type?: string; labId?: string; path?: string } | null;
      if (!data || data.type !== 'try2at:lab-activity') return;
      if (!isExamMode && data.labId && data.labId !== labId) return;
      if (typeof data.path === 'string' && data.path.startsWith('/')) {
        onIframePathChange(data.path);
      }
      if (!capturePaused && !sseConnected) {
        void pollTraffic();
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [labId, isExamMode, capturePaused, sseConnected, pollTraffic, onIframePathChange]);

  const clearHistory = useCallback(async () => {
    try {
      const res = await clearLabTraffic(labId);
      latestTrafficIdRef.current = res.latestId;
    } catch {
      // Clear locally even if runtime is unreachable
    }
    setHistory([]);
    setSelectedHistoryKey(null);
  }, [labId]);

  const resetLocalHistory = useCallback(() => {
    latestTrafficIdRef.current = 0;
    setHistory([]);
    setSelectedHistoryKey(null);
  }, []);

  const streamMode: TrafficStreamMode = capturePaused ? 'paused' : sseConnected ? 'sse' : 'polling';

  return {
    history,
    selectedHistoryKey,
    setSelectedHistoryKey,
    capturePaused,
    toggleCapturePaused: () => setCapturePaused((p) => !p),
    sseConnected,
    streamMode,
    pollTraffic,
    clearHistory,
    resetLocalHistory,
  };
}
