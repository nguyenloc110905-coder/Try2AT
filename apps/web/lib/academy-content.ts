import { AI_FRONTIER_TOPICS } from './academy-data/ai-frontier';
import { API_MODERN_TOPICS } from './academy-data/api-modern';
import { AUTH_LOGIC_TOPICS } from './academy-data/auth-logic';
import { CLIENT_SIDE_TOPICS } from './academy-data/client-side';
import { SERVER_SIDE_TOPICS } from './academy-data/server-side';
import {
  ACADEMY_TRACKS,
  type AcademyCallout,
  type AcademyCodeDiff,
  type AcademyQuizQuestion,
  type AcademySection,
  type AcademyTopicContent,
  type AcademyTrack,
  type AcademyTrackMeta,
  type DiagramType,
} from './academy-types';
import { SECURITY_TOPICS } from './topics';

export {
  ACADEMY_TRACKS,
  type AcademyCallout,
  type AcademyCodeDiff,
  type AcademyQuizQuestion,
  type AcademySection,
  type AcademyTopicContent,
  type AcademyTrack,
  type AcademyTrackMeta,
  type DiagramType,
};

const ALL_RAW_TOPICS: AcademyTopicContent[] = [
  ...SERVER_SIDE_TOPICS,
  ...CLIENT_SIDE_TOPICS,
  ...AUTH_LOGIC_TOPICS,
  ...API_MODERN_TOPICS,
  ...AI_FRONTIER_TOPICS,
];

const BY_SLUG_INTERNAL = new Map<string, AcademyTopicContent>(
  ALL_RAW_TOPICS.map((topic) => [topic.slug, topic]),
);

/**
 * All 31 Academy topics ordered consistently with SECURITY_TOPICS in apps/web/lib/topics.ts.
 */
export const ACADEMY_TOPICS: AcademyTopicContent[] = SECURITY_TOPICS.map((base) => {
  const entry = BY_SLUG_INTERNAL.get(base.slug);
  if (!entry) {
    throw new Error(`Missing Academy curriculum entry for topic slug: ${base.slug}`);
  }
  return entry;
});

export const ACADEMY_TOPIC_BY_SLUG: Record<string, AcademyTopicContent> = Object.fromEntries(
  ACADEMY_TOPICS.map((topic) => [topic.slug, topic]),
);

export function getAcademyTopic(slug: string): AcademyTopicContent | undefined {
  return ACADEMY_TOPIC_BY_SLUG[slug];
}

export function getAdjacentTopics(slug: string): {
  prev: AcademyTopicContent | null;
  next: AcademyTopicContent | null;
} {
  const idx = ACADEMY_TOPICS.findIndex((t) => t.slug === slug);
  if (idx === -1) return { prev: null, next: null };
  return {
    prev: idx > 0 ? ACADEMY_TOPICS[idx - 1]! : null,
    next: idx < ACADEMY_TOPICS.length - 1 ? ACADEMY_TOPICS[idx + 1]! : null,
  };
}

export function getTrackShortLabel(track: AcademyTrack): string {
  return ACADEMY_TRACKS.find((t) => t.id === track)?.shortLabel ?? track;
}

export function getTopicsByTrack(track: AcademyTrack | 'all'): AcademyTopicContent[] {
  if (track === 'all') return ACADEMY_TOPICS;
  return ACADEMY_TOPICS.filter((t) => t.category === track);
}
