'use client';
import PageTitle from '@/components/PageTitle';
import { useMemo, useState } from 'react';
import { inviteStatus } from '@try2at/shared';
import { SITE_URL } from '../../../../lib';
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
import { vi } from '../../../../lib/admin-vi';

type InviteStatus = ReturnType<typeof inviteStatus>;

function buildInviteLink(code: string): string {
  const url = new URL('/login', SITE_URL);
  url.searchParams.set('code', code);
  return url.href;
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
      .filter((inv) => statusFilter === 'all' || inviteStatus(inv) === statusFilter);
  }, [invites, statusFilter]);

  async function copyText(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setNotice({ tone: 'ok', text: `${label} đã được sao chép.` });
    } catch {
      setNotice({ tone: 'err', text: 'Không sao chép được, hãy tự chép từ khung mã.' });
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
      setNotice({ tone: 'ok', text: `Đã tạo mã mời cho ${created.name}.` });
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
      .map((text, index) => ({ text: text.trim(), line: index + 1 }))
      .filter(({ text }) => text);
    if (lines.length === 0) return;
    const seen = new Map<string, number>();
    const items = [];
    for (const { text, line } of lines) {
      const [identifier, displayName] = text.split(/[,\t;]/).map((part) => part.trim());
      const emailOnly = displayName === undefined && identifier.includes('@');
      const identity = emailOnly ? identifier.toLowerCase() : identifier;
      const name = displayName ?? identifier.slice(0, 80);
      if (
        !identity ||
        !name ||
        (!emailOnly && identity.length > 64) ||
        (emailOnly && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identity))
      ) {
        setNotice({
          tone: 'err',
          text: `Dòng ${line} cần một email hợp lệ hoặc ID (tối đa 64 ký tự) và họ tên.`,
        });
        return;
      }
      const firstLine = seen.get(identity);
      if (firstLine !== undefined) {
        setNotice({ tone: 'err', text: `Dòng ${line} trùng học viên ở dòng ${firstLine}.` });
        return;
      }
      seen.set(identity, line);
      items.push({
        ...(emailOnly ? { email: identity } : { uid: identity }),
        line,
        name,
        role: 'student' as const,
        singleUse: true,
        ttlHours: 168,
      });
    }

    setBulkBusy(true);
    setNotice(null);
    try {
      const res = await api<{ invites: AdminInviteItem[] }>('/admin/invites/bulk', {
        method: 'POST',
        body: { items },
      });
      setLatestCreated(res.invites);
      setBulkText('');
      setNotice({ tone: 'ok', text: `Đã tạo ${res.invites.length} mã mời cho lớp.` });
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
        text: `Đã tạo mã mời mới cho ${rotated.name}. Mã cũ đã bị thu hồi.`,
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
      setNotice({ tone: 'ok', text: `Mã mời của ${revokeTarget.name} đã bị thu hồi.` });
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
    return (
      <InlineError message={error.message} onRetry={() => void reload()} retryLabel="Thử lại" />
    );
  }

  return (
    <section aria-labelledby="adm-invites-title" className="stack">
      <div className="page-head">
        <div>
          <PageTitle id="adm-invites-title" className="h-page" text="Mã mời học viên" />
          <p className="muted small" style={{ margin: '4px 0 0' }}>
            Tạo liên kết mời dùng một lần hoặc có thời hạn, cho một người hoặc cả lớp.
          </p>
        </div>
      </div>

      {process.env.NEXT_PUBLIC_ADMIN_DEMO === '1' && (
        <p className="notice">
          Liên kết mời demo chỉ dùng trên máy thử với web học viên nối cùng kho dữ liệu mẫu.
        </p>
      )}

      {notice && (
        <div className={notice.tone === 'err' ? 'notice err' : 'notice'} role="status">
          {notice.text}
        </div>
      )}

      {latestCreated.length > 0 && (
        <section className="panel" aria-label="Mã mời vừa tạo">
          <div className="row between" style={{ marginBottom: 10 }}>
            <strong>Liên kết mời vừa tạo</strong>
            <Button
              variant="secondary"
              onClick={() =>
                void copyText(
                  latestCreated
                    .map((i) => `${i.name} (${i.uid}): ${buildInviteLink(i.code)}`)
                    .join('\n'),
                  'Tất cả liên kết',
                )
              }
            >
              Sao chép tất cả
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
                  onClick={() =>
                    void copyText(buildInviteLink(inv.code), `Liên kết của ${inv.name}`)
                  }
                >
                  Sao chép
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
            Mời một học viên
          </h2>
          <TextInput
            id="inv-uid"
            label="ID hoặc email học viên"
            placeholder="ví dụ: u_sv01 hoặc sv01@class.edu"
            value={uid}
            onChange={(e) => setUid(e.target.value)}
            required
          />
          <TextInput
            id="inv-name"
            label="Tên hiển thị"
            placeholder="ví dụ: Nguyễn Minh An"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
            <Select
              id="inv-role"
              label="Vai trò"
              value={role}
              onChange={(e) => setRole(e.target.value as 'student' | 'staff')}
              options={[
                { value: 'student', label: 'Học viên' },
                { value: 'staff', label: 'Quản trị (staff)' },
              ]}
            />
            <TextInput
              id="inv-ttl"
              label="Hết hạn sau (giờ)"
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
            <span className="small">Dùng một lần (hết hiệu lực ngay sau khi kích hoạt)</span>
          </label>
          <div>
            <Button type="submit" variant="primary" disabled={creating}>
              {creating ? 'Đang tạo…' : 'Tạo liên kết mời'}
            </Button>
          </div>
        </form>

        {/* ADM-021: Bulk Class Invite */}
        <section className="panel stack">
          <h2 className="h-panel" style={{ margin: 0 }}>
            Mời cả lớp
          </h2>
          <p className="muted small" style={{ margin: 0 }}>
            Dán mỗi dòng một học viên theo dạng <code>uid, Họ tên</code> hoặc mỗi dòng một email
            (tối đa 50 mã mời còn hiệu lực cho mỗi quản trị viên).
          </p>
          <TextArea
            id="inv-bulk"
            label="Danh sách học viên"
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
              {bulkBusy ? 'Đang tạo…' : 'Mời cả danh sách'}
            </Button>
          </div>
        </section>
      </div>

      {/* ADM-019 / ADM-022 / ADM-023: Invites table */}
      <div className="filters">
        <Select
          id="inv-status-filter"
          label="Lọc trạng thái"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | InviteStatus)}
          options={[
            { value: 'all', label: `Tất cả (${invites.length})` },
            { value: 'active', label: 'Đang hoạt động' },
            { value: 'used', label: 'Đã dùng' },
            { value: 'expired', label: 'Hết hạn' },
            { value: 'revoked', label: 'Đã thu hồi' },
          ]}
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="Không có mã mời nào"
          description="Tạo mã mời ở phía trên để thêm học viên."
        />
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Học viên</th>
                <th scope="col">Vai trò</th>
                <th scope="col">Trạng thái</th>
                <th scope="col">Hết hạn</th>
                <th scope="col">Mã</th>
                <th scope="col">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((inv) => {
                const st = inviteStatus(inv);
                return (
                  <tr key={inv.code}>
                    <td>
                      <strong>{inv.name}</strong>
                      <div className="small muted mono">{inv.uid}</div>
                    </td>
                    <td>
                      <Badge
                        label={vi(inv.role)}
                        tone={inv.role === 'staff' ? 'warning' : 'neutral'}
                      />
                    </td>
                    <td>
                      <Badge
                        label={vi(st)}
                        tone={st === 'active' ? 'success' : st === 'revoked' ? 'danger' : 'neutral'}
                      />
                    </td>
                    <td className="small muted">
                      {inv.expiresAt
                        ? new Date(inv.expiresAt).toLocaleString('vi-VN')
                        : 'Không hết hạn'}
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
                                `Liên kết mời của ${inv.name}`,
                              )
                            }
                          >
                            Sao chép
                          </button>
                        )}
                        {!inv.revoked && (
                          <button
                            type="button"
                            className="btn btn-secondary"
                            disabled={actionBusy === inv.code}
                            onClick={() => void handleResend(inv)}
                          >
                            Gửi lại (mã mới)
                          </button>
                        )}
                        {!inv.revoked && (
                          <button
                            type="button"
                            className="btn btn-danger"
                            disabled={actionBusy === inv.code}
                            onClick={() => setRevokeTarget(inv)}
                          >
                            Thu hồi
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
        title={`Thu hồi mã mời của ${revokeTarget?.name ?? ''}?`}
        description="Sau khi thu hồi, mã mời này ngừng hoạt động ngay và không dùng được nữa."
        confirmLabel="Thu hồi mã mời"
        tone="danger"
        busy={Boolean(actionBusy)}
        onConfirm={() => void handleRevoke()}
        onCancel={() => setRevokeTarget(null)}
      />
    </section>
  );
}
