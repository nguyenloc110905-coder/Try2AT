import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PLATFORM_HOW_IT_WORKS, formatPlatformHowItWorksText } from './onboarding-copy';

const MAX_WORD_COUNT = 250;

const FORBIDDEN_TERMS: readonly string[] = [
  'cheating',
  'cheat list',
  'lazy',
  'shame',
  'punish',
  'penalty',
];

function computeWordCount(text: string): number {
  const words = text.match(/[\p{L}\p{N}]+/gu);
  return words ? words.length : 0;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasForbiddenTerm(text: string, term: string): boolean {
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(term)}(?![\\p{L}\\p{N}])`, 'iu');
  return pattern.test(text);
}

describe('PLATFORM_HOW_IT_WORKS copy (UXP-006)', () => {
  it('provides title, 1-minute reading time, 4 clear steps, and portal/lab boundary', () => {
    assert.ok(PLATFORM_HOW_IT_WORKS.title.length > 0);
    assert.equal(PLATFORM_HOW_IT_WORKS.readingTime, '1 minute');
    assert.equal(
      PLATFORM_HOW_IT_WORKS.flowSummary,
      'Pick a lab → Open isolated environment → Capture your personal flag → Submit and review solution',
    );

    const expectedStepTitles = [
      'Pick a lab',
      'Open isolated environment',
      'Capture your personal flag',
      'Submit and review solution',
    ];
    assert.equal(PLATFORM_HOW_IT_WORKS.steps.length, 4);
    assert.deepEqual(
      PLATFORM_HOW_IT_WORKS.steps.map((step) => step.title),
      expectedStepTitles,
    );
    assert.deepEqual(
      PLATFORM_HOW_IT_WORKS.steps.map((step) => step.order),
      [1, 2, 3, 4],
    );
    for (const step of PLATFORM_HOW_IT_WORKS.steps) {
      assert.ok(step.summary.trim().length > 0);
    }

    assert.ok(PLATFORM_HOW_IT_WORKS.boundary.title.trim().length > 0);
    assert.ok(PLATFORM_HOW_IT_WORKS.boundary.portalRole.trim().length > 0);
    assert.ok(PLATFORM_HOW_IT_WORKS.boundary.labRole.trim().length > 0);
    assert.ok(PLATFORM_HOW_IT_WORKS.boundary.outOfScope.length > 0);
  });

  it('stays concise within the 1-minute reading budget (<= 250 words)', () => {
    const allText = formatPlatformHowItWorksText(PLATFORM_HOW_IT_WORKS);
    const wordCount = computeWordCount(allText);

    assert.ok(wordCount > 0, 'copy must not be empty');
    assert.ok(
      wordCount <= MAX_WORD_COUNT,
      `copy too long (${wordCount} words, max ${MAX_WORD_COUNT})`,
    );
  });

  it('contains zero forbidden or judgmental terms', () => {
    const allText = formatPlatformHowItWorksText(PLATFORM_HOW_IT_WORKS);

    for (const term of FORBIDDEN_TERMS) {
      assert.equal(hasForbiddenTerm(allText, term), false, `found forbidden term "${term}"`);
    }
  });

  it('uses zero exclamation marks', () => {
    const allText = formatPlatformHowItWorksText(PLATFORM_HOW_IT_WORKS);
    assert.equal(allText.includes('!'), false, 'must not contain exclamation marks');
  });
});
