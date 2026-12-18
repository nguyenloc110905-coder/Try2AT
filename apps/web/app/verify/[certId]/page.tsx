import type { Metadata } from 'next';
import { fetchPublicCertificateServer } from '../../../lib/portal-server';
import VerifyCertClient from './VerifyCertClient';

interface VerifyPageProps {
  params: Promise<{ certId: string }>;
}

export async function generateMetadata({ params }: VerifyPageProps): Promise<Metadata> {
  const { certId: rawId } = await params;
  const certId = decodeURIComponent(rawId ?? '');
  const cert = await fetchPublicCertificateServer(certId);

  if (!cert) {
    return {
      title: `Verify Credential ${certId || ''}`.trim(),
      description:
        'Public cryptographic verification registry for Try2AT Web Security Academy certificates.',
      openGraph: {
        title: `Verify Credential · Try2AT Web Security Academy`,
        description:
          'Verify hands-on web security credentials issued by Try2AT Web Security Academy.',
        type: 'website',
      },
    };
  }

  const isStaffPractice = Boolean(cert.isStaffPractice);
  const revoked = Boolean(cert.revoked || (!cert.valid && !isStaffPractice));
  const title = isStaffPractice
    ? `Staff Practice Run: ${cert.pathTitle}`
    : revoked
      ? `Revoked Credential: ${cert.pathTitle}`
      : `${cert.recipientName} — ${cert.pathTitle}`;
  const description = isStaffPractice
    ? `Staff practice run — not a public credential (${cert.certId}).`
    : revoked
      ? `Credential ${cert.certId} issued to ${cert.recipientName} has been revoked by ${cert.issuer}.`
      : `Verified Try2AT Web Security Academy credential awarded to ${cert.recipientName} for completing ${cert.solvedCount} hands-on labs in ${cert.pathTitle} (ID: ${cert.certId}).`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'article',
    },
  };
}

export default async function VerifyCertificatePage({ params }: VerifyPageProps) {
  const { certId: rawId } = await params;
  const certId = decodeURIComponent(rawId ?? '');
  const initialCert = await fetchPublicCertificateServer(certId);
  return <VerifyCertClient certId={certId} initialCert={initialCert} />;
}
