'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ApiError, api } from '../lib/api';

export default function InviteForm() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      await api('/login', { method: 'POST', body: { code: code.trim() } });
      router.replace('/labs');
    } catch (e) {
      setErr((e as ApiError).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="invite" aria-describedby="invite-msg">
      <label htmlFor="code" className="sr-only">Mã mời</label>
      <input id="code" name="code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Nhập mã mời" autoComplete="off" spellCheck={false} required maxLength={100} />
      <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Đang kiểm tra…' : 'Vào học'}</button>
      <p id="invite-msg" className="form-err" role="alert">{err}</p>
    </form>
  );
}
