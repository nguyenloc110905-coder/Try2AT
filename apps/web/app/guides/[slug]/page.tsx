import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import PageTitle from '../../../components/PageTitle';
import { ACADEMY_TOPICS, getAcademyTopic, getAdjacentTopics } from '../../../lib/academy-content';
import { DIFFICULTY_LABEL, LAB_TOPIC_MAP, type Difficulty } from '../../../lib/topics';
import lesson from '../../(app)/topics/[slug]/topic-detail.module.css';
import styles from '../guides.module.css';

interface GuidePageProps {
  params: Promise<{ slug: string }>;
}

export const dynamicParams = false;

export function generateStaticParams() {
  return ACADEMY_TOPICS.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: GuidePageProps): Promise<Metadata> {
  const topic = getAcademyTopic((await params).slug);
  if (!topic) return {};
  const title = `${topic.title}: guide and labs`;
  return {
    title,
    description: topic.summary,
    openGraph: {
      title,
      description: topic.summary,
      type: 'article',
      images: ['/brand/og-card.svg'],
    },
  };
}

const DIFFICULTY_CLASS: Record<Difficulty, string | undefined> = {
  apprentice: lesson.diffApprentice,
  practitioner: lesson.diffPractitioner,
  expert: lesson.diffExpert,
};

/**
 * Introduction to one topic. The rest of the lesson, the quiz and the labs need an account, so
 * nothing from them may be rendered here: whatever this page renders is public.
 */
export default async function GuidePage({ params }: GuidePageProps) {
  const { slug } = await params;
  const topic = getAcademyTopic(slug);
  if (!topic) notFound();

  const [firstSection, ...lockedSections] = topic.sections;
  const labs = Object.entries(LAB_TOPIC_MAP).filter(([, lab]) => lab.topic === slug && lab.titleEn);
  const { prev, next } = getAdjacentTopics(slug);

  return (
    <>
      <Link href="/guides" className={lesson.backLink}>
        ← All {ACADEMY_TOPICS.length} guides
      </Link>

      <article className={lesson.main}>
        <header className={lesson.heroCard}>
          <div className={lesson.pills}>
            <span className={lesson.trackBadge}>{topic.category}</span>
            <span className={lesson.refBadge}>{topic.owaspRef}</span>
            {topic.cweIds.map((cwe) => (
              <span key={cwe} className={lesson.cweBadge}>
                {cwe}
              </span>
            ))}
          </div>
          <div>
            <PageTitle className={lesson.h1} text={topic.title} />
            <p className={lesson.lead}>{topic.summary}</p>
          </div>
          <div className={lesson.takeawaysBox}>
            <h2 className={lesson.takeawaysTitle}>Key takeaways</h2>
            <ul className={lesson.takeawaysList}>
              {topic.keyTakeaways.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </header>

        {firstSection && (
          <section className={lesson.sectionBlock}>
            <h2 className={lesson.sectionHeading}>{firstSection.heading}</h2>
            {firstSection.bodyParagraphs.map((paragraph) => (
              <p key={paragraph} className={lesson.prose}>
                {paragraph}
              </p>
            ))}
          </section>
        )}

        <section className={lesson.sectionBlock}>
          <h2 className={lesson.sectionHeading}>In the full lesson</h2>
          <ul className={styles.list}>
            {lockedSections.map((section) => (
              <li key={section.id}>{section.heading}</li>
            ))}
            <li>Vulnerable and secure code, side by side</li>
            <li>A short quiz and a code review checklist</li>
          </ul>
          <Link
            href={`/topics/${slug}`}
            prefetch={false}
            className={`btn btn-primary ${styles.cta}`}
          >
            Continue with a free account
          </Link>
        </section>

        <section className={lesson.sectionBlock}>
          <h2 className={lesson.sectionHeading}>{topic.title} labs</h2>
          <ul className={styles.labs}>
            {labs.map(([id, lab]) => (
              <li key={id} className={styles.lab}>
                <span className={`${lesson.diffPill} ${DIFFICULTY_CLASS[lab.difficulty]}`}>
                  {DIFFICULTY_LABEL[lab.difficulty]}
                </span>
                {lab.titleEn}
              </li>
            ))}
          </ul>
        </section>

        <nav className={lesson.bottomPager} aria-label="Other guides">
          {prev ? (
            <Link href={`/guides/${prev.slug}`} className={lesson.pagerCard}>
              <span className={lesson.sideNavDir}>← Previous guide</span>
              <strong>{prev.title}</strong>
            </Link>
          ) : (
            <div />
          )}
          {next && (
            <Link
              href={`/guides/${next.slug}`}
              className={`${lesson.pagerCard} ${lesson.pagerCardRight}`}
            >
              <span className={lesson.sideNavDir}>Next guide →</span>
              <strong>{next.title}</strong>
            </Link>
          )}
        </nav>
      </article>
    </>
  );
}
