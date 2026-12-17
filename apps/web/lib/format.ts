import { DIFFICULTY_LABEL, type Difficulty } from './topics';

/** Format pluralized day counts cleanly ("1 day", "0 days", "2 days"). */
export function formatDays(count: number): string {
  const n = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  return `${n} ${n === 1 ? 'day' : 'days'}`;
}

/** Capitalize difficulty enum cleanly ("Apprentice", "Practitioner", "Expert"). */
export function formatDifficulty(difficulty: Difficulty): string {
  return DIFFICULTY_LABEL[difficulty] ?? difficulty;
}
