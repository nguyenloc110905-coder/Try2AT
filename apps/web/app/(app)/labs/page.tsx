'use client';
import Link from 'next/link';
import Badge from '@/components/Badge';
import type { LabSummary, Me } from '@/lib/types';
import { useApi } from '@/lib/use-api';

export default function LabsPage() {
  const { data, error, loading, reload } = useApi<LabSummary[]>('/labs');
  const { data: me } = useApi<Me>('/me');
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
  const isStaff = me?.role === 'staff';
  // PAG-007: chỉ giảng viên thấy lab chưa xuất bản (kèm nhãn Nháp); người học luôn bị ẩn.
  const labs = (data ?? []).filter((l) => isStaff || l.published !== false);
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
        <div className="notice">Chưa có lab nào đang mở. Quay lại sau nhé.</div>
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
                      <div className="row">
                        <strong>{l.title}</strong>
                        {isStaff && l.published === false && <Badge label="Nháp" tone="warning" />}
                      </div>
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
              ))}
          </ul>
        </section>
      ))}
    </>
  );
}
