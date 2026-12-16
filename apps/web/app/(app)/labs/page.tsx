'use client';
import Link from 'next/link';
import { useState } from 'react';
import type { LabSummary } from '@/lib/types';
import { useApi } from '@/lib/use-api';

function lockExplanation(lab: LabSummary): string {
  if (lab.lockReason) return lab.lockReason;
  return lab.chapter > 1
    ? `Hoàn thành bài thi cuối chương ${lab.chapter - 1} để mở khoá lab này.`
    : 'Lab này chưa đủ điều kiện mở khoá.';
}

export default function LabsPage() {
  const { data, error, loading, reload } = useApi<LabSummary[]>('/labs');
  const [expandedLockId, setExpandedLockId] = useState<string | null>(null);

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
        <button type="button" className="link" onClick={reload}>
          Thử lại
        </button>
      </div>
    );
  const labs = data ?? [];
  const chapters = [...new Set(labs.map((l) => l.chapter))].sort((a, b) => a - b);
  const solved = labs.filter((l) => l.solved).length;

  return (
    <>
      <div className="page-head">
        <h1 className="h-page">Bài thực hành</h1>
        <p className="muted">
          Đã giải {solved}/{labs.length} bài đang mở.
        </p>
      </div>
      {labs.length === 0 && (
        <div className="notice">Chưa có bài nào đang mở. Quay lại sau nhé.</div>
      )}
      {chapters.map((c) => (
        <section key={c} aria-labelledby={`ch${c}`} className="chap">
          <h2 id={`ch${c}`} className="h-chap">
            Chương {c}
          </h2>
          <ul className="labs">
            {labs
              .filter((l) => l.chapter === c)
              .map((l) => {
                if (l.locked) {
                  const reason = lockExplanation(l);
                  const open = expandedLockId === l.id;
                  return (
                    <li key={l.id}>
                      <div
                        className="lab-row"
                        aria-disabled="true"
                        title={reason}
                        onClick={() => setExpandedLockId(open ? null : l.id)}
                      >
                        <div>
                          <strong>{l.title}</strong>
                          <div className="tags">
                            {l.mode === 'capstone' ? (
                              <span className="tag">Bài thi cuối chương</span>
                            ) : (
                              l.tags.map((t) => (
                                <span className="tag" key={t}>
                                  {t}
                                </span>
                              ))
                            )}
                          </div>
                          {open && (
                            <p className="small muted" role="note">
                              Điều kiện mở: {reason}
                            </p>
                          )}
                        </div>
                        <span className="pill">Chưa mở khoá</span>
                      </div>
                    </li>
                  );
                }
                return (
                  <li key={l.id}>
                    <Link href={`/labs/${l.id}`} className="lab-row">
                      <div>
                        <strong>{l.title}</strong>
                        <div className="tags">
                          {l.mode === 'capstone' ? (
                            <span className="tag">Bài thi cuối chương</span>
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
                );
              })}
          </ul>
        </section>
      ))}
    </>
  );
}
