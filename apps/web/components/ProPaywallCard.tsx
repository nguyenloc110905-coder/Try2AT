'use client';
import Link from 'next/link';

export interface ProPaywallCardProps {
  labTitle?: string;
  compact?: boolean;
}

export default function ProPaywallCard({ labTitle, compact = false }: ProPaywallCardProps) {
  return (
    <section
      className={`pro-paywall-card${compact ? ' pro-paywall-card-compact' : ''}`}
      role="region"
      aria-labelledby="pro-paywall-heading"
    >
      <div className="pro-paywall-head">
        <span className="pill-pro">PRO</span>
        <span className="muted small">Try2AT Pro Plan</span>
      </div>
      <h2 id="pro-paywall-heading" className="pro-paywall-title">
        Pro Plan Required
      </h2>
      <p className="muted pro-paywall-desc">
        {labTitle ? (
          <>
            <strong>{labTitle}</strong> is a Practitioner/Expert interactive lab included with
            Try2AT Pro.
          </>
        ) : (
          'This Practitioner/Expert interactive lab requires an active Try2AT Pro subscription.'
        )}
      </p>
      <ul className="pro-paywall-list">
        <li>All Practitioner &amp; Expert interactive labs</li>
        <li>Intruder-Lite Range Runner &amp; batch testing</li>
        <li>Verifiable Learning Path PDF Certificates</li>
      </ul>
      <div className="pro-paywall-actions">
        <Link href="/billing" className="btn btn-primary">
          Upgrade to Pro →
        </Link>
        <Link href="/labs" className="btn btn-ghost">
          Back to Labs
        </Link>
      </div>
    </section>
  );
}
