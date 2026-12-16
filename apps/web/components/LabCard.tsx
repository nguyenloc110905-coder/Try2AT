import Badge, { type BadgeTone } from './Badge';
import Card from './Card';
import type { LabSummary } from '../lib/types';

export interface LabCardItem extends LabSummary {
  locked?: boolean;
  lockReason?: string;
  healthy?: boolean;
  published?: boolean;
}

function resolveStatus(lab: LabCardItem): { label: string; tone: BadgeTone } {
  if (lab.healthy === false) return { label: 'Đang hỏng', tone: 'danger' };
  if (lab.locked) return { label: 'Chưa mở khoá', tone: 'neutral' };
  if (lab.solved) return { label: 'Đã giải', tone: 'success' };
  if (lab.started) return { label: 'Đang làm', tone: 'warning' };
  return { label: 'Chưa mở', tone: 'neutral' };
}

/** PAG-003: Thẻ lab hiển thị tiêu đề, chương và trạng thái rõ ràng. */
export default function LabCard({ lab }: { lab: LabCardItem }) {
  const status = resolveStatus(lab);
  const disabled = Boolean(lab.locked || lab.healthy === false);

  return (
    <Card
      href={disabled ? undefined : `/labs/${lab.id}`}
      className={`lab-row ${disabled ? 'is-locked' : ''}`.trim()}
    >
      <div>
        <div className="small muted">Chương {lab.chapter}</div>
        <strong>{lab.title}</strong>
        <div className="tags">
          {lab.published === false && <span className="tag">Nháp</span>}
          {lab.mode === 'capstone' ? (
            <span className="tag">Bài thi cuối chương</span>
          ) : (
            lab.tags.map((t) => (
              <span className="tag" key={t}>
                {t}
              </span>
            ))
          )}
        </div>
        {lab.locked && lab.lockReason && <p className="small muted">{lab.lockReason}</p>}
      </div>
      <Badge label={status.label} tone={status.tone} />
    </Card>
  );
}
