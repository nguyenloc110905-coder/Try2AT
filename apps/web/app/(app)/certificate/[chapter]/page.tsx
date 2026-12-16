'use client';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { CopyButton, PageSkeleton } from '../../../../components/ui';
import { LogoMark } from '../../../../components/Logo';
import { BRAND, fmtDate } from '../../../../lib';
import type { Certificate } from '../../../../lib/types';
import { useApi } from '../../../../lib/use-api';

export default function CertificatePage() {
  const { chapter } = useParams<{ chapter: string }>();
  const { data: c, error, loading } = useApi<Certificate>(`/certificates/${chapter}`);
  if (loading) return <PageSkeleton rows={1} />;
  if (error || !c) return <div className="notice err" role="alert">{error?.status === 404 ? 'Bạn chưa hoàn thành chương này.' : error?.message} <Link href="/profile">Về hồ sơ</Link></div>;
  const url = typeof window === 'undefined' ? '' : `${window.location.origin}/verify/${c.token}`;

  return (
    <>
      <div className="cert-actions no-print">
        <Link href="/profile" className="link">← Hồ sơ</Link>
        <div className="row"><CopyButton text={url} label="Chép liên kết xác thực" /><button className="btn btn-primary btn-sm" onClick={() => window.print()}>In / lưu PDF</button></div>
      </div>
      <article className="cert" aria-label={`Chứng chỉ hoàn thành Chương ${c.chapter}`}>
        <div className="cert-inner">
          <LogoMark size={56} />
          <p className="cert-eyebrow">{BRAND} · Phòng lab bảo mật web</p>
          <h1 className="cert-title">Chứng chỉ hoàn thành</h1>
          <p className="cert-sub">Chứng nhận</p>
          <p className="cert-name">{c.name}</p>
          <p className="cert-sub">đã hoàn thành <strong>Chương {c.chapter}</strong> với các bài thực hành:</p>
          <ul className="cert-labs">{c.labs.map((l) => <li key={l}>{l}</li>)}</ul>
          <p className="cert-date">Ngày cấp: {fmtDate(c.issuedAt)}</p>
          <p className="cert-verify">Xác thực tại <span className="mono">{url.replace(/^https?:\/\//, '')}</span></p>
        </div>
      </article>
    </>
  );
}
