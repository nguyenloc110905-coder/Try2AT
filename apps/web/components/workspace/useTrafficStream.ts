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
  const capturePausedRef = useRef(false);
  const [sseConnected, setSseConnected] = useState(false);
  const [pollFailed, setPollFailed] = useState(false);
  const [pollConfirmed, setPollConfirmed] = useState(false);
  const [clearError, setClearError] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const [streamVersion, setStreamVersion] = useState(0);
  const latestTrafficIdRef = useRef(0);
  const trafficEpochRef = useRef(0);
  const serverRunRef = useRef<string | null>(null);
  const serverRunVersionRef = useRef(0);
  const pollInFlightRef = useRef<number | null>(null);
  const pollSequenceRef = useRef(0);
  const historyGenerationRef = useRef(0);
  const labEpochRef = useRef(0);

  useEffect(() => {
    labEpochRef.current++;
    historyGenerationRef.current++;
    pollInFlightRef.current = null;
    latestTrafficIdRef.current = 0;
    trafficEpochRef.current = 0;
    serverRunRef.current = null;
    serverRunVersionRef.current++;
    setHistory([]);
    setSelectedHistoryKey(null);
    setPollFailed(false);
    setPollConfirmed(false);
    setClearError(null);
    setClearing(false);
  }, [labId]);

  const appendTrafficEntries = useCallback(
    (rawEntries: LabTrafficEntry[], latestId?: number, detectRewind = false, runId?: string) => {
      const changedRun = Boolean(runId && serverRunRef.current && runId !== serverRunRef.current);
      if (runId && runId !== serverRunRef.current) serverRunVersionRef.current++;
      if (runId) serverRunRef.current = runId;
      if (
        changedRun ||
        (detectRewind && typeof latestId === 'number' && latestId < latestTrafficIdRef.current)
      ) {
        if (!changedRun) serverRunVersionRef.current++;
        trafficEpochRef.current++;
        latestTrafficIdRef.current = latestId ?? 0;
      }
      if (typeof latestId === 'number' && latestId > latestTrafficIdRef.current) {
        latestTrafficIdRef.current = latestId;
      }
      if (rawEntries.length === 0) return;
      const epoch = trafficEpochRef.current;
      const incoming = rawEntries.map((entry) => {
        const item = trafficToHistoryEntry(entry);
        return epoch ? { ...item, key: `epoch-${epoch}-${item.key}` } : item;
      });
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
    },
    [],
  );

  const pollTraffic = useCallback(async () => {
    if (!launchable || capturePausedRef.current || pollInFlightRef.current !== null) return;
    const request = ++pollSequenceRef.current;
    pollInFlightRef.current = request;
    const generation = historyGenerationRef.current;
    const runVersion = serverRunVersionRef.current;
    try {
      const res = await fetchLabTraffic(
        labId,
        latestTrafficIdRef.current,
        serverRunRef.current ?? undefined,
      );
      if (
        generation === historyGenerationRef.current &&
        runVersion === serverRunVersionRef.current
      ) {
        appendTrafficEntries(res.entries, res.latestId, true, res.runId);
        setPollFailed(false);
        setPollConfirmed(true);
      }
    } catch {
      if (generation === historyGenerationRef.current && runVersion === serverRunVersionRef.current)
        setPollFailed(true);
    } finally {
      if (pollInFlightRef.current === request) pollInFlightRef.current = null;
    }
  }, [labId, launchable, appendTrafficEntries]);

  // Primary: real-time SSE stream (<30ms). Fallback: infrequent 4s polling ONLY if SSE errors/disconnects.
  useEffect(() => {
    if (!launchable || capturePaused) {
      setSseConnected(false);
      return;
    }
    let disposed = false;
    const generation = historyGenerationRef.current;
    let es: EventSource | null = null;
    let fallbackTimer: ReturnType<typeof setInterval> | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const startFallbackPolling = () => {
      if (fallbackTimer || disposed) return;
      setPollConfirmed(false);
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
      const streamUrl = `/api/labs/${encodeURIComponent(labId)}/traffic/stream?after=${latestTrafficIdRef.current}${serverRunRef.current ? `&run=${encodeURIComponent(serverRunRef.current)}` : ''}`;
      es = new EventSource(streamUrl);
      es.onopen = () => {
        if (disposed || generation !== historyGenerationRef.current) return;
        setSseConnected(true);
        stopFallbackPolling();
      };
      es.addEventListener('init', (ev: MessageEvent) => {
        if (disposed || generation !== historyGenerationRef.current) return;
        try {
          const data = JSON.parse(String(ev.data)) as {
            entries?: LabTrafficEntry[];
            latestId?: number;
            runId?: string;
          };
          setSseConnected(true);
          stopFallbackPolling();
          appendTrafficEntries(
            Array.isArray(data.entries) ? data.entries : [],
            data.latestId,
            true,
            data.runId,
          );
        } catch {
          // Ignore malformed SSE frame
        }
      });
      es.addEventListener('traffic', (ev: MessageEvent) => {
        if (disposed || generation !== historyGenerationRef.current) return;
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
        if (disposed || generation !== historyGenerationRef.current) return;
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
  }, [labId, launchable, capturePaused, appendTrafficEntries, pollTraffic, streamVersion]);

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
    const epoch = labEpochRef.current;
    const latestBeforeClear = latestTrafficIdRef.current;
    setClearing(true);
    setClearError(null);
    try {
      const res = await clearLabTraffic(labId);
      if (epoch !== labEpochRef.current) return;
      if (res.runId && serverRunRef.current && res.runId !== serverRunRef.current) {
        setClearError(
          'The lab restarted during the clear. Traffic shown may be out of date; check it and clear again if needed.',
        );
        setStreamVersion((v) => v + 1);
        return;
      }
      historyGenerationRef.current++;
      pollInFlightRef.current = null;
      const restarted = res.latestId < latestBeforeClear;
      latestTrafficIdRef.current = restarted
        ? res.latestId
        : Math.max(latestTrafficIdRef.current, res.latestId);
      const currentPrefix = trafficEpochRef.current ? `epoch-${trafficEpochRef.current}-` : 'srv-';
      setHistory((entries) =>
        restarted
          ? []
          : entries.filter(
              (entry) => entry.key.startsWith(currentPrefix) && entry.seq > res.latestId,
            ),
      );
      setSelectedHistoryKey(null);
      setStreamVersion((v) => v + 1);
    } catch {
      if (epoch === labEpochRef.current)
        setClearError(
          'Could not clear traffic. Your history is still available; please try again.',
        );
    } finally {
      if (epoch === labEpochRef.current) setClearing(false);
    }
  }, [labId]);

  const resetLocalHistory = useCallback(() => {
    labEpochRef.current++;
    setClearing(false);
    setClearError(null);
    historyGenerationRef.current++;
    pollInFlightRef.current = null;
    latestTrafficIdRef.current = 0;
    setHistory([]);
    setSelectedHistoryKey(null);
    setStreamVersion((v) => v + 1);
  }, []);

  const streamMode: TrafficStreamMode = !launchable
    ? 'unavailable'
    : capturePaused
      ? 'paused'
      : sseConnected
        ? 'sse'
        : pollFailed
          ? 'error'
          : pollConfirmed
            ? 'polling'
            : 'connecting';

  return {
    history,
    selectedHistoryKey,
    setSelectedHistoryKey,
    capturePaused,
    toggleCapturePaused: () => {
      historyGenerationRef.current++;
      pollInFlightRef.current = null;
      capturePausedRef.current = !capturePausedRef.current;
      setCapturePaused(capturePausedRef.current);
    },
    sseConnected,
    streamMode,
    pollTraffic,
    clearHistory,
    clearError,
    clearing,
    resetLocalHistory,
  };
}
