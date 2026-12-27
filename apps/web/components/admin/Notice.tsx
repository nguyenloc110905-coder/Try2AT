'use client';
import { useEffect, useRef } from 'react';

/** Outcome of the last change. It scrolls into view, because the button is often far below it. */
export default function Notice({
  notice,
}: {
  notice: { tone: 'ok' | 'err'; text: string } | null;
}) {
  const box = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (notice) box.current?.scrollIntoView({ block: 'nearest' });
  }, [notice]);

  if (!notice) return null;
  return (
    <div
      ref={box}
      className={notice.tone === 'err' ? 'notice err' : 'notice'}
      role={notice.tone === 'err' ? 'alert' : 'status'}
      style={{ scrollMarginTop: 100 }}
    >
      {notice.text}
    </div>
  );
}
