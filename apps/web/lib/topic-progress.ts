import {
  fetchTopicProgress,
  saveTopicProgressRemote,
  type TopicProgressApiEntry,
  type TopicProgressChange,
} from './api';

export const TOPIC_PROGRESS_EVENT = 'try2at:topic-progress-updated';
export type TopicProgressEntry = TopicProgressApiEntry;
export type TopicProgressMap = Record<string, TopicProgressEntry>;

function storageKey(uid: string) {
  return `try2at:topic-progress:v2:${uid}`;
}

export function readTopicProgress(uid: string): TopicProgressMap {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(storageKey(uid)) ?? '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as TopicProgressMap)
      : {};
  } catch {
    return {};
  }
}

function writeTopicProgress(uid: string, topics: TopicProgressMap) {
  try {
    window.localStorage.setItem(storageKey(uid), JSON.stringify(topics));
    window.dispatchEvent(new Event(TOPIC_PROGRESS_EVENT));
  } catch {
    // The caller still receives the confirmed progress when browser storage is unavailable.
  }
}

export async function hydrateTopicProgressFromBackend(uid: string): Promise<TopicProgressMap> {
  const before = readTopicProgress(uid);
  try {
    const { topics } = await fetchTopicProgress();
    const current = readTopicProgress(uid);
    // Preserve writes confirmed while this read was in flight.
    for (const [slug, entry] of Object.entries(current)) {
      const revision = entry.revision ?? 0;
      if (revision > (before[slug]?.revision ?? 0) && revision > (topics[slug]?.revision ?? 0)) {
        topics[slug] = entry;
      }
    }
    writeTopicProgress(uid, topics);
    return topics;
  } catch {
    return readTopicProgress(uid);
  }
}

export async function changeTopicProgress(uid: string, slug: string, change: TopicProgressChange) {
  const { entry } = await saveTopicProgressRemote(slug, change);
  const topics = readTopicProgress(uid);
  const cached = topics[slug];
  if (cached && (cached.revision ?? 0) > (entry.revision ?? 0)) return cached;
  writeTopicProgress(uid, { ...topics, [slug]: entry });
  return entry;
}
