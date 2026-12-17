export interface ProgressBarProps {
  value: number;
  max?: number;
  label?: string;
}

/** Thanh tiến trình chuẩn ARIA hiển thị phần trăm hoàn thành. */
export default function ProgressBar({ value, max = 100, label }: ProgressBarProps) {
  const safeMax = max > 0 ? max : 100;
  const clamped = Math.max(0, Math.min(value, safeMax));
  const pct = Math.round((clamped / safeMax) * 100);

  return (
    <div className="progress-wrap">
      {label && (
        <div className="progress-head">
          <span className="progress-label">{label}</span>
          <span className="progress-pct muted">{pct}%</span>
        </div>
      )}
      <div
        className="progress-track"
        role="progressbar"
        aria-label={label ?? 'Progress'}
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={safeMax}
      >
        <div className="progress-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
