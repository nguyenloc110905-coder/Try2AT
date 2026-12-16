import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_LAB_SESSION_TTL_MS,
  SESSION_WARNING_THRESHOLD_SECONDS,
  computeRemainingSeconds,
  computeSessionTimerSnapshot,
  computeTimerLevel,
  formatLocalExpiryTime,
  formatRemainingTime,
  parseExpiresAt,
  resolveSessionExpiresAt,
} from './session-timer.ts';

describe('session-timer helpers (UXP-013)', () => {
  describe('parseExpiresAt', () => {
    it('chấp nhận epoch ms hợp lệ và chuỗi số nguyên dương', () => {
      assert.equal(parseExpiresAt(1_765_920_000_000), 1_765_920_000_000);
      assert.equal(parseExpiresAt('1765920000000'), 1_765_920_000_000);
    });

    it('chấp nhận chuỗi ISO và từ chối giá trị không hợp lệ', () => {
      const iso = '2026-12-16T23:00:00.000Z';
      assert.equal(parseExpiresAt(iso), Date.parse(iso));
      assert.equal(parseExpiresAt(''), null);
      assert.equal(parseExpiresAt('   '), null);
      assert.equal(parseExpiresAt('not-a-date'), null);
      assert.equal(parseExpiresAt(0), null);
      assert.equal(parseExpiresAt(-100), null);
      assert.equal(parseExpiresAt(Number.NaN), null);
      assert.equal(parseExpiresAt(null), null);
      assert.equal(parseExpiresAt(undefined), null);
    });
  });

  describe('resolveSessionExpiresAt', () => {
    it('ưu tiên expiresAt hợp lệ từ server và dùng TTL mặc định khi thiếu', () => {
      const now = 1_700_000_000_000;
      const serverExpiry = now + 20 * 60_000;
      assert.equal(resolveSessionExpiresAt(serverExpiry, now), serverExpiry);
      assert.equal(resolveSessionExpiresAt(undefined, now), now + DEFAULT_LAB_SESSION_TTL_MS);
      assert.equal(resolveSessionExpiresAt('invalid', now), now + DEFAULT_LAB_SESSION_TTL_MS);
    });
  });

  describe('computeRemainingSeconds', () => {
    it('tính đúng số giây còn lại và không âm khi đã quá hạn', () => {
      const now = 1_700_000_000_000;
      assert.equal(computeRemainingSeconds(now + 28 * 60_000 + 14_000, now), 28 * 60 + 14);
      assert.equal(computeRemainingSeconds(now + 400, now), 1);
      assert.equal(computeRemainingSeconds(now, now), 0);
      assert.equal(computeRemainingSeconds(now - 5_000, now), 0);
      assert.equal(computeRemainingSeconds(Number.NaN, now), 0);
    });
  });

  describe('computeTimerLevel', () => {
    it('phân mức normal > 5 phút, warning <= 5 phút và expired = 0', () => {
      assert.equal(computeTimerLevel(SESSION_WARNING_THRESHOLD_SECONDS + 1), 'normal');
      assert.equal(computeTimerLevel(28 * 60 + 14), 'normal');
      assert.equal(computeTimerLevel(SESSION_WARNING_THRESHOLD_SECONDS), 'warning');
      assert.equal(computeTimerLevel(4 * 60 + 30), 'warning');
      assert.equal(computeTimerLevel(1), 'warning');
      assert.equal(computeTimerLevel(0), 'expired');
      assert.equal(computeTimerLevel(-5), 'expired');
      assert.equal(computeTimerLevel(Number.NaN), 'expired');
    });
  });

  describe('formatRemainingTime', () => {
    it('định dạng tiếng Việt đầy đủ đơn vị theo CONVENTIONS.md §7.6, không viết tắt', () => {
      assert.equal(formatRemainingTime(28 * 60 + 14), 'Còn 28 phút 14 giây');
      assert.equal(formatRemainingTime(4 * 60 + 30), 'Còn 4 phút 30 giây');
      assert.equal(formatRemainingTime(5 * 60), 'Còn 5 phút');
      assert.equal(formatRemainingTime(45), 'Còn 45 giây');
      assert.equal(formatRemainingTime(3600), 'Còn 1 giờ');
      assert.equal(formatRemainingTime(3600 + 12 * 60 + 5), 'Còn 1 giờ 12 phút 5 giây');
      assert.equal(formatRemainingTime(3600 + 10 * 60), 'Còn 1 giờ 10 phút');
      assert.equal(formatRemainingTime(0), 'Phiên đã hết hạn');
      assert.equal(formatRemainingTime(-10), 'Phiên đã hết hạn');
    });

    it('không bao giờ chứa viết tắt kiểu 28p hay 30s', () => {
      const samples = [15, 60, 270, 300, 1694, 3665];
      for (const sec of samples) {
        const out = formatRemainingTime(sec);
        assert.doesNotMatch(out, /\d+\s*[psmh]\b/i);
      }
    });
  });

  describe('computeSessionTimerSnapshot', () => {
    it('gắn aria-live="off" khi normal và "polite" khi warning hoặc expired', () => {
      const now = 1_700_000_000_000;

      const normal = computeSessionTimerSnapshot(now + (28 * 60 + 14) * 1000, now);
      assert.equal(normal.level, 'normal');
      assert.equal(normal.text, 'Còn 28 phút 14 giây');
      assert.equal(normal.ariaLive, 'off');

      const warning = computeSessionTimerSnapshot(now + (4 * 60 + 30) * 1000, now);
      assert.equal(warning.level, 'warning');
      assert.equal(warning.text, 'Còn 4 phút 30 giây');
      assert.equal(warning.ariaLive, 'polite');
      assert.equal(warning.statusLabel, 'Sắp hết hạn');

      const expired = computeSessionTimerSnapshot(now - 1000, now);
      assert.equal(expired.level, 'expired');
      assert.equal(expired.text, 'Phiên đã hết hạn');
      assert.equal(expired.ariaLive, 'polite');
      assert.equal(expired.statusLabel, 'Hết hạn');
    });
  });

  describe('formatLocalExpiryTime', () => {
    it('trả về chuỗi giờ:phút hợp lệ và null khi đầu vào không hợp lệ', () => {
      const formatted = formatLocalExpiryTime(1_765_920_000_000);
      assert.ok(formatted !== null);
      assert.match(formatted, /^\d{2}:\d{2}$/);
      assert.equal(formatLocalExpiryTime(0), null);
      assert.equal(formatLocalExpiryTime(Number.NaN), null);
    });
  });
});
