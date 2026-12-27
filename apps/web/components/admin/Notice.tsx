export default function Notice({
  notice,
}: {
  notice: { tone: 'ok' | 'err'; text: string } | null;
}) {
  if (!notice) return null;
  return (
    <div
      className={notice.tone === 'err' ? 'notice err' : 'notice'}
      role="status"
      aria-live="polite"
    >
      {notice.text}
    </div>
  );
}
