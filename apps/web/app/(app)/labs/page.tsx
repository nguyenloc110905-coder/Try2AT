'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import ProgressBar from '@/components/ProgressBar';
import type { LabSummary } from '@/lib/types';
import { useApi } from '@/lib/use-api';

function LabsContent() {
  const router = useRouter();
  const search = useSearchParams();
  const statusFilter = search.get('status') ?? 'all';
  const { data, error, loading, reload } = useApi<LabSummary[]>('/labs');

  if (loading)
    return (
      <p className="muted" role="status">
        Đang tải…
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

  const allLabs = data ?? [];
  const labs = allLabs.filter((l) => {
    if (statusFilter === 'solved') return l.solved;
    if (statusFilter === 'in_progress') return !l.solved && l.started;
    if (statusFilter === 'unstarted') return !l.solved && !l.started;
    return true;
  });
  const chapters = [...new Set(labs.map((l) => l.chapter))].sort((a, b) => a - b);
  const solved = allLabs.filter((l) => l.solved).length;

  function setStatus(next: string) {
    const qs = next === 'all' ? '/labs' : `/labs?status=${encodeURIComponent(next)}`;
    router.replace(qs);
  }

  return (
    <>
      <div className="page-head">
        <h1 className="h-page">Bài thực hành</h1>
        <p className="muted">
          Đã giải {solved}/{allLabs.length} bài đang mở.
        </p>
      </div>
      <div className="row" role="group" aria-label="Lọc trạng thái">
        {[
          ['all', 'Tất cả'],
          ['in_progress', 'Đang làm'],
          ['solved', 'Đã giải'],
          ['unstarted', 'Chưa bắt đầu'],
        ].map(([val, label]) => (
          <button
            key={val}
            type="button"
            className={statusFilter === val ? 'btn btn-primary' : 'btn btn-ghost'}
            onClick={() => setStatus(val)}
          >
            {label}
          </button>
        ))}
      </div>
      {labs.length === 0 && (
        <div className="notice">Chưa có bài nào khớp bộ lọc. Quay lại sau nhé.</div>
      )}
      {chapters.map((c) => {
        const chLabs = allLabs.filter((l) => l.chapter === c);
        const chSolved = chLabs.filter((l) => l.solved).length;
        return (
          <section key={c} aria-labelledby={`ch${c}`} className="chap">
            <h2 id={`ch${c}`} className="h-chap">
              Chương {c}
            </h2>
            <ProgressBar
              value={chSolved}
              max={chLabs.length || 1}
              label={`Chương ${c}: ${chSolved}/${chLabs.length} bài`}
            />
            <ul className="labs">
              {labs
                .filter((l) => l.chapter === c)
                .map((l) => {
                  const locked = Boolean((l as LabSummary & { locked?: boolean }).locked);
                  return (
                    <li key={l.id}>
                      {locked ? (
                        <div className="lab-row muted" aria-disabled="true">
                          <div>
                            <strong>{l.title}</strong>
                            <p className="small muted">
                              Cần giải xong bài tổng hợp của chương trước để mở khoá.
                            </p>
                          </div>
                          <span className="pill">Đang khoá</span>
                        </div>
                      ) : (
                        <Link href={`/labs/${l.id}`} className="lab-row">
                          <div>
                            <strong>{l.title}</strong>
                            <div className="tags">
                              {l.mode === 'capstone' ? (
                                <span className="tag">Bài tổng hợp</span>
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
                      )}
                    </li>
                  );
                })}
            </ul>
          </section>
        );
      })}
    </>
  );
}

export default function LabsPage() {
  return (
    <Suspense fallback={<p className="muted">Đang tải…</p>}>
      <LabsContent />
    </Suspense>
  );
}
