'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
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
  const [signOutBusy, setSignOutBusy] = useState(false);
  const [signOutError, setSignOutError] = useState(false);
  const [lockBusy, setLockBusy] = useState(false);
  const [lockError, setLockError] = useState(false);
  const sessionRequestVersion = useRef(0);

  const load = useCallback(async () => {
    const version = ++sessionRequestVersion.current;
    try {
      const nextSession = await api<AdminSessionResponse>('/admin-session');
      if (version !== sessionRequestVersion.current) return;
      setSession(nextSession);
      setError(null);
    } catch (e) {
      if (version !== sessionRequestVersion.current) return;
      const err = e as ApiError;
      if (err.status === 401) router.replace('/login');
      else setError(err);
    }
  }, [router]);

  useEffect(() => {
    const requestVersion = sessionRequestVersion;
    void load();
    const relock = () => {
      requestVersion.current++;
      setSession((s) => (s ? { ...s, unlockedUntil: null } : s));
    };
    window.addEventListener(ADMIN_LOCKED_EVENT, relock);
    // The server decides when the console locks; this only makes the screen follow.
    const timer = window.setInterval(() => void load(), 60_000);
    return () => {
      requestVersion.current++;
      window.removeEventListener(ADMIN_LOCKED_EVENT, relock);
      window.clearInterval(timer);
    };
  }, [load]);

  async function lock() {
    if (lockBusy) return;
    sessionRequestVersion.current++;
    setLockBusy(true);
    setLockError(false);
    try {
      await api('/admin-session/lock', { method: 'POST', body: {} });
      setSession((s) => (s ? { ...s, unlockedUntil: null } : s));
    } catch {
      setLockError(true);
    } finally {
      await load();
      setLockBusy(false);
    }
  }
  async function signOut() {
    if (signOutBusy) return;
    setSignOutError(false);
    setSignOutBusy(true);
    try {
      await api('/logout', { method: 'POST', body: {} });
      window.location.assign('/login');
    } catch {
      setSignOutError(true);
    } finally {
      setSignOutBusy(false);
    }
  }

  const unlocked = Boolean(session?.unlockedUntil);
  return (
    <>
      <ThemeSync />
      <header className="nav admin-bar">
        <div className="wrap nav-in">
          <div className="row" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <strong>Quản trị Try2AT</strong>
            <Badge label="Chỉ trên máy này" tone="success" />
            {session && (
              <Badge
                label={
                  session.store === 'firestore'
                    ? `Dữ liệu thật: ${session.projectId}`
                    : 'Dữ liệu mẫu'
                }
                tone={session.store === 'firestore' ? 'danger' : 'neutral'}
              />
            )}
          </div>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {session && <span className="small muted">{session.operator.name}</span>}
            {unlocked && (
              <Button variant="secondary" disabled={lockBusy} onClick={() => void lock()}>
                Khóa màn hình
              </Button>
            )}
            {(session || error?.status === 403) && (
              <Button variant="ghost" disabled={signOutBusy} onClick={() => void signOut()}>
                Đăng xuất
              </Button>
            )}
          </div>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="wrap app-main">
        {signOutError && (
          <div role="alert">
            Chưa xác nhận được việc đăng xuất. Hãy thử lại hoặc tải lại trang để kiểm tra phiên.
          </div>
        )}
        {lockError && (
          <div role="alert">
            Chưa xác nhận được việc khóa màn hình. Hãy kiểm tra trạng thái và thử khóa lại.
          </div>
        )}
        {error && !session ? (
          <InlineError message={error.message} onRetry={() => void load()} retryLabel="Thử lại" />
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
          ? 'Lưu mã dự phòng'
          : enrolling
            ? 'Cài ứng dụng xác thực'
            : 'Mở khóa trang quản trị'}
      </h1>
      {message && (
        <div className="notice err" role="alert">
          {message}
        </div>
      )}

      {backupCodes ? (
        <>
          <p className="muted" style={{ margin: 0 }}>
            Mỗi mã dùng được một lần khi bạn mất điện thoại. Các mã này không hiện lại.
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
            Tôi đã lưu
          </Button>
        </>
      ) : enrolling && !setup ? (
        <>
          <p className="muted" style={{ margin: 0 }}>
            Mỗi lần mở khóa, trang này hỏi mã 6 số. Trước tiên hãy kết nối một ứng dụng như Google
            Authenticator hoặc Microsoft Authenticator.
          </p>
          <Button disabled={busy} onClick={() => void run(async () => setSetup(await setupMfa()))}>
            Bắt đầu cài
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
                  alt="Mã QR cho ứng dụng xác thực"
                  width={200}
                  height={200}
                  style={{ background: '#fff', padding: 8, borderRadius: 8 }}
                />
              )}
              <p className="small" style={{ margin: 0, overflowWrap: 'anywhere' }}>
                Khóa cài đặt: <code>{setup.secret}</code>
              </p>
            </>
          )}
          <TextInput
            id="unlock-code"
            label={setup ? 'Mã 6 số' : 'Mã 6 số hoặc mã dự phòng'}
            required
            autoFocus
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <Button type="submit" disabled={busy || code.trim().length < 6}>
            {setup ? 'Bật' : 'Mở khóa'}
          </Button>
          {!setup && (
            <p className="muted small" style={{ margin: 0 }}>
              Tự khóa lại sau 15 phút không thao tác.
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
          Mở khóa bản mẫu
        </Button>
      )}
    </section>
  );
}
