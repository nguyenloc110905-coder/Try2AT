import type { Metadata } from 'next';
import PageTitle from '@/components/PageTitle';
import Link from 'next/link';
import Logo from '../../components/Logo';

export const metadata: Metadata = { title: 'Terms of Service' };

export default function TermsPage() {
  return (
    <main id="main-content" tabIndex={-1} className="wrap narrow" style={{ paddingBlock: '3rem' }}>
      <Logo href="/" />
      <PageTitle
        className="h-page"
        style={{ marginTop: '1.5rem' }}
        text="Terms of Service &amp; Open-Source Notices"
      />
      <p className="muted">
        These Terms govern your access to Try2AT Web Security Academy, its isolated practice
        sandboxes, educational curriculum, and open-source software components.
      </p>

      <section className="panel" aria-labelledby="terms-scope-heading">
        <h2 id="terms-scope-heading" className="h-panel">
          1. Educational Sandbox License &amp; Authorized Scope
        </h2>
        <ul className="checks">
          <li>
            <strong>Authorized sandbox use only:</strong> Try2AT grants you a revocable,
            non-transferable license to practice security testing strictly inside the isolated lab
            instances launched from your account.
          </li>
          <li>
            <strong>Prohibition on unauthorized targets:</strong> You agree never to apply exploit
            techniques practiced on Try2AT against the Academy Portal itself, other learners&apos;
            instances, or any external third-party system without explicit prior written
            authorization.
          </li>
          <li>
            <strong>Rules of Engagement:</strong> Use of all labs is conditioned on reading and
            accepting the{' '}
            <Link href="/rules" className="link">
              Academy Scope &amp; Rules of Engagement
            </Link>
            .
          </li>
        </ul>
      </section>

      <section className="panel" aria-labelledby="terms-accounts-heading">
        <h2 id="terms-accounts-heading" className="h-panel">
          2. Accounts, Integrity &amp; Privacy
        </h2>
        <ul className="checks">
          <li>
            <strong>Personal accountability:</strong> Keep your sign-in credentials, session
            cookies, and API tokens private. Do not submit flags derived for another learner&apos;s
            account.
          </li>
          <li>
            <strong>Privacy &amp; data portability:</strong> Personal data handling, retention
            windows, instructor visibility, and GDPR export/deletion rights are detailed in our{' '}
            <Link href="/privacy" className="link">
              Privacy Policy
            </Link>
            .
          </li>
          <li>
            <strong>Service availability:</strong> Lab instances are ephemeral and may be reset or
            reaped during idle cleanup or scheduled maintenance.
          </li>
        </ul>
      </section>

      <section className="panel" aria-labelledby="terms-oss-heading">
        <h2 id="terms-oss-heading" className="h-panel">
          3. Intellectual Property &amp; Open-Source Attribution
        </h2>
        <p className="muted small">
          The Try2AT platform source code and original lab curriculum are released under the{' '}
          <strong>MIT License</strong>. All brand emblems and illustrations are original local SVGs,
          all lab seed records are 100% synthetic fictional personas using reserved{' '}
          <code>.local</code>/<code>.corp</code> domains, and runtime dependencies are audited
          against permissive open-source licenses (MIT, ISC, BSD, Apache-2.0): including Next.js,
          React, Express, SQLite, Zod, YAML, and Firebase SDKs.
        </p>
      </section>

      <section className="panel" aria-labelledby="terms-disclaimer-heading">
        <h2 id="terms-disclaimer-heading" className="h-panel">
          4. Educational Disclaimer
        </h2>
        <p className="muted small">
          All materials are provided &ldquo;as is&rdquo; for defensive engineering education and
          authorized security assessment training. Learners are solely responsible for complying
          with applicable local and international computer security laws.
        </p>
      </section>

      <nav
        aria-label="Legal navigation"
        className="row"
        style={{ marginTop: '1.5rem', gap: '1.25rem', flexWrap: 'wrap' }}
      >
        <Link href="/rules" className="link">
          Rules of Engagement
        </Link>
        <Link href="/privacy" className="link">
          Privacy Policy
        </Link>
        <Link href="/profile" className="link">
          Account &amp; GDPR Controls
        </Link>
        <Link href="/labs" className="link-arrow">
          ← Back to All labs
        </Link>
      </nav>
    </main>
  );
}
