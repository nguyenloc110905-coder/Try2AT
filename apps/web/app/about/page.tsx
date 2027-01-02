import type { Metadata } from 'next';
import Link from 'next/link';
import PageTitle from '@/components/PageTitle';
import Logo from '../../components/Logo';

export const metadata: Metadata = {
  title: 'About',
  description:
    'Try2AT is a web security learning platform where learners practice on deliberately vulnerable, isolated lab apps.',
};

export default function AboutPage() {
  return (
    <main id="main-content" tabIndex={-1} className="wrap narrow" style={{ paddingBlock: '3rem' }}>
      <Logo href="/" />
      <PageTitle className="h-page" style={{ marginTop: '1.5rem' }} text="About Try2AT" />
      <p className="muted">
        Try2AT is a web security learning platform. It teaches how common web vulnerabilities work
        and how to fix them, through study guides and hands-on labs.
      </p>

      <section className="panel" aria-labelledby="about-labs-heading">
        <h2 id="about-labs-heading" className="h-panel">
          The labs are vulnerable on purpose
        </h2>
        <ul className="checks">
          <li>
            Each lab is a small practice application with a deliberate flaw, run in a sandbox of its
            own for the learner.
          </li>
          <li>
            The shops, customers, orders and accounts inside a lab are made up. Never enter a real
            password or real personal data there.
          </li>
          <li>
            What you learn may only be used on systems you own or are allowed to test. See the{' '}
            <Link href="/rules" className="link">
              Rules of Engagement
            </Link>
            .
          </li>
        </ul>
      </section>

      <section className="panel" aria-labelledby="about-account-heading">
        <h2 id="about-account-heading" className="h-panel">
          Your account
        </h2>
        <p className="muted small">
          Every lab is open to free accounts. Read what is stored, and how to export or delete it,
          in the{' '}
          <Link href="/privacy" className="link">
            Privacy Policy
          </Link>
          .
        </p>
      </section>

      <p className="small">
        <Link href="/contact" className="link">
          Contact
        </Link>{' '}
        ·{' '}
        <Link href="/terms" className="link">
          Terms
        </Link>
      </p>
    </main>
  );
}
