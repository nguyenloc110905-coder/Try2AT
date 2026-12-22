'use client';
import PageTitle from '@/components/PageTitle';
import { useMemo, useState } from 'react';
import Badge from '../../../../components/Badge';
import Button from '../../../../components/Button';
import ConfirmDialog from '../../../../components/ConfirmDialog';
import EmptyState from '../../../../components/EmptyState';
import InlineError from '../../../../components/InlineError';
import Select from '../../../../components/Select';
import Skeleton from '../../../../components/Skeleton';
import TextArea from '../../../../components/TextArea';
import TextInput from '../../../../components/TextInput';
import type { AdminInviteItem } from '../../../../lib/admin-types';
import { ApiError, api } from '../../../../lib/api';
import { useApi } from '../../../../lib/use-api';

type InviteStatus = 'active' | 'used' | 'expired' | 'revoked';

function getInviteStatus(inv: AdminInviteItem): InviteStatus {
  if (inv.revoked) return 'revoked';
  if (inv.usedAt && inv.singleUse) return 'used';
  if (inv.expiresAt && inv.expiresAt <= Date.now()) return 'expired';
  return 'active';
}

function buildInviteLink(code: string): string {
  if (typeof window === 'undefined') return `/login?code=${encodeURIComponent(code)}`;
  return `${window.location.origin}/login?code=${encodeURIComponent(code)}`;
}

/**
 * ADM-019..ADM-023:
 * Invite management console: single invite, bulk class invite, status filter,
 * copyable activation link, resend (rotates code), and revoke.
 */
