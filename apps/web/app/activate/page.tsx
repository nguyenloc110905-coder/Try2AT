'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ApiError, api } from '../../lib/api';

/** AUT-043: Trang kích hoạt tài khoản từ mã mời. */
export default function ActivatePage() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function activate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      await api('/login', { method: 'POST', body: { code: code.trim() } });
      router.replace('/home');
    } catch (ex) {
      setErr((ex as ApiError).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="wrap narrow app-main">
      <section className="panel" aria-labelledby="act-title">
        <h1 id="act-title" className="h-page">
          Kích hoạt tài khoản
        </h1>
        <form onSubmit={activate} className="row">
          <label htmlFor="invite-code" className="sr-only">
            Mã lời mời
          </label>
          <input
            id="invite-code"
            className="input mono"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Nhập mã lời mời"
            required
          />
          <button className="btn btn-primary" disabled={busy}>
            {busy ? 'Đang kích hoạt…' : 'Kích hoạt'}
          </button>
        </form>
        {err && (
          <p className="form-err" role="alert">
            {err}
          </p>
        )}
      </section>
    </main>
  );
}
