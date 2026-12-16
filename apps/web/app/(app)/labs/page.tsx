'use client';
import Link from 'next/link';
import type { LabSummary } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { UI_LABELS, UI_MESSAGES } from '@/lib/ux-copy';

export default function LabsPage() {
  const { data, error, loading, reload } = useApi<LabSummary[]>('/labs');
  if (loading) {
    return (
      <p className="muted" role="status" aria-live="polite" aria-busy="true">
        {UI_MESSAGES.loadingLabs}
      </p>
    );
  }
  if (error) {
    return (
      <div className="notice err" role="alert">
        {error.message || UI_MESSAGES.errorLabsFallback}{' '}
        <button type="button" className="link" onClick={reload}>
          {UI_LABELS.reloadLabs}
        </button>
      </div>
    );
  }
  const labs = data ?? [];
  const chapters = [...new Set(labs.map((l) => l.chapter))].sort((a, b) => a - b);
  const solved = labs.filter((l) => l.solved).length;

  return (
    <>
      <div className="page-head">
        <h1 className="h-page">Bài thực hành</h1>
        <p className="muted">
          Đã giải {solved}/{labs.length} lab đang mở.
        </p>
      </div>
      {labs.length === 0 && (
        <div className="empty-state" role="status">
          <h2>{UI_MESSAGES.emptyLabsTitle}</h2>
          <p className="muted">{UI_MESSAGES.emptyLabsDescription}</p>
          <Link href="/home" className="btn btn-ghost">
            {UI_LABELS.backToHome}
          </Link>
        </div>
      )}
      {chapters.map((c) => (
        <section key={c} aria-labelledby={`ch${c}`} className="chap">
          <h2 id={`ch${c}`} className="h-chap">
            Chương {c}
          </h2>
          <ul className="labs">
            {labs
              .filter((l) => l.chapter === c)
              .map((l) => (
                <li key={l.id}>
                  <Link href={`/labs/${l.id}`} className="lab-row">
                    <div>
                      <strong>{l.title}</strong>
                      <div className="tags">
                        {l.mode === 'capstone' ? (
                          <span className="tag">{UI_LABELS.capstoneLabel}</span>
                        ) : (
                          l.tags.map((t) => (
                            <span className="tag" key={t}>
                              {t}
                            </span>
                          ))
                        )}
                      </div>
                    </div>
                    <span className={l.solved ? 'pill on' : 'pill'}>
                      {l.solved ? 'Đã giải' : l.started ? 'Đang làm' : 'Chưa bắt đầu'}
                    </span>
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </>
  );
}
