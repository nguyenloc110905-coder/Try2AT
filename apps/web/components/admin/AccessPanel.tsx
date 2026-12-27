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

const time = (ts: number | null) => (ts ? new Date(ts).toLocaleString() : 'Never');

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
    void run(() => api(`${base}/profile`, { method: 'PATCH', body: patch }), 'Profile updated.');
  }

  return (
    <div className="stack">
      <Notice notice={notice} />
      <div className="admin-grid-2">
        <section className="panel" aria-labelledby="ac-profile">
          <h2 id="ac-profile" className="h-panel">
            Profile
          </h2>
          <form onSubmit={saveProfile} className="stack">
            <TextInput
              id="ac-name"
              label="Name"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <TextInput
              id="ac-handle"
              label="Handle"
              maxLength={24}
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
            />
            <TextInput
              id="ac-org"
              label="Organization"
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
              Show on the leaderboard
            </label>
            <div>
              <Button type="submit" disabled={busy || Object.keys(patch).length === 0}>
                Save profile
              </Button>
            </div>
          </form>
        </section>

        <section className="panel" aria-labelledby="ac-signin">
          <h2 id="ac-signin" className="h-panel">
            Sign-in
          </h2>
          <dl className="stats">
            <div>
              <dt>Email</dt>
              <dd style={{ overflowWrap: 'anywhere' }}>{p.email ?? 'None'}</dd>
            </div>
            <div>
              <dt>Methods</dt>
              <dd>{data.signInMethods.join(', ') || 'Invite code'}</dd>
            </div>
            <div>
              <dt>Created</dt>
              <dd>{time(p.createdAt)}</dd>
            </div>
            <div>
              <dt>Last sign-in</dt>
              <dd>{time(p.lastLoginAt)}</dd>
            </div>
            <div>
              <dt>Rules accepted</dt>
              <dd>{time(p.rulesAcceptedAt)}</dd>
            </div>
            <div>
              <dt>Two-factor</dt>
              <dd>
                <Badge
                  label={p.mfaEnabled ? 'On' : 'Off'}
                  tone={p.mfaEnabled ? 'success' : 'neutral'}
                />
              </dd>
            </div>
            {data.organizations.length > 0 && (
              <div>
                <dt>Organizations</dt>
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
                  'Two-factor sign-in turned off. The learner can set it up again.',
                )
              }
            >
              Reset two-factor
            </Button>
          )}
        </section>
      </div>

      <section className="panel" aria-labelledby="ac-sessions">
        <div className="row between" style={{ marginBottom: 12 }}>
          <h2 id="ac-sessions" className="h-panel" style={{ margin: 0 }}>
            Active sessions ({data.sessions.length})
          </h2>
          <Button
            variant="danger"
            disabled={busy || !data.sessions.some((s) => !s.current)}
            onClick={() =>
              void run(
                () => api(`${base}/sessions/revoke`, { method: 'POST', body: {} }),
                'All other sessions ended. The live site follows within a minute.',
              )
            }
          >
            End all sessions
          </Button>
        </div>
        {data.sessions.length === 0 ? (
          <p className="muted small">Not signed in anywhere.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Device</th>
                  <th scope="col">Signed in</th>
                  <th scope="col">Last seen</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {data.sessions.map((s) => (
                  <tr key={s.id}>
                    <td className="small">{s.userAgent ?? 'Unknown'}</td>
                    <td className="small muted">{time(s.createdAt)}</td>
                    <td className="small muted">{time(s.lastSeenAt)}</td>
                    <td>
                      {s.current ? (
                        <span className="small muted">This session</span>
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
                              'Session ended.',
                            )
                          }
                        >
                          End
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
            API tokens ({data.tokens.length})
          </h2>
          <ul className="labs">
            {data.tokens.map((t) => (
              <li key={t.id} className="lab-row">
                <div>
                  <strong>{t.name}</strong> <code className="small muted">{t.prefix}…</code>
                  <div className="small muted">Last used: {time(t.lastUsedAt)}</div>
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
                      `Token “${t.name}” revoked.`,
                    )
                  }
                >
                  Revoke
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="panel" aria-labelledby="ac-history">
        <h2 id="ac-history" className="h-panel">
          Account history
        </h2>
        {data.history.length === 0 ? (
          <EmptyState
            title="Nothing recorded yet"
            description="Changes and sign-ins appear here."
          />
        ) : (
          <div className="table-wrap" style={{ maxHeight: 360, overflowY: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Time</th>
                  <th scope="col">Action</th>
                  <th scope="col">By</th>
                  <th scope="col">Reason</th>
                </tr>
              </thead>
              <tbody>
                {data.history.map((h, i) => (
                  <tr key={`${h.ts}_${i}`}>
                    <td className="small muted">{time(h.ts)}</td>
                    <td className="mono small">{h.action}</td>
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
