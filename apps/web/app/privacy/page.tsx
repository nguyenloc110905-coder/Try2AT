import Link from 'next/link';
import Logo from '../../components/Logo';

export default function PrivacyPage() {
  return (
    <div className="wrap narrow" style={{ paddingBlock: '3rem' }}>
      <Logo href="/" />
      <h1 className="h-page" style={{ marginTop: '1.5rem' }}>
        Privacy Policy
      </h1>
      <p className="muted">
        Try2AT stores only the minimum learning telemetry required to run isolated web security
        labs, verify dynamic per-user flags, and display your personal progress.
      </p>
      <section className="panel">
        <h2 className="h-panel">What we store</h2>
        <ul className="checks">
          <li>Profile fields you provide (display name, optional handle, bio, preferences).</li>
          <li>Lab progress timestamps, active minutes, bookmarks, and earned certificates.</li>
          <li>Flag submission logs and reflection notes used for progressive hints.</li>
          <li>
            Optional federated sign-in link (Google, GitHub, Facebook, or Email via Firebase).
          </li>
        </ul>
      </section>
      <section className="panel">
        <h2 className="h-panel">Your control</h2>
        <p className="muted small">
          From your{' '}
          <Link href="/profile" className="link">
            Account &amp; Profile
          </Link>{' '}
          page, you can hide your profile from the Hall of Fame leaderboard, export all stored
          records as JSON, or permanently delete your account at any time.
        </p>
      </section>
      <p style={{ marginTop: '1.5rem' }}>
        <Link href="/labs" className="link-arrow">
          ← Back to All labs
        </Link>
      </p>
    </div>
  );
}
