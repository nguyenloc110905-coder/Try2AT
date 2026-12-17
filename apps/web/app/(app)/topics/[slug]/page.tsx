import type { Metadata } from 'next';
import { getAcademyTopic, getAdjacentTopics } from '../../../../lib/academy-content';
import { LAB_TOPIC_MAP, SECURITY_TOPICS } from '../../../../lib/topics';
import TopicDetailClient, { type TopicLiveOverride } from './TopicDetailClient';

interface TopicPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: TopicPageProps): Promise<Metadata> {
  const { slug: rawSlug } = await params;
  const slug = decodeURIComponent(rawSlug ?? '');
  const topic = getAcademyTopic(slug);

  if (!topic) {
    return {
      title: 'Topic Not Found',
      description: 'Requested security curriculum guide was not found.',
    };
  }

  return {
    title: topic.title,
    description: `${topic.summary} (${topic.owaspRef})`,
    openGraph: {
      title: `${topic.title} · Try2AT Web Security Academy`,
      description: topic.summary,
      type: 'article',
    },
  };
}

export default async function TopicDetailPage({ params }: TopicPageProps) {
  const { slug: rawSlug } = await params;
  const slug = decodeURIComponent(rawSlug ?? '');
  const topic = getAcademyTopic(slug) ?? null;
  const adj = getAdjacentTopics(slug);

  const securityTopic = SECURITY_TOPICS.find((t) => t.slug === slug);
  const roadmapLabs = securityTopic ? securityTopic.roadmapLabs : [];
  const topicLiveOverrides: TopicLiveOverride[] = Object.entries(LAB_TOPIC_MAP)
    .filter(([, meta]) => meta.topic === slug)
    .map(([id, meta]) => ({
      id,
      difficulty: meta.difficulty,
      titleEn: meta.titleEn,
      summary: meta.summary,
    }));

  return (
    <TopicDetailClient
      slug={slug}
      topic={topic}
      adjacent={{
        prev: adj.prev ? { slug: adj.prev.slug, title: adj.prev.title } : null,
        next: adj.next ? { slug: adj.next.slug, title: adj.next.title } : null,
      }}
      roadmapLabs={roadmapLabs}
      topicLiveOverrides={topicLiveOverrides}
    />
  );
}
