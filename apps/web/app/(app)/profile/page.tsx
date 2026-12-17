'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import Badge from '../../../components/Badge';
import DataTable, { type DataColumn } from '../../../components/DataTable';
import InlineError from '../../../components/InlineError';
import ProgressBar from '../../../components/ProgressBar';
import Skeleton from '../../../components/Skeleton';
import { applyThemePreference } from '../../../components/ThemeSync';
import {
  ApiError,
  api,
  createApiToken,
  fetchApiTokens,
  fetchSecurityOverview,
  fetchSessions,
  revokeApiToken,
  revokeOtherSessions,
  revokeSession,
} from '../../../lib/api';
import type {
  AnalyticsResponse,
  ApiTokenItem,
  CreatedApiTokenResponse,
  Difficulty,
  Me,
  SecurityOverviewResponse,
  SessionItem,
} from '../../../lib/types';
import { useApi } from '../../../lib/use-api';
import styles from './profile.module.css';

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

type AccountTab = 'profile' | 'preferences' | 'tokens' | 'security' | 'bookmarks' | 'history';

const TOKEN_SCOPES = [
  { id: 'read:profile', label: 'read:profile' },
  { id: 'read:labs', label: 'read:labs' },
  { id: 'write:labs', label: 'write:labs' },
  { id: 'read:progress', label: 'read:progress' },
  { id: 'cli:full', label: 'cli:full' },
];

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'TR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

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

function normalizeDigest(
  val: boolean | 'off' | 'daily' | 'weekly' | undefined,
): 'off' | 'daily' | 'weekly' {
  if (val === 'daily' || val === 'weekly' || val === 'off') return val;
  if (val === true) return 'weekly';
  return 'off';
}

