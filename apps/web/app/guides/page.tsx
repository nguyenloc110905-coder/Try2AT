import type { Metadata } from 'next';
import Link from 'next/link';
import PageTitle from '../../components/PageTitle';
import { ACADEMY_TOPICS, ACADEMY_TRACKS } from '../../lib/academy-content';
import styles from './guides.module.css';

export const metadata: Metadata = {
  title: 'Web security guides',
  description: `${ACADEMY_TOPICS.length} web, API and AI security guides: how each vulnerability works, how to fix it, and hands-on labs to practice.`,
};

export default function GuidesPage() {
  return (
    <>
      <div>
        <PageTitle className="h-page" text="Web security guides" />
        <p className={`muted ${styles.intro}`}>
          Read the introduction to any of the {ACADEMY_TOPICS.length} topics. A free account opens
          the full lessons and the hands-on labs.
        </p>
      </div>

      {ACADEMY_TRACKS.map((track) => (
        <section key={track.id} className={styles.track}>
          <h2 className={styles.trackTitle}>{track.id}</h2>
          <ul className={styles.grid}>
            {ACADEMY_TOPICS.filter((topic) => topic.category === track.id).map((topic) => (
              <li key={topic.slug}>
                <Link href={`/guides/${topic.slug}`} className={styles.card}>
                  <strong>{topic.title}</strong>
                  <span className={styles.cardSummary}>{topic.summary}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
