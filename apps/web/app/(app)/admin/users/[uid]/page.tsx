'use client';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import AccessPanel from '../../../../../components/admin/AccessPanel';
import CertificatesPanel from '../../../../../components/admin/CertificatesPanel';
import PlanPanel from '../../../../../components/admin/PlanPanel';
import Badge from '../../../../../components/Badge';
import Button from '../../../../../components/Button';
import Card from '../../../../../components/Card';
import ConfirmDialog from '../../../../../components/ConfirmDialog';
import EmptyState from '../../../../../components/EmptyState';
import InlineError from '../../../../../components/InlineError';
import Modal from '../../../../../components/Modal';
import Pagination from '../../../../../components/Pagination';
import Skeleton from '../../../../../components/Skeleton';
import TextInput from '../../../../../components/TextInput';
import type { AdminUserControl } from '../../../../../lib/admin-control-types';
import type { AdminUserDetailResponse } from '../../../../../lib/admin-types';
import { ApiError, api } from '../../../../../lib/api';
import type { Me } from '../../../../../lib/types';
import { useApi } from '../../../../../lib/use-api';

type DetailTab = 'access' | 'plan' | 'certificates' | 'labs' | 'notes' | 'hints' | 'submissions';
const SUB_PAGE_SIZE = 15;

/**
 * SCR-11 Detail / ADM-010..ADM-018:
 * Comprehensive learner detail with lab progress, reflection notes (+ revision history),
 * hint unlock history, paginated flag submissions, role toggle (self-blocked),
 * disable+revoke, 2-step delete, and CSV export.
 */