export default function ProfilePage() {
  const router = useRouter();
  const me = useApi<Me>('/me');
  const prog = useApi<MyProgress>('/me/progress');
  const analytics = useApi<AnalyticsResponse>('/me/analytics');

  const [tab, setTab] = useState<AccountTab>('profile');

  // Profile & Public Showcase fields
  const [nameInput, setNameInput] = useState('');
  const [handleInput, setHandleInput] = useState('');
  const [avatarUrlInput, setAvatarUrlInput] = useState('');
  const [avatarError, setAvatarError] = useState(false);
  const [bioInput, setBioInput] = useState('');
  const [countryInput, setCountryInput] = useState('');
  const [orgInput, setOrgInput] = useState('');
  const [githubInput, setGithubInput] = useState('');
  const [linkedinInput, setLinkedinInput] = useState('');
  const [websiteInput, setWebsiteInput] = useState('');
  const [showOnLeaderboard, setShowOnLeaderboard] = useState(true);

  // Preferences & Lab Settings fields
  const [themePref, setThemePref] = useState<'dark' | 'light' | 'system'>('dark');
  const [defaultLabTtl, setDefaultLabTtl] = useState(60);
  const [mysteryMode, setMysteryMode] = useState(false);
  const [weeklyGoalLabs, setWeeklyGoalLabs] = useState(3);
  const [emailDigest, setEmailDigest] = useState<'off' | 'daily' | 'weekly'>('weekly');
  const [preferredDifficulty, setPreferredDifficulty] = useState<Difficulty>('apprentice');

  const [saveBusy, setSaveBusy] = useState(false);
  const [saveMsg, setSaveMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [prefBusy, setPrefBusy] = useState(false);
  const [prefMsg, setPrefMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // API Tokens state
  const [tokens, setTokens] = useState<ApiTokenItem[]>([]);
  const [tokensLoading, setTokensLoading] = useState(false);
  const [tokenName, setTokenName] = useState('');
  const [tokenScopes, setTokenScopes] = useState<string[]>([
    'read:profile',
    'read:labs',
    'read:progress',
  ]);
  const [tokenExpiry, setTokenExpiry] = useState<string>('90');
  const [tokenBusy, setTokenBusy] = useState(false);
  const [tokenErr, setTokenErr] = useState('');
  const [newlyCreatedToken, setNewlyCreatedToken] = useState<CreatedApiTokenResponse | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);

  // Security & Sessions state
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [security, setSecurity] = useState<SecurityOverviewResponse | null>(null);
  const [secLoading, setSecLoading] = useState(false);
  const [secMsg, setSecMsg] = useState('');
  const [secErr, setSecErr] = useState('');

  // Danger zone state
  const [confirmDeleteStep, setConfirmDeleteStep] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [actionErr, setActionErr] = useState('');

  useEffect(() => {
    if (!me.data) return;
    setNameInput(me.data.name ?? '');
    setHandleInput(me.data.handle ?? '');
    setAvatarUrlInput(me.data.avatarUrl ?? '');
    setAvatarError(false);
    setBioInput(me.data.bio ?? '');
    setCountryInput(me.data.country ?? '');
    setOrgInput(me.data.organization ?? '');
    setGithubInput(me.data.socialLinks?.github ?? '');
    setLinkedinInput(me.data.socialLinks?.linkedin ?? '');
    setWebsiteInput(me.data.socialLinks?.website ?? '');
    setShowOnLeaderboard(me.data.showOnLeaderboard !== false);

    setPreferredDifficulty(me.data.preferredDifficulty ?? 'apprentice');
    setThemePref(me.data.preferences?.theme ?? 'dark');
    setDefaultLabTtl(me.data.preferences?.defaultLabTtlMinutes ?? 60);
    setMysteryMode(Boolean(me.data.preferences?.mysteryMode));
    setWeeklyGoalLabs(me.data.preferences?.weeklyGoalLabs ?? 3);
    setEmailDigest(normalizeDigest(me.data.preferences?.emailDigest));
  }, [me.data]);

  const loadTokens = async () => {
    setTokensLoading(true);
    setTokenErr('');
    try {
      const res = await fetchApiTokens();
      setTokens(res.tokens);
    } catch (e) {
      setTokenErr((e as ApiError).message);
    } finally {
      setTokensLoading(false);
    }
  };

  const loadSecurity = async () => {
    setSecLoading(true);
    setSecErr('');
    try {
      const [sessRes, secRes] = await Promise.all([fetchSessions(), fetchSecurityOverview()]);
      setSessions(sessRes.sessions);
      setSecurity(secRes);
    } catch (e) {
      setSecErr((e as ApiError).message);
    } finally {
      setSecLoading(false);
    }
  };

  useEffect(() => {
    if (tab === 'tokens') void loadTokens();
    if (tab === 'security') void loadSecurity();
  }, [tab]);

  if (me.loading || prog.loading) return <Skeleton lines={7} />;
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
          avatarUrl: avatarUrlInput.trim(),
          bio: bioInput.trim(),
          country: countryInput.trim(),
          organization: orgInput.trim(),
          socialLinks: {
            github: githubInput.trim(),
            linkedin: linkedinInput.trim(),
            website: websiteInput.trim(),
          },
          showOnLeaderboard,
        },
      });
      applyThemePreference(themePref);
      await Promise.all([me.reload(), analytics.reload()]);
      window.dispatchEvent(new Event('try2at:me-updated'));
      setSaveMsg({ kind: 'ok', text: 'Public profile & showcase saved.' });
    } catch (err) {
      setSaveMsg({ kind: 'err', text: (err as ApiError).message });
    } finally {
      setSaveBusy(false);
    }
  }

  async function savePreferences(e: React.FormEvent) {
    e.preventDefault();
    setPrefBusy(true);
    setPrefMsg(null);
    try {
      await api<Me>('/me', {
        method: 'PATCH',
        body: {
          preferredDifficulty,
          preferences: {
            theme: themePref,
            defaultLabTtlMinutes: Number(defaultLabTtl),
            mysteryMode,
            weeklyGoalLabs: Number(weeklyGoalLabs),
            emailDigest,
          },
        },
      });
      applyThemePreference(themePref);
      await Promise.all([me.reload(), analytics.reload()]);
      window.dispatchEvent(new Event('try2at:me-updated'));
      setPrefMsg({ kind: 'ok', text: 'Lab & notification preferences updated.' });
    } catch (err) {
      setPrefMsg({ kind: 'err', text: (err as ApiError).message });
    } finally {
      setPrefBusy(false);
    }
  }

  function toggleScope(scope: string) {
    setTokenScopes((prev) =>
      prev.includes(scope)
        ? prev.length > 1
          ? prev.filter((s) => s !== scope)
          : prev
        : [...prev, scope],
    );
  }

  async function handleCreateToken(e: React.FormEvent) {
    e.preventDefault();
    if (!tokenName.trim()) return;
    setTokenBusy(true);
    setTokenErr('');
    setNewlyCreatedToken(null);
    try {
      const expiresInDays = tokenExpiry === 'never' ? undefined : Number(tokenExpiry);
      const created = await createApiToken({
        name: tokenName.trim(),
        scopes: tokenScopes,
        expiresInDays,
      });
      setNewlyCreatedToken(created);
      setTokenName('');
      setCopiedToken(false);
      await loadTokens();
    } catch (err) {
      setTokenErr((err as ApiError).message);
    } finally {
      setTokenBusy(false);
    }
  }

  async function handleRevokeToken(tokenId: string) {
    setTokenErr('');
    try {
      await revokeApiToken(tokenId);
      await loadTokens();
    } catch (err) {
      setTokenErr((err as ApiError).message);
    }
  }

  async function copyCreatedToken() {
    if (!newlyCreatedToken) return;
    try {
      await navigator.clipboard.writeText(newlyCreatedToken.token);
      setCopiedToken(true);
      setTimeout(() => setCopiedToken(false), 2500);
    } catch {
      setCopiedToken(false);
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
  const savedHandle = me.data.handle?.trim();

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
            <h1 id="profile-title" className="h-page">
              Account Center
            </h1>
            <p className="muted" style={{ margin: '0.3rem 0 0' }}>
              <strong>{me.data.name}</strong>{' '}
              {savedHandle ? (
                <Link
                  href={`/u/${encodeURIComponent(savedHandle)}`}
                  style={{ color: 'var(--accent)', fontFamily: 'var(--mono)' }}
                >
                  @{savedHandle} ↗
                </Link>
              ) : (
                <span className="small">No handle set</span>
              )}{' '}
              · <code>{me.data.id}</code> ·{' '}
              <Badge label={analytics.data?.league ?? 'Bronze'} tone="success" />
            </p>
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
        <section className="panel" aria-labelledby="profile-tab-heading">
          <h2 id="profile-tab-heading" className="h-panel">
            Profile &amp; Public Researcher Showcase
          </h2>
          <form onSubmit={saveProfile} className={styles.formGrid}>
            <div className={styles.twoCol}>
              <div className={styles.field}>
                <label htmlFor="display-name" className={styles.label}>
                  Display Name
                </label>
                <input
                  id="display-name"
                  className="input"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  maxLength={80}
                  required
                />
              </div>

              <div className={styles.field}>
                <label htmlFor="public-handle" className={styles.label}>
                  Unique Public Handle (3–24 chars)
                </label>
                <input
                  id="public-handle"
                  className="input"
                  placeholder="e.g. cyber_researcher"
                  value={handleInput}
                  onChange={(e) => setHandleInput(e.target.value)}
                  maxLength={24}
                />
                <span className={styles.hint}>
                  Portfolio URL:{' '}
                  <code>/u/{handleInput.trim() || savedHandle || 'your_handle'}</code>
                </span>
              </div>
            </div>

            <div className={styles.field}>
              <label htmlFor="avatar-url" className={styles.label}>
                Avatar URL (https:// or /avatars/…)
              </label>
              <input
                id="avatar-url"
                className="input"
                placeholder="https://avatars.githubusercontent.com/u/..."
                value={avatarUrlInput}
                onChange={(e) => {
                  setAvatarUrlInput(e.target.value);
                  setAvatarError(false);
                }}
                maxLength={512}
              />
            </div>

            <div className={styles.field}>
              <label htmlFor="profile-bio" className={styles.label}>
                Short Bio
              </label>
              <textarea
                id="profile-bio"
                className="input"
                style={{ minHeight: '78px' }}
                placeholder="AppSec researcher focusing on OWASP Top 10, auth bypasses & API testing..."
                value={bioInput}
                onChange={(e) => setBioInput(e.target.value)}
                maxLength={240}
              />
            </div>

            <div className={styles.twoCol}>
              <div className={styles.field}>
                <label htmlFor="profile-country" className={styles.label}>
                  Country / Region (ISO code or label)
                </label>
                <input
                  id="profile-country"
                  className="input"
                  placeholder="e.g. VN, US, GB"
                  value={countryInput}
                  onChange={(e) => setCountryInput(e.target.value)}
                  maxLength={40}
                />
              </div>
              <div className={styles.field}>
                <label htmlFor="profile-org" className={styles.label}>
                  Organization / Team
                </label>
                <input
                  id="profile-org"
                  className="input"
                  placeholder="e.g. Try2AT Security Research"
                  value={orgInput}
                  onChange={(e) => setOrgInput(e.target.value)}
                  maxLength={100}
                />
              </div>
            </div>

            <div className={styles.twoCol}>
              <div className={styles.field}>
                <label htmlFor="social-github" className={styles.label}>
                  GitHub URL
                </label>
                <input
                  id="social-github"
                  type="url"
                  className="input"
                  placeholder="https://github.com/username"
                  value={githubInput}
                  onChange={(e) => setGithubInput(e.target.value)}
                  maxLength={256}
                />
              </div>
              <div className={styles.field}>
                <label htmlFor="social-linkedin" className={styles.label}>
                  LinkedIn URL
                </label>
                <input
                  id="social-linkedin"
                  type="url"
                  className="input"
                  placeholder="https://linkedin.com/in/username"
                  value={linkedinInput}
                  onChange={(e) => setLinkedinInput(e.target.value)}
                  maxLength={256}
                />
              </div>
            </div>

            <div className={styles.field}>
              <label htmlFor="social-website" className={styles.label}>
                Personal Website / Blog
              </label>
              <input
                id="social-website"
                type="url"
                className="input"
                placeholder="https://research.example.com"
                value={websiteInput}
                onChange={(e) => setWebsiteInput(e.target.value)}
                maxLength={256}
              />
            </div>

            <div className={styles.toggleCard}>
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.94rem' }}>
                  Show on Public Hall of Fame
                </div>
                <div className="muted small">
                  Display your rank, league, and First Blood credits on the public leaderboard.
                </div>
              </div>
              <input
                type="checkbox"
                aria-label="Show on Public Hall of Fame"
                checked={showOnLeaderboard}
                onChange={(e) => setShowOnLeaderboard(e.target.checked)}
              />
            </div>

            <div className="row" style={{ gap: '0.75rem' }}>
              <button className="btn btn-primary" disabled={saveBusy}>
                {saveBusy ? 'Saving…' : 'Save Profile'}
              </button>
              {savedHandle && (
                <Link href={`/u/${encodeURIComponent(savedHandle)}`} className="btn btn-ghost">
                  Preview /u/{savedHandle}
                </Link>
              )}
            </div>
            <div aria-live="polite">
              {saveMsg && (
                <p className={saveMsg.kind === 'ok' ? 'form-ok' : 'form-err'}>{saveMsg.text}</p>
              )}
            </div>
          </form>
        </section>
      )}

      {tab === 'preferences' && (
        <section className="panel" aria-labelledby="pref-tab-heading">
          <h2 id="pref-tab-heading" className="h-panel">
            Preferences &amp; Lab Environment Settings
          </h2>
          <form onSubmit={savePreferences} className={styles.formGrid}>
            <div className={styles.twoCol}>
              <div className={styles.field}>
                <label htmlFor="pref-theme" className={styles.label}>
                  Interface Theme
                </label>
                <select
                  id="pref-theme"
                  className="input"
                  value={themePref}
                  onChange={(e) => setThemePref(e.target.value as 'dark' | 'light' | 'system')}
                >
                  <option value="dark">Dark (Obsidian Academy)</option>
                  <option value="light">Light</option>
                  <option value="system">Match System</option>
                </select>
              </div>

              <div className={styles.field}>
                <label htmlFor="pref-diff" className={styles.label}>
                  Preferred Starting Difficulty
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
            </div>

            <div className={styles.twoCol}>
              <div className={styles.field}>
                <label htmlFor="pref-ttl" className={styles.label}>
                  Default Lab Instance TTL (15–240 minutes)
                </label>
                <input
                  id="pref-ttl"
                  type="number"
                  min={15}
                  max={240}
                  step={15}
                  className="input"
                  value={defaultLabTtl}
                  onChange={(e) => setDefaultLabTtl(Number(e.target.value))}
                />
                <span className={styles.hint}>
                  Controls automatic lifetime for newly launched lab environments.
                </span>
              </div>

              <div className={styles.field}>
                <label htmlFor="pref-goal" className={styles.label}>
                  Weekly Lab Target (labs / week)
                </label>
                <input
                  id="pref-goal"
                  type="number"
                  min={1}
                  max={100}
                  className="input"
                  value={weeklyGoalLabs}
                  onChange={(e) => setWeeklyGoalLabs(Number(e.target.value))}
                />
                <span className={styles.hint}>Drives your Adaptive Study Plan progress meter.</span>
              </div>
            </div>

            <div className={styles.field} style={{ maxWidth: '340px' }}>
              <label htmlFor="pref-digest" className={styles.label}>
                Email Progress Digest
              </label>
              <select
                id="pref-digest"
                className="input"
                value={emailDigest}
                onChange={(e) => setEmailDigest(e.target.value as 'off' | 'daily' | 'weekly')}
              >
                <option value="off">Off</option>
                <option value="daily">Daily summary</option>
                <option value="weekly">Weekly digest &amp; streak reminder</option>
              </select>
            </div>

            <div className={styles.toggleCard}>
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.94rem' }}>
                  Mystery Lab Mode by Default
                </div>
                <div className="muted small">
                  Hide vulnerability category hints on launch to simulate black-box engagements.
                </div>
              </div>
              <input
                type="checkbox"
                aria-label="Mystery Lab Mode by Default"
                checked={mysteryMode}
                onChange={(e) => setMysteryMode(e.target.checked)}
              />
            </div>

            <div className="row">
              <button className="btn btn-primary" disabled={prefBusy}>
                {prefBusy ? 'Saving…' : 'Save Preferences'}
              </button>
            </div>
            <div aria-live="polite">
              {prefMsg && (
                <p className={prefMsg.kind === 'ok' ? 'form-ok' : 'form-err'}>{prefMsg.text}</p>
              )}
            </div>
          </form>
        </section>
      )}

      {tab === 'tokens' && (
        <>
          <section className="panel" aria-labelledby="create-token-heading">
            <h2 id="create-token-heading" className="h-panel">
              Create API Token / CLI Key
            </h2>
            <p className="muted small">
              Personal API tokens authenticate CLI tools and scripts via{' '}
              <code>Authorization: Bearer try2at_…</code>. Token hashes are stored with SHA-256 and
              the secret is revealed only once upon creation.
            </p>

            {newlyCreatedToken && (
              <div className={styles.secretReveal} role="status">
                <div>
                  <strong>Copy your new API token now</strong> — for security, you will not be able
                  to view the plaintext token again.
                </div>
                <div className={styles.secretCode}>
                  <span>{newlyCreatedToken.token}</span>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ padding: '6px 12px', fontSize: '0.82rem' }}
                    onClick={copyCreatedToken}
                  >
                    {copiedToken ? 'Copied ✓' : 'Copy Token'}
                  </button>
                </div>
                <div className="muted small">
                  Example:{' '}
                  <code>
                    curl -H &quot;Authorization: Bearer {newlyCreatedToken.token}&quot; /api/me
                  </code>
                </div>
              </div>
            )}

            <form onSubmit={handleCreateToken} className={styles.formGrid}>
              <div className={styles.twoCol}>
                <div className={styles.field}>
                  <label htmlFor="tok-name" className={styles.label}>
                    Token Name
                  </label>
                  <input
                    id="tok-name"
                    className="input"
                    placeholder="e.g. Local CLI / CI Runner"
                    value={tokenName}
                    onChange={(e) => setTokenName(e.target.value)}
                    maxLength={80}
                    required
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="tok-expiry" className={styles.label}>
                    Expiration
                  </label>
                  <select
                    id="tok-expiry"
                    className="input"
                    value={tokenExpiry}
                    onChange={(e) => setTokenExpiry(e.target.value)}
                  >
                    <option value="30">30 days</option>
                    <option value="90">90 days</option>
                    <option value="365">1 year</option>
                    <option value="never">No expiration</option>
                  </select>
                </div>
              </div>

              <div className={styles.field}>
                <span className={styles.label}>Scopes</span>
                <div className={styles.scopeList}>
                  {TOKEN_SCOPES.map((sc) => (
                    <label key={sc.id} className={styles.scopeChip}>
                      <input
                        type="checkbox"
                        checked={tokenScopes.includes(sc.id)}
                        onChange={() => toggleScope(sc.id)}
                      />
                      <code>{sc.label}</code>
                    </label>
                  ))}
                </div>
              </div>

              <div className="row">
                <button className="btn btn-primary" disabled={tokenBusy}>
                  {tokenBusy ? 'Generating…' : 'Generate API Token'}
                </button>
              </div>
              {tokenErr && (
                <p className="form-err" role="alert">
                  {tokenErr}
                </p>
              )}
            </form>
          </section>

          <section className="panel" aria-labelledby="active-tokens-heading">
            <h2 id="active-tokens-heading" className="h-panel">
              Your API Tokens ({tokens.filter((t) => !t.revoked).length} active)
            </h2>
            {tokensLoading ? (
              <Skeleton lines={3} />
            ) : tokens.length === 0 ? (
              <p className="muted small" style={{ margin: 0 }}>
                No API tokens created yet.
              </p>
            ) : (
              <div className={styles.listStack}>
                {tokens.map((t) => (
                  <div key={t.id} className={styles.itemRow}>
                    <div>
                      <div className="row" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
                        <strong>{t.name}</strong>
                        <code>{t.prefix}…</code>
                        <Badge
                          label={t.revoked ? 'Revoked' : 'Active'}
                          tone={t.revoked ? 'danger' : 'success'}
                        />
                      </div>
                      <div className="muted small" style={{ marginTop: '0.25rem' }}>
                        Scopes: {t.scopes.join(', ')} · Created{' '}
                        {new Date(t.createdAt).toLocaleDateString()} · Last used:{' '}
                        {t.lastUsedAt ? new Date(t.lastUsedAt).toLocaleString() : 'Never'}
                        {t.expiresAt
                          ? ` · Expires ${new Date(t.expiresAt).toLocaleDateString()}`
                          : ''}
                      </div>
                    </div>
                    {!t.revoked && (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ padding: '6px 12px', fontSize: '0.84rem' }}
                        onClick={() => handleRevokeToken(t.id)}
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {tab === 'security' && (
        <>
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
                onClick={handleRevokeOtherSessions}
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
                        onClick={() => handleRevokeSession(s.id, s.current)}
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
              Download a complete portable JSON archive of your profile, solves, bookmarks,
              certificates, API tokens metadata, and sessions, or permanently delete your account.
            </p>
            <div className="row" style={{ gap: '0.75rem', flexWrap: 'wrap' }}>
              <a className="btn btn-ghost" href="/api/me/export" download>
                Download Personal Data (JSON)
              </a>
              {!confirmDeleteStep && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ borderColor: 'rgba(248,113,113,0.5)', color: '#f87171' }}
                  onClick={() => setConfirmDeleteStep(true)}
                >
                  Delete Account
                </button>
              )}
            </div>

            {confirmDeleteStep && (
              <div
                style={{ marginTop: '1rem', display: 'grid', gap: '0.65rem', maxWidth: '460px' }}
              >
                <p className="small" style={{ color: '#f87171', margin: 0 }}>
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
                    onClick={deleteAccount}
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
              </p>
            )}
          </section>
        </>
      )}

      {tab === 'bookmarks' && (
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
            <div className={styles.listStack}>
              {bookmarkedLabs.map((l) => (
                <div key={l.id} className={styles.itemRow}>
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
      )}

      {tab === 'history' && (
        <section className="panel" aria-labelledby="history-title">
          <h2 id="history-title" className="h-panel">
            Lab Activity &amp; Solve History
          </h2>
          <DataTable columns={columns} rows={labs} keyOf={(l) => l.id} />
        </section>
      )}
    </section>
  );
}
