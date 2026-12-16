'use client';
import Link from 'next/link';
import EmptyState from '@/components/EmptyState';
import type { LabSummary } from '@/lib/types';
import { useApi } from '@/lib/use-api';

export default function LabsPage() {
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
        <EmptyState
          title="Chưa có lab nào đang mở"
          description="Khi giảng viên xuất bản lab mới, danh sách sẽ hiển thị tại đây. Bạn có thể xem lại nội quy thực hành trong lúc chờ."
          actionLabel="Về trang chủ"
          actionHref="/home"
        />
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
                </li>
              ))}
          </ul>
        </section>
      ))}
    </>
  );
}
