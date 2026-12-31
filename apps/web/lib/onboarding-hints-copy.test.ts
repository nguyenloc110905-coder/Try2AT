import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ONBOARDING_HINTS_COPY,
  formatOnboardingHintsText,
  type OnboardingHintLevelCode,
} from './onboarding-hints-copy';

const MAX_WORD_COUNT = 250;

const JUDGMENTAL_TERMS: readonly string[] = [
  'lazy',
  'weak',
  'stupid',
  'shame',
  'punish',
  'penalty',
  'failed',
  'give up',
  'cheating',
  'cheat list',
];

function computeWordCount(text: string): number {
  const words = text.match(/[\p{L}\p{N}]+/gu);
  return words ? words.length : 0;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasTerm(text: string, term: string): boolean {
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(term)}(?![\\p{L}\\p{N}])`, 'iu');
  return pattern.test(text);
}

describe('ONBOARDING_HINTS_COPY (UXP-007)', () => {
  it('defines all 5 levels L0-L4 with accurate unlock conditions matching docs/HINTS-SYSTEM.md', () => {
    const expectedLevels: readonly OnboardingHintLevelCode[] = ['L0', 'L1', 'L2', 'L3', 'L4'];
    assert.equal(ONBOARDING_HINTS_COPY.levels.length, 5);
    assert.deepEqual(
      ONBOARDING_HINTS_COPY.levels.map((item) => item.level),
      expectedLevels,
    );

    for (const item of ONBOARDING_HINTS_COPY.levels) {
      assert.ok(item.title.trim().length > 0, `missing title for ${item.level}`);
      assert.ok(item.summary.trim().length > 0, `missing summary for ${item.level}`);
      assert.ok(
        item.unlockCondition.trim().length > 0,
        `missing unlockCondition for ${item.level}`,
      );
    }

    const byLevel = new Map(ONBOARDING_HINTS_COPY.levels.map((item) => [item.level, item]));
    assert.match(byLevel.get('L0')?.unlockCondition ?? '', /always open/i);
    assert.match(byLevel.get('L1')?.unlockCondition ?? '', /always open/i);
    assert.match(byLevel.get('L2')?.unlockCondition ?? '', /30 active minutes/i);
    assert.match(byLevel.get('L2')?.unlockCondition ?? '', /5 wrong submissions/i);
    assert.match(byLevel.get('L3')?.unlockCondition ?? '', /L2/);
    assert.match(byLevel.get('L3')?.unlockCondition ?? '', /accepted reflection/i);
    assert.match(byLevel.get('L4')?.unlockCondition ?? '', /solving/i);
    assert.match(byLevel.get('L4')?.unlockCondition ?? '', /7 days/i);
  });

  it('includes neutral tracking, active time exclusion, and chapter assessment notes', () => {
    assert.ok(ONBOARDING_HINTS_COPY.title.trim().length > 0);
    assert.ok(ONBOARDING_HINTS_COPY.intro.trim().length > 0);
    assert.match(ONBOARDING_HINTS_COPY.neutralTrackingNote, /normal/i);
    assert.match(ONBOARDING_HINTS_COPY.neutralTrackingNote, /instructor/i);
    assert.match(ONBOARDING_HINTS_COPY.activityNote, /5 minutes/i);
    assert.match(ONBOARDING_HINTS_COPY.capstoneNote.title, /assessment/i);
    assert.match(ONBOARDING_HINTS_COPY.capstoneNote.body, /do not provide content hints/i);
    assert.match(ONBOARDING_HINTS_COPY.capstoneNote.body, /milestone count/i);
  });

  it('stays concise within 250 words', () => {
    const allText = formatOnboardingHintsText(ONBOARDING_HINTS_COPY);
    const wordCount = computeWordCount(allText);

    assert.ok(wordCount > 0, 'copy must not be empty');
    assert.ok(
      wordCount <= MAX_WORD_COUNT,
      `copy too long (${wordCount} words, max ${MAX_WORD_COUNT})`,
    );
  });

  it('uses zero exclamation marks', () => {
    const allText = formatOnboardingHintsText(ONBOARDING_HINTS_COPY);
    assert.equal(allText.includes('!'), false, 'must not contain exclamation marks');
  });

  it('uses zero judgmental or blaming wording', () => {
    const allText = formatOnboardingHintsText(ONBOARDING_HINTS_COPY);

    for (const term of JUDGMENTAL_TERMS) {
      assert.equal(hasTerm(allText, term), false, `found judgmental term "${term}"`);
    }
  });
});
