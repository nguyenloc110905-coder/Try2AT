'use client';
import { useState } from 'react';
import Link from 'next/link';
import styles from '@/app/(app)/profile/profile.module.css';
import { applyThemePreference } from '@/components/ThemeSync';
import { ApiError, api } from '@/lib/api';
import type { Difficulty, Me } from '@/lib/types';

export interface PreferencesTabProps {
  me: Me;
  onSaved: () => Promise<void>;
}

type PreferencesDraft = Pick<
  NonNullable<Me['preferences']>,
  'theme' | 'defaultLabTtlMinutes' | 'mysteryMode'
> & { preferredDifficulty?: Difficulty };

export default function PreferencesTab({ me, onSaved }: PreferencesTabProps) {
  const [draft, setDraft] = useState<PreferencesDraft>({});
  const [prefBusy, setPrefBusy] = useState(false);
  const [prefMsg, setPrefMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const saved = {
    preferredDifficulty: me.preferredDifficulty ?? 'apprentice',
    theme: me.preferences?.theme ?? 'dark',
    defaultLabTtlMinutes: me.preferences?.defaultLabTtlMinutes ?? 60,
    mysteryMode: Boolean(me.preferences?.mysteryMode),
  };
  const fields = { ...saved, ...draft };
  const changes: PreferencesDraft = Object.fromEntries(
    (Object.keys(draft) as (keyof PreferencesDraft)[])
      .filter((field) => draft[field] !== saved[field])
      .map((field) => [field, draft[field]]),
  );
  const dirty = Object.keys(changes).length > 0;

  function edit(change: PreferencesDraft) {
    setDraft((current) => ({ ...current, ...change }));
  }

  async function savePreferences(e: React.FormEvent) {
    e.preventDefault();
    if (prefBusy || !dirty) return;
    const submitted = draft;
    const { preferredDifficulty, ...preferences } = changes;
    setPrefBusy(true);
    setPrefMsg(null);
    try {
      const updated = await api<Me>('/me', {
        method: 'PATCH',
        body: {
          ...(preferredDifficulty ? { preferredDifficulty } : {}),
          ...(Object.keys(preferences).length > 0 ? { preferences } : {}),
        },
      });
      if (preferences.theme) applyThemePreference(updated.preferences?.theme ?? preferences.theme);
      await onSaved();
      setDraft((current) => (current === submitted ? {} : current));
      window.dispatchEvent(new Event('try2at:me-updated'));
      setPrefMsg({ kind: 'ok', text: 'Preferences saved.' });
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
              value={fields.theme}
              onChange={(e) => edit({ theme: e.target.value as PreferencesDraft['theme'] })}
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
              value={fields.preferredDifficulty}
              onChange={(e) => edit({ preferredDifficulty: e.target.value as Difficulty })}
            >
              <option value="apprentice">Spark</option>
              <option value="practitioner">Blade</option>
              <option value="expert">Phantom</option>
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
              value={fields.defaultLabTtlMinutes}
              onChange={(e) => edit({ defaultLabTtlMinutes: Number(e.target.value) })}
            />
            <span className={styles.hint}>
              Controls automatic lifetime for newly launched lab environments.
            </span>
          </div>

          <div className={styles.field}>
            <span className={styles.label}>Weekly Lab Target</span>
            <span>{me.preferences?.weeklyGoalLabs ?? 3} labs / week</span>
            <Link href="/progress" className="link">
              Change weekly goal in Progress
            </Link>
          </div>
        </div>

        <div className={styles.toggleCard}>
          <div>
            <div style={{ fontWeight: 600, fontSize: '0.94rem' }}>Mystery Lab Mode by Default</div>
            <div className="muted small">
              Hide the title, topic and difficulty of a lab until you solve it.
            </div>
          </div>
          <input
            type="checkbox"
            aria-label="Mystery Lab Mode by Default"
            checked={fields.mysteryMode}
            onChange={(e) => edit({ mysteryMode: e.target.checked })}
          />
        </div>

        <div className="row">
          <button className="btn btn-primary" disabled={prefBusy || !dirty}>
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
