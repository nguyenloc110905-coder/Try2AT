'use client';
import PageTitle from '@/components/PageTitle';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import Skeleton from '../../../components/Skeleton';
import { ApiError, fetchPublicCertificate } from '../../../lib/api';
import type { PublicCertificateResponse } from '../../../lib/types';
import styles from './verify.module.css';

const EXAM_DOMAIN_LABELS: Readonly<Record<string, string>> = {
  'ch90-exam-catalog': 'API Discovery & Schema Audit',
  'ch90-exam-registry': 'MCP & Tool Authorization',
  'ch90-exam-directory': 'Access Control & Directory Scope',
  'ch90-exam-graphql': 'GraphQL Security',
  'ch90-exam-router': 'Service Routing & Egress',
  'ch90-exam-rag': 'AI/RAG Clearance Control',
};

function formatVerifiedLabChip(labId: string): string {
  if (labId in EXAM_DOMAIN_LABELS) return EXAM_DOMAIN_LABELS[labId];
  if (labId.startsWith('ch90-exam-')) return 'Practical Assessment Stage';
  return labId;
}

interface VerifyCertClientProps {
  certId: string;
  initialCert: PublicCertificateResponse | null;
}

export default function VerifyCertClient({ certId, initialCert }: VerifyCertClientProps) {
  const [cert, setCert] = useState<PublicCertificateResponse | null>(initialCert);
  const [loading, setLoading] = useState(initialCert === null && Boolean(certId));
  const [notFound, setNotFound] = useState(!certId);
  const [unavailable, setUnavailable] = useState(false);
  const [retry, setRetry] = useState(0);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!certId) {
      setLoading(false);
      setNotFound(true);
      setUnavailable(false);
      return;
    }
    if (initialCert && initialCert.certId === certId) {
      setCert(initialCert);
      setLoading(false);
      setNotFound(false);
      setUnavailable(false);
      return;
    }
    let active = true;
    setLoading(true);
    setNotFound(false);
    setUnavailable(false);
    fetchPublicCertificate(certId)
      .then((res) => {
        if (!active) return;
        setCert(res);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setCert(null);
        const missing = error instanceof ApiError && error.status === 404;
        setNotFound(missing);
        setUnavailable(!missing);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [certId, initialCert, retry]);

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

  const isStaffPractice = Boolean(cert?.isStaffPractice);
  const isRevoked = Boolean(cert && !isStaffPractice && (cert.revoked || !cert.valid));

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

      <main id="main-content" tabIndex={-1} className={styles.container}>
        {loading ? (
          <Skeleton lines={8} />
        ) : unavailable ? (
          <section className={styles.notFoundCard} aria-labelledby="verification-unavailable-title">
            <PageTitle
              id="verification-unavailable-title"
              text="Verification temporarily unavailable"
            />
            <p className="muted" role="status">
              The verification service could not check this credential. Try again in a moment.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setRetry((n) => n + 1)}
            >
              Retry verification
            </button>
          </section>
        ) : notFound || !cert ? (
          <section className={styles.notFoundCard} aria-labelledby="unverified-title">
            <div
              style={{
                display: 'inline-block',
                padding: '0.25rem 0.75rem',
                borderRadius: 7,
                fontSize: '0.76rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.07em',
                color: 'var(--danger)',
                background: 'var(--danger-bg)',
                border: '1px solid var(--danger)',
                marginBottom: '0.8rem',
              }}
            >
              Credential Not Found
            </div>
            <PageTitle
              id="unverified-title"
              style={{ fontSize: '1.75rem', marginBottom: '0.6rem' }}
              text="Unable to verify credential"
            />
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
          <article
            className={isRevoked ? `${styles.card} ${styles.cardRevoked}` : styles.card}
            aria-labelledby="cert-heading"
          >
            <div className={styles.cardTop}>
              <div>
                {isStaffPractice ? (
                  <div
                    role="status"
                    className={styles.revokedPill}
                    data-testid="staff-practice-badge"
                  >
                    <span aria-hidden="true">ℹ</span>
                    <span>STAFF PRACTICE</span>
                  </div>
                ) : isRevoked ? (
                  <div role="status" className={styles.revokedPill} data-testid="revoked-badge">
                    <span aria-hidden="true">✕</span>
                    <span>REVOKED</span>
                  </div>
                ) : (
                  <div className={styles.verifiedPill}>
                    <span aria-hidden="true">✓</span>
                    <span>Verified Credential</span>
                  </div>
                )}
                <PageTitle
                  id="cert-heading"
                  style={{ fontSize: '1.65rem', marginBottom: '0.35rem' }}
                  text="Official Certificate of Achievement"
                />
                <p className="muted small" style={{ margin: 0 }}>
                  Issued by <strong>{cert.issuer}</strong> · Public Registry Attestation
                </p>
              </div>

              <div
                className={styles.sealWrap}
                aria-label={
                  isStaffPractice
                    ? 'Staff practice run'
                    : isRevoked
                      ? 'Revoked seal'
                      : 'Gold verification seal'
                }
              >
                <svg
                  width="86"
                  height="86"
                  viewBox="0 0 86 86"
                  role="img"
                  aria-label={
                    isStaffPractice ? 'Staff Practice' : isRevoked ? 'Revoked Seal' : 'Gold Seal'
                  }
                >
                  <polygon
                    points="43,4 76,23 76,63 43,82 10,63 10,23"
                    fill={
                      isStaffPractice
                        ? 'rgba(148,163,184,0.14)'
                        : isRevoked
                          ? 'rgba(248,113,113,0.14)'
                          : 'rgba(251,191,36,0.14)'
                    }
                    stroke={isStaffPractice ? '#94a3b8' : isRevoked ? '#f87171' : '#fbbf24'}
                    strokeWidth="2.5"
                  />
                  <polygon
                    points="43,12 69,27 69,59 43,74 17,59 17,27"
                    fill="none"
                    stroke={
                      isStaffPractice
                        ? 'rgba(148,163,184,0.55)'
                        : isRevoked
                          ? 'rgba(248,113,113,0.55)'
                          : 'rgba(251,191,36,0.55)'
                    }
                    strokeWidth="1.2"
                  />
                  {isStaffPractice || isRevoked ? (
                    <path
                      d="M32 32 L54 54 M54 32 L32 54"
                      fill="none"
                      stroke={isStaffPractice ? '#94a3b8' : '#f87171'}
                      strokeWidth="3.2"
                      strokeLinecap="round"
                    />
                  ) : (
                    <path
                      d="M31 44 L39 52 L56 34"
                      fill="none"
                      stroke="#a6ff3d"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                </svg>
                <span
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    letterSpacing: '0.09em',
                    color: isStaffPractice
                      ? 'var(--muted)'
                      : isRevoked
                        ? 'var(--danger)'
                        : '#fbbf24',
                  }}
                >
                  {isStaffPractice ? 'PRACTICE RUN' : isRevoked ? 'REVOKED' : 'GOLD SEAL'}
                </span>
              </div>
            </div>

            {isStaffPractice && (
              <div
                role="status"
                className={styles.revokedBanner}
                data-testid="staff-practice-banner"
              >
                <strong>Staff practice run — not a public credential.</strong>
              </div>
            )}

            {isRevoked && (
              <div role="alert" className={styles.revokedBanner} data-testid="revoked-banner">
                <strong>REVOKED: This credential has been revoked and is no longer valid.</strong>
                {cert.revokedAt && (
                  <span>
                    {' '}
                    Revoked on{' '}
                    {new Date(cert.revokedAt).toLocaleDateString('en-US', {
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric',
                    })}
                    .
                  </span>
                )}
                {cert.revokedReason && <span> Reason: {cert.revokedReason}</span>}
              </div>
            )}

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
                <div
                  className={styles.metaValue}
                  style={{
                    color: isStaffPractice
                      ? 'var(--muted)'
                      : isRevoked
                        ? 'var(--danger)'
                        : 'var(--success)',
                  }}
                >
                  {isStaffPractice
                    ? 'Staff practice run — not a public credential'
                    : isRevoked
                      ? 'Revoked'
                      : 'Active & Authentic'}
                </div>
              </div>
              {cert.signatureDigest && (
                <div className={styles.metaItem}>
                  <div className={styles.metaLabel}>HMAC-SHA256 Digest</div>
                  <div className={styles.metaValue} style={{ fontFamily: 'var(--mono)' }}>
                    {cert.signatureDigest}
                  </div>
                </div>
              )}
            </div>

            {cert.solvedLabIds.length > 0 && (
              <div style={{ marginTop: '1.35rem' }}>
                <div className={styles.metaLabel}>
                  {cert.pathId.startsWith('exam-')
                    ? 'Verified Competency Domains'
                    : 'Verified Practical Labs'}
                </div>
                <div className={styles.labChips}>
                  {cert.solvedLabIds.map((labId, idx) => {
                    const label = formatVerifiedLabChip(labId);
                    return (
                      <span key={`${labId}-${idx}`} className={styles.labChip}>
                        {label}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            <div className={styles.actions}>
              {!isRevoked && !isStaffPractice && cert.pdfUrl ? (
                <a href={cert.pdfUrl} className="btn btn-primary" download>
                  Download Official PDF
                </a>
              ) : (
                <span className={styles.revokedNotice}>
                  {isStaffPractice
                    ? 'Staff practice run — not a public credential'
                    : 'PDF download disabled for revoked credentials'}
                </span>
              )}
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
