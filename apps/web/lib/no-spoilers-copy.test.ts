import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { NO_SPOILERS_COPY, formatNoSpoilersText } from './no-spoilers-copy';

const MIN_BODY_WORDS = 40;
const MAX_BODY_WORDS = 90;

const PREACHY_TERMS: readonly string[] = [
  'you must',
  'remember that',
  'never give up',
  'no shortcuts',
  'lazy',
  'weak',
  'shame',
  'punish',
  'penalty',
  'cheating',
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

describe('NO_SPOILERS_COPY (UXP-008)', () => {
  it('consists of a single concise paragraph (40-90 words) with a clear single-line title', () => {
    assert.ok(NO_SPOILERS_COPY.title.trim().length > 0, 'title must not be empty');
    assert.equal(/\r|\n/.test(NO_SPOILERS_COPY.title), false, 'title must be single-line');

    const body = NO_SPOILERS_COPY.body.trim();
    assert.ok(body.length > 0, 'body must not be empty');
    assert.equal(/\r|\n/.test(body), false, 'body must be a single paragraph');

    const bodyWords = computeWordCount(body);
    assert.ok(
      bodyWords >= MIN_BODY_WORDS,
      `body too short (${bodyWords} words, min ${MIN_BODY_WORDS})`,
    );
    assert.ok(
      bodyWords <= MAX_BODY_WORDS,
      `body too long (${bodyWords} words, max ${MAX_BODY_WORDS})`,
    );
  });

  it('addresses the learner directly and states accurate L0-L3, L4, and 7-day unlock terms', () => {
    const body = NO_SPOILERS_COPY.body;

    assert.equal(hasTerm(body, 'you'), true, 'must address learner as "you"');
    assert.equal(hasTerm(body, 'lab'), true, 'missing term "lab"');
    assert.equal(hasTerm(body, 'flag'), true, 'missing term "flag"');
    assert.equal(hasTerm(body, 'hints'), true, 'missing term "hints"');
    assert.equal(hasTerm(body, 'solution'), true, 'missing term "solution"');
    assert.equal(hasTerm(body, 'instructor'), true, 'missing term "instructor"');
    assert.match(body, /L0[–-]L3/);
    assert.match(body, /L4/);
    assert.match(body, /7 days/i);
  });

  it('uses zero exclamation marks', () => {
    const allText = formatNoSpoilersText(NO_SPOILERS_COPY);
    assert.equal(allText.includes('!'), false, 'must not contain exclamation marks');
  });

  it('contains zero preachy or judgmental phrasing', () => {
    const allText = formatNoSpoilersText(NO_SPOILERS_COPY);

    for (const term of PREACHY_TERMS) {
      assert.equal(hasTerm(allText, term), false, `found preachy/judgmental term "${term}"`);
    }
  });
});
