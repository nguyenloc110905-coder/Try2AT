'use client';
import PageTitle from '@/components/PageTitle';
import Link from 'next/link';
import { useEffect, useState } from 'react';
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

  useEffect(() => {
    if (!me.data) return;
    setAvatarUrlInput(me.data.avatarUrl ?? '');
    setAvatarError(false);
  }, [me.data]);

  if (me.loading || prog.loading) return <Skeleton lines={7} />;
  if (me.error || prog.error) return <InlineError message={(me.error ?? prog.error)!.message} />;
  if (!me.data) return null;

  const labs = prog.data?.labs ?? [];
  const solvedCount = labs.filter((l) => l.solved).length;
  const bookmarkedIds = analytics.data?.bookmarks ?? [];
  const bookmarkedLabs = labs.filter((l) => bookmarkedIds.includes(l.id));
  const savedHandle = me.data.handle?.trim();

  async function refreshAccountData() {
    await Promise.all([me.reload(), analytics.reload()]);
  }

  async function removeBookmark(labId: string) {
    await api(`/labs/${labId}/bookmark`, { method: 'DELETE' }).catch(() => {});
    void analytics.reload();
  }

  const tabs: { id: AccountTab; label: string }[] = [
    { id: 'profile', label: 'Profile & Showcase' },
    { id: 'preferences', label: 'Preferences & Labs' },
    { id: 'tokens', label: 'API Tokens & CLI' },
    { id: 'security', label: 'Security & Sessions' },
    { id: 'bookmarks', label: `Bookmarks (${bookmarkedLabs.length})` },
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

      <div className={styles.tabBar} role="tablist" aria-label="Account sections">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`${styles.tabBtn} ${tab === t.id ? styles.tabBtnActive : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'profile' && (
        <ProfileShowcaseTab
          me={me.data}
          avatarUrlInput={avatarUrlInput}
          onChangeAvatarUrl={(url) => {
            setAvatarUrlInput(url);
            setAvatarError(false);
          }}
          onSaved={refreshAccountData}
        />
      )}

      {tab === 'preferences' && <PreferencesTab me={me.data} onSaved={refreshAccountData} />}

      {tab === 'tokens' && <ApiTokensTab />}

      {tab === 'security' && <SecuritySessionsTab />}

      {tab === 'bookmarks' && (
        <BookmarksTab
          bookmarkedLabs={bookmarkedLabs}
          onRemoveBookmark={(id) => void removeBookmark(id)}
        />
      )}

      {tab === 'history' && <SolveHistoryTab labs={labs} />}
    </section>
  );
}
