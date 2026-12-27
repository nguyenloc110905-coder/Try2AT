'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { AdminSessionResponse } from '../../lib/admin-control-types';
import { ADMIN_LOCKED_EVENT, ApiError, api, enableMfa, setupMfa } from '../../lib/api';
import type { MfaSetupResponse } from '../../lib/types';
import Badge from '../Badge';
import Button from '../Button';
import InlineError from '../InlineError';
import Skeleton from '../Skeleton';
import TextInput from '../TextInput';
import ThemeSync from '../ThemeSync';
import ReasonPrompt from './ReasonPrompt';

/** Frame of the console that runs on the operator's machine: nothing renders until it is unlocked. */
export default function LocalAdminShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [session, setSession] = useState<AdminSessionResponse | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  const load = useCallback(async () => {
    try {
      setSession(await api<AdminSessionResponse>('/admin-session'));
      setError(null);
    } catch (e) {
      const err = e as ApiError;
      if (err.status === 401) router.replace('/login');
      else setError(err);
    }
  }, [router]);

  useEffect(() => {
    void load();
    const relock = () => setSession((s) => (s ? { ...s, unlockedUntil: null } : s));
    window.addEventListener(ADMIN_LOCKED_EVENT, relock);
    // The server decides when the console locks; this only makes the screen follow.
    const timer = window.setInterval(() => void load(), 60_000);
    return () => {
      window.removeEventListener(ADMIN_LOCKED_EVENT, relock);
      window.clearInterval(timer);
    };
  }, [load]);

  async function lock() {
    await api('/admin-session/lock', { method: 'POST', body: {} }).catch(() => {});
    await load();
  }
  async function signOut() {
    await api('/logout', { method: 'POST', body: {} }).catch(() => {});
    window.location.assign('/login');
  }

  const unlocked = Boolean(session?.unlockedUntil);
  return (
    <>
      <ThemeSync />
      <header className="nav admin-bar">
        <div className="wrap nav-in">
          <div className="row" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <strong>Try2AT Admin</strong>
            <Badge label="This machine only" tone="success" />
            {session && (
              <Badge
                label={
                  session.store === 'firestore' ? `Live data: ${session.projectId}` : 'Demo data'
                }
                tone={session.store === 'firestore' ? 'danger' : 'neutral'}
              />
            )}
          </div>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {session && <span className="small muted">{session.operator.name}</span>}
            {unlocked && (
              <Button variant="secondary" onClick={() => void lock()}>
                Lock
              </Button>
            )}
            {(session || error?.status === 403) && (
              <Button variant="ghost" onClick={() => void signOut()}>
                Sign out
              </Button>
            )}
          </div>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="wrap app-main">
        {error && !session ? (
          <InlineError message={error.message} onRetry={() => void load()} retryLabel="Retry" />
        ) : !session ? (
          <Skeleton lines={4} />
        ) : unlocked ? (
          <>
            {children}
            <ReasonPrompt />
          </>
        ) : (
          <LockedPanel session={session} onChanged={load} />
        )}
      </main>
    </>
  );
}

function LockedPanel({
  session,
  onChanged,
}: {
  session: AdminSessionResponse;
  onChanged: () => Promise<void>;
}) {
  const [setup, setSetup] = useState<MfaSetupResponse | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const enrolling = session.mfaRequired && !session.mfaEnrolled;

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage('');
    try {
      await action();
    } catch (e) {
      setMessage((e as ApiError).message);
    } finally {
      setCode('');
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void run(async () => {
      if (setup) {
        setBackupCodes((await enableMfa(code.trim())).backupCodes);
        setSetup(null);
        return;
      }
      await api('/admin-session/unlock', { method: 'POST', body: { code: code.trim() } });
      await onChanged();
    });
  }

  return (
    <section
      className="panel stack"
      aria-labelledby="unlock-title"
      style={{ maxWidth: 520, margin: '32px auto' }}
    >
      <h1 id="unlock-title" className="h-panel" style={{ margin: 0 }}>
        {backupCodes
          ? 'Save your backup codes'
          : enrolling
            ? 'Set up your authenticator app'
            : 'Unlock the admin console'}
      </h1>
      {message && (
        <div className="notice err" role="alert">
          {message}
        </div>
      )}

      {backupCodes ? (
        <>
          <p className="muted" style={{ margin: 0 }}>
            Each code works once if you lose your phone. They are not shown again.
          </p>
          <pre className="mono" style={{ margin: 0 }}>
            {backupCodes.join('\n')}
          </pre>
          <Button
            onClick={() => {
              setBackupCodes(null);
              void onChanged();
            }}
          >
            I saved them
          </Button>
        </>
      ) : enrolling && !setup ? (
        <>
          <p className="muted" style={{ margin: 0 }}>
            This console asks for a 6-digit code every time it unlocks. Connect an app such as
            Google Authenticator or Microsoft Authenticator first.
          </p>
          <Button disabled={busy} onClick={() => void run(async () => setSetup(await setupMfa()))}>
            Start setup
          </Button>
        </>
      ) : session.mfaRequired ? (
        <form onSubmit={submit} className="stack">
          {setup && (
            <>
              {setup.qrDataUri && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={setup.qrDataUri}
                  alt="QR code for your authenticator app"
                  width={200}
                  height={200}
                  style={{ background: '#fff', padding: 8, borderRadius: 8 }}
                />
              )}
              <p className="small" style={{ margin: 0, overflowWrap: 'anywhere' }}>
                Setup key: <code>{setup.secret}</code>
              </p>
            </>
          )}
          <TextInput
            id="unlock-code"
            label={setup ? '6-digit code' : '6-digit code or backup code'}
            required
            autoFocus
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <Button type="submit" disabled={busy || code.trim().length < 6}>
            {setup ? 'Turn on' : 'Unlock'}
          </Button>
          {!setup && (
            <p className="muted small" style={{ margin: 0 }}>
              Locks again after 15 minutes without activity.
            </p>
          )}
        </form>
      ) : (
        <Button
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await api('/admin-session/unlock', { method: 'POST', body: {} });
              await onChanged();
            })
          }
        >
          Unlock demo
        </Button>
      )}
    </section>
  );
}
