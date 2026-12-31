'use client';

const SIGNAL_KEY = 'try2at:session-change';
const CHANNEL_NAME = 'try2at:session-change';
const source = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
let broadcast: BroadcastChannel | null | undefined;

interface Signal {
  source: string;
  id: string;
}

function sender(): BroadcastChannel | null {
  if (broadcast !== undefined) return broadcast;
  try {
    broadcast = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL_NAME);
  } catch {
    broadcast = null;
  }
  return broadcast;
}

/** Announce a successful session change without putting account information into the signal. */
export function publishSessionChange(): void {
  if (typeof window === 'undefined') return;
  const signal: Signal = { source, id: `${Date.now()}-${Math.random().toString(36).slice(2)}` };
  try {
    sender()?.postMessage(signal);
  } catch {
    /* Try storage as a fallback. */
  }
  try {
    window.localStorage.setItem(SIGNAL_KEY, JSON.stringify(signal));
  } catch {
    /* Storage may be blocked. */
  }
}

export function subscribeSessionChanges(onChange: () => void): () => void {
  let lastId = '';
  try {
    const stored = JSON.parse(
      window.localStorage.getItem(SIGNAL_KEY) ?? 'null',
    ) as Partial<Signal> | null;
    if (typeof stored?.id === 'string') lastId = stored.id;
  } catch {
    /* Storage may be unavailable or contain an old malformed value. */
  }
  const receive = (value: unknown) => {
    if (!value || typeof value !== 'object') return;
    const signal = value as Partial<Signal>;
    if (signal.source === source || typeof signal.id !== 'string' || signal.id === lastId) return;
    lastId = signal.id;
    onChange();
  };
  let listener: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      listener = new BroadcastChannel(CHANNEL_NAME);
      listener.onmessage = (event) => receive(event.data);
    }
  } catch {
    /* Storage events remain available where supported. */
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key !== SIGNAL_KEY || !event.newValue) return;
    try {
      receive(JSON.parse(event.newValue));
    } catch {
      /* Ignore malformed signals. */
    }
  };
  const onVisible = () => {
    if (document.visibilityState !== 'visible') return;
    try {
      receive(JSON.parse(window.localStorage.getItem(SIGNAL_KEY) ?? 'null'));
    } catch {
      /* Ignore blocked storage. */
    }
  };
  window.addEventListener('storage', onStorage);
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    window.removeEventListener('storage', onStorage);
    document.removeEventListener('visibilitychange', onVisible);
    listener?.close();
  };
}
