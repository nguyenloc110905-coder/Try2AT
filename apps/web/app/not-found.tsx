import Link from 'next/link';

/** Global 404 page with calm 3-part guidance and clear navigation options. */
export default function NotFound() {
  return (
    <main id="main-content" tabIndex={-1} className="wrap error-page">
      <p className="eyebrow">404 · Page not found</p>
      <h1 className="h-page">This route does not exist</h1>
      <p className="muted">
        <strong>Why:</strong> The lab, learning path, or page URL may have moved or contain a typo.
      </p>
      <p className="muted">
        <strong>Next step:</strong> Browse All labs or return to your Dashboard to continue
        training.
      </p>
      <div className="row" style={{ marginTop: 8 }}>
        <Link href="/labs" className="btn btn-primary">
          Browse All labs
        </Link>
        <Link href="/home" className="btn btn-ghost">
          Back to Dashboard
        </Link>
      </div>
    </main>
  );
}
