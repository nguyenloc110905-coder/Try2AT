'use client';

import Link from 'next/link';
import { useEffect, useState, type CSSProperties } from 'react';
import styles from './SolveCelebration.module.css';

interface ConfettiPieceSpec {
  id: number;
  tx: number;
  ty: number;
  rot: number;
  delayMs: number;
  durMs: number;
  color: string;
}

const CONFETTI_COLORS = ['#7c6cff', '#ffb020', '#3de3d0'] as const;

const CONFETTI_PIECES: readonly ConfettiPieceSpec[] = Array.from({ length: 18 }, (_, i) => {
  const spread = (i / 17 - 0.5) * 440;
  const arcY = 95 + ((i * 37) % 115);
  const rot = (i % 2 === 0 ? 1 : -1) * (160 + ((i * 53) % 240));
  const delayMs = (i % 6) * 35;
  const durMs = 820 + ((i * 41) % 340); // strictly <= 1160ms (<= 1.2s)
  return {
    id: i,
    tx: Math.round(spread),
    ty: Math.round(arcY),
    rot,
    delayMs,
    durMs,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
  };
});

export interface SolveCelebrationProps {
  labId: string;
  labTitle: string;
  flag: string;
  xpEarned: number;
  onDismiss: () => void;
}

export default function SolveCelebration({
  labId,
  labTitle,
  flag,
  xpEarned,
  onDismiss,
}: SolveCelebrationProps) {
  const [displayXp, setDisplayXp] = useState<number>(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return xpEarned;
    }
    return 0;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const id = window.requestAnimationFrame(() => setDisplayXp(xpEarned));
      return () => window.cancelAnimationFrame(id);
    }

    const durationMs = 600;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayXp(Math.round(xpEarned * eased));
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [xpEarned]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onDismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onDismiss]);

  return (
    <div className={styles.backdrop}>
      <div className={styles.confettiLayer} aria-hidden="true">
        {CONFETTI_PIECES.map((piece) => {
          const pieceStyle = {
            '--tx': `${piece.tx}px`,
            '--ty': `${piece.ty}px`,
            '--rot': `${piece.rot}deg`,
            '--confetti-delay': `${piece.delayMs}ms`,
            '--confetti-dur': `${piece.durMs}ms`,
            '--confetti-color': piece.color,
          } as CSSProperties;
          return <span key={piece.id} className={styles.confettiPiece} style={pieceStyle} />;
        })}
      </div>

      <section
        className={styles.card}
        role="dialog"
        aria-modal="false"
        aria-labelledby="solve-celebration-title"
        aria-live="polite"
      >
        <div className={styles.header}>
          <div>
            <span className={styles.statusBadge}>✓ Flag Verified</span>
            <h2 id="solve-celebration-title" className={styles.title}>
              Lab Solved
            </h2>
            <p className={styles.subtitle}>{labTitle}</p>
          </div>
          <div className={styles.xpBadge} aria-label={`Earned ${xpEarned} XP`}>
            <span className={styles.xpValue}>+{displayXp} XP</span>
            <span className={styles.xpLabel}>Reward</span>
          </div>
        </div>

        <div className={styles.flagBox}>
          <span className={styles.flagMeta}>Captured Flag</span>
          <code className={styles.flagToken} title={flag}>
            {flag}
          </code>
        </div>

        <div className={styles.actions}>
          <button type="button" className={styles.continueBtn} onClick={onDismiss}>
            Continue
          </button>
          <Link href={`/labs/${labId}/writeup`} className={styles.writeupBtn}>
            Read Engineering Writeup →
          </Link>
        </div>
      </section>
    </div>
  );
}
