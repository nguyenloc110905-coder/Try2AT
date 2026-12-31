'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import styles from '@/app/(app)/profile/profile.module.css';
import { applyThemePreference } from '@/components/ThemeSync';
import { ApiError, api } from '@/lib/api';
import type { Me } from '@/lib/types';

export interface ProfileShowcaseTabProps {
  me: Me;
  avatarUrlInput: string;
  onChangeAvatarUrl: (url: string) => void;
  onSaved: () => Promise<void>;
}

export default function ProfileShowcaseTab({
  me,
  avatarUrlInput,
  onChangeAvatarUrl,
  onSaved,
}: ProfileShowcaseTabProps) {
  const { name, handle, bio, country, organization, socialLinks } = me;
  const github = socialLinks?.github;
  const linkedin = socialLinks?.linkedin;
  const website = socialLinks?.website;
  const leaderboardEnabled =
    me.showOnLeaderboard !== false &&
    me.leaderboardOptIn !== false &&
    (me.showOnLeaderboard === true || me.leaderboardOptIn === true);
  const [nameInput, setNameInput] = useState(me.name ?? '');
  const [handleInput, setHandleInput] = useState(me.handle ?? '');
  const [bioInput, setBioInput] = useState(me.bio ?? '');
  const [countryInput, setCountryInput] = useState(me.country ?? '');
  const [orgInput, setOrgInput] = useState(me.organization ?? '');
  const [githubInput, setGithubInput] = useState(me.socialLinks?.github ?? '');
  const [linkedinInput, setLinkedinInput] = useState(me.socialLinks?.linkedin ?? '');
  const [websiteInput, setWebsiteInput] = useState(me.socialLinks?.website ?? '');
  const [showOnLeaderboard, setShowOnLeaderboard] = useState(leaderboardEnabled);
  const [saveBusy, setSaveBusy] = useState(false);
  const [saveMsg, setSaveMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setNameInput(name ?? '');
    setHandleInput(handle ?? '');
    setBioInput(bio ?? '');
    setCountryInput(country ?? '');
    setOrgInput(organization ?? '');
    setGithubInput(github ?? '');
    setLinkedinInput(linkedin ?? '');
    setWebsiteInput(website ?? '');
    setShowOnLeaderboard(leaderboardEnabled);
  }, [name, handle, bio, country, organization, github, linkedin, website, leaderboardEnabled]);

  const savedHandle = me.handle?.trim();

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
      if (me.preferences?.theme) applyThemePreference(me.preferences.theme);
      await onSaved();
      window.dispatchEvent(new Event('try2at:me-updated'));
      setSaveMsg({ kind: 'ok', text: 'Public profile & showcase saved.' });
    } catch (err) {
      setSaveMsg({ kind: 'err', text: (err as ApiError).message });
    } finally {
      setSaveBusy(false);
    }
  }

  return (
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
              Portfolio URL: <code>/u/{handleInput.trim() || savedHandle || 'your_handle'}</code>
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
            onChange={(e) => onChangeAvatarUrl(e.target.value)}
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
            <div style={{ fontWeight: 600, fontSize: '0.94rem' }}>Show on Public Hall of Fame</div>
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
  );
}
