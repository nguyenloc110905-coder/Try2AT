'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { DIFFICULTY_LABEL, type Difficulty, mergeTopicsWithLiveLabs } from '@/lib/topics';
import type { LabSummary } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import styles from './labs.module.css';

type StatusFilter = 'all' | 'live' | 'unsolved' | 'solved';

const DIFF_CLASS: Record<Difficulty, string> = {
  beginner: styles.diffBeginner,
  intermediate: styles.diffIntermediate,
  advanced: styles.diffAdvanced,
};

export default function LabsPage() {
  const { data, error, loading, reload } = useApi<LabSummary[]>('/labs');
  const [query, setQuery] = useState('');
  const [difficulty, setDifficulty] = useState<'all' | Difficulty>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const liveLabs = useMemo(() => data ?? [], [data]);
  const allSections = useMemo(() => mergeTopicsWithLiveLabs(liveLabs), [liveLabs]);

  const filteredSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allSections
      .map((sec) => {
        const topicMatches =
          !q ||
          sec.titleVi.toLowerCase().includes(q) ||
          sec.titleEn.toLowerCase().includes(q) ||
          sec.summary.toLowerCase().includes(q);

        const labs = sec.labs.filter((lab) => {
          if (difficulty !== 'all' && lab.difficulty !== difficulty) return false;
          if (statusFilter === 'live' && !lab.live) return false;
          if (statusFilter === 'solved' && !lab.solved) return false;
          if (statusFilter === 'unsolved' && (!lab.live || lab.solved)) return false;
          if (
            q &&
            !topicMatches &&
            !lab.title.toLowerCase().includes(q) &&
            !lab.summary.toLowerCase().includes(q)
          ) {
            return false;
          }
          return true;
        });

        return { ...sec, labs };
      })
      .filter((sec) => sec.labs.length > 0);
  }, [allSections, difficulty, query, statusFilter]);

  if (loading)
    return (
      <p className="muted" role="status">
        Đang tải danh sách chủ đề và lab…
      </p>
    );
  if (error)
    return (
      <div className="notice err" role="alert">
        {error.message}{' '}
        <button className="link" onClick={reload}>
          Thử lại
        </button>
      </div>
    );

  const solvedCount = liveLabs.filter((l) => l.solved).length;

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="h-page">Tất cả bài lab theo chủ đề</h1>
          <p className="muted">
            Đã giải {solvedCount}/{liveLabs.length} lab đang mở · {allSections.length} chủ đề bảo
            mật web.
          </p>
        </div>
      </div>

      <div className={styles.toolbar} role="search" aria-label="Lọc bài lab">
        <input
          type="search"
          className={styles.searchInput}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm theo chủ đề hoặc tên lab (ví dụ: SQL injection, IDOR, XSS…)"
          aria-label="Tìm theo chủ đề hoặc tên lab"
        />

        <div className={styles.filterGroup} role="group" aria-label="Lọc theo độ khó">
          {(['all', 'beginner', 'intermediate', 'advanced'] as const).map((level) => (
            <button
              key={level}
              type="button"
              className={`${styles.filterBtn} ${difficulty === level ? styles.filterBtnActive : ''}`}
              onClick={() => setDifficulty(level)}
            >
              {level === 'all' ? 'Mọi độ khó' : DIFFICULTY_LABEL[level]}
            </button>
          ))}
        </div>

        <div className={styles.filterGroup} role="group" aria-label="Lọc theo trạng thái">
          {(
            [
              ['all', 'Tất cả'],
              ['live', 'Mở được ngay'],
              ['unsolved', 'Chưa giải'],
              ['solved', 'Đã giải'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              className={`${styles.filterBtn} ${statusFilter === val ? styles.filterBtnActive : ''}`}
              onClick={() => setStatusFilter(val)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <nav className={styles.topicNav} aria-label="Nhảy nhanh tới chủ đề">
        {allSections.map((sec) => (
          <a key={sec.slug} href={`#${sec.slug}`} className={styles.topicChip}>
            {sec.liveCount > 0 && <span className={styles.liveDot} aria-label="Có lab đang mở" />}
            <span>{sec.titleEn}</span>
          </a>
        ))}
      </nav>

      {filteredSections.length === 0 ? (
        <div className="notice">
          Không tìm thấy lab nào khớp bộ lọc hiện tại. Thử xoá từ khoá hoặc chọn lại Mọi độ khó.
        </div>
      ) : (
        filteredSections.map((sec) => (
          <section
            key={sec.slug}
            id={sec.slug}
            aria-labelledby={`topic-${sec.slug}`}
            className={styles.topicSection}
          >
            <div className={styles.topicHead}>
              <div className={styles.topicTitleWrap}>
                <h2 id={`topic-${sec.slug}`} className={styles.topicTitle}>
                  {sec.titleVi}
                </h2>
                <span className={styles.topicEn}>{sec.titleEn}</span>
              </div>
              <span className="muted small">
                {sec.liveCount > 0
                  ? `${sec.solvedCount}/${sec.liveCount} đang mở đã giải`
                  : `${sec.labs.length} bài trong lộ trình`}
              </span>
            </div>
            <p className={styles.topicSummary}>{sec.summary}</p>
            <ul className={styles.labList}>
              {sec.labs.map((lab) => {
                const diffClass = DIFF_CLASS[lab.difficulty];
                if (lab.live) {
                  return (
                    <li key={lab.id}>
                      <Link href={`/labs/${lab.id}`} className={styles.labRow}>
                        <span className={`${styles.diffPill} ${diffClass}`}>
                          {DIFFICULTY_LABEL[lab.difficulty]}
                        </span>
                        <div className={styles.labBody}>
                          <strong className={styles.labTitle}>Lab: {lab.title}</strong>
                          <p className={styles.labDesc}>{lab.summary}</p>
                        </div>
                        <span
                          className={`${styles.statusPill} ${
                            lab.solved ? styles.statusSolved : styles.statusReady
                          }`}
                        >
                          {lab.solved ? 'Đã giải' : lab.started ? 'Đang làm' : 'Mở lab ngay'}
                        </span>
                      </Link>
                    </li>
                  );
                }

                return (
                  <li key={lab.id}>
                    <div className={`${styles.labRow} ${styles.labRowUpcoming}`}>
                      <span className={`${styles.diffPill} ${diffClass}`}>
                        {DIFFICULTY_LABEL[lab.difficulty]}
                      </span>
                      <div className={styles.labBody}>
                        <strong className={styles.labTitle}>Lab: {lab.title}</strong>
                        <p className={styles.labDesc}>{lab.summary}</p>
                      </div>
                      <span className={`${styles.statusPill} ${styles.statusUpcoming}`}>
                        Sắp ra mắt
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </>
  );
}
