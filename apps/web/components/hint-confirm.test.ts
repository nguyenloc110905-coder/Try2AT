import assert from 'node:assert/strict';
import test from 'node:test';
import {
  type ConfirmableHintLevel,
  MIN_NOTE_LINES_FOR_L3,
  countValidNoteLines,
  evaluateHintConfirmReadiness,
  getHintConfirmCopy,
  hasEnoughNoteLinesForL3,
  isConfirmableHintLevel,
} from './hint-confirm.ts';

const LEVELS: readonly ConfirmableHintLevel[] = [1, 2, 3];

const JUDGMENTAL_PATTERNS: readonly RegExp[] = [
  /\blazy\b/i,
  /\bweak\b/i,
  /\bfailed\b/i,
  /\bgive up\b/i,
  /\bpenalt/i,
  /\bpunish/i,
  /\bshame/i,
  /\bcheat/i,
  /\bwarning\b/i,
  /don't unlock/i,
];

test('UXP-022: only L1-L3 levels require deliberate confirmation', () => {
  assert.equal(isConfirmableHintLevel(0), false);
  assert.equal(isConfirmableHintLevel(1), true);
  assert.equal(isConfirmableHintLevel(2), true);
  assert.equal(isConfirmableHintLevel(3), true);
  assert.equal(isConfirmableHintLevel(4), false);
  assert.equal(isConfirmableHintLevel(-1), false);
});

test('UXP-022: each L1-L3 level provides distinct copy, timeline recording notice, and clear buttons', () => {
  const descriptions = new Set<string>();
  for (const level of LEVELS) {
    const copy = getHintConfirmCopy(level);
    assert.equal(copy.level, level);
    assert.equal(copy.title, `Unlock Level L${level} hint?`);
    assert.equal(copy.confirmLabel, `Unlock Level L${level} hint`);
    assert.equal(copy.cancelLabel, 'Not now');
    assert.equal(copy.requiresNote, level === 3);
    assert.ok(copy.description.includes(`L${level}`), `description for L${level} must state level`);
    assert.ok(
      copy.recordingNotice.includes('recorded') &&
        copy.recordingNotice.includes('learning timeline'),
      'recording notice must neutrally explain timeline tracking',
    );
    descriptions.add(copy.description);
  }
  assert.equal(descriptions.size, 3, 'L1-L3 descriptions must be distinct');
});

test('UXP-022: L3 permits submitting a reflection for server validation', () => {
  assert.equal(MIN_NOTE_LINES_FOR_L3, 3);
  assert.equal(countValidNoteLines(''), 0);
  assert.equal(countValidNoteLines('a\nbb\nccc\n   \n'), 0);
  assert.equal(countValidNoteLines('Tried A\nResult B'), 2);
  assert.equal(hasEnoughNoteLinesForL3('Tried A\nResult B'), false);
  assert.equal(
    hasEnoughNoteLinesForL3(
      'Modified the orderId parameter\n   \nabc\nServer returned 403\nHypothesis: inspect session cookie',
    ),
    true,
  );

  const l1 = evaluateHintConfirmReadiness(1, { note: '' });
  assert.equal(l1.canConfirm, true);
  assert.equal(l1.requirementMessage, null);

  const l2 = evaluateHintConfirmReadiness(2, { note: '' });
  assert.equal(l2.canConfirm, true);
  assert.equal(l2.requirementMessage, null);

  const l3NotReady = evaluateHintConfirmReadiness(3, { note: '' });
  assert.equal(l3NotReady.canConfirm, false);
  assert.equal(l3NotReady.validNoteLines, 0);
  assert.equal(l3NotReady.missingNoteLines, 3);
  assert.ok(l3NotReady.requirementMessage?.includes('server checks'));
  assert.equal(evaluateHintConfirmReadiness(3, { note: 'A detailed paragraph' }).canConfirm, true);

  const l3ReadyByNote = evaluateHintConfirmReadiness(3, {
    note: 'Tested endpoint A on API\nReceived 200 OK\nSuspect missing ownership check on server',
  });
  assert.equal(l3ReadyByNote.canConfirm, true);
  assert.equal(l3ReadyByNote.validNoteLines, 3);
  assert.equal(l3ReadyByNote.missingNoteLines, 0);
  assert.equal(l3ReadyByNote.requirementMessage, null);

  const l3ReadyBySaved = evaluateHintConfirmReadiness(3, { hasValidSavedNote: true });
  assert.equal(l3ReadyBySaved.canConfirm, true);
  assert.equal(l3ReadyBySaved.requirementMessage, null);
});

test('UXP-022: all messages stay neutral with zero judgmental wording or exclamation marks', () => {
  const texts: string[] = [];
  for (const level of LEVELS) {
    const copy = getHintConfirmCopy(level);
    texts.push(
      copy.title,
      copy.description,
      copy.recordingNotice,
      copy.confirmLabel,
      copy.cancelLabel,
    );
  }
  const l3Blocked = evaluateHintConfirmReadiness(3, { note: 'Single line only' });
  if (l3Blocked.requirementMessage) {
    texts.push(l3Blocked.requirementMessage);
  }

  for (const text of texts) {
    assert.equal(text.includes('!'), false, `must not use exclamation mark in: ${text}`);
    for (const pattern of JUDGMENTAL_PATTERNS) {
      assert.equal(
        pattern.test(text),
        false,
        `must not use judgmental pattern (${pattern}) in: ${text}`,
      );
    }
  }
});
