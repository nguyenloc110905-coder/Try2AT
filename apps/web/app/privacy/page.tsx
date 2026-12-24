import type { Metadata } from 'next';
import PageTitle from '@/components/PageTitle';
import Link from 'next/link';
import Logo from '../../components/Logo';

export const metadata: Metadata = { title: 'Privacy Policy' };

export default function PrivacyPage() {
  return (
    <main id="main-content" tabIndex={-1} className="wrap narrow" style={{ paddingBlock: '3rem' }}>
      <Logo href="/" />
      <PageTitle
        className="h-page"
        style={{ marginTop: '1.5rem' }}
        text="Privacy Policy &amp; Data Minimization"
      />
      <p className="muted">
        Try2AT Web Security Academy follows strict data minimization. We store only the minimum
        learning telemetry needed to authenticate your account, run isolated security sandboxes,
        verify dynamic per-user flags, and render your progress and certificates.
      </p>

      <section className="panel" aria-labelledby="privacy-stored-heading">
        <h2 id="privacy-stored-heading" className="h-panel">
          1. Exact data stored (Schema v4)
        </h2>
        <ul className="checks">
          <li>
            <strong>Account profile:</strong> display name, optional public handle, bio, avatar URL,
            leaderboard opt-in preference (<code>showOnLeaderboard</code>), weekly goal, bookmarks,
            and Rules of Engagement acceptance timestamp/version.
          </li>
          <li>
            <strong>Federated sign-in links:</strong> provider subject identifier (Google, GitHub,
            Facebook, or Email via Firebase Auth). We never store raw OAuth access tokens or
            plaintext passwords.
          </li>
          <li>
            <strong>Learning telemetry:</strong> lab open/solve timestamps, active study minutes,
            hint unlock levels, reflection notes, non-reversible flag submission logs, and issued
            Learning Path certificates.
          </li>
          <li>
            <strong>Security state:</strong> active session metadata (for revocation in{' '}
            <Link href="/profile" className="link">
              Profile
            </Link>
            ) and SHA-256 hashes of optional API tokens.
          </li>
        </ul>
      </section>

      <section className="panel" aria-labelledby="privacy-visibility-heading">
        <h2 id="privacy-visibility-heading" className="h-panel">
          2. Who can view your data
        </h2>
        <ul className="checks">
          <li>
            <strong>You:</strong> Full access to view, export, or permanently delete your account
            records at any time.
          </li>
          <li>
            <strong>Instructors &amp; Staff:</strong> In managed cohorts, authorized instructors can
            view learner progress, <strong>reflection notes</strong>,{' '}
            <strong>flag submission history</strong>, and{' '}
            <strong>rules acceptance timestamps</strong> to provide coaching and verify academic
            integrity.
          </li>
          <li>
            <strong>Public visitors:</strong> Can view only what you explicitly opt into publishing
            — your Hall of Fame entry (off unless enabled), public portfolio{' '}
            <code>/u/&lt;handle&gt;</code>, and certificate verification pages{' '}
            <code>/verify/&lt;certId&gt;</code>.
          </li>
        </ul>
      </section>

      <section className="panel" aria-labelledby="privacy-cookies-heading">
        <h2 id="privacy-cookies-heading" className="h-panel">
          3. Cookie disclosure (zero ad-tracking)
        </h2>
        <p className="muted small">
          Try2AT sets <strong>strictly essential cookies only</strong>: an <code>HttpOnly</code>{' '}
          signed session cookie (<code>__Host-psess</code>, <code>SameSite=Lax</code>) for portal
          authentication and an isolated lab-origin session cookie to bind your private Class A
          SQLite tenant. We use <strong>zero advertising cookies</strong>, zero cross-site trackers,
          and zero third-party behavioral analytics pixels.
        </p>
      </section>

      <section className="panel" aria-labelledby="privacy-retention-heading">
        <h2 id="privacy-retention-heading" className="h-panel">
          4. Retention windows &amp; GDPR controls
        </h2>
        <ul className="checks">
          <li>
            <strong>Ephemeral sandboxes &amp; sessions:</strong> Class B containers reap after idle
            expiration (30–60 min), Class A tenant SQLite files reset/expire within 24 hours, and
            login sessions expire after 7 days (or immediately on logout).
          </li>
          <li>
            <strong>Logs &amp; history:</strong> Application logs expire after 30–90 days, flag
            submission logs after 180 days, and reflection notes after 365 days of inactivity.
          </li>
          <li>
            <strong>GDPR Export &amp; Permanent Deletion:</strong> From your{' '}
            <Link href="/profile" className="link">
              Account &amp; Profile
            </Link>{' '}
            page, you can download a complete JSON archive of all stored records (
            <code>GET /api/me/export</code>) or permanently erase your account and all associated
            collections via two-step confirmation (<code>DELETE /api/me</code>).
          </li>
        </ul>
      </section>

      <nav
        aria-label="Legal navigation"
        className="row"
        style={{ marginTop: '1.5rem', gap: '1.25rem', flexWrap: 'wrap' }}
      >
        <Link href="/rules" className="link">
          Rules of Engagement
        </Link>
        <Link href="/terms" className="link">
          Terms of Service &amp; Licenses
        </Link>
        <Link href="/labs" className="link-arrow">
          ← Back to All labs
        </Link>
      </nav>
    </main>
  );
}
