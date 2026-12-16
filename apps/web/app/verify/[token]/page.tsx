'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import Logo from '../../../components/Logo';
import { BRAND, fmtDate } from '../../../lib';

type R = { valid: false } | { valid: true; name: string; chapter: number; issuedAt: number };

/** Trang công khai: ai có đường dẫn cũng kiểm tra được chứng chỉ có thật hay không. */
export default function VerifyPage() {
  const { token } = useParams<{ token: string }>();
  const [r, setR] = useState<R | null>(null);
  useEffect(() => { fetch(`/api/verify/${token}`, { headers: { 'x-requested-with': 'fetch' } }).then((x) => x.json()).then(setR).catch(() => setR({ valid: false })); }, [token]);

  return (
    <main className="login" style={{ minHeight: '70vh', alignContent: 'center' }}>
      <Logo size={40} />
      <p className="eyebrow">Xác thực chứng chỉ</p>
      {!r ? <p className="muted" role="status">Đang kiểm tra…</p> : r.valid ? (
        <div className="verify ok" role="status">
          <h1 className="h-page">Chứng chỉ hợp lệ ✓</h1>
          <p><strong>{r.name}</strong> đã hoàn thành <strong>Chương {r.chapter}</strong> tại {BRAND}.</p>
          <p className="muted small">Cấp ngày {fmtDate(r.issuedAt)}</p>
        </div>
      ) : (
        <div className="verify bad" role="alert">
          <h1 className="h-page">Không xác thực được</h1>
          <p className="muted">Mã này không khớp với chứng chỉ nào do {BRAND} cấp. Có thể đường dẫn bị sai hoặc bị chỉnh sửa.</p>
        </div>
      )}
      <Link href="/" className="link">Về trang chủ</Link>
    </main>
  );
}
