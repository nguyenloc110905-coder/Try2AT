'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import Skeleton from '../../../components/Skeleton';
import { fetchPublicCertificate } from '../../../lib/api';
import type { PublicCertificateResponse } from '../../../lib/types';
import styles from './verify.module.css';

export default function VerifyCertificatePage() {
  const params = useParams<{ certId: string }>();
  const certId = typeof params?.certId === 'string' ? params.certId : '';

  const [cert, setCert] = useState<PublicCertificateResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!certId) {
      setLoading(false);
      setNotFound(true);
      return;
    }
    let active = true;
    setLoading(true);
    setNotFound(false);
    fetchPublicCertificate(certId)
      .then((res) => {
        if (!active) return;
        setCert(res);
      })
      .catch(() => {
        if (!active) return;
        setCert(null);
        setNotFound(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [certId]);

  const handleCopy = async () => {
    try {
      const url = typeof window !== 'undefined' ? window.location.href : `/verify/${certId}`;
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className={styles.page}>
      <header className={styles.topbar}>
        <div className={styles.topbarInner}>
          <Link href="/" className={styles.brand}>
            <span className={styles.brandDot} aria-hidden="true" />
            <span>Try2AT Web Security Academy</span>
          </Link>
          <div className="row">
            <Link href="/login" className="btn btn-ghost">
              Academy Sign In
            </Link>
          </div>
        </div>
      </header>

      <main className={styles.container}>
        {loading ? (
          <Skeleton lines={8} />
        ) : notFound || !cert ? (
          <section className={styles.notFoundCard} aria-labelledby="unverified-title">
            <div
              style={{
                display: 'inline-block',
                padding: '0.25rem 0.75rem',
                borderRadius: '999px',
                fontSize: '0.76rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.07em',
                color: '#f87171',
                background: 'rgba(248, 113, 113, 0.12)',
                border: '1px solid rgba(248, 113, 113, 0.35)',
                marginBottom: '0.8rem',
              }}
            >
              Credential Not Found
            </div>
            <h1 id="unverified-title" style={{ fontSize: '1.75rem', marginBottom: '0.6rem' }}>
              Unable to verify credential
            </h1>
            <p className="muted" style={{ maxWidth: '50ch', margin: '0 auto 1.4rem' }}>
              No Try2AT Web Security Academy certificate matches ID{' '}
              <code style={{ color: 'var(--fg)' }}>{certId || '(empty)'}</code>. Check the link for
              typos or ask the credential holder to share their official verification URL.
            </p>
            <Link href="/welcome" className="btn btn-primary">
              Explore Try2AT Academy
            </Link>
          </section>
        ) : (
          <article className={styles.card} aria-labelledby="cert-heading">
            <div className={styles.cardTop}>
              <div>
                <div className={styles.verifiedPill}>
                  <span aria-hidden="true">✓</span>
                  <span>Verified Credential</span>
                </div>
                <h1 id="cert-heading" style={{ fontSize: '1.65rem', marginBottom: '0.35rem' }}>
                  Official Certificate of Achievement
                </h1>
                <p className="muted small" style={{ margin: 0 }}>
                  Issued by <strong>{cert.issuer}</strong> · Public Registry Attestation
                </p>
              </div>

              <div className={styles.sealWrap} aria-label="Gold verification seal">
                <svg width="86" height="86" viewBox="0 0 86 86" role="img" aria-label="Gold Seal">
                  <polygon
                    points="43,4 76,23 76,63 43,82 10,63 10,23"
                    fill="rgba(251,191,36,0.14)"
                    stroke="#fbbf24"
                    strokeWidth="2.5"
                  />
                  <polygon
                    points="43,12 69,27 69,59 43,74 17,59 17,27"
                    fill="none"
                    stroke="rgba(251,191,36,0.55)"
                    strokeWidth="1.2"
                  />
                  <path
                    d="M31 44 L39 52 L56 34"
                    fill="none"
                    stroke="#5eead4"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    letterSpacing: '0.09em',
                    color: '#fbbf24',
                  }}
                >
                  GOLD SEAL
                </span>
              </div>
            </div>

            <div className={styles.recipientLabel}>Awarded To</div>
            <div className={styles.recipientName}>{cert.recipientName}</div>
            {cert.recipientHandle && <div className={styles.handle}>@{cert.recipientHandle}</div>}

            <div className={styles.pathBanner}>
              <div className={styles.metaLabel}>Completed Learning Path</div>
              <div className={styles.pathTitle}>{cert.pathTitle}</div>
              <p className="muted small" style={{ margin: '0.35rem 0 0' }}>
                Successfully demonstrated hands-on exploitation and verification across all{' '}
                <strong>{cert.solvedCount}</strong> live practical security labs in this track.
              </p>
            </div>

            <div className={styles.metaGrid}>
              <div className={styles.metaItem}>
                <div className={styles.metaLabel}>Credential ID</div>
                <div className={styles.metaValue} style={{ fontFamily: 'var(--mono)' }}>
                  {cert.certId}
                </div>
              </div>
              <div className={styles.metaItem}>
                <div className={styles.metaLabel}>Issue Date</div>
                <div className={styles.metaValue}>
                  {new Date(cert.issuedAt).toLocaleDateString('en-US', {
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                  })}
                </div>
              </div>
              <div className={styles.metaItem}>
                <div className={styles.metaLabel}>Labs Verified</div>
                <div className={styles.metaValue}>{cert.solvedCount} Live Labs</div>
              </div>
              <div className={styles.metaItem}>
                <div className={styles.metaLabel}>Status</div>
                <div className={styles.metaValue} style={{ color: '#4ade80' }}>
                  Active &amp; Authentic
                </div>
              </div>
            </div>

            {cert.solvedLabIds.length > 0 && (
              <div style={{ marginTop: '1.35rem' }}>
                <div className={styles.metaLabel}>Verified Practical Labs</div>
                <div className={styles.labChips}>
                  {cert.solvedLabIds.map((labId) => (
                    <span key={labId} className={styles.labChip}>
                      {labId}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className={styles.actions}>
              <a href={cert.pdfUrl} className="btn btn-primary" download>
                Download Official PDF
              </a>
              <button type="button" className="btn btn-ghost" onClick={handleCopy}>
                {copied ? 'Verification Link Copied ✓' : 'Copy Verification Link'}
              </button>
            </div>
          </article>
        )}
      </main>
    </div>
  );
}
