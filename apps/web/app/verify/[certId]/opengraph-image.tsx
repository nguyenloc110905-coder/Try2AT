import { ImageResponse } from 'next/og';
import { SITE_URL } from '../../../lib';
import { fetchPublicCertificateServer } from '../../../lib/portal-server';

export const alt = 'Try2AT Verified Security Credential';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

interface OgImageProps {
  params: Promise<{ certId: string }>;
}

export default async function CertificateOpenGraphImage({ params }: OgImageProps) {
  const { certId: rawCertId } = await params;
  const certId = decodeURIComponent(rawCertId ?? '').trim() || 'TRY2AT-CREDENTIAL';
  const cert = await fetchPublicCertificateServer(certId);

  const isStaffPractice = Boolean(cert?.isStaffPractice);
  const isRevoked = Boolean(cert && !isStaffPractice && (cert.revoked || !cert.valid));

  const recipientName = cert?.recipientName?.trim() || 'Verified Security Practitioner';
  const certTitle = cert?.pathTitle?.trim() || 'Practical Web Security Certification';
  const verifiedDomains = cert
    ? Math.max(cert.solvedCount ?? 0, cert.solvedLabIds?.length ?? 0)
    : null;
  const issuedDate = cert?.issuedAt
    ? new Date(cert.issuedAt).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : null;

  const sealStroke = isRevoked ? '#f87171' : isStaffPractice ? '#93a0b4' : '#ffb020';
  const sealFill = isRevoked
    ? 'rgba(248, 113, 113, 0.14)'
    : isStaffPractice
      ? 'rgba(147, 160, 180, 0.14)'
      : 'rgba(255, 176, 32, 0.15)';
  const sealCheckStroke = isRevoked ? '#f87171' : isStaffPractice ? '#93a0b4' : '#a6ff3d';
  const statusLabel = isRevoked
    ? 'REVOKED'
    : isStaffPractice
      ? 'STAFF PRACTICE'
      : 'GOLD SEAL · VERIFIED';

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: '#0a0c10',
        color: '#eef2f8',
        padding: '44px 52px',
        position: 'relative',
        fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
      }}
    >
      {/* Architectural Signal-Violet top accent rule */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 6,
          display: 'flex',
          background: isRevoked
            ? 'linear-gradient(90deg, #f87171 0%, #b57cff 100%)'
            : 'linear-gradient(90deg, #b57cff 0%, #c79bff 55%, #ffb020 100%)',
        }}
      />

      {/* Framed museum-grade credential panel */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: '#131822',
          border: isRevoked
            ? '1px solid rgba(248, 113, 113, 0.42)'
            : '1px solid rgba(255, 255, 255, 0.11)',
          borderRadius: 20,
          padding: '42px 48px',
        }}
      >
        {/* Header Row: Brand + Gold Seal / Revoked Badge */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 11,
                backgroundColor: '#b57cff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <path
                  d="M12 3L4 6.5V12.5C4 17.2 7.4 20.6 12 22C16.6 20.6 20 17.2 20 12.5V6.5L12 3Z"
                  stroke="#ffffff"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <path
                  d="M8.5 12.2L10.8 14.5L15.6 9.6"
                  stroke="#ffb020"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span
                style={{
                  fontSize: 22,
                  fontWeight: 700,
                  letterSpacing: '-0.02em',
                  color: '#eef2f8',
                }}
              >
                Try2AT Web Security Academy
              </span>
              <span
                style={{
                  fontSize: 13,
                  letterSpacing: '0.1em',
                  textTransform: 'uppercase',
                  color: '#93a0b4',
                  marginTop: 2,
                }}
              >
                Cryptographic Credential Registry
              </span>
            </div>
          </div>

          {/* Right Emblem: Gold Seal or Revoked */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                padding: '8px 16px',
                borderRadius: 7,
                backgroundColor: sealFill,
                border: `1.5px solid ${sealStroke}`,
                color: sealStroke,
                fontSize: 14,
                fontWeight: 700,
                letterSpacing: '0.09em',
              }}
            >
              {statusLabel}
            </div>
            <svg width="64" height="64" viewBox="0 0 86 86">
              <polygon
                points="43,4 76,23 76,63 43,82 10,63 10,23"
                fill={sealFill}
                stroke={sealStroke}
                strokeWidth="3"
              />
              <polygon
                points="43,13 68,27 68,59 43,73 18,59 18,27"
                fill="none"
                stroke={sealStroke}
                strokeWidth="1.2"
                opacity="0.55"
              />
              {isRevoked || isStaffPractice ? (
                <path
                  d="M32 32 L54 54 M54 32 L32 54"
                  fill="none"
                  stroke={sealCheckStroke}
                  strokeWidth="4"
                  strokeLinecap="round"
                />
              ) : (
                <path
                  d="M30 44 L39 53 L57 34"
                  fill="none"
                  stroke={sealCheckStroke}
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
            </svg>
          </div>
        </div>

        {/* Main Credential Subject */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
          <span
            style={{
              fontSize: 14,
              fontWeight: 700,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: isRevoked ? '#f87171' : '#ffb020',
            }}
          >
            {isRevoked ? 'Credential Revoked' : 'Awarded To'}
          </span>
          <div
            style={{
              fontSize: 54,
              fontWeight: 700,
              letterSpacing: '-0.035em',
              lineHeight: 1.08,
              color: '#eef2f8',
            }}
          >
            {recipientName}
          </div>
          <div
            style={{
              fontSize: 28,
              fontWeight: 500,
              letterSpacing: '-0.015em',
              color: '#cbd5e4',
              marginTop: 2,
            }}
          >
            {certTitle}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 10 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                padding: '7px 14px',
                borderRadius: 7,
                backgroundColor: 'rgba(168, 85, 255, 0.16)',
                border: '1px solid rgba(168, 85, 255, 0.42)',
                color: '#c4bdff',
                fontSize: 16,
                fontWeight: 600,
              }}
            >
              {verifiedDomains !== null
                ? `${verifiedDomains} Verified Security ${verifiedDomains === 1 ? 'Domain' : 'Domains'}`
                : 'Hands-On Practical Security Verification'}
            </div>
            {issuedDate && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  padding: '7px 14px',
                  borderRadius: 7,
                  backgroundColor: 'rgba(255, 255, 255, 0.05)',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  color: '#a8b5ca',
                  fontSize: 15,
                  fontWeight: 500,
                }}
              >
                Issued {issuedDate}
              </div>
            )}
          </div>
        </div>

        {/* Footer: Certificate ID + Verification URL */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingTop: 22,
            borderTop: '1px solid rgba(255, 255, 255, 0.1)',
            width: '100%',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span
              style={{
                fontSize: 12,
                letterSpacing: '0.09em',
                textTransform: 'uppercase',
                color: '#8090aa',
              }}
            >
              Credential ID
            </span>
            <span
              style={{
                fontSize: 18,
                fontWeight: 700,
                color: '#eef2f8',
                fontFamily: 'monospace',
              }}
            >
              {certId}
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '9px 16px',
              borderRadius: 10,
              backgroundColor: '#0f131a',
              border: '1px solid rgba(168, 85, 255, 0.32)',
              color: '#cbd5e4',
              fontSize: 16,
              fontFamily: 'monospace',
            }}
          >
            {`Verify at ${new URL(SITE_URL).host}/verify/${certId}`}
          </div>
        </div>
      </div>
    </div>,
    {
      ...size,
    },
  );
}
