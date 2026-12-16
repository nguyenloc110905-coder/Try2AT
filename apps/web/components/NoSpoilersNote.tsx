import { NO_SPOILERS_COPY, type NoSpoilersCopy } from '../lib/no-spoilers-copy';

export interface NoSpoilersNoteProps {
  copy?: NoSpoilersCopy;
  headingId?: string;
  variant?: 'panel' | 'notice';
  className?: string;
}

/**
 * UXP-008: Ghi chú một đoạn giải thích vì sao không mở sẵn lời giải,
 * dùng để nhúng trên màn hình chào hoặc trang chi tiết lab.
 */
export default function NoSpoilersNote({
  copy = NO_SPOILERS_COPY,
  headingId = 'no-spoilers-heading',
  variant = 'panel',
  className = '',
}: NoSpoilersNoteProps) {
  const containerClass = [variant, className].filter(Boolean).join(' ');

  if (variant === 'notice') {
    return (
      <aside className={containerClass} role="note" aria-labelledby={headingId}>
        <h3 id={headingId} className="h-panel">
          {copy.title}
        </h3>
        <p className="small muted">{copy.body}</p>
      </aside>
    );
  }

  return (
    <section className={containerClass} aria-labelledby={headingId}>
      <h2 id={headingId} className="h-panel">
        {copy.title}
      </h2>
      <p className="muted">{copy.body}</p>
    </section>
  );
}
