export interface SkeletonProps {
  lines?: number;
  className?: string;
}

/** Khung xương hiển thị khi dữ liệu đang tải. */
export default function Skeleton({ lines = 3, className = '' }: SkeletonProps) {
  return (
    <div className={`skeleton ${className}`.trim()} aria-busy="true" aria-label="Đang tải dữ liệu">
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="skeleton-line" />
      ))}
    </div>
  );
}
