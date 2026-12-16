export type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger';

export interface BadgeProps {
  label: string;
  tone?: BadgeTone;
}

const TONE_SYMBOL: Record<BadgeTone, string> = {
  neutral: '○',
  warning: '◐',
  success: '✓',
  danger: '✕',
};

/** Component huy hiệu trạng thái (chưa mở, đang làm, đã giải, đang hỏng), phân biệt được cả khi in đen trắng. */
export default function Badge({ label, tone = 'neutral' }: BadgeProps) {
  return (
    <span className={`badge badge-${tone}`} data-tone={tone}>
      <span className="badge-icon" aria-hidden="true">
        {TONE_SYMBOL[tone]}
      </span>
      <span>{label}</span>
    </span>
  );
}
