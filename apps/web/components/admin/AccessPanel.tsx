'use client';
import { useState, type FormEvent } from 'react';
import type { AdminUserControl } from '../../lib/admin-control-types';
import { api } from '../../lib/api';
import Badge from '../Badge';
import Button from '../Button';
import EmptyState from '../EmptyState';
import TextInput from '../TextInput';
import Notice from './Notice';
import { useAdminAction } from './use-admin-action';
import { vi } from '../../lib/admin-vi';

const time = (ts: number | null) => (ts ? new Date(ts).toLocaleString('vi-VN') : 'Chưa bao giờ');

/** Identity, sign-in security, sessions, tokens and the change history of one account. */
export default function AccessPanel({
  data,
  reload,
}: {
  data: AdminUserControl;
  reload: () => unknown;
}) {
  const { profile: p } = data;
  const base = `/admin/users/${encodeURIComponent(p.id)}`;
  const { busy, notice, run } = useAdminAction(reload);
  const [name, setName] = useState(p.name);
  const [handle, setHandle] = useState(p.handle ?? '');
  const [organization, setOrganization] = useState(p.organization ?? '');
  const [listed, setListed] = useState(p.showOnLeaderboard);

  const patch = {
    ...(name.trim() && name.trim() !== p.name ? { name: name.trim() } : {}),
    ...(handle.trim() && handle.trim() !== p.handle ? { handle: handle.trim() } : {}),
    ...(organization.trim() && organization.trim() !== p.organization
      ? { organization: organization.trim() }
      : {}),
    ...(listed !== p.showOnLeaderboard ? { showOnLeaderboard: listed } : {}),
  };

  function saveProfile(e: FormEvent) {
    e.preventDefault();
    void run(() => api(`${base}/profile`, { method: 'PATCH', body: patch }), 'Đã cập nhật hồ sơ.');
  }

  return (
    <div className="stack">
      <Notice notice={notice} />
      <div className="admin-grid-2">
        <section className="panel" aria-labelledby="ac-profile">
          <h2 id="ac-profile" className="h-panel">
            Hồ sơ
          </h2>
          <form onSubmit={saveProfile} className="stack">
            <TextInput
              id="ac-name"
              label="Tên"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <TextInput
              id="ac-handle"
              label="Biệt danh"
              maxLength={24}
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
            />
            <TextInput
              id="ac-org"
              label="Tổ chức"
              maxLength={100}
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
            />
            <label className="row" style={{ gap: 8 }}>
              <input
                type="checkbox"
                checked={listed}
                onChange={(e) => setListed(e.target.checked)}
              />
              Hiện trên bảng xếp hạng
            </label>
            <div>
              <Button type="submit" disabled={busy || Object.keys(patch).length === 0}>
                Lưu hồ sơ
              </Button>
            </div>
          </form>
        </section>

        <section className="panel" aria-labelledby="ac-signin">
          <h2 id="ac-signin" className="h-panel">
            Đăng nhập
          </h2>
          <dl className="stats">
            <div>
              <dt>Email</dt>
              <dd style={{ overflowWrap: 'anywhere' }}>{p.email ?? 'Không có'}</dd>
            </div>
            <div>
              <dt>Cách đăng nhập</dt>
              <dd>{data.signInMethods.map(vi).join(', ') || 'Mã mời'}</dd>
            </div>
            <div>
              <dt>Đã tạo</dt>
              <dd>{time(p.createdAt)}</dd>
            </div>
            <div>
              <dt>Đăng nhập gần nhất</dt>
              <dd>{time(p.lastLoginAt)}</dd>
            </div>
            <div>
              <dt>Đồng ý nội quy</dt>
              <dd>{time(p.rulesAcceptedAt)}</dd>
            </div>
            <div>
              <dt>Xác thực 2 bước</dt>
              <dd>
                <Badge
                  label={p.mfaEnabled ? 'Đang bật' : 'Đang tắt'}
                  tone={p.mfaEnabled ? 'success' : 'neutral'}
                />
              </dd>
            </div>
            {data.organizations.length > 0 && (
              <div>
                <dt>Tổ chức</dt>
                <dd>{data.organizations.map((o) => `${o.name} (${o.role})`).join(', ')}</dd>
              </div>
            )}
          </dl>
          {p.mfaEnabled && (
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() =>
                void run(
                  () => api(`${base}/mfa/reset`, { method: 'POST', body: {} }),
                  'Đã tắt xác thực 2 bước. Học viên có thể cài lại.',
                )
              }
            >
              Tắt xác thực 2 bước
            </Button>
          )}
        </section>
      </div>

      <section className="panel" aria-labelledby="ac-sessions">
        <div className="row between" style={{ marginBottom: 12 }}>
          <h2 id="ac-sessions" className="h-panel" style={{ margin: 0 }}>
            Phiên đăng nhập ({data.sessions.length})
          </h2>
          <Button
            variant="danger"
            disabled={busy || !data.sessions.some((s) => !s.current)}
            onClick={() =>
              void run(
                () => api(`${base}/sessions/revoke`, { method: 'POST', body: {} }),
                'Đã kết thúc mọi phiên khác. Web thật cập nhật trong vòng một phút.',
              )
            }
          >
            Kết thúc tất cả
          </Button>
        </div>
        {data.sessions.length === 0 ? (
          <p className="muted small">Không đăng nhập ở đâu.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Thiết bị</th>
                  <th scope="col">Đăng nhập lúc</th>
                  <th scope="col">Hoạt động gần nhất</th>
                  <th scope="col">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {data.sessions.map((s) => (
                  <tr key={s.id}>
                    <td className="small">{s.userAgent ?? 'Không rõ'}</td>
                    <td className="small muted">{time(s.createdAt)}</td>
                    <td className="small muted">{time(s.lastSeenAt)}</td>
                    <td>
                      {s.current ? (
                        <span className="small muted">Phiên này</span>
                      ) : (
                        <Button
                          variant="ghost"
                          disabled={busy}
                          onClick={() =>
                            void run(
                              () =>
                                api(`${base}/sessions/revoke`, {
                                  method: 'POST',
                                  body: { sessionId: s.id },
                                }),
                              'Đã kết thúc phiên.',
                            )
                          }
                        >
                          Kết thúc
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {data.tokens.length > 0 && (
        <section className="panel" aria-labelledby="ac-tokens">
          <h2 id="ac-tokens" className="h-panel">
            API token ({data.tokens.length})
          </h2>
          <ul className="labs">
            {data.tokens.map((t) => (
              <li key={t.id} className="lab-row">
                <div>
                  <strong>{t.name}</strong> <code className="small muted">{t.prefix}…</code>
                  <div className="small muted">Dùng lần cuối: {time(t.lastUsedAt)}</div>
                </div>
                <Button
                  variant="ghost"
                  disabled={busy}
                  onClick={() =>
                    void run(
                      () =>
                        api(`${base}/tokens/${encodeURIComponent(t.id)}/revoke`, {
                          method: 'POST',
                          body: {},
                        }),
                      `Token “${t.name}” đã bị thu hồi.`,
                    )
                  }
                >
                  Thu hồi
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="panel" aria-labelledby="ac-history">
        <h2 id="ac-history" className="h-panel">
          Lịch sử tài khoản
        </h2>
        {data.history.length === 0 ? (
          <EmptyState
            title="Chưa có gì"
            description="Các thay đổi và lần đăng nhập sẽ hiện ở đây."
          />
        ) : (
          <div className="table-wrap" style={{ maxHeight: 360, overflowY: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Thời gian</th>
                  <th scope="col">Thao tác</th>
                  <th scope="col">Bởi</th>
                  <th scope="col">Lý do</th>
                </tr>
              </thead>
              <tbody>
                {data.history.map((h, i) => (
                  <tr key={`${h.ts}_${i}`}>
                    <td className="small muted">{time(h.ts)}</td>
                    <td className="small">{vi(h.action)}</td>
                    <td className="mono small">{h.actor}</td>
                    <td className="small">{String(h.metadata?.reason ?? '—')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
