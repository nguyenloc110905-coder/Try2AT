'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ApiError, api } from '../lib/api';
import {
  clientSignOut,
  firebaseConfigured,
  friendlyAuthError,
  popupIdToken,
  type Provider,
} from '../lib/firebase';

const GoogleIcon = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
    <path
      fill="#EA4335"
      d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"
    />
    <path
      fill="#4285F4"
      d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z"
    />
    <path
      fill="#FBBC05"
      d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z"
    />
    <path
      fill="#34A853"
      d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"
    />
  </svg>
);

type Cfg = { social: boolean; codeLogin: boolean; openSignup?: boolean };
type Pending = { idToken: string; provider: Provider } | null;

export default function LoginPanel() {
  const router = useRouter();
  const [cfg, setCfg] = useState<Cfg | null>(null);
  const [mode, setMode] = useState<'open' | 'code'>('open');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'' | Provider | 'code' | 'open'>('');
  const [err, setErr] = useState('');
  const [pending, setPending] = useState<Pending>(null);

  useEffect(() => {
    api<Cfg>('/auth/config')
      .then((c) => {
        setCfg({ ...c, openSignup: c.openSignup ?? true });
      })
      .catch(() => setCfg({ social: false, codeLogin: true, openSignup: true }));
  }, []);

  const showSocial = !!cfg?.social && firebaseConfigured;
  const done = () => {
    void clientSignOut();
    router.replace('/labs');
  };

  async function social(p: Provider) {
    setBusy(p);
    setErr('');
    try {
      const idToken = await popupIdToken(p);
      try {
        await api('/auth/social', { method: 'POST', body: { idToken } });
        return done();
      } catch (e) {
        if ((e as ApiError).code === 'invite_required') setPending({ idToken, provider: p });
        else throw e;
      }
    } catch (e) {
      const m = e instanceof ApiError ? e.message : friendlyAuthError(e);
      if (m) setErr(m);
    } finally {
      setBusy('');
    }
  }

  async function submitOpen(e: React.FormEvent) {
    e.preventDefault();
    setBusy('open');
    setErr('');
    try {
      await api('/register', {
        method: 'POST',
        body: { name: name.trim(), email: email.trim() },
      });
      done();
    } catch (e) {
      setErr((e as ApiError).message);
      setBusy('');
    }
  }

  async function submitCode(e: React.FormEvent) {
    e.preventDefault();
    setBusy('code');
    setErr('');
    try {
      if (pending) {
        await api('/auth/social', {
          method: 'POST',
          body: { idToken: pending.idToken, code: code.trim() },
        });
      } else {
        await api('/login', { method: 'POST', body: { code: code.trim() } });
      }
      done();
    } catch (e) {
      setErr((e as ApiError).message);
      setBusy('');
    }
  }

  if (!cfg)
    return (
      <p className="muted" role="status">
        Đang tải…
      </p>
    );

  return (
    <div className="login-panel">
      {showSocial && !pending && (
        <div className="social">
          <button
            type="button"
            className="btn btn-social"
            onClick={() => social('google')}
            disabled={!!busy}
          >
            <GoogleIcon />
            {busy === 'google' ? 'Đang mở…' : 'Tiếp tục với Google'}
          </button>
        </div>
      )}

      {!pending && cfg.openSignup && mode === 'open' ? (
        <form onSubmit={submitOpen} className="stack" aria-describedby="auth-msg">
          <label htmlFor="name" className="sr-only">
            Tên hiển thị
          </label>
          <input
            id="name"
            name="name"
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Tên hiển thị của bạn"
            required
            maxLength={80}
          />
          <label htmlFor="email" className="sr-only">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            className="input"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email để lưu tiến độ học"
            required
            maxLength={120}
          />
          <button type="submit" className="btn btn-primary" disabled={!!busy}>
            {busy === 'open' ? 'Đang vào…' : 'Bắt đầu luyện tập miễn phí'}
          </button>
          {cfg.codeLogin && (
            <button
              type="button"
              className="link small"
              onClick={() => {
                setMode('code');
                setErr('');
              }}
            >
              Hoặc đăng nhập bằng mã truy cập
            </button>
          )}
        </form>
      ) : (
        <form onSubmit={submitCode} className="invite" aria-describedby="auth-msg">
          <label htmlFor="code" className="sr-only">
            Mã truy cập
          </label>
          <input
            id="code"
            name="code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Nhập mã truy cập"
            autoComplete="off"
            spellCheck={false}
            required
            maxLength={100}
          />
          <button type="submit" className="btn btn-primary" disabled={!!busy}>
            {busy === 'code' ? 'Đang kiểm tra…' : 'Vào học'}
          </button>
        </form>
      )}

      {!pending && cfg.openSignup && mode === 'code' && (
        <button
          type="button"
          className="link small"
          onClick={() => {
            setMode('open');
            setErr('');
          }}
        >
          Quay lại đăng ký tự do
        </button>
      )}

      <p id="auth-msg" className="form-err" role="alert">
        {err}
      </p>
    </div>
  );
}