export default function AdminUserDetailPage() {
  const { uid } = useParams<{ uid: string }>();
  const router = useRouter();
  const me = useApi<Me>('/me');
  const detail = useApi<AdminUserDetailResponse>(`/admin/users/${encodeURIComponent(uid)}`);

  const control = useApi<AdminUserControl>(`/admin/users/${encodeURIComponent(uid)}/control`);
  const openPlan = useSearchParams().get('tab') === 'plan';
  const [tab, setTab] = useState<DetailTab>(openPlan ? 'plan' : 'access');
  const [resetAllOpen, setResetAllOpen] = useState(false);
  const [subPage, setSubPage] = useState(1);
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [disableModalOpen, setDisableModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  if (detail.loading && !detail.data) return <Skeleton lines={6} />;
  if (detail.error) {
    return (
      <InlineError
        message={detail.error.message}
        onRetry={() => void detail.reload()}
        retryLabel="Retry"
      />
    );
  }
  if (!detail.data) return null;

  const { user, labs, submissions, notes, noteEntries, hintLevels, hintHistory = [] } = detail.data;
  const isSelf = me.data?.id === user.id;
  const solvedCount = labs.filter((l) => l.solved).length;
  const totalMinutes = Math.round(labs.reduce((sum, l) => sum + l.activeMinutes, 0));
  const targetRole = user.role === 'staff' ? 'student' : 'instructor';

  const subTotalPages = Math.max(1, Math.ceil(submissions.length / SUB_PAGE_SIZE));
  const safeSubPage = Math.min(subPage, subTotalPages);
  const pagedSubs = submissions.slice(
    (safeSubPage - 1) * SUB_PAGE_SIZE,
    safeSubPage * SUB_PAGE_SIZE,
  );

  async function handleRoleChange() {
    setBusy(true);
    setNotice(null);
    try {
      await api(`/admin/users/${encodeURIComponent(user.id)}/role`, {
        method: 'PATCH',
        body: { role: targetRole },
      });
      setRoleModalOpen(false);
      setNotice({
        tone: 'ok',
        text: `Role updated to ${targetRole === 'instructor' ? 'Instructor (staff)' : 'Student'} and recorded in audit logs.`,
      });
      await detail.reload();
    } catch (e) {
      setNotice({ tone: 'err', text: (e as ApiError).message });
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleDisable() {
    setBusy(true);
    setNotice(null);
    const nextDisabled = !user.disabled;
    try {
      const res = await api<{ revokedSessions?: number }>(
        `/admin/users/${encodeURIComponent(user.id)}/disable`,
        {
          method: 'POST',
          body: { disabled: nextDisabled },
        },
      );
      setDisableModalOpen(false);
      setNotice({
        tone: 'ok',
        text: nextDisabled
          ? `Account disabled. Revoked ${res.revokedSessions ?? 0} active session(s) and auth tokens.`
          : 'Account re-enabled. Learner may sign in again with preserved progress.',
      });
      await detail.reload();
    } catch (e) {
      setNotice({ tone: 'err', text: (e as ApiError).message });
    } finally {
      setBusy(false);
    }
  }

  const reloadAll = () => Promise.all([detail.reload(), control.reload()]);

  async function changeProgress(labId: string, action: 'reset' | 'solve' | 'unsolve') {
    setBusy(true);
    setNotice(null);
    try {
      const res = await api<{ certificatesUsingLab: string[] }>(
        `/admin/users/${encodeURIComponent(user.id)}/progress/${encodeURIComponent(labId)}`,
        { method: 'PATCH', body: { action } },
      );
      const what = { reset: 'reset', solve: 'marked solved', unsolve: 'marked not solved' }[action];
      setNotice({
        tone: 'ok',
        text:
          `${labId} ${what}.` +
          (res.certificatesUsingLab.length
            ? ` Certificate ${res.certificatesUsingLab.join(', ')} still counts this lab; revoke it if it should not stand.`
            : ''),
      });
      await reloadAll();
    } catch (e) {
      setNotice({ tone: 'err', text: (e as ApiError).message });
    } finally {
      setBusy(false);
    }
  }

  async function handleResetAll() {
    setBusy(true);
    setNotice(null);
    try {
      const res = await api<{ reset: number }>(
        `/admin/users/${encodeURIComponent(user.id)}/progress/reset-all`,
        { method: 'POST', body: { confirm: user.id } },
      );
      setNotice({ tone: 'ok', text: `Progress reset on ${res.reset} lab(s).` });
      await reloadAll();
    } catch (e) {
      setNotice({ tone: 'err', text: (e as ApiError).message });
    } finally {
      setResetAllOpen(false);
      setBusy(false);
    }
  }

  async function handleDeleteUser() {
    if (deleteConfirmText.trim() !== user.id) return;
    setBusy(true);
    setNotice(null);
    try {
      await api(`/admin/users/${encodeURIComponent(user.id)}`, { method: 'DELETE' });
      router.replace('/admin/users');
    } catch (e) {
      setNotice({ tone: 'err', text: (e as ApiError).message });
      setBusy(false);
    }
  }

  const labIdsWithNotes = Array.from(
    new Set([...Object.keys(notes ?? {}), ...Object.keys(noteEntries ?? {})]),
  );

  return (
    <section aria-labelledby="adm-u-title" className="stack">
      <div className="page-head">
        <div>
          <Link href="/admin/users" className="link small">
            ← Back to learners
          </Link>
          <h1 id="adm-u-title" className="h-page" style={{ marginTop: 6 }}>
            {user.name} <code className="small muted">({user.id})</code>
          </h1>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
            <Badge
              label={user.role === 'staff' ? 'Instructor / Staff' : 'Student'}
              tone={user.role === 'staff' ? 'warning' : 'neutral'}
            />
            <Badge
              label={user.disabled ? 'Disabled' : 'Active'}
              tone={user.disabled ? 'danger' : 'success'}
            />
            {user.handle && <span className="small muted">@{user.handle}</span>}
            {user.organization && <span className="small muted">· {user.organization}</span>}
            {user.lastLoginAt && (
              <span className="small muted">
                · Last login: {new Date(user.lastLoginAt).toLocaleString()}
              </span>
            )}
          </div>
        </div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <a
            href={`/api/admin/users/${encodeURIComponent(user.id)}/export.csv`}
            className="btn btn-secondary"
            download
          >
            Export CSV
          </a>
          <Button
            variant="secondary"
            disabled={isSelf || busy}
            onClick={() => setRoleModalOpen(true)}
            title={isSelf ? 'You cannot change your own role' : undefined}
          >
            {user.role === 'staff' ? 'Demote to Student' : 'Promote to Instructor'}
          </Button>
          <button
            type="button"
            className={user.disabled ? 'btn btn-primary' : 'btn btn-danger'}
            disabled={isSelf || busy}
            onClick={() => setDisableModalOpen(true)}
            title={isSelf ? 'You cannot disable your own account' : undefined}
          >
            {user.disabled ? 'Re-enable account' : 'Disable & revoke sessions'}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={isSelf || busy}
            onClick={() => {
              setDeleteConfirmText('');
              setDeleteModalOpen(true);
            }}
          >
            Delete account
          </button>
        </div>
      </div>

      {isSelf && (
        <div className="notice">
          Viewing your own account. Self-role changes, self-disable, and self-deletion are blocked
          for safety.
        </div>
      )}

      {notice && (
        <div className={notice.tone === 'err' ? 'notice err' : 'notice'} role="status">
          {notice.text}
        </div>
      )}

      <div className="grid-4">
        <Card>
          <div className="muted small">Labs solved</div>
          <strong>
            {solvedCount}/{labs.length}
          </strong>
        </Card>
        <Card>
          <div className="muted small">Active time</div>
          <strong>{totalMinutes}m</strong>
        </Card>
        <Card>
          <div className="muted small">Reflection notes</div>
          <strong>{labIdsWithNotes.length} lab(s)</strong>
        </Card>
        <Card>
          <div className="muted small">Flag submissions</div>
          <strong>{detail.data.totalSubmissions ?? submissions.length}</strong>
        </Card>
      </div>

      <div className="admin-tabs" role="tablist" aria-label="Learner detail sections">
        {(
          [
            ['access', 'Account & access'],
            ['plan', 'Plan & exams'],
            ['certificates', `Certificates (${control.data?.certificates.length ?? 0})`],
            ['labs', `Lab progress (${labs.length})`],
            ['notes', `Reflection notes (${labIdsWithNotes.length})`],
            ['hints', `Hint history (${hintHistory.length})`],
            ['submissions', `Flag submissions (${submissions.length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`btn ${tab === id ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {(tab === 'access' || tab === 'plan' || tab === 'certificates') &&
        (control.error ? (
          <InlineError message={control.error.message} onRetry={() => void control.reload()} />
        ) : !control.data ? (
          <Skeleton lines={4} />
        ) : tab === 'access' ? (
          <AccessPanel data={control.data} reload={reloadAll} />
        ) : tab === 'plan' ? (
          <PlanPanel data={control.data} reload={reloadAll} />
        ) : (
          <CertificatesPanel data={control.data} reload={reloadAll} />
        ))}

      {tab === 'labs' && (
        <div className="row">
          <Button
            variant="danger"
            disabled={busy || !labs.some((l) => l.started || l.solved)}
            onClick={() => setResetAllOpen(true)}
          >
            Reset all progress
          </Button>
        </div>
      )}
      {tab === 'labs' && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Chapter</th>
                <th scope="col">Lab</th>
                <th scope="col">Status</th>
                <th scope="col">Hint level</th>
                <th scope="col">Wrong submits</th>
                <th scope="col">Active min</th>
                <th scope="col">Solved at</th>
                <th scope="col">Change</th>
              </tr>
            </thead>
            <tbody>
              {labs.map((l) => {
                const lv = hintLevels[l.id];
                return (
                  <tr key={l.id}>
                    <td>C{l.chapter}</td>
                    <td>
                      <strong>{l.title}</strong>
                      <div className="small muted mono">{l.id}</div>
                    </td>
                    <td>
                      <Badge
                        label={l.solved ? 'Solved' : l.started ? 'In progress' : 'Not started'}
                        tone={l.solved ? 'success' : l.started ? 'warning' : 'neutral'}
                      />
                    </td>
                    <td>{lv === -1 ? 'Capstone (none)' : `L${lv ?? 0}`}</td>
                    <td>{l.wrongSubmits}</td>
                    <td>{Math.floor(l.activeMinutes)}m</td>
                    <td className="small muted">
                      {l.solvedAt ? new Date(l.solvedAt).toLocaleString() : '—'}
                    </td>
                    <td>
                      <div className="row" style={{ gap: 6 }}>
                        <Button
                          variant="ghost"
                          disabled={busy}
                          onClick={() => void changeProgress(l.id, l.solved ? 'unsolve' : 'solve')}
                        >
                          {l.solved ? 'Mark not solved' : 'Mark solved'}
                        </Button>
                        {(l.started || l.solved) && (
                          <Button
                            variant="ghost"
                            disabled={busy}
                            onClick={() => void changeProgress(l.id, 'reset')}
                          >
                            Reset
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'notes' && (
        <div className="stack">
          {labIdsWithNotes.length === 0 ? (
            <EmptyState
              title="No reflection notes recorded"
              description="This learner has not saved any 'What I tried' reflection notes yet."
            />
          ) : (
            labIdsWithNotes.map((labId) => {
              const entries = noteEntries?.[labId];
              const legacy = notes?.[labId] ?? [];
              return (
                <section key={labId} className="panel">
                  <h3 className="h-panel" style={{ marginTop: 0 }}>
                    <code>{labId}</code>
                  </h3>
                  {entries && entries.length > 0 ? (
                    <div className="stack" style={{ gap: 12 }}>
                      {entries.map((entry) => (
                        <article
                          key={entry.id}
                          style={{
                            padding: 12,
                            border: '1px solid var(--line)',
                            borderRadius: 8,
                            background: 'var(--bg2)',
                          }}
                        >
                          <div className="row between" style={{ marginBottom: 6 }}>
                            <span className="small muted">
                              Created: {new Date(entry.createdAt).toLocaleString()}
                            </span>
                            {entry.updatedAt !== entry.createdAt && (
                              <span className="small muted">
                                Updated: {new Date(entry.updatedAt).toLocaleString()}
                              </span>
                            )}
                          </div>
                          <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{entry.text}</p>
                          {entry.revisions.length > 1 && (
                            <details style={{ marginTop: 8 }}>
                              <summary className="small muted">
                                Revision history ({entry.revisions.length} versions)
                              </summary>
                              <ul className="stack" style={{ gap: 6, marginTop: 8 }}>
                                {entry.revisions.map((rev, idx) => (
                                  <li key={`${entry.id}_${idx}`} className="small">
                                    <span className="muted">
                                      {new Date(rev.ts).toLocaleString()}:
                                    </span>{' '}
                                    {rev.text}
                                  </li>
                                ))}
                              </ul>
                            </details>
                          )}
                        </article>
                      ))}
                    </div>
                  ) : (
                    <ul className="stack" style={{ gap: 8 }}>
                      {legacy.map((text, idx) => (
                        <li key={idx} style={{ whiteSpace: 'pre-wrap' }}>
                          {text}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })
          )}
        </div>
      )}

      {tab === 'hints' && (
        <>
          {hintHistory.length === 0 ? (
            <EmptyState
              title="No hint unlock events logged"
              description="Hint unlock levels, timestamps, and unlock reasons appear here."
            />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Time</th>
                    <th scope="col">Lab</th>
                    <th scope="col">Unlocked level</th>
                    <th scope="col">Unlock reason</th>
                  </tr>
                </thead>
                <tbody>
                  {hintHistory.map((h, idx) => (
                    <tr key={`${h.labId}_${h.level}_${h.ts}_${idx}`}>
                      <td className="small muted">{new Date(h.ts).toLocaleString()}</td>
                      <td className="mono small">{h.labId}</td>
                      <td>
                        <Badge
                          label={`Level ${h.level}`}
                          tone={h.level >= 3 ? 'warning' : 'neutral'}
                        />
                      </td>
                      <td>{h.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {tab === 'submissions' && (
        <div className="stack">
          {pagedSubs.length === 0 ? (
            <EmptyState
              title="No flag submissions yet"
              description="Submitted flag attempts and outcomes appear here."
            />
          ) : (
            <>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Time</th>
                      <th scope="col">Lab</th>
                      <th scope="col">Result</th>
                      <th scope="col">Mismatch note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedSubs.map((s, idx) => (
                      <tr key={`${s.ts}_${idx}`}>
                        <td className="small muted">{new Date(s.ts).toLocaleString()}</td>
                        <td className="mono small">{s.labId}</td>
                        <td>
                          <Badge
                            label={s.correct ? 'Correct' : 'Incorrect'}
                            tone={s.correct ? 'success' : 'neutral'}
                          />
                        </td>
                        <td className="small muted">{s.mismatchReason ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination page={safeSubPage} totalPages={subTotalPages} onPageChange={setSubPage} />
            </>
          )}
        </div>
      )}

      <ConfirmDialog
        open={resetAllOpen}
        title={`Reset all progress of ${user.name}?`}
        description="Solved labs, hint levels, wrong submissions and active time go back to zero."
        bullets={[
          'Certificates, notes and submission history stay.',
          'The previous values are kept in the audit trail.',
        ]}
        confirmLabel="Reset all progress"
        tone="danger"
        busy={busy}
        onConfirm={() => void handleResetAll()}
        onCancel={() => setResetAllOpen(false)}
      />

      {/* ADM-015: Role change confirmation */}
      <ConfirmDialog
        open={roleModalOpen}
        title={`Change role for ${user.name}?`}
        description={`You are changing ${user.id} from ${user.role} to ${targetRole}.`}
        bullets={[
          'Firebase custom claims and portal role permissions sync immediately.',
          'Existing auth tokens are revoked so the new role takes effect on next refresh.',
          'Recorded in the security audit trail.',
        ]}
        confirmLabel={targetRole === 'instructor' ? 'Promote to Instructor' : 'Change to Student'}
        tone="primary"
        busy={busy}
        onConfirm={() => void handleRoleChange()}
        onCancel={() => setRoleModalOpen(false)}
      />

      {/* ADM-016: Disable / Re-enable confirmation */}
      <ConfirmDialog
        open={disableModalOpen}
        title={
          user.disabled ? `Re-enable ${user.name}?` : `Disable ${user.name} & revoke sessions?`
        }
        description={
          user.disabled
            ? `Re-enabling ${user.id} allows the learner to sign in again. All previous progress and notes remain intact.`
            : `Disabling ${user.id} immediately blocks access and revokes all active browser sessions and tokens.`
        }
        bullets={
          user.disabled
            ? ['Previous solved labs and notes remain preserved.', 'Learner must sign in again.']
            : [
                'All active sessions and Firebase refresh tokens are revoked immediately.',
                'Social login and invite-code login are blocked while disabled.',
                'Progress is preserved and can be restored by re-enabling the account.',
              ]
        }
        confirmLabel={user.disabled ? 'Re-enable account' : 'Disable & revoke sessions'}
        tone={user.disabled ? 'primary' : 'danger'}
        busy={busy}
        onConfirm={() => void handleToggleDisable()}
        onCancel={() => setDisableModalOpen(false)}
      />

      {/* ADM-017: Two-step permanent account deletion */}
      <Modal
        open={deleteModalOpen}
        title={`Permanently delete ${user.name}?`}
        onClose={() => setDeleteModalOpen(false)}
      >
        <p style={{ margin: 0 }}>
          This permanently removes the account and all associated training records. This cannot be
          undone.
        </p>
        <ul className="checks">
          <li>All solved lab progress, active minutes, and certificates</li>
          <li>All reflection notes and revision history</li>
          <li>All flag submission records, sessions, API tokens, and linked identities</li>
        </ul>
        <TextInput
          id="confirm-delete-uid"
          label={`Type "${user.id}" to confirm permanent deletion`}
          placeholder={user.id}
          value={deleteConfirmText}
          onChange={(e) => setDeleteConfirmText(e.target.value)}
        />
        <div className="modal-foot">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setDeleteModalOpen(false)}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={busy || deleteConfirmText.trim() !== user.id}
            onClick={() => void handleDeleteUser()}
          >
            {busy ? 'Deleting…' : 'Permanently delete account'}
          </button>
        </div>
      </Modal>
    </section>
  );
}
