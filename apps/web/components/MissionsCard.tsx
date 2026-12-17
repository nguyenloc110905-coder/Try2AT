'use client';

import { useState } from 'react';
import { ApiError, claimMission } from '../lib/api';
import type { MissionItem, MissionsResponse } from '../lib/types';
import { useApi } from '../lib/use-api';
import styles from './MissionsCard.module.css';

function formatCountdown(targetMs: number): string {
  const diff = Math.max(0, targetMs - Date.now());
  const totalMinutes = Math.floor(diff / 60_000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${Math.max(1, mins)}m`;
}

export interface MissionsCardProps {
  compact?: boolean;
  onClaimed?: (awardedXp: number) => void;
}

export default function MissionsCard({ compact = false, onClaimed }: MissionsCardProps) {
  const { data, loading, error, reload } = useApi<MissionsResponse>('/me/missions');
  const [overrideData, setOverrideData] = useState<MissionsResponse | null>(null);
  const [tab, setTab] = useState<'daily' | 'weekly'>('daily');
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [claimError, setClaimError] = useState<string | null>(null);

  const state = overrideData ?? data;

  async function handleClaim(mission: MissionItem) {
    if (claimingId) return;
    setClaimingId(mission.id);
    setClaimError(null);
    setNotice(null);
    try {
      const updated = await claimMission(mission.id);
      setOverrideData({
        daily: updated.daily,
        weekly: updated.weekly,
        claimedXpTotal: updated.claimedXpTotal,
        resetAtDaily: updated.resetAtDaily,
        resetAtWeekly: updated.resetAtWeekly,
      });
      setNotice(`Claimed +${updated.awardedXp} XP for "${mission.title}"!`);
      onClaimed?.(updated.awardedXp);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Unable to claim mission reward.';
      setClaimError(msg);
      await reload();
    } finally {
      setClaimingId(null);
    }
  }

  function renderMissionList(items: MissionItem[]) {
    return items.map((m) => {
      const pct = m.target > 0 ? Math.min(100, Math.round((m.current / m.target) * 100)) : 0;
      const canClaim = m.completed && !m.claimed;
      return (
        <div
          key={m.id}
          className={`${styles.missionRow} ${canClaim ? styles.missionComplete : ''} ${
            m.claimed ? styles.missionClaimed : ''
          }`}
        >
          <div className={styles.rowTop}>
            <div>
              <h3 className={styles.missionTitle}>{m.title}</h3>
              <p className={styles.missionDesc}>{m.description}</p>
            </div>
            <span className={styles.rewardPill}>+{m.rewardXp} XP</span>
          </div>
          <div className={styles.rowBottom}>
            <div
              className={styles.barTrack}
              role="progressbar"
              aria-valuenow={m.current}
              aria-valuemin={0}
              aria-valuemax={m.target}
              aria-label={`${m.title} progress`}
            >
              <div
                className={`${styles.barFill} ${m.completed ? styles.barFillDone : ''}`}
                style={{ width: `${pct}%` }}
              />
            </div>
            {m.claimed ? (
              <span className={styles.claimedTag}>Claimed ✓</span>
            ) : canClaim ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={claimingId === m.id}
                onClick={() => void handleClaim(m)}
              >
                {claimingId === m.id ? 'Claiming…' : `Claim +${m.rewardXp} XP`}
              </button>
            ) : (
              <span className={styles.progressLabel}>
                {m.current}/{m.target}
              </span>
            )}
          </div>
        </div>
      );
    });
  }

  const readyCount = state
    ? [...state.daily, ...state.weekly].filter((m) => m.completed && !m.claimed).length
    : 0;

  return (
    <section className={`panel ${styles.card}`} aria-labelledby="missions-heading">
      <div className={styles.header}>
        <div>
          <p className="eyebrow" style={{ marginBottom: '0.2rem' }}>
            XP &amp; Streak Quests
          </p>
          <h2 id="missions-heading" className="h-panel" style={{ margin: 0 }}>
            Daily &amp; Weekly Missions
          </h2>
        </div>
        <div className={styles.headerMeta}>
          {readyCount > 0 && <span className={styles.xpChip}>{readyCount} ready to claim</span>}
          <span className={styles.xpChip}>+{state?.claimedXpTotal ?? 0} Mission XP</span>
        </div>
      </div>

      {notice && (
        <div className={styles.banner} role="status">
          {notice}
        </div>
      )}
      {claimError && (
        <div className={styles.errorBanner} role="alert">
          {claimError}
        </div>
      )}

      {loading && !state ? (
        <p className="muted small" role="status">
          Loading active missions…
        </p>
      ) : error && !state ? (
        <p className="muted small">{error.message}</p>
      ) : state ? (
        compact ? (
          <>
            <div className={styles.tabs} role="tablist" aria-label="Mission cadence">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'daily'}
                className={`${styles.tabBtn} ${tab === 'daily' ? styles.tabBtnActive : ''}`}
                onClick={() => setTab('daily')}
              >
                Daily ({state.daily.filter((m) => m.completed).length}/{state.daily.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'weekly'}
                className={`${styles.tabBtn} ${tab === 'weekly' ? styles.tabBtnActive : ''}`}
                onClick={() => setTab('weekly')}
              >
                Weekly ({state.weekly.filter((m) => m.completed).length}/{state.weekly.length})
              </button>
            </div>
            <div className={styles.column}>
              <div className={styles.colHead}>
                <span>{tab === 'daily' ? 'Daily UTC Quests' : 'Weekly ISO Quests'}</span>
                <span className={styles.resetText}>
                  Resets in{' '}
                  {formatCountdown(tab === 'daily' ? state.resetAtDaily : state.resetAtWeekly)}
                </span>
              </div>
              {renderMissionList(tab === 'daily' ? state.daily : state.weekly)}
            </div>
          </>
        ) : (
          <div className={styles.grid}>
            <div className={styles.column}>
              <div className={styles.colHead}>
                <span>Daily Quests</span>
                <span className={styles.resetText}>
                  Resets in {formatCountdown(state.resetAtDaily)}
                </span>
              </div>
              {renderMissionList(state.daily)}
            </div>
            <div className={styles.column}>
              <div className={styles.colHead}>
                <span>Weekly Quests</span>
                <span className={styles.resetText}>
                  Resets in {formatCountdown(state.resetAtWeekly)}
                </span>
              </div>
              {renderMissionList(state.weekly)}
            </div>
          </div>
        )
      ) : null}
    </section>
  );
}
