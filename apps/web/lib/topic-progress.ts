export const TOPIC_PROGRESS_STORAGE_KEY = 'try2at:topic-progress:v1';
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

export function readTopicProgress(): TopicProgressMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(TOPIC_PROGRESS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as TopicProgressMap;
  } catch {
    return {};
  }
}

export function writeTopicProgress(map: TopicProgressMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TOPIC_PROGRESS_STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent(TOPIC_PROGRESS_EVENT));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function setTopicRead(slug: string, read: boolean): TopicProgressMap {
  const current = readTopicProgress();
  const prev = current[slug] ?? { read: false };
  const next: TopicProgressMap = {
    ...current,
    [slug]: {
      ...prev,
      read,
      readAt: read ? Date.now() : undefined,
    },
  };
  writeTopicProgress(next);
  return next;
}

export function saveTopicQuizResult(slug: string, score: number, total: number): TopicProgressMap {
  const current = readTopicProgress();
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
  writeTopicProgress(next);
  return next;
}

export function toggleTopicChecklistItem(slug: string, index: number): TopicProgressMap {
  const current = readTopicProgress();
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
  writeTopicProgress(next);
  return next;
}
