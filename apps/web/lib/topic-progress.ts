import { fetchTopicProgress, saveTopicProgressRemote } from './api';

export function topicProgressStorageKey(uid?: string | null): string {
  const safeUid = typeof uid === 'string' && uid.trim() ? uid.trim() : 'anon';
  return `try2at:topic-progress:v2:${safeUid}`;
}

export const TOPIC_PROGRESS_STORAGE_KEY = topicProgressStorageKey();
export const TOPIC_PROGRESS_EVENT = 'try2at:topic-progress-updated';

export interface TopicProgressEntry {
  read: boolean;
  readAt?: number;
  quizScore?: number;
  quizTotal?: number;
  quizMastered?: boolean;
  checklistDone?: number[];
}

export type TopicProgressMap = Record<string, TopicProgressEntry>;

function canSyncRemote(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof fetch === 'function' &&
    Boolean(window.location?.protocol?.startsWith('http'))
  );
}

export function mergeTopicProgressMaps(
  local: TopicProgressMap,
  remote: TopicProgressMap,
): TopicProgressMap {
  const merged: TopicProgressMap = { ...remote };
  for (const [slug, localEntry] of Object.entries(local)) {
    const remoteEntry = merged[slug];
    if (!remoteEntry) {
      merged[slug] = { ...localEntry };
      continue;
    }
    const checklistSet = new Set<number>([
      ...(remoteEntry.checklistDone ?? []),
      ...(localEntry.checklistDone ?? []),
    ]);
    merged[slug] = {
      read: Boolean(remoteEntry.read || localEntry.read),
      readAt: remoteEntry.readAt ?? localEntry.readAt,
      quizScore:
        remoteEntry.quizScore !== undefined || localEntry.quizScore !== undefined
          ? Math.max(remoteEntry.quizScore ?? 0, localEntry.quizScore ?? 0)
          : undefined,
      quizTotal: remoteEntry.quizTotal ?? localEntry.quizTotal,
      quizMastered: Boolean(remoteEntry.quizMastered || localEntry.quizMastered),
      ...(checklistSet.size > 0
        ? { checklistDone: Array.from(checklistSet).sort((a, b) => a - b) }
        : {}),
    };
  }
  return merged;
}

export function syncTopicProgressToBackend(map: TopicProgressMap): void {
  if (!canSyncRemote()) return;
  void saveTopicProgressRemote(map).catch(() => {
    // Keep optimistic localStorage cache intact if offline or unauthenticated
  });
}

export async function hydrateTopicProgressFromBackend(
  uid?: string | null,
): Promise<TopicProgressMap> {
  const local = readTopicProgress(uid);
  if (!canSyncRemote()) return local;
  try {
    const res = await fetchTopicProgress();
    const remote = (res?.topics ?? {}) as TopicProgressMap;
    const merged = mergeTopicProgressMaps(local, remote);
    writeTopicProgress(merged, uid);
    if (JSON.stringify(merged) !== JSON.stringify(remote) && Object.keys(merged).length > 0) {
      void saveTopicProgressRemote(merged).catch(() => {});
    }
    return merged;
  } catch {
    return local;
  }
}

export function readTopicProgress(uid?: string | null): TopicProgressMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(topicProgressStorageKey(uid));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as TopicProgressMap;
  } catch {
    return {};
  }
}

export function writeTopicProgress(map: TopicProgressMap, uid?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(topicProgressStorageKey(uid), JSON.stringify(map));
    window.dispatchEvent(new CustomEvent(TOPIC_PROGRESS_EVENT));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function setTopicRead(slug: string, read: boolean, uid?: string | null): TopicProgressMap {
  const current = readTopicProgress(uid);
  const prev = current[slug] ?? { read: false };
  const next: TopicProgressMap = {
    ...current,
    [slug]: {
      ...prev,
      read,
      readAt: read ? Date.now() : undefined,
    },
  };
  writeTopicProgress(next, uid);
  syncTopicProgressToBackend(next);
  return next;
}

export function saveTopicQuizResult(
  slug: string,
  score: number,
  total: number,
  uid?: string | null,
): TopicProgressMap {
  const current = readTopicProgress(uid);
  const prev = current[slug] ?? { read: false };
  const mastered = total > 0 && score === total;
  const next: TopicProgressMap = {
    ...current,
    [slug]: {
      ...prev,
      quizScore: score,
      quizTotal: total,
      quizMastered: prev.quizMastered || mastered,
    },
  };
  writeTopicProgress(next, uid);
  syncTopicProgressToBackend(next);
  return next;
}

export function toggleTopicChecklistItem(
  slug: string,
  index: number,
  uid?: string | null,
): TopicProgressMap {
  const current = readTopicProgress(uid);
  const prev = current[slug] ?? { read: false };
  const existing = new Set<number>(prev.checklistDone ?? []);
  if (existing.has(index)) {
    existing.delete(index);
  } else {
    existing.add(index);
  }
  const next: TopicProgressMap = {
    ...current,
    [slug]: {
      ...prev,
      checklistDone: Array.from(existing).sort((a, b) => a - b),
    },
  };
  writeTopicProgress(next, uid);
  syncTopicProgressToBackend(next);
  return next;
}
