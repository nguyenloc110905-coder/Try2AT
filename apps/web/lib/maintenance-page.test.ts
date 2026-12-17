import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_FALLBACK_WINDOW_MINUTES,
  DEFAULT_MAINTENANCE_CONTACT,
  DEFAULT_MAINTENANCE_REASON,
  formatDurationVi,
  formatLocalReturnTime,
  parseMaintenanceUntil,
  resolveMaintenanceContact,
  resolveMaintenanceInfo,
  type MaintenanceInfo,
} from './maintenance-page.ts';

function collectDisplayTexts(info: MaintenanceInfo): string[] {
  return [
    info.title,
    info.reason,
    info.formattedReturnTime ?? '',
    info.returnSummary,
    info.returnGuidance,
    ...info.commitments,
    info.contact.label,
  ];
}

test('UXP-038: parseMaintenanceUntil accepts valid ISO timestamps and rejects malformed strings', () => {
  const utc = parseMaintenanceUntil('2026-12-17T10:30:00Z');
  assert.ok(utc, 'must parse ISO ending in Z');
  assert.equal(utc.iso, '2026-12-17T10:30:00.000Z');

  const vn = parseMaintenanceUntil('2026-12-17T17:30:00+07:00');
  assert.ok(vn, 'must parse ISO with +07:00 offset');
  assert.equal(vn.ms, utc.ms);

  assert.equal(parseMaintenanceUntil(''), null);
  assert.equal(parseMaintenanceUntil('under maintenance'), null);
  assert.equal(parseMaintenanceUntil('2026-12-17'), null);
  assert.equal(parseMaintenanceUntil('2026-12-17T17:30:00'), null);
  assert.equal(parseMaintenanceUntil('2026-02-31T10:00:00Z'), null);
  assert.equal(parseMaintenanceUntil('2026-12-17T25:00:00Z'), null);
  assert.equal(parseMaintenanceUntil('2026-12-17T10:00:00+25:00'), null);
});

test('UXP-038: formatLocalReturnTime and formatDurationVi format local time and full units clearly', () => {
  const utcMs = Date.parse('2026-12-17T10:30:00Z');
  assert.equal(
    formatLocalReturnTime(utcMs, { timeZone: 'Asia/Ho_Chi_Minh' }),
    '17:30 on 2026-12-17',
  );
  assert.equal(formatLocalReturnTime(utcMs, { timeZone: 'UTC' }), '10:30 on 2026-12-17');

  const midnightUtcMs = Date.parse('2026-12-17T17:00:00Z');
  assert.equal(
    formatLocalReturnTime(midnightUtcMs, { timeZone: 'Asia/Ho_Chi_Minh' }),
    '00:00 on 2026-12-18',
  );

  assert.equal(formatDurationVi(15), '15 minutes');
  assert.equal(formatDurationVi(60), '1 hour');
  assert.equal(formatDurationVi(95), '1 hour 35 minutes');
});

test('UXP-038: resolveMaintenanceInfo reads env settings and computes estimated return time', () => {
  const nowMs = Date.parse('2026-12-17T10:00:00Z');
  const info = resolveMaintenanceInfo({
    env: {
      NEXT_PUBLIC_MAINTENANCE_UNTIL: '2026-12-17T10:45:00Z',
      NEXT_PUBLIC_MAINTENANCE_REASON: 'Upgrading primary database cluster.',
      NEXT_PUBLIC_MAINTENANCE_CONTACT: 'instructor@try2at.edu.vn',
    },
    nowMs,
    timeZone: 'Asia/Ho_Chi_Minh',
  });

  assert.equal(info.reason, 'Upgrading primary database cluster.');
  assert.equal(info.schedule.kind, 'scheduled');
  assert.equal(info.schedule.isPast, false);
  assert.equal(info.schedule.remainingMinutes, 45);
  assert.equal(info.formattedReturnTime, '17:45 on 2026-12-17');
  assert.match(info.returnSummary, /17:45 on 2026-12-17/);
  assert.match(info.returnSummary, /45 minutes/);
  assert.equal(info.contact.href, 'mailto:instructor@try2at.edu.vn');
  assert.equal(info.contact.label, 'instructor@try2at.edu.vn');
});