export default function AdminInvitesPage() {
  const { data, loading, error, reload } = useApi<{ invites: AdminInviteItem[] }>('/admin/invites');
  const [statusFilter, setStatusFilter] = useState<'all' | InviteStatus>('all');

  // Single invite form
  const [uid, setUid] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<'student' | 'staff'>('student');
  const [ttlHours, setTtlHours] = useState('168');
  const [singleUse, setSingleUse] = useState(true);
  const [creating, setCreating] = useState(false);

  // Bulk invite form
  const [bulkText, setBulkText] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);

  // Revoke confirmation
  const [revokeTarget, setRevokeTarget] = useState<AdminInviteItem | null>(null);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [latestCreated, setLatestCreated] = useState<AdminInviteItem[]>([]);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const invites = useMemo(() => data?.invites ?? [], [data?.invites]);
  const filtered = useMemo(() => {
    return [...invites]
      .sort((a, b) => b.createdAt - a.createdAt)
      .filter((inv) => statusFilter === 'all' || getInviteStatus(inv) === statusFilter);
  }, [invites, statusFilter]);

  async function copyText(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setNotice({ tone: 'ok', text: `${label} copied to clipboard.` });
    } catch {
      setNotice({ tone: 'err', text: 'Clipboard unavailable; copy manually from the code box.' });
    }
  }

  async function handleCreateSingle(e: React.FormEvent) {
    e.preventDefault();
    if (!uid.trim() || !name.trim()) return;
    setCreating(true);
    setNotice(null);
    try {
      const created = await api<AdminInviteItem>('/admin/invites', {
        method: 'POST',
        body: {
          uid: uid.trim(),
          name: name.trim(),
          role,
          singleUse,
          ttlHours: Number(ttlHours) > 0 ? Number(ttlHours) : 168,
        },
      });
      setLatestCreated([created]);
      setUid('');
      setName('');
      setNotice({ tone: 'ok', text: `Invite created for ${created.name}.` });
      await reload();
    } catch (err) {
      setNotice({ tone: 'err', text: (err as ApiError).message });
    } finally {
      setCreating(false);
    }
  }

  async function handleBulkCreate() {
    const lines = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;
    const items = lines.map((line, i) => {
      const parts = line.split(/[,\t;]/).map((p) => p.trim());
      if (parts.length >= 2) {
        return {
          uid: parts[0],
          name: parts[1],
          role: 'student' as const,
          singleUse: true,
          ttlHours: 168,
        };
      }
      const raw = parts[0];
      const derivedUid = raw.includes('@')
        ? raw
            .split('@')[0]
            .replace(/[^a-zA-Z0-9_-]/g, '_')
            .slice(0, 48) || `learner_${i + 1}`
        : raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48) || `learner_${i + 1}`;
      return {
        uid: derivedUid,
        name: raw,
        role: 'student' as const,
        singleUse: true,
        ttlHours: 168,
      };
    });

    setBulkBusy(true);
    setNotice(null);
    try {
      const res = await api<{ invites: AdminInviteItem[] }>('/admin/invites/bulk', {
        method: 'POST',
        body: { items },
      });
      setLatestCreated(res.invites);
      setBulkText('');
      setNotice({ tone: 'ok', text: `Created ${res.invites.length} class invite(s).` });
      await reload();
    } catch (err) {
      setNotice({ tone: 'err', text: (err as ApiError).message });
    } finally {
      setBulkBusy(false);
    }
  }

  async function handleResend(inv: AdminInviteItem) {
    setActionBusy(inv.code);
    setNotice(null);
    try {
      const rotated = await api<AdminInviteItem>(
        `/admin/invites/${encodeURIComponent(inv.code)}/resend`,
        {
          method: 'POST',
          body: { rotateCode: true, ttlHours: 168 },
        },
      );
      setLatestCreated([rotated]);
      setNotice({
        tone: 'ok',
        text: `Generated a fresh invite code for ${rotated.name}. Previous code has been revoked.`,
      });
      await reload();
    } catch (err) {
      setNotice({ tone: 'err', text: (err as ApiError).message });
    } finally {
      setActionBusy(null);
    }
  }

  async function handleRevoke() {
    if (!revokeTarget) return;
    setActionBusy(revokeTarget.code);
    setNotice(null);
    try {
      await api(`/admin/invites/${encodeURIComponent(revokeTarget.code)}`, { method: 'DELETE' });
      setNotice({ tone: 'ok', text: `Invite for ${revokeTarget.name} revoked.` });
      setRevokeTarget(null);
      await reload();
    } catch (err) {
      setNotice({ tone: 'err', text: (err as ApiError).message });
    } finally {
      setActionBusy(null);
    }
  }

  if (loading && !data) return <Skeleton lines={5} />;
  if (error) {
    return <InlineError message={error.message} onRetry={() => void reload()} retryLabel="Retry" />;
  }

  return (
    <section aria-labelledby="adm-invites-title" className="stack">
      <div className="page-head">
        <div>
          <PageTitle id="adm-invites-title" className="h-page" text="Learner Invites" />
          <p className="muted small" style={{ margin: '4px 0 0' }}>
            Generate single-use or timed activation links for individuals or an entire cohort.
          </p>
        </div>
      </div>

      {notice && (
        <div className={notice.tone === 'err' ? 'notice err' : 'notice'} role="status">
          {notice.text}
        </div>
      )}

      {latestCreated.length > 0 && (
        <section className="panel" aria-label="Newly created invites">
          <div className="row between" style={{ marginBottom: 10 }}>
            <strong>Generated activation link(s)</strong>
            <Button
              variant="secondary"
              onClick={() =>
                void copyText(
                  latestCreated
                    .map((i) => `${i.name} (${i.uid}): ${buildInviteLink(i.code)}`)
                    .join('\n'),
                  'All links',
                )
              }
            >
              Copy all links
            </Button>
          </div>
          <ul className="stack" style={{ gap: 8 }}>
            {latestCreated.map((inv) => (
              <li key={inv.code} className="row between">
                <div>
                  <strong>{inv.name}</strong> <code className="small">{inv.uid}</code>
                  <div className="small mono muted">{buildInviteLink(inv.code)}</div>
                </div>
                <Button
                  variant="secondary"
                  onClick={() => void copyText(buildInviteLink(inv.code), `Link for ${inv.name}`)}
                >
                  Copy link
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="admin-grid-2">
        {/* ADM-020: Single Invite */}
        <form className="panel stack" onSubmit={(e) => void handleCreateSingle(e)}>
          <h2 className="h-panel" style={{ margin: 0 }}>
            Invite one learner
          </h2>
          <TextInput
            id="inv-uid"
            label="Learner ID or email"
            placeholder="e.g. u_sv01 or sv01@class.edu"
            value={uid}
            onChange={(e) => setUid(e.target.value)}
            required
          />
          <TextInput
            id="inv-name"
            label="Display name"
            placeholder="e.g. Nguyen Minh An"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
            <Select
              id="inv-role"
              label="Role"
              value={role}
              onChange={(e) => setRole(e.target.value as 'student' | 'staff')}
              options={[
                { value: 'student', label: 'Student' },
                { value: 'staff', label: 'Instructor / Staff' },
              ]}
            />
            <TextInput
              id="inv-ttl"
              label="Expires in (hours)"
              type="number"
              min={1}
              max={2160}
              value={ttlHours}
              onChange={(e) => setTtlHours(e.target.value)}
            />
          </div>
          <label className="row" style={{ gap: 8, alignItems: 'center' }}>
            <input
              type="checkbox"
              checked={singleUse}
              onChange={(e) => setSingleUse(e.target.checked)}
            />
            <span className="small">Single-use invite (expires immediately after activation)</span>
          </label>
          <div>
            <Button type="submit" variant="primary" disabled={creating}>
              {creating ? 'Generating…' : 'Generate invite link'}
            </Button>
          </div>
        </form>

        {/* ADM-021: Bulk Class Invite */}
        <section className="panel stack">
          <h2 className="h-panel" style={{ margin: 0 }}>
            Bulk invite class
          </h2>
          <p className="muted small" style={{ margin: 0 }}>
            Paste one learner per line as <code>uid, Full Name</code> or one email per line (up to
            50 active invites per instructor).
          </p>
          <TextArea
            id="inv-bulk"
            label="Learner list"
            rows={5}
            placeholder={'u_an, Nguyen An\nu_binh, Tran Binh\nchi@university.edu'}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
          />
          <div>
            <Button
              type="button"
              variant="secondary"
              disabled={bulkBusy || !bulkText.trim()}
              onClick={() => void handleBulkCreate()}
            >
              {bulkBusy ? 'Creating batch…' : 'Invite entire list'}
            </Button>
          </div>
        </section>
      </div>

      {/* ADM-019 / ADM-022 / ADM-023: Invites table */}
      <div className="filters">
        <Select
          id="inv-status-filter"
          label="Status filter"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | InviteStatus)}
          options={[
            { value: 'all', label: `All (${invites.length})` },
            { value: 'active', label: 'Active' },
            { value: 'used', label: 'Used' },
            { value: 'expired', label: 'Expired' },
            { value: 'revoked', label: 'Revoked' },
          ]}
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No invites found"
          description="Create an invite above to onboard learners into your training cohort."
        />
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Learner</th>
                <th scope="col">Role</th>
                <th scope="col">Status</th>
                <th scope="col">Expires</th>
                <th scope="col">Code</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((inv) => {
                const st = getInviteStatus(inv);
                return (
                  <tr key={inv.code}>
                    <td>
                      <strong>{inv.name}</strong>
                      <div className="small muted mono">{inv.uid}</div>
                    </td>
                    <td>
                      <Badge label={inv.role} tone={inv.role === 'staff' ? 'warning' : 'neutral'} />
                    </td>
                    <td>
                      <Badge
                        label={st}
                        tone={st === 'active' ? 'success' : st === 'revoked' ? 'danger' : 'neutral'}
                      />
                    </td>
                    <td className="small muted">
                      {inv.expiresAt ? new Date(inv.expiresAt).toLocaleString() : 'No expiry'}
                    </td>
                    <td className="mono small">{inv.code.slice(0, 10)}…</td>
                    <td>
                      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                        {st === 'active' && (
                          <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() =>
                              void copyText(
                                buildInviteLink(inv.code),
                                `Invite link for ${inv.name}`,
                              )
                            }
                          >
                            Copy link
                          </button>
                        )}
                        {!inv.revoked && (
                          <button
                            type="button"
                            className="btn btn-secondary"
                            disabled={actionBusy === inv.code}
                            onClick={() => void handleResend(inv)}
                          >
                            Resend (new code)
                          </button>
                        )}
                        {!inv.revoked && (
                          <button
                            type="button"
                            className="btn btn-danger"
                            disabled={actionBusy === inv.code}
                            onClick={() => setRevokeTarget(inv)}
                          >
                            Revoke
                          </button>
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

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        title={`Revoke invite for ${revokeTarget?.name ?? ''}?`}
        description="Once revoked, this invite code immediately stops working and cannot be redeemed."
        confirmLabel="Revoke invite"
        tone="danger"
        busy={Boolean(actionBusy)}
        onConfirm={() => void handleRevoke()}
        onCancel={() => setRevokeTarget(null)}
      />
    </section>
  );
}
