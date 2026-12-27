'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { IS_LOCAL_ADMIN } from '../lib/admin-surface';
import { ApiError, api, lookupOrgSso } from '../lib/api';
import {
  clientSignOut,
  emailPasswordReset,
  emailSignInIdToken,
  emailSignUpIdToken,
  firebaseConfigured,
  friendlyAuthError,
  isProviderEnabled,
  popupIdToken,
  type Provider,
} from '../lib/firebase';
import type { AuthConfig, SsoLookupResponse } from '../lib/types';
import styles from './LoginPanel.module.css';
import { localText as t } from '../lib/admin-vi';

const GoogleIcon = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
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

const GitHubIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 0.5C5.37 0.5 0 5.87 0 12.5c0 5.3 3.44 9.8 8.21 11.39 0.6 0.11 0.82-0.26 0.82-0.58 0-0.29-0.01-1.05-0.02-2.06-3.34 0.73-4.04-1.61-4.04-1.61-0.55-1.39-1.34-1.76-1.34-1.76-1.09-0.75 0.08-0.73 0.08-0.73 1.21 0.08 1.84 1.24 1.84 1.24 1.07 1.84 2.81 1.31 3.5 1 0.11-0.78 0.42-1.31 0.76-1.61-2.67-0.3-5.47-1.33-5.47-5.93 0-1.31 0.47-2.38 1.24-3.22-0.12-0.3-0.54-1.52 0.12-3.18 0 0 1.01-0.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23 0.66 1.66 0.24 2.88 0.12 3.18 0.77 0.84 1.24 1.91 1.24 3.22 0 4.61-2.81 5.63-5.48 5.92 0.43 0.37 0.81 1.1 0.81 2.22 0 1.6-0.01 2.9-0.01 3.29 0 0.32 0.22 0.7 0.82 0.58A12.01 12.01 0 0 0 24 12.5C24 5.87 18.63 0.5 12 0.5z" />
  </svg>
);

const FacebookIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="#1877F2" aria-hidden="true">
    <path d="M24 12.07C24 5.41 18.63 0 12 0S0 5.41 0 12.07c0 6.02 4.39 11.01 10.13 11.93v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.68.24 2.68.24v2.96h-1.51c-1.49 0-1.95.93-1.95 1.89v2.26h3.33l-.53 3.49h-2.8V24C19.61 23.08 24 18.09 24 12.07z" />
  </svg>
);

type AuthMode = 'signin' | 'signup' | 'reset' | 'open' | 'code';
type Pending = { idToken: string; label: string } | null;

const PROVIDER_LABEL: Record<Provider, string> = {
  google: 'Google',
  github: 'GitHub',
  facebook: 'Facebook',
};

interface PasswordEvaluation {
  minLength: boolean;
  hasUpper: boolean;
  hasLower: boolean;
  hasDigit: boolean;
  hasSymbol: boolean;
  valid: boolean;
  strength: 'Weak' | 'Fair' | 'Strong';
  level: 0 | 1 | 2 | 3;
}

function evaluatePassword(pw: string): PasswordEvaluation {
  const minLength = pw.length >= 10;
  const hasUpper = /[A-Z]/.test(pw);
  const hasLower = /[a-z]/.test(pw);
  const hasDigit = /\d/.test(pw);
  const hasSymbol = /[^A-Za-z0-9]/.test(pw);
  const valid = minLength && hasUpper && hasLower && hasDigit;

  if (!pw) {
    return {
      minLength,
      hasUpper,
      hasLower,
      hasDigit,
      hasSymbol,
      valid,
      strength: 'Weak',
      level: 0,
    };
  }
  if (valid && (pw.length >= 12 || hasSymbol)) {
    return {
      minLength,
      hasUpper,
      hasLower,
      hasDigit,
      hasSymbol,
      valid,
      strength: 'Strong',
      level: 3,
    };
  }
  const metCount = [minLength, hasUpper, hasLower, hasDigit].filter(Boolean).length;
  if (valid || (pw.length >= 8 && metCount >= 3)) {
    return {
      minLength,
      hasUpper,
      hasLower,
      hasDigit,
      hasSymbol,
      valid,
      strength: 'Fair',
      level: 2,
    };
  }
  return {
    minLength,
    hasUpper,
    hasLower,
    hasDigit,
    hasSymbol,
    valid,
    strength: 'Weak',
    level: 1,
  };
}