test('UXP-038: safe query params take precedence over env and strip control chars', () => {
  const nowMs = Date.parse('2026-12-17T10:00:00Z');
  const info = resolveMaintenanceInfo({
    env: {
      NEXT_PUBLIC_MAINTENANCE_UNTIL: '2026-12-17T11:00:00Z',
      NEXT_PUBLIC_MAINTENANCE_REASON: 'Env reason.',
    },
    searchParams: {
      until: ['2026-12-17T12:15:00Z', '2026-12-17T13:00:00Z'],
      reason: '  Updating\n\t internal network routing.  ',
    },
    nowMs,
    timeZone: 'Asia/Ho_Chi_Minh',
  });

  assert.equal(info.reason, 'Updating internal network routing.');
  assert.equal(info.schedule.kind, 'scheduled');
  assert.equal(info.formattedReturnTime, '19:15 on 2026-12-17');
  assert.match(info.returnSummary, /2 hours 15 minutes/);

  const fallbackToEnv = resolveMaintenanceInfo({
    env: {
      NEXT_PUBLIC_MAINTENANCE_UNTIL: '2026-12-17T11:00:00Z',
    },
    searchParams: {
      until: 'invalid-date',
    },
    nowMs,
    timeZone: 'UTC',
  });
  assert.equal(fallbackToEnv.schedule.kind, 'scheduled');
  assert.equal(fallbackToEnv.formattedReturnTime, '11:00 on 2026-12-17');
});

test('UXP-038: elapsed estimate provides clear re-check guidance', () => {
  const nowMs = Date.parse('2026-12-17T11:10:00Z');
  const info = resolveMaintenanceInfo({
    env: {
      NEXT_PUBLIC_MAINTENANCE_UNTIL: '2026-12-17T11:00:00Z',
    },
    nowMs,
    timeZone: 'Asia/Ho_Chi_Minh',
  });

  assert.equal(info.schedule.kind, 'scheduled');
  assert.equal(info.schedule.isPast, true);
  assert.equal(info.schedule.remainingMinutes, 0);
  assert.match(info.returnSummary, /18:00 on 2026-12-17/);
  assert.match(info.returnSummary, /has now passed/);
  assert.match(info.returnGuidance, /Check status again/);
});

test('UXP-038: falls back cleanly when env and query params are absent', () => {
  const info = resolveMaintenanceInfo({ env: {}, searchParams: {} });

  assert.equal(info.reason, DEFAULT_MAINTENANCE_REASON);
  assert.equal(info.schedule.kind, 'estimated');
  assert.equal(info.schedule.checkAgainMinutes, DEFAULT_FALLBACK_WINDOW_MINUTES);
  assert.equal(info.formattedReturnTime, null);
  assert.match(info.returnSummary, /15 minutes/);
  assert.match(info.returnGuidance, /15 minutes/);
  assert.match(info.returnGuidance, /Check status again/);
  assert.ok(
    info.commitments.some(
      (line) => line.includes('running lab sessions') && line.includes('not interrupted'),
    ),
    'must commit to not interrupting active lab sessions',
  );
  assert.ok(
    info.commitments.some((line) => line.includes('progress') && line.includes('intact')),
    'must commit to keeping saved progress intact',
  );
  assert.equal(info.contact.label, DEFAULT_MAINTENANCE_CONTACT);
  assert.equal(info.contact.href, null);
});

test('UXP-038: resolveMaintenanceContact blocks unsafe protocols and supports email, https, and plain text', () => {
  assert.deepEqual(resolveMaintenanceContact('mailto:gv@try2at.edu.vn'), {
    label: 'gv@try2at.edu.vn',
    href: 'mailto:gv@try2at.edu.vn',
  });
  assert.deepEqual(resolveMaintenanceContact('https://chat.try2at.local/class-01'), {
    label: 'https://chat.try2at.local/class-01',
    href: 'https://chat.try2at.local/class-01',
  });
  assert.deepEqual(resolveMaintenanceContact('Discord channel #announcements'), {
    label: 'Discord channel #announcements',
    href: null,
  });

  const unsafeJs = resolveMaintenanceContact('javascript:alert(1)');
  assert.equal(unsafeJs.href, null);
  assert.equal(unsafeJs.label, DEFAULT_MAINTENANCE_CONTACT);

  const unsafeData = resolveMaintenanceContact('data:text/html,<h1>x</h1>');
  assert.equal(unsafeData.href, null);
});

test('UXP-038: adheres to calm English copy conventions (zero exclamation marks, addresses learner as you)', () => {
  const nowMs = Date.parse('2026-12-17T10:00:00Z');
  const scenarios: MaintenanceInfo[] = [
    resolveMaintenanceInfo({ env: {}, searchParams: {}, nowMs, timeZone: 'Asia/Ho_Chi_Minh' }),
    resolveMaintenanceInfo({
      env: { NEXT_PUBLIC_MAINTENANCE_UNTIL: '2026-12-17T10:30:00Z' },
      nowMs,
      timeZone: 'Asia/Ho_Chi_Minh',
    }),
    resolveMaintenanceInfo({
      env: { NEXT_PUBLIC_MAINTENANCE_UNTIL: '2026-12-17T09:30:00Z' },
      nowMs,
      timeZone: 'Asia/Ho_Chi_Minh',
    }),
  ];

  for (const scenario of scenarios) {
    const texts = collectDisplayTexts(scenario);
    const joined = texts.join(' ');

    assert.equal(joined.includes('!'), false, `must not contain exclamation mark: ${joined}`);
    assert.match(joined, /\byou\b/i, 'must address learner directly as "you"');
  }
});
