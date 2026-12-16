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

test('UXP-038: parseMaintenanceUntil nhận ISO timestamp hợp lệ và từ chối chuỗi sai', () => {
  const utc = parseMaintenanceUntil('2026-12-17T10:30:00Z');
  assert.ok(utc, 'phải parse được ISO kết thúc bằng Z');
  assert.equal(utc.iso, '2026-12-17T10:30:00.000Z');

  const vn = parseMaintenanceUntil('2026-12-17T17:30:00+07:00');
  assert.ok(vn, 'phải parse được ISO có múi giờ +07:00');
  assert.equal(vn.ms, utc.ms);

  assert.equal(parseMaintenanceUntil(''), null);
  assert.equal(parseMaintenanceUntil('đang bảo trì'), null);
  assert.equal(parseMaintenanceUntil('2026-12-17'), null);
  assert.equal(parseMaintenanceUntil('2026-12-17T17:30:00'), null);
  assert.equal(parseMaintenanceUntil('2026-02-31T10:00:00Z'), null);
  assert.equal(parseMaintenanceUntil('2026-12-17T25:00:00Z'), null);
  assert.equal(parseMaintenanceUntil('2026-12-17T10:00:00+25:00'), null);
});

test('UXP-038: formatLocalReturnTime và formatDurationVi định dạng rõ ràng theo giờ địa phương và đơn vị đầy đủ', () => {
  const utcMs = Date.parse('2026-12-17T10:30:00Z');
  assert.equal(
    formatLocalReturnTime(utcMs, { timeZone: 'Asia/Ho_Chi_Minh' }),
    '17:30 ngày 17/12/2026',
  );
  assert.equal(formatLocalReturnTime(utcMs, { timeZone: 'UTC' }), '10:30 ngày 17/12/2026');

  const midnightUtcMs = Date.parse('2026-12-17T17:00:00Z');
  assert.equal(
    formatLocalReturnTime(midnightUtcMs, { timeZone: 'Asia/Ho_Chi_Minh' }),
    '00:00 ngày 18/12/2026',
  );

  assert.equal(formatDurationVi(15), '15 phút');
  assert.equal(formatDurationVi(60), '1 giờ');
  assert.equal(formatDurationVi(95), '1 giờ 35 phút');
});

test('UXP-038: resolveMaintenanceInfo đọc biến môi trường và hiển thị mốc quay lại dự kiến', () => {
  const nowMs = Date.parse('2026-12-17T10:00:00Z');
  const info = resolveMaintenanceInfo({
    env: {
      NEXT_PUBLIC_MAINTENANCE_UNTIL: '2026-12-17T10:45:00Z',
      NEXT_PUBLIC_MAINTENANCE_REASON: 'Nâng cấp máy chủ cơ sở dữ liệu.',
      NEXT_PUBLIC_MAINTENANCE_CONTACT: 'giangvien@try2at.edu.vn',
    },
    nowMs,
    timeZone: 'Asia/Ho_Chi_Minh',
  });

  assert.equal(info.reason, 'Nâng cấp máy chủ cơ sở dữ liệu.');
  assert.equal(info.schedule.kind, 'scheduled');
  assert.equal(info.schedule.isPast, false);
  assert.equal(info.schedule.remainingMinutes, 45);
  assert.equal(info.formattedReturnTime, '17:45 ngày 17/12/2026');
  assert.match(info.returnSummary, /17:45 ngày 17\/12\/2026/);
  assert.match(info.returnSummary, /45 phút/);
  assert.equal(info.contact.href, 'mailto:giangvien@try2at.edu.vn');
  assert.equal(info.contact.label, 'giangvien@try2at.edu.vn');
});

