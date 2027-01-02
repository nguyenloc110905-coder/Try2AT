import type { Metadata } from 'next';
import Link from 'next/link';
import PageTitle from '@/components/PageTitle';
import Logo from '../../components/Logo';
import { CONTACT_EMAIL } from '../../lib';

export const metadata: Metadata = {
  title: 'Contact',
  description: 'How to reach Try2AT about your account, a lab, or a security problem.',
};

export default function ContactPage() {
  return (
    <main id="main-content" tabIndex={-1} className="wrap narrow" style={{ paddingBlock: '3rem' }}>
      <Logo href="/" />
      <PageTitle className="h-page" style={{ marginTop: '1.5rem' }} text="Contact" />
      {CONTACT_EMAIL && (
        <p>
          Email:{' '}
          <a href={`mailto:${CONTACT_EMAIL}`} className="link">
            {CONTACT_EMAIL}
          </a>
        </p>
      )}

      <section className="panel" aria-labelledby="contact-lab-heading">
        <h2 id="contact-lab-heading" className="h-panel">
          A problem with a lab
        </h2>
        <p className="muted small">
          Sign in, open the lab and use <strong>Report lab issue</strong> on its page.
        </p>
      </section>

      <section className="panel" aria-labelledby="contact-security-heading">
        <h2 id="contact-security-heading" className="h-panel">
          A security problem in Try2AT itself
        </h2>
        <p className="muted small">
          The flaws inside the labs are intended. If you find one in the platform (accounts, the
          portal or this website), report it privately and do not open other people&apos;s data.
        </p>
      </section>

      <p className="small">
        <Link href="/about" className="link">
          About
        </Link>{' '}
        ·{' '}
        <Link href="/privacy" className="link">
          Privacy
        </Link>
      </p>
    </main>
  );
}
