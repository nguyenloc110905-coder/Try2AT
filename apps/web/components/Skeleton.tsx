export type SkeletonVariant = 'lines' | 'card' | 'lab-row' | 'panel';

export interface SkeletonProps {
  lines?: number;
  variant?: SkeletonVariant;
  className?: string;
}

/** DSN-027: Khung xương khớp hình dạng nội dung thật (dòng, thẻ, hàng lab, panel) để tránh nhảy bố cục. */
export default function Skeleton({ lines = 3, variant = 'lines', className = '' }: SkeletonProps) {
  if (variant === 'lab-row') {
    return (
      <div
        className={`skeleton skeleton-lab-row ${className}`.trim()}
        aria-busy="true"
        aria-label="Đang tải danh sách bài lab"
      >
        <div className="skeleton-col">
          <div className="skeleton-line skeleton-title" />
          <div className="skeleton-line skeleton-sub" />
        </div>
        <div className="skeleton-pill" />
      </div>
    );
  }

  if (variant === 'card' || variant === 'panel') {
    return (
      <div
        className={`skeleton skeleton-${variant} ${className}`.trim()}
        aria-busy="true"
        aria-label="Đang tải nội dung"
      >
        <div className="skeleton-line skeleton-title" />
        {Array.from({ length: Math.max(1, lines - 1) }, (_, i) => (
          <div key={i} className="skeleton-line" />
        ))}
      </div>
    );
  }

  return (
    <div className={`skeleton ${className}`.trim()} aria-busy="true" aria-label="Đang tải dữ liệu">
      {Array.from({ length: lines }, (_, i) => (
        <div
          key={i}
          className={`skeleton-line ${i === lines - 1 ? 'skeleton-short' : ''}`.trim()}
        />
      ))}
    </div>
  );
}