test('UXP-038: query params an toàn ưu tiên hơn env và lọc ký tự điều khiển', () => {
  const nowMs = Date.parse('2026-12-17T10:00:00Z');
  const info = resolveMaintenanceInfo({
    env: {
      NEXT_PUBLIC_MAINTENANCE_UNTIL: '2026-12-17T11:00:00Z',
      NEXT_PUBLIC_MAINTENANCE_REASON: 'Lý do từ env.',
    },
    searchParams: {
      until: ['2026-12-17T12:15:00Z', '2026-12-17T13:00:00Z'],
      reason: '  Cập nhật\n\t hạ tầng mạng nội bộ.  ',
    },
    nowMs,
    timeZone: 'Asia/Ho_Chi_Minh',
  });

  assert.equal(info.reason, 'Cập nhật hạ tầng mạng nội bộ.');
  assert.equal(info.schedule.kind, 'scheduled');
  assert.equal(info.formattedReturnTime, '19:15 ngày 17/12/2026');
  assert.match(info.returnSummary, /2 giờ 15 phút/);

  const fallbackToEnv = resolveMaintenanceInfo({
    env: {
      NEXT_PUBLIC_MAINTENANCE_UNTIL: '2026-12-17T11:00:00Z',
    },
    searchParams: {
      until: 'khong-hop-le',
    },
    nowMs,
    timeZone: 'UTC',
  });
  assert.equal(fallbackToEnv.schedule.kind, 'scheduled');
  assert.equal(fallbackToEnv.formattedReturnTime, '11:00 ngày 17/12/2026');
});

test('UXP-038: khi mốc dự kiến đã qua vẫn đưa hướng dẫn kiểm tra lại cụ thể', () => {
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
  assert.match(info.returnSummary, /18:00 ngày 17\/12\/2026/);
  assert.match(info.returnSummary, /quá giờ dự kiến/);
  assert.match(info.returnGuidance, /Kiểm tra lại trạng thái/);
});

test('UXP-038: fallback đầy đủ thông tin khi thiếu env và query params', () => {
  const info = resolveMaintenanceInfo({ env: {}, searchParams: {} });

  assert.equal(info.reason, DEFAULT_MAINTENANCE_REASON);
  assert.equal(info.schedule.kind, 'estimated');
  assert.equal(info.schedule.checkAgainMinutes, DEFAULT_FALLBACK_WINDOW_MINUTES);
  assert.equal(info.formattedReturnTime, null);
  assert.match(info.returnSummary, /15 phút/);
  assert.match(info.returnGuidance, /15 phút/);
  assert.match(info.returnGuidance, /Kiểm tra lại trạng thái/);
  assert.ok(
    info.commitments.some(
      (line) => line.includes('phiên lab đang chạy') && line.includes('không bị cắt ngang'),
    ),
    'phải nêu cam kết không cắt ngang phiên lab đang chạy',
  );
  assert.ok(
    info.commitments.some((line) => line.includes('Tiến độ') && line.includes('giữ nguyên')),
    'phải nêu cam kết giữ nguyên tiến độ đã lưu',
  );
  assert.equal(info.contact.label, DEFAULT_MAINTENANCE_CONTACT);
  assert.equal(info.contact.href, null);
});

test('UXP-038: resolveMaintenanceContact chặn giao thức không an toàn và hỗ trợ email, https, văn bản', () => {
  assert.deepEqual(resolveMaintenanceContact('mailto:gv@try2at.edu.vn'), {
    label: 'gv@try2at.edu.vn',
    href: 'mailto:gv@try2at.edu.vn',
  });
  assert.deepEqual(resolveMaintenanceContact('https://chat.try2at.local/lop-01'), {
    label: 'https://chat.try2at.local/lop-01',
    href: 'https://chat.try2at.local/lop-01',
  });
  assert.deepEqual(resolveMaintenanceContact('Kênh Discord #thong-bao của lớp'), {
    label: 'Kênh Discord #thong-bao của lớp',
    href: null,
  });

  const unsafeJs = resolveMaintenanceContact('javascript:alert(1)');
  assert.equal(unsafeJs.href, null);
  assert.equal(unsafeJs.label, DEFAULT_MAINTENANCE_CONTACT);

  const unsafeData = resolveMaintenanceContact('data:text/html,<h1>x</h1>');
  assert.equal(unsafeData.href, null);
});

test('UXP-038: tuân thủ CONVENTIONS.md §7 (không dấu chấm than, xưng bạn, không chúng tôi, đúng thuật ngữ)', () => {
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

    assert.equal(joined.includes('!'), false, `không được chứa dấu chấm than: ${joined}`);
    assert.match(joined, /\bbạn\b/i, 'phải xưng "bạn" với người học');
    assert.equal(/\bchúng tôi\b/i.test(joined), false, 'không được xưng "chúng tôi"');
    assert.equal(/\b\d+p\b/i.test(joined), false, 'không viết tắt đơn vị thời gian dạng 15p');
    assert.equal(/\b(bài lab|phòng lab|challenge|quản trị viên|admin)\b/i.test(joined), false);
  }
});
