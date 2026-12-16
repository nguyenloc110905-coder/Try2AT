'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import Badge from '../../../components/Badge';
import DataTable, { type DataColumn } from '../../../components/DataTable';
import InlineError from '../../../components/InlineError';
import ProgressBar from '../../../components/ProgressBar';
import Skeleton from '../../../components/Skeleton';
import { ApiError, api } from '../../../lib/api';
import type { AnalyticsResponse, Difficulty, Me } from '../../../lib/types';
import { useApi } from '../../../lib/use-api';

interface MyLabRow {
  id: string;
  chapter: number;
  title: string;
  solved: boolean;
  started: boolean;
  activeMinutes: number;
  wrongSubmits: number;
}
interface MyProgress {
  uid: string;
  labs: MyLabRow[];
}

export default function ProfilePage() {
  const router = useRouter();
  const me = useApi<Me>('/me');
  const prog = useApi<MyProgress>('/me/progress');
  const analytics = useApi<AnalyticsResponse>('/me/analytics');

  const [nameInput, setNameInput] = useState('');
  const [handleInput, setHandleInput] = useState('');
  const [bioInput, setBioInput] = useState('');
  const [showOnLeaderboard, setShowOnLeaderboard] = useState(true);
  const [preferredDifficulty, setPreferredDifficulty] = useState<Difficulty>('apprentice');
  const [saveBusy, setSaveBusy] = useState(false);
  const [saveMsg, setSaveMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [actionErr, setActionErr] = useState('');

  useEffect(() => {
    if (!me.data) return;
    setNameInput(me.data.name ?? '');
    setHandleInput(me.data.handle ?? '');
    setBioInput(me.data.bio ?? '');
    setShowOnLeaderboard(me.data.showOnLeaderboard !== false);
    setPreferredDifficulty(me.data.preferredDifficulty ?? 'apprentice');
  }, [me.data]);

  if (me.loading || prog.loading) return <Skeleton lines={6} />;
  if (me.error || prog.error) return <InlineError message={(me.error ?? prog.error)!.message} />;
  if (!me.data) return null;

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    const cleanedName = nameInput.trim();
    if (!cleanedName) {
      setSaveMsg({ kind: 'err', text: 'Display name cannot be empty.' });
      return;
    }
    setSaveBusy(true);
    setSaveMsg(null);
    try {
      await api<Me>('/me', {
        method: 'PATCH',
        body: {
          name: cleanedName,
          handle: handleInput.trim(),
          bio: bioInput.trim(),
          showOnLeaderboard,
          preferredDifficulty,
        },
      });
      await Promise.all([me.reload(), analytics.reload()]);
      window.dispatchEvent(new Event('try2at:me-updated'));
      setSaveMsg({ kind: 'ok', text: 'Account settings saved.' });
    } catch (err) {
      setSaveMsg({ kind: 'err', text: (err as ApiError).message });
    } finally {
      setSaveBusy(false);
    }
  }

  async function removeBookmark(labId: string) {
    await api(`/labs/${labId}/bookmark`, { method: 'DELETE' }).catch(() => {});
    void analytics.reload();
  }

  async function deleteAccount() {
    setDeleteBusy(true);
    setActionErr('');
    try {
      await api<{ ok: boolean }>('/me', { method: 'DELETE' });
      router.replace('/login');
    } catch (err) {
      setActionErr((err as ApiError).message);
      setDeleteBusy(false);
    }
  }

  const labs = prog.data?.labs ?? [];
  const solvedCount = labs.filter((l) => l.solved).length;
  const bookmarkedIds = analytics.data?.bookmarks ?? [];
  const bookmarkedLabs = labs.filter((l) => bookmarkedIds.includes(l.id));

  const columns: DataColumn<MyLabRow>[] = [
    {
      key: 'title',
      header: 'Lab',
      render: (l) => (
        <Link href={`/labs/${l.id}`} style={{ fontWeight: 600 }}>
          {l.title}
        </Link>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (l) => (
        <Badge
          label={l.solved ? 'Solved' : l.started ? 'In progress' : 'Not started'}
          tone={l.solved ? 'success' : l.started ? 'warning' : 'neutral'}
        />
      ),
    },
    { key: 'time', header: 'Active min', render: (l) => Math.floor(l.activeMinutes) },
    { key: 'wrong', header: 'Failed flags', render: (l) => l.wrongSubmits },
    {
      key: 'action',
      header: 'Actions',
      render: (l) => (
        <div className="row" style={{ gap: '0.5rem' }}>
          <Link href={`/labs/${l.id}`} className="link small">
            Open
          </Link>
          {l.solved && (
            <Link href={`/labs/${l.id}/writeup`} className="link small">
              Writeup
            </Link>
          )}
        </div>
      ),
    },
  ];

  return (
    <section aria-labelledby="profile-title">
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: '1rem',
          flexWrap: 'wrap',
          marginBottom: '1rem',
        }}
      >
        <div>
          <h1 id="profile-title" className="h-page">
            Account &amp; Profile
          </h1>
          <p className="muted" style={{ margin: '0.35rem 0 0' }}>
            <strong>{me.data.name}</strong> {me.data.handle ? <span>@{me.data.handle}</span> : null}{' '}
            · <code>{me.data.id}</code> ·{' '}
            <Badge label={analytics.data?.rankTier ?? 'Apprentice'} tone="success" />
          </p>
        </div>
        <div className="row">
          <Link href="/progress" className="btn btn-ghost">
            Skill Matrix
          </Link>
          <Link href="/leaderboard" className="btn btn-ghost">
            Hall of Fame
          </Link>
        </div>
      </div>

      <ProgressBar
        value={solvedCount}
        max={labs.length || 1}
        label={`Completed ${solvedCount} / ${labs.length} live labs · ${analytics.data?.totalPoints ?? 0} points`}
      />

      <section className="panel" aria-labelledby="settings-title" style={{ marginTop: '1.25rem' }}>
        <h2 id="settings-title" className="h-panel">
          Profile &amp; Preferences
        </h2>
        <form onSubmit={saveProfile} style={{ display: 'grid', gap: '0.9rem', maxWidth: '580px' }}>
          <div>
            <label
              htmlFor="display-name"
              className="small muted"
              style={{ display: 'block', marginBottom: '0.3rem' }}
            >
              Display Name
            </label>
            <input
              id="display-name"
              className="input"
              style={{ width: '100%' }}
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              maxLength={80}
              required
            />
          </div>
          <div>
            <label
              htmlFor="public-handle"
              className="small muted"
              style={{ display: 'block', marginBottom: '0.3rem' }}
            >
              Public Handle (letters, numbers, _ and -)
            </label>
            <input
              id="public-handle"
              className="input"
              style={{ width: '100%' }}
              placeholder="e.g. cyber_researcher"
              value={handleInput}
              onChange={(e) => setHandleInput(e.target.value)}
              maxLength={32}
            />
          </div>
          <div>
            <label
              htmlFor="profile-bio"
              className="small muted"
              style={{ display: 'block', marginBottom: '0.3rem' }}
            >
              Short Bio
            </label>
            <textarea
              id="profile-bio"
              className="input"
              style={{ width: '100%', minHeight: '72px' }}
              placeholder="Security enthusiast focusing on OWASP Top 10 & API testing..."
              value={bioInput}
              onChange={(e) => setBioInput(e.target.value)}
              maxLength={240}
            />
          </div>
          <div className="row" style={{ gap: '1.25rem', flexWrap: 'wrap' }}>
            <div>
              <label
                htmlFor="pref-diff"
                className="small muted"
                style={{ display: 'block', marginBottom: '0.3rem' }}
              >
                Preferred Starting Tier
              </label>
              <select
                id="pref-diff"
                className="input"
                value={preferredDifficulty}
                onChange={(e) => setPreferredDifficulty(e.target.value as Difficulty)}
              >
                <option value="apprentice">Apprentice</option>
                <option value="practitioner">Practitioner</option>
                <option value="expert">Expert</option>
              </select>
            </div>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                cursor: 'pointer',
                marginTop: '1.2rem',
              }}
            >
              <input
                type="checkbox"
                checked={showOnLeaderboard}
                onChange={(e) => setShowOnLeaderboard(e.target.checked)}
              />
              <span className="small">Show my profile on the public Hall of Fame</span>
            </label>
          </div>

          <div className="row">
            <button className="btn btn-primary" disabled={saveBusy}>
              {saveBusy ? 'Saving...' : 'Save changes'}
            </button>
          </div>
          <div aria-live="polite">
            {saveMsg && (
              <p className={saveMsg.kind === 'ok' ? 'form-ok' : 'form-err'}>{saveMsg.text}</p>
            )}
          </div>
        </form>
      </section>

      <section className="panel" aria-labelledby="saved-title">
        <h2 id="saved-title" className="h-panel">
          Bookmarked Labs ({bookmarkedLabs.length})
        </h2>
        {bookmarkedLabs.length === 0 ? (
          <p className="muted small">
            You haven&apos;t bookmarked any labs yet. Star labs from the{' '}
            <Link href="/labs" className="link">
              All labs directory
            </Link>{' '}
            to keep a study queue here.
          </p>
        ) : (
          <div style={{ display: 'grid', gap: '0.65rem' }}>
            {bookmarkedLabs.map((l) => (
              <div
                key={l.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '0.7rem 0.9rem',
                  border: '1px solid var(--line)',
                  borderRadius: '10px',
                  background: 'var(--bg2)',
                }}
              >
                <Link href={`/labs/${l.id}`} style={{ fontWeight: 600 }}>
                  {l.title}
                </Link>
                <div className="row" style={{ gap: '0.5rem' }}>
                  <Badge
                    label={l.solved ? 'Solved' : 'Saved'}
                    tone={l.solved ? 'success' : 'neutral'}
                  />
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ padding: '6px 10px', fontSize: '0.82rem' }}
                    onClick={() => removeBookmark(l.id)}
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="panel" aria-labelledby="history-title">
        <h2 id="history-title" className="h-panel">
          Lab Activity &amp; Solve History
        </h2>
        <DataTable columns={columns} rows={labs} keyOf={(l) => l.id} />
      </section>

      <section className="panel" aria-labelledby="privacy-title">
        <h2 id="privacy-title" className="h-panel">
          Data Export &amp; Account Management
        </h2>
        <p className="muted small">
          Download a complete JSON copy of your profile, progress, bookmarks, certificates, and
          submission history, or permanently erase your account.
        </p>
        <div className="row">
          <a className="btn btn-ghost" href="/api/me/export" download>
            Download personal data (JSON)
          </a>
          {!confirmDelete ? (
            <button type="button" className="btn btn-ghost" onClick={() => setConfirmDelete(true)}>
              Delete account
            </button>
          ) : (
            <div className="row">
              <button
                type="button"
                className="btn btn-primary"
                disabled={deleteBusy}
                onClick={deleteAccount}
              >
                {deleteBusy ? 'Deleting...' : 'Confirm permanent deletion'}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={deleteBusy}
                onClick={() => setConfirmDelete(false)}
              >
                Cancel
              </button>
            </div>
          )}
        </div>
        {actionErr && (
          <p className="form-err" role="alert">
            {actionErr}
          </p>
        )}
      </section>
    </section>
  );
}
