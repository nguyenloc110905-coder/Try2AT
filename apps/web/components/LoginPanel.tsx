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
import { UI_LABELS, UI_MESSAGES } from '../lib/ux-copy';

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
const FacebookIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
    <path
      fill="#1877F2"
      d="M24 12a12 12 0 1 0-13.9 11.9v-8.4H7.1V12h3V9.4c0-3 1.8-4.7 4.5-4.7 1.3 0 2.7.2 2.7.2v3h-1.5c-1.5 0-2 .9-2 1.9V12h3.4l-.5 3.5h-2.9v8.4A12 12 0 0 0 24 12z"
    />
  </svg>
);

type Cfg = { social: boolean; codeLogin: boolean };
type Pending = { idToken: string; provider: Provider } | null;

export default function LoginPanel() {
  const router = useRouter();
  const [cfg, setCfg] = useState<Cfg | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'' | Provider | 'code'>('');
  const [err, setErr] = useState('');
  const [pending, setPending] = useState<Pending>(null); // đã xác thực xã hội, chờ mã mời lần đầu

  useEffect(() => {
    api<Cfg>('/auth/config')
      .then(setCfg)
      .catch(() => setCfg({ social: false, codeLogin: true }));
  }, []);
  const showSocial = !!cfg?.social && firebaseConfigured;
  const done = () => {
    void clientSignOut();
    router.replace('/home');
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

  async function submitCode(e: React.FormEvent) {
    e.preventDefault();
    setBusy('code');
    setErr('');
    try {
      if (pending)
        await api('/auth/social', {
          method: 'POST',
          body: { idToken: pending.idToken, code: code.trim() },
        });
      else await api('/login', { method: 'POST', body: { code: code.trim() } });
      done();
    } catch (e) {
      setErr((e as ApiError).message);
      setBusy('');
    }
  }

  if (!cfg) {
    return (
      <p className="muted" role="status" aria-live="polite" aria-busy="true">
        {UI_MESSAGES.loadingAuthMethods}
      </p>
    );
  }

  return (
    <div className="login-panel">
      {pending ? (
        <p className="notice-first" role="status">
          Lần đầu đăng nhập bằng {pending.provider === 'google' ? 'Google' : 'Facebook'}. Nhập mã
          mời để gắn tài khoản này với lớp học. Những lần sau không cần mã.
        </p>
      ) : (
        showSocial && (
          <div className="social" role="group" aria-label="Đăng nhập bằng tài khoản xã hội">
            <button
              type="button"
              className="btn btn-social"
              onClick={() => social('google')}
              disabled={!!busy}
            >
              <GoogleIcon />
              {busy === 'google' ? UI_LABELS.openingAuth : UI_LABELS.signInGoogle}
            </button>
            <button
              type="button"
              className="btn btn-social"
              onClick={() => social('facebook')}
              disabled={!!busy}
            >
              <FacebookIcon />
              {busy === 'facebook' ? UI_LABELS.openingAuth : UI_LABELS.signInFacebook}
            </button>
          </div>
        )
      )}
      {!pending && showSocial && cfg.codeLogin && (
        <div className="or" role="separator">
          <span>hoặc dùng mã mời</span>
        </div>
      )}
      {(pending || cfg.codeLogin) && (
        <form
          onSubmit={submitCode}
          className="invite"
          aria-label="Đăng nhập bằng mã mời"
          aria-describedby={err ? 'invite-msg' : undefined}
        >
          <label htmlFor="code" className="sr-only">
            Mã mời
          </label>
          <input
            id="code"
            name="code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Nhập mã mời"
            aria-invalid={err ? true : undefined}
            autoComplete="off"
            spellCheck={false}
            required
            maxLength={100}
          />
          <button type="submit" className="btn btn-primary" disabled={!!busy}>
            {busy === 'code'
              ? UI_LABELS.checkingInvite
              : pending
                ? UI_LABELS.activateInvite
                : UI_LABELS.signInWithInvite}
          </button>
        </form>
      )}
      {!pending && !cfg.codeLogin && !showSocial && (
        <div className="notice" role="status">
          {UI_MESSAGES.emptyAuthUnavailable}
        </div>
      )}
      <div aria-live="assertive">
        {err && (
          <p id="invite-msg" className="form-err" role="alert">
            {err}
          </p>
        )}
      </div>
      {pending && (
        <button
          type="button"
          className="link"
          onClick={() => {
            setPending(null);
            setErr('');
          }}
        >
          {UI_LABELS.chooseAnotherSignIn}
        </button>
      )}
    </div>
  );
}
