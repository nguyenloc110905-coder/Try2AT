'use client';
import { useEffect, useState } from 'react';
import styles from '@/app/(app)/profile/profile.module.css';
import { applyThemePreference } from '@/components/ThemeSync';
import { ApiError, api } from '@/lib/api';
import type { Difficulty, Me } from '@/lib/types';

function normalizeDigest(
  val: boolean | 'off' | 'daily' | 'weekly' | undefined,
): 'off' | 'daily' | 'weekly' {
  if (val === 'daily' || val === 'weekly' || val === 'off') return val;
  if (val === true) return 'weekly';
  return 'off';
}

export interface PreferencesTabProps {
  me: Me;
  onSaved: () => Promise<void>;
}

export default function PreferencesTab({ me, onSaved }: PreferencesTabProps) {
  const [themePref, setThemePref] = useState<'dark' | 'light' | 'system'>(
    me.preferences?.theme ?? 'dark',
  );
  const [defaultLabTtl, setDefaultLabTtl] = useState(me.preferences?.defaultLabTtlMinutes ?? 60);
  const [mysteryMode, setMysteryMode] = useState(Boolean(me.preferences?.mysteryMode));
  const [weeklyGoalLabs, setWeeklyGoalLabs] = useState(me.preferences?.weeklyGoalLabs ?? 3);
  const [emailDigest, setEmailDigest] = useState<'off' | 'daily' | 'weekly'>(
    normalizeDigest(me.preferences?.emailDigest),
  );
  const [preferredDifficulty, setPreferredDifficulty] = useState<Difficulty>(
    me.preferredDifficulty ?? 'apprentice',
  );
  const [prefBusy, setPrefBusy] = useState(false);
  const [prefMsg, setPrefMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setPreferredDifficulty(me.preferredDifficulty ?? 'apprentice');
    setThemePref(me.preferences?.theme ?? 'dark');
    setDefaultLabTtl(me.preferences?.defaultLabTtlMinutes ?? 60);
    setMysteryMode(Boolean(me.preferences?.mysteryMode));
    setWeeklyGoalLabs(me.preferences?.weeklyGoalLabs ?? 3);
    setEmailDigest(normalizeDigest(me.preferences?.emailDigest));
  }, [me]);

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
      await onSaved();
      window.dispatchEvent(new Event('try2at:me-updated'));
      setPrefMsg({ kind: 'ok', text: 'Lab & notification preferences updated.' });
    } catch (err) {
      setPrefMsg({ kind: 'err', text: (err as ApiError).message });
    } finally {
      setPrefBusy(false);
    }
  }

  return (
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
            <div style={{ fontWeight: 600, fontSize: '0.94rem' }}>Mystery Lab Mode by Default</div>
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
  );
}
