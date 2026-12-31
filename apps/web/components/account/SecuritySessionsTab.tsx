'use client';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import styles from '@/app/(app)/profile/profile.module.css';
import Badge from '@/components/Badge';
import Skeleton from '@/components/Skeleton';
import {
  ApiError,
  api,
  disableMfa,
  enableMfa,
  fetchMfaStatus,
  fetchSecurityOverview,
  fetchSessions,
  revokeOtherSessions,
  revokeSession,
  setupMfa,
} from '@/lib/api';
import type {
  MfaSetupResponse,
  MfaStatusResponse,
  SecurityOverviewResponse,
  SessionItem,
} from '@/lib/types';

function summarizeUa(ua: string): string {
  const s = ua.toLowerCase();
  let browser = 'Client';
  if (s.includes('edg/')) browser = 'Edge';
  else if (s.includes('chrome/')) browser = 'Chrome';
  else if (s.includes('firefox/')) browser = 'Firefox';
  else if (s.includes('safari/') && !s.includes('chrome/')) browser = 'Safari';
  else if (s.includes('curl') || s.includes('node') || s.includes('undici')) browser = 'CLI / HTTP';

  let os = '';
  if (s.includes('windows')) os = 'Windows';
  else if (s.includes('mac os') || s.includes('macintosh')) os = 'macOS';
  else if (s.includes('linux')) os = 'Linux';
  else if (s.includes('android')) os = 'Android';
  else if (s.includes('iphone') || s.includes('ipad')) os = 'iOS';

  return os ? `${browser} on ${os}` : browser;
}