function defaultAuthConfig(raw?: Partial<AuthConfig>): AuthConfig {
  const social = Boolean(raw?.social);
  const codeLogin = raw?.codeLogin ?? true;
  const openSignup = raw?.openSignup ?? true;
  return {
    social,
    codeLogin,
    openSignup,
    providers: {
      google: raw?.providers?.google ?? social,
      github: raw?.providers?.github ?? social,
      facebook: raw?.providers?.facebook ?? social,
      emailPassword: raw?.providers?.emailPassword ?? social,
      inviteCode: raw?.providers?.inviteCode ?? codeLogin,
    },
  };
}

/** Shown until `/auth/config` answers, which can take a minute when the server was asleep. */
const OPTIMISTIC_CONFIG = defaultAuthConfig({ social: true, codeLogin: false, openSignup: true });

export default function LoginPanel() {
  const router = useRouter();
  // Google and email always work once Firebase is set up, so offer them before the server answers.
  const [cfg, setCfg] = useState<AuthConfig | null>(firebaseConfigured ? OPTIMISTIC_CONFIG : null);
  const [mode, setMode] = useState<AuthMode>(firebaseConfigured ? 'signin' : 'open');
  const [githubReady, setGithubReady] = useState(false);
  const [facebookReady, setFacebookReady] = useState(false);
  const serverReady = useRef<Promise<void> | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');
  const [pending, setPending] = useState<Pending>(null);
  const [ssoOpen, setSsoOpen] = useState(false);
  const [ssoOrgSlug, setSsoOrgSlug] = useState('');
  const [ssoInfo, setSsoInfo] = useState<SsoLookupResponse | null>(null);

  useEffect(() => {
    serverReady.current = api<AuthConfig>('/auth/config')
      .then((c) => {
        const normalized = defaultAuthConfig(c);
        setCfg(normalized);
        const hasFirebaseEmail = normalized.providers.emailPassword && firebaseConfigured;
        if (hasFirebaseEmail) return; // Keep the form the learner may already be filling in.
        setMode(normalized.openSignup ? 'open' : 'code');
      })
      .catch(() => {
        if (firebaseConfigured) return;
        const fallback = defaultAuthConfig({ social: false, codeLogin: true, openSignup: true });
        setCfg(fallback);
        setMode('open');
      });
    void isProviderEnabled('github.com').then(setGithubReady);
    void isProviderEnabled('facebook.com').then(setFacebookReady);
  }, []);

  const done = () => {
    void clientSignOut();
    let target = '/home';
    if (typeof window !== 'undefined') {
      const nextParam = new URLSearchParams(window.location.search).get('next');
      const hasControlChar = (s: string) =>
        Array.from(s).some((ch) => {
          const code = ch.charCodeAt(0);
          return code <= 0x1f || code === 0x7f;
        });
      if (
        nextParam &&
        nextParam.startsWith('/') &&
        !nextParam.startsWith('//') &&
        !nextParam.includes('\\') &&
        !hasControlChar(nextParam) &&
        nextParam !== '/login' &&
        !nextParam.startsWith('/login?')
      ) {
        target = nextParam;
      }
    }
    router.replace(target);
  };

  async function exchangeFirebaseToken(idToken: string, label: string) {
    try {
      await serverReady.current;
      await api('/auth/social', { method: 'POST', body: { idToken } });
      done();
    } catch (e) {
      if (e instanceof ApiError && e.code === 'invite_required' && !cfg?.openSignup) {
        setPending({ idToken, label });
        setInfo('');
        setErr('');
      } else {
        throw e;
      }
    }
  }

  async function handleOAuth(p: Provider) {
    setBusy(p);
    setErr('');
    setInfo('');
    try {
      const idToken = await popupIdToken(p);
      await exchangeFirebaseToken(idToken, PROVIDER_LABEL[p]);
    } catch (e) {
      const m = e instanceof ApiError ? e.message : friendlyAuthError(e);
      if (m) setErr(t(m));
    } finally {
      setBusy('');
    }
  }

  async function handleEmailSignIn(e: React.FormEvent) {
    e.preventDefault();
    setBusy('signin');
    setErr('');
    setInfo('');
    try {
      const idToken = await emailSignInIdToken(email.trim(), password);
      await exchangeFirebaseToken(idToken, 'Email & Password');
    } catch (ex) {
      const m = ex instanceof ApiError ? ex.message : friendlyAuthError(ex);
      if (m) setErr(t(m));
    } finally {
      setBusy('');
    }
  }

  async function handleEmailSignUp(e: React.FormEvent) {
    e.preventDefault();
    const check = evaluatePassword(password);
    if (!check.valid) {
      setErr(
        'Password must be at least 10 characters and include uppercase, lowercase, and a number.',
      );
      return;
    }
    setBusy('signup');
    setErr('');
    setInfo('');
    try {
      const idToken = await emailSignUpIdToken(name.trim(), email.trim(), password);
      await exchangeFirebaseToken(idToken, 'Email & Password');
    } catch (ex) {
      const m = ex instanceof ApiError ? ex.message : friendlyAuthError(ex);
      if (m) setErr(t(m));
    } finally {
      setBusy('');
    }
  }

  async function handlePasswordReset(e: React.FormEvent) {
    e.preventDefault();
    setBusy('reset');
    setErr('');
    setInfo('');
    const genericMsg =
      'If an account exists for that email, a password reset link has been sent. Check your inbox and spam folder.';
    try {
      await emailPasswordReset(email.trim());
      setInfo(t(genericMsg));
    } catch (ex) {
      const code = (ex as { code?: string })?.code ?? '';
      // AUT-053: Never leak whether an email address is registered.
      if (code === 'auth/user-not-found') {
        setInfo(t(genericMsg));
      } else {
        const m = friendlyAuthError(ex);
        if (m) setErr(t(m));
      }
    } finally {
      setBusy('');
    }
  }

  async function submitOpen(e: React.FormEvent) {
    e.preventDefault();
    setBusy('open');
    setErr('');
    setInfo('');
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
    setInfo('');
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

  async function handleEnterpriseSso(e: React.FormEvent) {
    e.preventDefault();
    const slug = ssoOrgSlug.trim().toLowerCase();
    if (!slug) return;
    setBusy('sso');
    setErr('');
    setInfo('');
    setSsoInfo(null);
    try {
      const lookup = await lookupOrgSso(slug);
      if (lookup.protocol === 'oidc') {
        window.location.assign(lookup.oidcStartUrl);
        return;
      }
      setSsoInfo(lookup);
      setInfo(
        `SAML 2.0 SSO is enabled for ${lookup.orgName}. Launch sign-in from your Identity Provider.`,
      );
    } catch (ex) {
      setErr(
        ex instanceof ApiError
          ? ex.message
          : 'Unable to look up Enterprise SSO configuration for that organization slug.',
      );
    } finally {
      setBusy('');
    }
  }

  if (!cfg) {
    return (
      <div className={styles.card}>
        <p className="muted" role="status" style={{ margin: 0 }}>
          {t('Loading authentication options…')}
        </p>
      </div>
    );
  }

  const showGoogle = cfg.providers.google && firebaseConfigured;
  const showGitHub = cfg.providers.github && githubReady;
  const showFacebook = cfg.providers.facebook && facebookReady;
  const showAnyOAuth = showGoogle || showGitHub || showFacebook;
  const showFirebaseEmail = cfg.providers.emailPassword && firebaseConfigured;
  const showInviteCode = cfg.providers.inviteCode;
  const pwEval = evaluatePassword(password);

  return (
    <div className={styles.card}>
      {pending ? (
        <>
          <div className={styles.pendingBanner}>
            <strong>One more step:</strong> Your <strong>{pending.label}</strong> identity is
            verified, and this academy requires an invite code on first sign-in.
          </div>
          <form onSubmit={submitCode} className={styles.form} aria-describedby="auth-msg">
            <div className={styles.field}>
              <label htmlFor="invite-link-code" className={styles.label}>
                Invite Code
              </label>
              <input
                id="invite-link-code"
                name="code"
                className="input"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Enter your invite code"
                autoComplete="off"
                spellCheck={false}
                required
                maxLength={100}
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={!!busy}>
              {busy === 'code' ? 'Linking account…' : 'Link Invite & Continue'}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={!!busy}
              onClick={() => {
                setPending(null);
                setCode('');
                setErr('');
                void clientSignOut();
              }}
            >
              Cancel &amp; use another sign-in method
            </button>
          </form>
        </>
      ) : (
        <>
          {showAnyOAuth && (
            <div className={styles.oauthGrid}>
              {showGoogle && (
                <button
                  type="button"
                  className={styles.oauthBtn}
                  onClick={() => handleOAuth('google')}
                  disabled={!!busy}
                >
                  <GoogleIcon />
                  <span>
                    {busy === 'google' ? t('Connecting to Google…') : t('Continue with Google')}
                  </span>
                </button>
              )}
              {showGitHub && (
                <button
                  type="button"
                  className={styles.oauthBtn}
                  onClick={() => handleOAuth('github')}
                  disabled={!!busy}
                >
                  <GitHubIcon />
                  <span>
                    {busy === 'github' ? t('Connecting to GitHub…') : t('Continue with GitHub')}
                  </span>
                </button>
              )}
              {showFacebook && (
                <button
                  type="button"
                  className={styles.oauthBtn}
                  onClick={() => handleOAuth('facebook')}
                  disabled={!!busy}
                >
                  <FacebookIcon />
                  <span>
                    {busy === 'facebook'
                      ? t('Connecting to Facebook…')
                      : t('Continue with Facebook')}
                  </span>
                </button>
              )}
            </div>
          )}

          {showAnyOAuth && (showFirebaseEmail || cfg.openSignup || showInviteCode) && (
            <div className={styles.divider}>{t('or continue with')}</div>
          )}

          {showFirebaseEmail ? (
            <>
              <div className={styles.modeTabs} role="tablist" aria-label={t('Authentication mode')}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signin'}
                  className={`${styles.modeTab} ${mode === 'signin' ? styles.modeTabActive : ''}`}
                  onClick={() => {
                    setMode('signin');
                    setErr('');
                    setInfo('');
                  }}
                >
                  {t('Sign In')}
                </button>
                {!IS_LOCAL_ADMIN && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'signup'}
                    className={`${styles.modeTab} ${mode === 'signup' ? styles.modeTabActive : ''}`}
                    onClick={() => {
                      setMode('signup');
                      setErr('');
                      setInfo('');
                    }}
                  >
                    Create Account
                  </button>
                )}
                {showInviteCode && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'code'}
                    className={`${styles.modeTab} ${mode === 'code' ? styles.modeTabActive : ''}`}
                    onClick={() => {
                      setMode('code');
                      setErr('');
                      setInfo('');
                    }}
                  >
                    {t('Access Code')}
                  </button>
                )}
              </div>

              {mode === 'signin' && (
                <form
                  onSubmit={handleEmailSignIn}
                  className={styles.form}
                  aria-describedby="auth-msg"
                >
                  <div className={styles.field}>
                    <label htmlFor="signin-email" className={styles.label}>
                      {t('Email address')}
                    </label>
                    <input
                      id="signin-email"
                      name="email"
                      type="email"
                      className="input"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@domain.com"
                      autoComplete="email"
                      required
                      maxLength={120}
                    />
                  </div>
                  <div className={styles.field}>
                    <div className={styles.labelRow}>
                      <label htmlFor="signin-password" className={styles.label}>
                        {t('Password')}
                      </label>
                      <button
                        type="button"
                        className={styles.inlineLink}
                        onClick={() => {
                          setMode('reset');
                          setErr('');
                          setInfo('');
                        }}
                      >
                        {t('Forgot password?')}
                      </button>
                    </div>
                    <div className={styles.passwordWrap}>
                      <input
                        id="signin-password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        className={`input ${styles.passwordInput}`}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        autoComplete="current-password"
                        required
                        minLength={6}
                      />
                      <button
                        type="button"
                        className={styles.passwordToggle}
                        aria-label={showPassword ? t('Hide password') : t('Show password')}
                        aria-pressed={showPassword}
                        onClick={() => setShowPassword((prev) => !prev)}
                      >
                        {showPassword ? t('Hide') : t('Show')}
                      </button>
                    </div>
                  </div>
                  <button type="submit" className="btn btn-primary" disabled={!!busy}>
                    {busy === 'signin' ? t('Signing in…') : t('Sign in with Email')}
                  </button>
                </form>
              )}

              {mode === 'signup' && (
                <form
                  onSubmit={handleEmailSignUp}
                  className={styles.form}
                  aria-describedby="auth-msg"
                >
                  <div className={styles.field}>
                    <label htmlFor="signup-name" className={styles.label}>
                      Display name
                    </label>
                    <input
                      id="signup-name"
                      name="name"
                      className="input"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ada Lovelace"
                      autoComplete="name"
                      required
                      maxLength={80}
                    />
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="signup-email" className={styles.label}>
                      {t('Email address')}
                    </label>
                    <input
                      id="signup-email"
                      name="email"
                      type="email"
                      className="input"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@domain.com"
                      autoComplete="email"
                      required
                      maxLength={120}
                    />
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="signup-password" className={styles.label}>
                      Password (min. 10 characters)
                    </label>
                    <div className={styles.passwordWrap}>
                      <input
                        id="signup-password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        className={`input ${styles.passwordInput}`}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="At least 10 chars, upper, lower & number"
                        autoComplete="new-password"
                        aria-describedby="signup-pw-strength"
                        required
                        minLength={10}
                        maxLength={128}
                      />
                      <button
                        type="button"
                        className={styles.passwordToggle}
                        aria-label={showPassword ? t('Hide password') : t('Show password')}
                        aria-pressed={showPassword}
                        onClick={() => setShowPassword((prev) => !prev)}
                      >
                        {showPassword ? t('Hide') : t('Show')}
                      </button>
                    </div>
                    <div
                      id="signup-pw-strength"
                      className={styles.strengthBox}
                      role="status"
                      aria-live="polite"
                    >
                      <div className={styles.strengthHeader}>
                        <span className={styles.strengthCaption}>Password strength</span>
                        <span
                          className={
                            pwEval.level === 3
                              ? styles.strengthStrong
                              : pwEval.level === 2
                                ? styles.strengthFair
                                : styles.strengthWeak
                          }
                        >
                          {password ? pwEval.strength : 'Weak'}
                        </span>
                      </div>
                      <div className={styles.strengthBars} aria-hidden="true">
                        <span
                          className={`${styles.strengthBar} ${
                            pwEval.level >= 1
                              ? pwEval.level === 3
                                ? styles.barStrong
                                : pwEval.level === 2
                                  ? styles.barFair
                                  : styles.barWeak
                              : ''
                          }`}
                        />
                        <span
                          className={`${styles.strengthBar} ${
                            pwEval.level >= 2
                              ? pwEval.level === 3
                                ? styles.barStrong
                                : styles.barFair
                              : ''
                          }`}
                        />
                        <span
                          className={`${styles.strengthBar} ${
                            pwEval.level >= 3 ? styles.barStrong : ''
                          }`}
                        />
                      </div>
                      <ul className={styles.reqList}>
                        <li className={pwEval.minLength ? styles.reqMet : styles.reqUnmet}>
                          <span aria-hidden="true">{pwEval.minLength ? '✓' : '○'}</span> 10+
                          characters
                        </li>
                        <li className={pwEval.hasUpper ? styles.reqMet : styles.reqUnmet}>
                          <span aria-hidden="true">{pwEval.hasUpper ? '✓' : '○'}</span> Uppercase
                          (A–Z)
                        </li>
                        <li className={pwEval.hasLower ? styles.reqMet : styles.reqUnmet}>
                          <span aria-hidden="true">{pwEval.hasLower ? '✓' : '○'}</span> Lowercase
                          (a–z)
                        </li>
                        <li className={pwEval.hasDigit ? styles.reqMet : styles.reqUnmet}>
                          <span aria-hidden="true">{pwEval.hasDigit ? '✓' : '○'}</span> Number (0–9)
                        </li>
                      </ul>
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={!!busy || (password.length > 0 && !pwEval.valid)}
                  >
                    {busy === 'signup' ? 'Creating account…' : 'Create Free Account'}
                  </button>
                </form>
              )}

              {mode === 'reset' && (
                <form
                  onSubmit={handlePasswordReset}
                  className={styles.form}
                  aria-describedby="auth-msg"
                >
                  <p className="muted small" style={{ margin: 0 }}>
                    {t('Enter your account email and we will send a password reset link.')}
                  </p>
                  <div className={styles.field}>
                    <label htmlFor="reset-email" className={styles.label}>
                      {t('Email address')}
                    </label>
                    <input
                      id="reset-email"
                      name="email"
                      type="email"
                      className="input"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@domain.com"
                      autoComplete="email"
                      required
                      maxLength={120}
                    />
                  </div>
                  <button type="submit" className="btn btn-primary" disabled={!!busy}>
                    {busy === 'reset' ? t('Sending reset link…') : t('Send Password Reset Link')}
                  </button>
                  <div className={styles.footerLinks}>
                    <button
                      type="button"
                      className={styles.inlineLink}
                      onClick={() => {
                        setMode('signin');
                        setErr('');
                        setInfo('');
                      }}
                    >
                      {t('Back to Sign In')}
                    </button>
                  </div>
                </form>
              )}

              {mode === 'code' && showInviteCode && (
                <form onSubmit={submitCode} className={styles.form} aria-describedby="auth-msg">
                  <div className={styles.field}>
                    <label htmlFor="code" className={styles.label}>
                      {t('Access / Invite Code')}
                    </label>
                    <input
                      id="code"
                      name="code"
                      className="input"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder={t('Enter access or invite code')}
                      autoComplete="off"
                      spellCheck={false}
                      required
                      maxLength={100}
                    />
                  </div>
                  <button type="submit" className="btn btn-primary" disabled={!!busy}>
                    {busy === 'code' ? t('Verifying…') : t('Sign in with Access Code')}
                  </button>
                </form>
              )}
            </>
          ) : (
            <>
              {cfg.openSignup && showInviteCode && (
                <div className={styles.modeTabs} role="tablist" aria-label={t('Sign in method')}>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode !== 'code'}
                    className={`${styles.modeTab} ${mode !== 'code' ? styles.modeTabActive : ''}`}
                    onClick={() => {
                      setMode('open');
                      setErr('');
                    }}
                  >
                    Free Account
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'code'}
                    className={`${styles.modeTab} ${mode === 'code' ? styles.modeTabActive : ''}`}
                    onClick={() => {
                      setMode('code');
                      setErr('');
                    }}
                  >
                    {t('Access Code')}
                  </button>
                </div>
              )}

              {cfg.openSignup && mode !== 'code' ? (
                <form onSubmit={submitOpen} className={styles.form} aria-describedby="auth-msg">
                  <div className={styles.field}>
                    <label htmlFor="name" className={styles.label}>
                      Display name
                    </label>
                    <input
                      id="name"
                      name="name"
                      className="input"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ada Lovelace"
                      required
                      maxLength={80}
                    />
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="email" className={styles.label}>
                      {t('Email address')}
                    </label>
                    <input
                      id="email"
                      name="email"
                      type="email"
                      className="input"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@domain.com"
                      required
                      maxLength={120}
                    />
                  </div>
                  <button type="submit" className="btn btn-primary" disabled={!!busy}>
                    {busy === 'open' ? t('Signing in…') : 'Start practicing for free'}
                  </button>
                </form>
              ) : (
                <form onSubmit={submitCode} className={styles.form} aria-describedby="auth-msg">
                  <div className={styles.field}>
                    <label htmlFor="code" className={styles.label}>
                      {t('Access / Invite Code')}
                    </label>
                    <input
                      id="code"
                      name="code"
                      className="input"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder={t('Enter access or invite code')}
                      autoComplete="off"
                      spellCheck={false}
                      required
                      maxLength={100}
                    />
                  </div>
                  <button type="submit" className="btn btn-primary" disabled={!!busy}>
                    {busy === 'code' ? t('Checking…') : t('Sign in')}
                  </button>
                </form>
              )}
            </>
          )}
        </>
      )}

      {!pending && !IS_LOCAL_ADMIN && (
        <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--line)' }}>
          <button
            type="button"
            className={styles.inlineLink}
            onClick={() => {
              setSsoOpen((v) => !v);
              setErr('');
              setSsoInfo(null);
            }}
          >
            {ssoOpen ? 'Hide Enterprise SSO' : 'Sign in with Enterprise SSO (SAML / OIDC)'}
          </button>

          {ssoOpen && (
            <form
              onSubmit={handleEnterpriseSso}
              className={styles.form}
              style={{ marginTop: 10 }}
              aria-label="Enterprise SSO sign-in"
            >
              <div className={styles.field}>
                <label htmlFor="sso-org-slug" className={styles.label}>
                  Organization Slug
                </label>
                <input
                  id="sso-org-slug"
                  name="orgSlug"
                  className="input"
                  value={ssoOrgSlug}
                  onChange={(e) => setSsoOrgSlug(e.target.value)}
                  placeholder="acme-appsec"
                  autoComplete="off"
                  spellCheck={false}
                  required
                  maxLength={64}
                />
              </div>
              <button type="submit" className="btn btn-ghost" disabled={!!busy}>
                {busy === 'sso' ? 'Checking SSO…' : 'Continue with Enterprise SSO'}
              </button>
              {ssoInfo && ssoInfo.protocol === 'saml2' && (
                <div
                  className="muted small"
                  style={{ display: 'flex', flexDirection: 'column', gap: 4 }}
                >
                  {ssoInfo.idpSsoUrl ? (
                    <a
                      href={ssoInfo.idpSsoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="link"
                    >
                      Open {ssoInfo.orgName} SAML IdP Sign-In →
                    </a>
                  ) : (
                    <span>
                      Initiate SAML 2.0 sign-in from your corporate Identity Provider portal.
                    </span>
                  )}
                  <span>
                    SP Metadata: <code className="mono">{ssoInfo.samlMetadataUrl}</code>
                  </span>
                </div>
              )}
            </form>
          )}
        </div>
      )}

      {info && (
        <p className={styles.okBanner} role="status">
          {info}
        </p>
      )}
      {err && (
        <p id="auth-msg" className={styles.errBanner} role="alert">
          {err}
        </p>
      )}
    </div>
  );
}
