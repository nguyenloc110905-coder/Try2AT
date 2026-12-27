import { localText } from '../lib/admin-vi';

export interface SkeletonProps {
  lines?: number;
  className?: string;
}

/** Placeholder shimmer skeleton displayed while content is loading. */
export default function Skeleton({ lines = 3, className = '' }: SkeletonProps) {
  return (
    <div
      className={`skeleton ${className}`.trim()}
      aria-busy="true"
      aria-label={localText('Loading...')}
    >
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="skeleton-line" />
      ))}
    </div>
  );
}