export default function SecuritySessionsTab() {
  const router = useRouter();
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [security, setSecurity] = useState<SecurityOverviewResponse | null>(null);
  const [secLoading, setSecLoading] = useState(false);
  const [secMsg, setSecMsg] = useState('');
  const [secErr, setSecErr] = useState('');

  // TOTP MFA state
  const [mfaStatus, setMfaStatus] = useState<MfaStatusResponse | null>(null);
  const [mfaSetup, setMfaSetup] = useState<MfaSetupResponse | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [mfaDisableCode, setMfaDisableCode] = useState('');
  const [mfaBackupCodes, setMfaBackupCodes] = useState<string[] | null>(null);
  const [mfaBusy, setMfaBusy] = useState(false);
  const [mfaMsg, setMfaMsg] = useState('');
  const [mfaErr, setMfaErr] = useState('');
  const [copiedKey, setCopiedKey] = useState<'secret' | 'uri' | 'backups' | null>(null);

  // Danger zone state
  const [confirmDeleteStep, setConfirmDeleteStep] = useState(false);
  const [ownershipBlocked, setOwnershipBlocked] = useState(false);
  const [deletionInterrupted, setDeletionInterrupted] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [actionErr, setActionErr] = useState('');

  const loadSecurity = useCallback(async () => {
    setSecLoading(true);
    setSecErr('');
    try {
      const [sessRes, secRes, mfaRes] = await Promise.all([
        fetchSessions(),
        fetchSecurityOverview(),
        fetchMfaStatus(),
      ]);
      setSessions(sessRes.sessions);
      setSecurity(secRes);
      setMfaStatus(mfaRes);
    } catch (e) {
      setSecErr((e as ApiError).message);
    } finally {
      setSecLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSecurity();
  }, [loadSecurity]);

  async function handleStartMfaSetup() {
    setMfaBusy(true);
    setMfaErr('');
    setMfaMsg('');
    setMfaBackupCodes(null);
    try {
      const res = await setupMfa();
      setMfaSetup(res);
      setMfaCode('');
    } catch (err) {
      setMfaErr((err as ApiError).message);
    } finally {
      setMfaBusy(false);
    }
  }

  async function handleEnableMfa(e: React.FormEvent) {
    e.preventDefault();
    if (!mfaCode.trim()) return;
    setMfaBusy(true);
    setMfaErr('');
    setMfaMsg('');
    try {
      const res = await enableMfa(mfaCode.trim());
      setMfaBackupCodes(res.backupCodes);
      setMfaSetup(null);
      setMfaCode('');
      setMfaMsg('Two-Factor Authentication (TOTP) enabled! Save your backup codes now.');
      await loadSecurity();
    } catch (err) {
      setMfaErr((err as ApiError).message);
    } finally {
      setMfaBusy(false);
    }
  }

  async function handleDisableMfa(e: React.FormEvent) {
    e.preventDefault();
    if (!mfaDisableCode.trim()) return;
    setMfaBusy(true);
    setMfaErr('');
    setMfaMsg('');
    try {
      await disableMfa(mfaDisableCode.trim());
      setMfaDisableCode('');
      setMfaBackupCodes(null);
      setMfaSetup(null);
      setMfaMsg('Two-Factor Authentication has been disabled.');
      await loadSecurity();
    } catch (err) {
      setMfaErr((err as ApiError).message);
    } finally {
      setMfaBusy(false);
    }
  }

  async function copyText(kind: 'secret' | 'uri' | 'backups', value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(kind);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setCopiedKey(null);
    }
  }

  async function handleRevokeSession(sessionId: string, isCurrent: boolean) {
    setSecErr('');
    setSecMsg('');
    try {
      await revokeSession(sessionId);
      if (isCurrent) {
        router.replace('/login');
        return;
      }
      setSecMsg('Session revoked.');
      await loadSecurity();
    } catch (err) {
      setSecErr((err as ApiError).message);
    }
  }

  async function handleRevokeOtherSessions() {
    setSecErr('');
    setSecMsg('');
    try {
      const res = await revokeOtherSessions();
      setSecMsg(
        res.revokedCount > 0
          ? `Revoked ${res.revokedCount} other active session(s).`
          : 'No other active sessions found.',
      );
      await loadSecurity();
    } catch (err) {
      setSecErr((err as ApiError).message);
    }
  }

  async function deleteAccount() {
    setDeleteBusy(true);
    setActionErr('');
    setOwnershipBlocked(false);
    setDeletionInterrupted(false);
    try {
      await api<{ ok: boolean }>('/me', { method: 'DELETE' });
      router.replace('/login');
    } catch (err) {
      setActionErr((err as ApiError).message);
      setOwnershipBlocked((err as ApiError).code === 'organization_ownership_transfer_required');
      setDeletionInterrupted(
        ['account_deletion_incomplete', 'account_deletion_profile_deleted'].includes(
          (err as ApiError).code ?? '',
        ),
      );
      setDeleteBusy(false);
    }
  }

  return (
    <>
      {/* Two-Factor Authentication (RFC 6238 TOTP MFA) */}
      <section className="panel" aria-labelledby="mfa-heading">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            flexWrap: 'wrap',
            marginBottom: '0.75rem',
          }}
        >
          <h2 id="mfa-heading" className="h-panel" style={{ margin: 0 }}>
            Two-Factor Authentication (TOTP MFA)
          </h2>
          <Badge
            label={mfaStatus?.enabled ? '2FA Enabled' : 'Not Enabled'}
            tone={mfaStatus?.enabled ? 'success' : 'neutral'}
          />
        </div>

        <p className="muted small" style={{ marginTop: 0 }}>
          Protect your Try2AT Academy account with an RFC 6238 authenticator app (Google
          Authenticator, 1Password, Authy, or Bitwarden).
        </p>

        {mfaMsg && (
          <p className="form-ok" role="status">
            {mfaMsg}
          </p>
        )}
        {mfaErr && (
          <p className="form-err" role="alert">
            {mfaErr}
          </p>
        )}

        {mfaBackupCodes && mfaBackupCodes.length > 0 && (
          <div className={styles.secretReveal} role="status">
            <div>
              <strong>Save your single-use backup recovery codes</strong> — they are shown only
              once. Store them securely in a password manager.
            </div>
            <div className={styles.mfaCodeGrid}>
              {mfaBackupCodes.map((code) => (
                <code key={code} className={styles.mfaBackupChip}>
                  {code}
                </code>
              ))}
            </div>
            <div className="row" style={{ gap: '0.6rem' }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{ padding: '6px 12px', fontSize: '0.82rem' }}
                onClick={() => void copyText('backups', mfaBackupCodes.join('\n'))}
              >
                {copiedKey === 'backups' ? 'Copied All ✓' : 'Copy All Backup Codes'}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: '6px 12px', fontSize: '0.82rem' }}
                onClick={() => setMfaBackupCodes(null)}
              >
                I&apos;ve Saved Them
              </button>
            </div>
          </div>
        )}

        {secLoading && !mfaStatus ? (
          <Skeleton lines={2} />
        ) : mfaStatus?.enabled ? (
          <div className={styles.mfaBox}>
            <div className="muted small">
              Enabled{' '}
              {mfaStatus.enabledAt ? new Date(mfaStatus.enabledAt).toLocaleString() : 'recently'} ·{' '}
              <strong>{mfaStatus.backupCodesRemaining}</strong> backup recovery code(s) remaining.
            </div>
            <form onSubmit={handleDisableMfa} className={styles.formGrid}>
              <div className={styles.field} style={{ maxWidth: '380px' }}>
                <label htmlFor="mfa-disable-code" className={styles.label}>
                  Enter 6-digit TOTP code or backup code to disable 2FA
                </label>
                <input
                  id="mfa-disable-code"
                  className="input mono"
                  value={mfaDisableCode}
                  onChange={(e) => setMfaDisableCode(e.target.value)}
                  placeholder="123456 or ABCD-EFGH"
                  autoComplete="one-time-code"
                  maxLength={32}
                  required
                />
              </div>
              <div className="row">
                <button
                  type="submit"
                  className="btn btn-ghost"
                  style={{ borderColor: 'rgba(248,113,113,0.5)', color: 'var(--danger)' }}
                  disabled={mfaBusy}
                >
                  {mfaBusy ? 'Verifying…' : 'Disable 2FA'}
                </button>
              </div>
            </form>
          </div>
        ) : mfaSetup ? (
          <div className={styles.mfaBox}>
            <div>
              <strong>Step 1: Add this secret to your authenticator app</strong>
              <p className="muted small" style={{ margin: '0.25rem 0 0' }}>
                Issuer: <code>{mfaSetup.issuer}</code> · {mfaSetup.digits} digits ·{' '}
                {mfaSetup.period}s period
              </p>
            </div>

            {mfaSetup.qrDataUri && (
              <div className={styles.mfaQrRow}>
                <div className={styles.mfaQrCard}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={mfaSetup.qrDataUri}
                    alt="Authenticator QR code"
                    width={184}
                    height={184}
                    className={styles.mfaQrImg}
                  />
                </div>
                <div className={styles.mfaQrHelp}>
                  <strong>Scan with your authenticator app</strong>
                  <p className="muted small" style={{ margin: 0 }}>
                    Open Google Authenticator, 1Password, Authy, or Bitwarden and scan this QR code.
                    If you cannot scan, enter the Base32 key below manually.
                  </p>
                </div>
              </div>
            )}

            <div className={styles.field}>
              <span className={styles.label}>Manual Entry Secret (Base32)</span>
              <div className={styles.secretCode}>
                <span>{mfaSetup.secret}</span>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ padding: '5px 10px', fontSize: '0.8rem' }}
                  onClick={() => void copyText('secret', mfaSetup.secret)}
                >
                  {copiedKey === 'secret' ? 'Copied ✓' : 'Copy Secret'}
                </button>
              </div>
            </div>

            <div className={styles.field}>
              <span className={styles.label}>Authenticator Provisioning URI (otpauth://)</span>
              <div className={styles.secretCode}>
                <span>{mfaSetup.otpauthUri}</span>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ padding: '5px 10px', fontSize: '0.8rem' }}
                  onClick={() => void copyText('uri', mfaSetup.otpauthUri)}
                >
                  {copiedKey === 'uri' ? 'Copied ✓' : 'Copy URI'}
                </button>
              </div>
            </div>

            <form onSubmit={handleEnableMfa} className={styles.formGrid}>
              <div className={styles.field} style={{ maxWidth: '340px' }}>
                <label htmlFor="mfa-verify-code" className={styles.label}>
                  Step 2: Enter the 6-digit verification code from your app
                </label>
                <input
                  id="mfa-verify-code"
                  className="input mono"
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  placeholder="000000"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={12}
                  required
                />
              </div>
              <div className="row" style={{ gap: '0.6rem' }}>
                <button type="submit" className="btn btn-primary" disabled={mfaBusy}>
                  {mfaBusy ? 'Verifying…' : 'Verify & Enable 2FA'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={mfaBusy}
                  onClick={() => {
                    setMfaSetup(null);
                    setMfaCode('');
                    setMfaErr('');
                  }}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        ) : (
          <div className="row">
            <button
              type="button"
              className="btn btn-primary"
              disabled={mfaBusy}
              onClick={() => void handleStartMfaSetup()}
            >
              {mfaBusy ? 'Initializing…' : 'Set Up Authenticator App (TOTP)'}
            </button>
          </div>
        )}
      </section>

      <section className="panel" aria-labelledby="providers-heading">
        <h2 id="providers-heading" className="h-panel">
          Linked Sign-In Providers
        </h2>
        {secLoading && !security ? (
          <Skeleton lines={3} />
        ) : (
          <div className={styles.providerGrid}>
            {(security?.linkedProviders ?? []).map((p) => (
              <div key={p.provider} className={styles.providerCard}>
                <div>
                  <div style={{ fontWeight: 600 }}>{p.label}</div>
                  <div className="muted small">
                    {p.lastUsedAt
                      ? `Last used ${new Date(p.lastUsedAt).toLocaleDateString()}`
                      : 'Not linked'}
                  </div>
                </div>
                <Badge
                  label={p.linked ? 'Connected' : 'Unlinked'}
                  tone={p.linked ? 'success' : 'neutral'}
                />
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="panel" aria-labelledby="sessions-heading">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            flexWrap: 'wrap',
            marginBottom: '0.85rem',
          }}
        >
          <h2 id="sessions-heading" className="h-panel" style={{ margin: 0 }}>
            Active &amp; Recent Sessions ({sessions.filter((s) => !s.revoked).length} active)
          </h2>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ padding: '7px 12px', fontSize: '0.84rem' }}
            onClick={() => void handleRevokeOtherSessions()}
          >
            Revoke all other sessions
          </button>
        </div>

        {secMsg && (
          <p className="form-ok" role="status">
            {secMsg}
          </p>
        )}
        {secErr && (
          <p className="form-err" role="alert">
            {secErr}
          </p>
        )}

        {secLoading && sessions.length === 0 ? (
          <Skeleton lines={3} />
        ) : sessions.length === 0 ? (
          <p className="muted small" style={{ margin: 0 }}>
            No recorded browser sessions yet.
          </p>
        ) : (
          <div className={styles.listStack}>
            {sessions.map((s) => (
              <div key={s.id} className={styles.itemRow}>
                <div>
                  <div className="row" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
                    <strong>{summarizeUa(s.userAgent)}</strong>
                    {s.current && <Badge label="Current session" tone="success" />}
                    {s.revoked && <Badge label="Revoked" tone="danger" />}
                  </div>
                  <div className="muted small" style={{ marginTop: '0.2rem' }}>
                    Signed in {new Date(s.createdAt).toLocaleString()} · Last seen{' '}
                    {new Date(s.lastSeenAt).toLocaleString()}
                  </div>
                </div>
                {!s.revoked && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ padding: '6px 12px', fontSize: '0.84rem' }}
                    onClick={() => void handleRevokeSession(s.id, s.current)}
                  >
                    {s.current ? 'Sign out' : 'Revoke'}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="panel" aria-labelledby="audit-heading">
        <h2 id="audit-heading" className="h-panel">
          Security Audit Log
        </h2>
        {!security || security.auditLog.length === 0 ? (
          <p className="muted small" style={{ margin: 0 }}>
            No security events recorded yet.
          </p>
        ) : (
          <div className={styles.listStack}>
            {security.auditLog.slice(0, 15).map((ev) => (
              <div key={ev.id} className={styles.itemRow}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>{ev.summary}</div>
                  <div className="muted small">{new Date(ev.ts).toLocaleString()}</div>
                </div>
                <Badge
                  label={ev.type.replace('_', ' ')}
                  tone={ev.type.includes('revoked') ? 'warning' : 'neutral'}
                />
              </div>
            ))}
          </div>
        )}
      </section>

      <section className={`panel ${styles.dangerZone}`} aria-labelledby="privacy-title">
        <h2 id="privacy-title" className="h-panel">
          Data Export (GDPR) &amp; Danger Zone
        </h2>
        <p className="muted small">
          Download a portable JSON archive of your profile, progress, notes and retained note
          revisions, bookmarks, certificates, API token metadata, and sessions.
        </p>
        <div className="row" style={{ gap: '0.75rem', flexWrap: 'wrap' }}>
          <a className="btn btn-ghost" href="/api/me/export" download>
            Download Personal Data (JSON)
          </a>
          {!confirmDeleteStep && (
            <button
              type="button"
              className="btn btn-ghost"
              style={{ borderColor: 'rgba(248,113,113,0.5)', color: 'var(--danger)' }}
              onClick={() => setConfirmDeleteStep(true)}
            >
              Delete Account
            </button>
          )}
        </div>

        {confirmDeleteStep && (
          <div style={{ marginTop: '1rem', display: 'grid', gap: '0.65rem', maxWidth: '460px' }}>
            <p className="small" style={{ color: 'var(--danger)', margin: 0 }}>
              Step 2 of 2: Type <code>DELETE</code> below to permanently erase your account,
              certificates, API tokens, and progress. This cannot be undone.
            </p>
            <input
              className="input"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="Type DELETE to confirm"
              aria-label="Type DELETE to confirm account deletion"
            />
            <div className="row" style={{ gap: '0.6rem' }}>
              <button
                type="button"
                className="btn btn-primary"
                disabled={deleteBusy || deleteConfirmText.trim() !== 'DELETE'}
                onClick={() => void deleteAccount()}
              >
                {deleteBusy ? 'Deleting…' : 'Confirm Permanent Deletion'}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={deleteBusy}
                onClick={() => {
                  setConfirmDeleteStep(false);
                  setDeleteConfirmText('');
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {actionErr && (
          <p className="form-err" role="alert">
            {actionErr}
            {ownershipBlocked && (
              <>
                {' '}
                <Link href="/org">Manage organizations</Link>
              </>
            )}
            {deletionInterrupted && (
              <>
                {' '}
                <Link href="/login">Sign in again</Link>
              </>
            )}
          </p>
        )}
      </section>
    </>
  );
}
