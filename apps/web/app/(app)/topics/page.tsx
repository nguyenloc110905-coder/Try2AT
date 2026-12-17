import type { Metadata } from 'next';
import { ACADEMY_TOPICS, ACADEMY_TRACKS, getTrackShortLabel } from '../../../lib/academy-content';
import { LAB_TOPIC_MAP, SECURITY_TOPICS } from '../../../lib/topics';
import TopicsHubClient, { type TopicHubSummary } from './TopicsHubClient';

export const metadata: Metadata = {
  title: 'Learning Materials',
  description:
    '31 web, API, and AI security vulnerability guides with architecture diagrams, secure code diffs, interactive quizzes, and hands-on labs.',
};

export default function TopicsHubPage() {
  const securityBySlug = new Map(SECURITY_TOPICS.map((t) => [t.slug, t]));

  const summaries: TopicHubSummary[] = ACADEMY_TOPICS.map((topic) => {
    const sec = securityBySlug.get(topic.slug);
    const roadmapLabIds = sec ? sec.roadmapLabs.map((l) => l.id) : [];
    return {
      slug: topic.slug,
      title: topic.title,
      summary: topic.summary,
      category: topic.category,
      trackShortLabel: getTrackShortLabel(topic.category),
      owaspRef: topic.owaspRef,
      cweIds: topic.cweIds,
      estimatedReadMinutes: topic.estimatedReadMinutes,
      searchKeywords: [
        topic.title,
        topic.slug,
        topic.summary,
        topic.owaspRef,
        topic.category,
        ...topic.cweIds,
        ...topic.keyTakeaways,
      ]
        .join(' ')
        .toLowerCase(),
      roadmapLabIds,
      roadmapLabCount: roadmapLabIds.length,
    };
  });

  const liveLabTopicSlugById: Record<string, string> = {};
  for (const [labId, meta] of Object.entries(LAB_TOPIC_MAP)) {
    liveLabTopicSlugById[labId] = meta.topic;
  }

  return (
    <TopicsHubClient
      topics={summaries}
      tracks={ACADEMY_TRACKS}
      liveLabTopicSlugById={liveLabTopicSlugById}
    />
  );
}
