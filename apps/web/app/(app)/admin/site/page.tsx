'use client';
import { useEffect, useState, type FormEvent } from 'react';
import Notice from '@/components/admin/Notice';
import { useAdminAction } from '@/components/admin/use-admin-action';
import Badge from '@/components/Badge';
import Button from '@/components/Button';
import InlineError from '@/components/InlineError';
import PageTitle from '@/components/PageTitle';
import Select from '@/components/Select';
import Skeleton from '@/components/Skeleton';
import TextInput from '@/components/TextInput';
import type { AdminSiteResponse, SiteFeature } from '@/lib/admin-control-types';
import { api } from '@/lib/api';
import { useApi } from '@/lib/use-api';

type Mode = 'off' | 'banner' | 'lock';

const FEATURE: Record<SiteFeature, { title: string; effect: string }> = {
  signups: {
    title: 'New sign-ups',
    effect: 'New accounts are refused. Existing learners and invite codes still work.',
  },
  labLaunch: {
    title: 'Starting labs',
    effect: 'No lab can be started or reset. Labs already running continue until they expire.',
  },
  flagSubmit: { title: 'Flag submission', effect: 'Flags are not accepted.' },
  exams: {
    title: 'Starting exams',
    effect: 'No new exam can start. Exams in progress continue.',
  },
  billing: {
    title: 'Purchases',
    effect: 'Checkout is closed. Payments already made are still recorded.',
  },
  community: { title: 'Community posting', effect: 'Writeups and votes are refused.' },
};

const MODE_LABEL: Record<Mode, string> = {
  off: 'Open',
  banner: 'Open with notice',
  lock: 'Locked',
};

export default function AdminSitePage() {
  const { data, loading, error, reload } = useApi<AdminSiteResponse>('/admin/site');
  const { busy, notice, run } = useAdminAction(reload);
  const [mode, setMode] = useState<Mode>('off');
  const [message, setMessage] = useState('');
  const [eta, setEta] = useState('');

  const live: Mode = data?.maintenance.enabled ? (data.maintenance.mode ?? 'banner') : 'off';
  useEffect(() => {
    if (!data) return;
    setMode(live);
    setMessage(data.maintenance.message);
    setEta(data.maintenance.eta ?? '');
  }, [data, live]);

  if (loading && !data) return <Skeleton lines={6} />;
  if (error) return <InlineError message={error.message} onRetry={() => void reload()} />;
  if (!data) return null;

  function save(e: FormEvent) {
    e.preventDefault();
    void run(
      () =>
        api('/admin/maintenance', {
          method: 'POST',
          body: {
            enabled: mode !== 'off',
            ...(mode !== 'off' ? { mode } : {}),
            message: message.trim(),
            eta: eta.trim() || null,
          },
        }),
      'Saved. The live site follows within a minute.',
    );
  }

  return (
    <section aria-labelledby="site-title" className="stack">
      <div className="page-head">
        <PageTitle id="site-title" className="h-page" text="Site control" />
      </div>
      <Notice notice={notice} />
      <div className="admin-grid-2">
        <section className="panel" aria-labelledby="site-maint">
          <div className="row between" style={{ marginBottom: 12 }}>
            <h2 id="site-maint" className="h-panel" style={{ margin: 0 }}>
              Maintenance
            </h2>
            <Badge
              label={MODE_LABEL[live]}
              tone={live === 'lock' ? 'danger' : live === 'banner' ? 'warning' : 'success'}
            />
          </div>
          <form onSubmit={save} className="stack">
            <Select
              id="site-mode"
              label="Site state"
              required
              value={mode}
              onChange={(e) => setMode(e.target.value as Mode)}
              options={[
                { value: 'off', label: 'Open' },
                { value: 'banner', label: 'Open, show a notice' },
                { value: 'lock', label: 'Locked, staff only' },
              ]}
            />
            {mode === 'lock' && (
              <p className="small muted" style={{ margin: 0 }}>
                Learners see the maintenance page and cannot start labs, submit flags, take exams or
                open their account. Labs already open keep running until they expire. Certificate
                checks and payment confirmations keep working.
              </p>
            )}
            {mode !== 'off' && (
              <>
                <TextInput
                  id="site-msg"
                  label="Message to learners"
                  maxLength={500}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                />
                <TextInput
                  id="site-eta"
                  label="Expected end"
                  placeholder="e.g. 14:30 today"
                  maxLength={100}
                  value={eta}
                  onChange={(e) => setEta(e.target.value)}
                />
              </>
            )}
            <div>
              <Button
                type="submit"
                variant={mode === 'lock' ? 'danger' : 'primary'}
                disabled={busy || (mode === 'off' && live === 'off')}
              >
                {mode === 'lock' ? 'Lock the site' : 'Save'}
              </Button>
            </div>
          </form>
        </section>

        <section className="panel" aria-labelledby="site-features">
          <h2 id="site-features" className="h-panel">
            Features
          </h2>
          <ul className="labs">
            {data.features.map((f) => {
              const paused = data.paused.includes(f);
              return (
                <li key={f} className="lab-row">
                  <div>
                    <div className="row" style={{ gap: 8 }}>
                      <strong>{FEATURE[f].title}</strong>
                      <Badge
                        label={paused ? 'Paused' : 'On'}
                        tone={paused ? 'warning' : 'success'}
                      />
                    </div>
                    <p className="small muted" style={{ margin: '4px 0 0' }}>
                      When paused: {FEATURE[f].effect}
                    </p>
                  </div>
                  <Button
                    variant={paused ? 'primary' : 'secondary'}
                    disabled={busy}
                    aria-label={`${paused ? 'Resume' : 'Pause'} ${FEATURE[f].title.toLowerCase()}`}
                    onClick={() =>
                      void run(
                        () =>
                          api('/admin/site/features', {
                            method: 'PATCH',
                            body: { feature: f, paused: !paused },
                          }),
                        `${FEATURE[f].title} ${paused ? 'resumed' : 'paused'}. The live site follows within a minute.`,
                      )
                    }
                  >
                    {paused ? 'Resume' : 'Pause'}
                  </Button>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </section>
  );
}
