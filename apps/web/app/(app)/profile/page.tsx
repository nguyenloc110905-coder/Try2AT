'use client';
import PageTitle from '@/components/PageTitle';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import Badge from '@/components/Badge';
import InlineError from '@/components/InlineError';
import ProgressBar from '@/components/ProgressBar';
import Skeleton from '@/components/Skeleton';
import { BookmarksTab, SolveHistoryTab, type MyLabRow } from '@/components/account/ActivityTabs';
import ApiTokensTab from '@/components/account/ApiTokensTab';
import PreferencesTab from '@/components/account/PreferencesTab';
import ProfileShowcaseTab from '@/components/account/ProfileShowcaseTab';
import SecuritySessionsTab from '@/components/account/SecuritySessionsTab';
import { api } from '@/lib/api';
import type { AnalyticsResponse, Me } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { handleTabKey } from '@/lib/tab-keyboard';
import styles from './profile.module.css';

interface MyProgress {
  uid: string;
  labs: MyLabRow[];
}

type AccountTab = 'profile' | 'preferences' | 'tokens' | 'security' | 'bookmarks' | 'history';

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'TR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function ProfilePage() {
  const me = useApi<Me>('/me');
  const prog = useApi<MyProgress>('/me/progress');
  const analytics = useApi<AnalyticsResponse>('/me/analytics');

  const [tab, setTab] = useState<AccountTab>('profile');
  const [avatarUrlInput, setAvatarUrlInput] = useState('');
  const [avatarError, setAvatarError] = useState(false);
  const [bookmarkActions, setBookmarkActions] = useState<
    Record<string, 'removing' | 'removed' | 'error'>
  >({});
  const removingBookmarks = useRef(new Set<string>());
  const bookmarkOwner = useRef<string | null>(null);
  const savedAvatar = me.data?.avatarUrl ?? '';

  useEffect(() => {
    setAvatarUrlInput(savedAvatar);
    setAvatarError(false);
  }, [me.data?.id, savedAvatar]);

  useEffect(() => {
    bookmarkOwner.current = me.data?.id ?? null;
    setBookmarkActions({});
    removingBookmarks.current.clear();
    return () => {
      bookmarkOwner.current = null;
    };
  }, [me.data?.id]);

  useEffect(() => {
    if (!analytics.data || analytics.error) return;
    const confirmed = new Set(analytics.data.bookmarks);
    setBookmarkActions((current) => {
      const done = Object.entries(current).filter(
        ([id, status]) => status === 'removed' && !confirmed.has(id),
      );
      if (!done.length) return current;
      const next = { ...current };
      for (const [id] of done) delete next[id];
      return next;
    });
  }, [analytics.data, analytics.error]);

  if (me.loading || prog.loading) return <Skeleton lines={7} />;
  if (me.error || prog.error) return <InlineError message={(me.error ?? prog.error)!.message} />;
  if (!me.data) return null;
  const profile = me.data;

  const labs = prog.data?.labs ?? [];
  const solvedCount = labs.filter((l) => l.solved).length;
  const bookmarkedIds = analytics.data?.bookmarks ?? [];
  const bookmarkedLabs = labs.filter(
    (l) => bookmarkedIds.includes(l.id) && bookmarkActions[l.id] !== 'removed',
  );
  const savedHandle = me.data.handle?.trim();

  async function refreshAccountData() {
    await Promise.all([me.reload(), analytics.reload()]);
  }

  async function removeBookmark(labId: string) {
    const owner = profile.id;
    if (bookmarkOwner.current !== owner) return;
    if (removingBookmarks.current.has(labId)) return;
    removingBookmarks.current.add(labId);
    setBookmarkActions((current) => ({ ...current, [labId]: 'removing' }));
    try {
      await api(`/labs/${encodeURIComponent(labId)}/bookmark`, { method: 'DELETE' });
      if (bookmarkOwner.current !== owner) return;
      setBookmarkActions((current) => ({ ...current, [labId]: 'removed' }));
      await analytics.reload();
    } catch {
      if (bookmarkOwner.current === owner)
        setBookmarkActions((current) => ({ ...current, [labId]: 'error' }));
    } finally {
      if (bookmarkOwner.current === owner) removingBookmarks.current.delete(labId);
    }
  }

  const tabs: { id: AccountTab; label: string }[] = [
    { id: 'profile', label: 'Profile & Showcase' },
    { id: 'preferences', label: 'Preferences & Labs' },
    { id: 'tokens', label: 'API Tokens & CLI' },
    { id: 'security', label: 'Security & Sessions' },
    {
      id: 'bookmarks',
      label: analytics.data ? `Bookmarks (${bookmarkedLabs.length})` : 'Bookmarks',
    },
    { id: 'history', label: `Solved & History (${solvedCount})` },
  ];

  return (
    <section aria-labelledby="profile-title">
      <div className={styles.header}>
        <div className={styles.headerIdentity}>
          <div className={styles.avatarPreview}>
            {avatarUrlInput && !avatarError ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={avatarUrlInput}
                alt={`${me.data.name} avatar`}
                className={styles.avatarImg}
                onError={() => setAvatarError(true)}
              />
            ) : (
              <span>{initialsOf(me.data.name)}</span>
            )}
          </div>
          <div>
            <PageTitle id="profile-title" className="h-page" text="Account Center" />
            <div className={`${styles.identityMeta} muted`}>
              <strong>{me.data.name}</strong>
              {savedHandle ? (
                <Link
                  href={`/u/${encodeURIComponent(savedHandle)}`}
                  style={{ color: 'var(--accent)', fontFamily: 'var(--mono)' }}
                >
                  @{savedHandle} ↗
                </Link>
              ) : (
                <span className="small">No handle set</span>
              )}
              {me.data.role === 'staff' && (
                <>
                  <span aria-hidden="true">·</span>
                  <Badge label="Staff" tone="neutral" />
                </>
              )}
              <span aria-hidden="true">·</span>
              <Badge label={analytics.data?.league ?? 'Bronze'} tone="success" />
            </div>
          </div>
        </div>

        <div className="row" style={{ gap: '0.55rem', flexWrap: 'wrap' }}>
          {savedHandle && (
            <Link href={`/u/${encodeURIComponent(savedHandle)}`} className="btn btn-primary">
              Public Portfolio ↗
            </Link>
          )}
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
        label={`Completed ${solvedCount} / ${labs.length} live labs · ${analytics.data?.totalPoints ?? 0} XP · ${analytics.data?.eloRating ?? 1000} ELO`}
      />

      <div
        className={styles.tabBar}
        role="tablist"
        aria-label="Account sections"
        onKeyDown={handleTabKey}
      >
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            tabIndex={tab === t.id ? 0 : -1}
            id={`account-tab-${t.id}`}
            aria-controls={`account-panel-${t.id}`}
            className={`${styles.tabBtn} ${tab === t.id ? styles.tabBtnActive : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tabs.map(({ id }) => (
        <div
          key={id}
          id={`account-panel-${id}`}
          role="tabpanel"
          aria-labelledby={`account-tab-${id}`}
          hidden={tab !== id}
        >
          {id === 'profile' && (
            <ProfileShowcaseTab
              key={profile.id}
              me={profile}
              avatarUrlInput={avatarUrlInput}
              onChangeAvatarUrl={(url) => {
                setAvatarUrlInput(url);
                setAvatarError(false);
              }}
              onSaved={refreshAccountData}
            />
          )}
          {id === 'preferences' && tab === id && (
            <PreferencesTab me={profile} onSaved={refreshAccountData} />
          )}
          {id === 'tokens' && tab === id && <ApiTokensTab />}
          {id === 'security' && tab === id && <SecuritySessionsTab />}
          {id === 'bookmarks' && tab === id && (
            <BookmarksTab
              bookmarkedLabs={bookmarkedLabs}
              onRemoveBookmark={(id) => void removeBookmark(id)}
              actions={bookmarkActions}
              loading={analytics.loading && !analytics.data}
              error={Boolean(analytics.error)}
              hasData={Boolean(analytics.data)}
              onRetry={() => void analytics.reload()}
            />
          )}
          {id === 'history' && tab === id && <SolveHistoryTab labs={labs} />}
        </div>
      ))}
    </section>
  );
}
