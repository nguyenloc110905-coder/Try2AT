'use client';
import { EmptyState, PageSkeleton } from '../../../../components/ui';
import { DIFFICULTY } from '../../../../lib';
import type { FeedbackSummary } from '../../../../lib/types';
import { useApi } from '../../../../lib/use-api';

const SCALE = ['Rất dễ', 'Dễ', 'Vừa', 'Khó', 'Rất khó'];

export default function FeedbackPage() {
  const { data, error, loading } = useApi<FeedbackSummary[]>('/staff/feedback');
  if (loading) return <PageSkeleton rows={2} />;
  if (error || !data) return <div className="notice err" role="alert">{error?.message}</div>;
  return (
    <>
      <p className="muted lead-sm">Độ khó học viên cảm nhận, so với độ khó bạn khai báo trong <code>lab.yaml</code>. Đây là dữ liệu để hiệu chỉnh đề: bài nào "khai báo dễ mà học viên thấy khó" thì nên xem lại đề hoặc gợi ý.</p>
      {data.length === 0 ? <EmptyState title="Chưa có bài nào" /> : data.map((l) => {
        const max = Math.max(1, ...l.dist);
        return (
          <section key={l.labId} className="panel fb" aria-labelledby={`f-${l.labId}`}>
            <div className="row between"><h2 id={`f-${l.labId}`} className="h-panel">{l.title}</h2>
              <div className="tags">{l.declared && <span className={`tag d-${l.declared}`}>Khai báo: {DIFFICULTY[l.declared]}</span>}<span className="tag">{l.count} đánh giá</span>{l.avg !== null && <span className="tag">Trung bình {l.avg}/5</span>}</div></div>
            {l.count === 0 ? <p className="muted small">Chưa có đánh giá. Học viên chỉ đánh giá được sau khi giải xong.</p> : (
              <>
                <div className="dist" role="img" aria-label={`Phân bố: ${SCALE.map((s, i) => `${s} ${l.dist[i]}`).join(', ')}`}>
                  {l.dist.map((n, i) => <div key={i} className="dist-col"><span className="dist-n">{n}</span><span className="dist-bar" style={{ height: `${(n / max) * 56}px` }} /><span className="small muted">{SCALE[i]}</span></div>)}
                </div>
                {l.comments.length > 0 && <ul className="comments">{l.comments.map((c, i) => <li key={i}><strong>{c.user}</strong> <span className="pill">{SCALE[c.difficulty - 1]}</span><p className="small">{c.comment}</p></li>)}</ul>}
              </>
            )}
          </section>
        );
      })}
    </>
  );
}
