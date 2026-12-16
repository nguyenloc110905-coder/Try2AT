import Link from 'next/link';
import Logo from '../../components/Logo';

export default function RulesPage() {
  return (
    <div className="wrap narrow" style={{ paddingBlock: '3rem' }}>
      <Logo href="/" />
      <h1 className="h-page" style={{ marginTop: '1.5rem' }}>
        Academy Scope &amp; Rules of Engagement
      </h1>
      <p className="muted">
        Hands-on web security practice relies on clear boundaries. Please follow these four rules on
        every lab session.
      </p>
      <section className="panel">
        <ul className="checks">
          <li>
            <strong>Authorized targets only:</strong> Only test inside the isolated lab origin
            opened by clicking <em>Access the lab</em>. Never test the portal, authentication
            endpoints, or third-party websites.
          </li>
          <li>
            <strong>No flag sharing:</strong> Every flag is uniquely derived for your account via
            HMAC. Submitting another learner&apos;s flag will not grant credit.
          </li>
          <li>
            <strong>Use progressive hints responsibly:</strong> Hints L0–L3 guide you without
            spoiling the exploit; full writeups (L4) unlock after solving.
          </li>
          <li>
            <strong>Defensive mindset:</strong> Apply the techniques learned here exclusively to
            authorized environments and secure engineering.
          </li>
        </ul>
      </section>
      <p style={{ marginTop: '1.5rem' }}>
        <Link href="/labs" className="link-arrow">
          ← Back to All labs
        </Link>
      </p>
    </div>
  );
}
