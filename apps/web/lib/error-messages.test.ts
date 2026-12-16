import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  ERROR_CATALOG,
  composeThreePartError,
  errorCodeFromStatus,
  formatUserError,
  isGenericErrorText,
  isRawErrorCode,
  normalizeErrorCode,
  type ErrorCode,
} from './error-messages';

const VIETNAMESE_CHAR_RE = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;
const SCREAMING_SNAKE_ONLY_RE = /^[A-Z][A-Z0-9_]{2,}$/;

test('UXP-034: mọi mã lỗi trong ERROR_CATALOG đều đủ 3 phần tiếng Việt, không dấu chấm than, không chỉ là mã lỗi', () => {
  const codes = Object.keys(ERROR_CATALOG) as ErrorCode[];
  assert.ok(codes.length >= 20, 'danh mục mã lỗi phải bao phủ đầy đủ mã API và mạng');

  for (const code of codes) {
    const entry = ERROR_CATALOG[code];
    assert.ok(entry.what.trim().length > 10, `${code}: thiếu phần "Chuyện gì xảy ra"`);
    assert.ok(entry.why && entry.why.trim().length > 10, `${code}: thiếu phần "Vì sao"`);
    assert.ok(entry.next.trim().length > 10, `${code}: thiếu phần "Làm gì tiếp"`);

    const formatted = composeThreePartError(entry);
    assert.ok(VIETNAMESE_CHAR_RE.test(formatted), `${code}: thông báo phải bằng tiếng Việt`);
    assert.ok(!formatted.includes('!'), `${code}: không được dùng dấu chấm than`);
    assert.ok(!SCREAMING_SNAKE_ONLY_RE.test(formatted), `${code}: không được chỉ trả về mã lỗi`);
    assert.ok(!isRawErrorCode(formatted), `${code}: bị nhận diện là mã lỗi thô`);
    assert.ok(!isGenericErrorText(formatted), `${code}: không được là câu chung chung`);
    assert.ok(!/chúng\s+tôi/i.test(formatted), `${code}: không được xưng "chúng tôi"`);
    assert.ok(
      !/quản\s+trị\s+viên/i.test(formatted),
      `${code}: dùng "giảng viên" theo CONVENTIONS §7.7`,
    );

    // formatUserError theo đúng mã phải trả về đúng thông điệp chuẩn hoá.
    assert.equal(formatUserError(code), formatted);
    assert.equal(formatUserError({ code }), formatted);
    assert.equal(formatUserError({ code: code.toLowerCase() }), formatted);
  }
});

test('UXP-034: chuẩn hoá mã lỗi API dạng chữ thường, SCREAMING_SNAKE, gạch nối và Firebase auth/*', () => {
  assert.equal(normalizeErrorCode('unauthenticated'), 'UNAUTHORIZED');
  assert.equal(normalizeErrorCode('UNAUTHORIZED'), 'UNAUTHORIZED');
  assert.equal(normalizeErrorCode('forbidden'), 'FORBIDDEN');
  assert.equal(normalizeErrorCode('not_found'), 'NOT_FOUND');
  assert.equal(normalizeErrorCode('rate_limited'), 'RATE_LIMITED');
  assert.equal(normalizeErrorCode('rate-limited'), 'RATE_LIMITED');
  assert.equal(normalizeErrorCode('HINT_LOCKED'), 'HINT_LOCKED');
  assert.equal(normalizeErrorCode('LAB_LOCKED'), 'LAB_LOCKED');
  assert.equal(normalizeErrorCode('bad_request'), 'INVALID_INPUT');
  assert.equal(normalizeErrorCode('INVALID_INPUT'), 'INVALID_INPUT');
  assert.equal(normalizeErrorCode('invite_required'), 'INVITE_REQUIRED');
  assert.equal(normalizeErrorCode('internal'), 'HTTP_5XX');
  assert.equal(normalizeErrorCode('auth/popup-blocked'), 'AUTH_POPUP_BLOCKED');
  assert.equal(normalizeErrorCode('error'), null);
});

test('UXP-034: ánh xạ mã trạng thái HTTP sang mã lỗi chuẩn', () => {
  assert.equal(errorCodeFromStatus(0), 'NETWORK_ERROR');
  assert.equal(errorCodeFromStatus(400), 'INVALID_INPUT');
  assert.equal(errorCodeFromStatus(401), 'UNAUTHORIZED');
  assert.equal(errorCodeFromStatus(403), 'FORBIDDEN');
  assert.equal(errorCodeFromStatus(404), 'NOT_FOUND');
  assert.equal(errorCodeFromStatus(408), 'TIMEOUT');
  assert.equal(errorCodeFromStatus(409), 'CONFLICT');
  assert.equal(errorCodeFromStatus(429), 'RATE_LIMITED');
  assert.equal(errorCodeFromStatus(500), 'HTTP_5XX');
  assert.equal(errorCodeFromStatus(501), 'NOT_IMPLEMENTED');
  assert.equal(errorCodeFromStatus(503), 'HTTP_5XX');
});

test('UXP-034: không bao giờ trả về mã lỗi thô, HTTP 500, câu chung chung hoặc lỗi runtime tiếng Anh', () => {
  const badInputs: readonly unknown[] = [
    'RATE_LIMITED',
    'Lỗi: RATE_LIMITED',
    'Error: NOT_FOUND',
    'HTTP 500',
    'HTTP 502 Bad Gateway',
    'UNKNOWN_BACKEND_CODE',
    'Đã có lỗi xảy ra.',
    'Có lỗi xảy ra.',
    'Something went wrong',
    'lỗi máy chủ',
    'dữ liệu không hợp lệ',
    'chưa đăng nhập',
    'không tìm thấy',
    new TypeError('Failed to fetch'),
    new Error('Cannot read properties of undefined (reading "id")'),
    { status: 500, code: 'internal', error: 'lỗi máy chủ' },
    { status: 429, code: 'rate_limited', error: 'RATE_LIMITED' },
    '',
    null,
    undefined,
  ];

  for (const input of badInputs) {
    const out = formatUserError(input);
    assert.ok(VIETNAMESE_CHAR_RE.test(out), `đầu ra phải là tiếng Việt cho ${String(input)}`);
    assert.ok(!out.includes('!'), `không có dấu chấm than cho ${String(input)}`);
    assert.ok(!isRawErrorCode(out), `không được trả mã lỗi thô cho ${String(input)}: ${out}`);
    assert.ok(
      !isGenericErrorText(out),
      `không được trả câu chung chung cho ${String(input)}: ${out}`,
    );
    assert.ok(
      out.split(/[.…?]+/).filter((part) => part.trim().length > 0).length >= 2,
      `phải có ít nhất 2 câu (chuyện gì xảy ra + làm gì tiếp) cho ${String(input)}: ${out}`,
    );
  }

  assert.equal(
    formatUserError('Lỗi: RATE_LIMITED'),
    composeThreePartError(ERROR_CATALOG.RATE_LIMITED),
  );
  assert.equal(formatUserError('HTTP 500'), composeThreePartError(ERROR_CATALOG.HTTP_5XX));
  assert.equal(
    formatUserError(new TypeError('Failed to fetch')),
    composeThreePartError(ERROR_CATALOG.NETWORK_ERROR),
  );
});

test('UXP-034: giữ nguyên câu tiếng Việt đã đủ cấu trúc và bổ sung hướng dẫn cho câu một vế', () => {
  const full =
    'Chưa mở được lời giải (L4) vì chưa đủ điều kiện. Quay lại trang lab để hoàn thành điều kiện này.';
  assert.equal(formatUserError(full), full);

  const withBang = 'Không lưu được ghi chú! Kiểm tra lại kết nối rồi thử lại!';
  assert.equal(
    formatUserError(withBang),
    'Không lưu được ghi chú. Kiểm tra lại kết nối rồi thử lại.',
  );

  const singleSentence = 'Không tải được cấu hình giao diện.';
  const expanded = formatUserError(singleSentence);
  assert.ok(expanded.startsWith('Không tải được cấu hình giao diện.'));
  assert.ok(expanded.split('.').filter((s) => s.trim().length > 0).length >= 2);
});

async function collectWebSourceFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === '.next') continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectWebSourceFiles(full)));
    } else if (/\.(?:ts|tsx)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

test('UXP-034: quét toàn bộ apps/web/ không còn chuỗi lỗi chung chung hoặc tiền tố "Lỗi: ..." thô', async () => {
  const webRoot = fileURLToPath(new URL('..', import.meta.url));
  const files = await collectWebSourceFiles(webRoot);
  assert.ok(files.length > 10, 'phải quét được toàn bộ mã nguồn apps/web');

  const excluded = new Set([
    join('lib', 'error-messages.ts'),
    join('lib', 'error-messages.test.ts'),
  ]);

  const forbiddenPatterns: readonly { label: string; regex: RegExp }[] = [
    { label: 'chuỗi chung chung "Đã có lỗi xảy ra."', regex: /['"`]Đã có lỗi xảy ra\.?['"`]/i },
    { label: 'chuỗi chung chung "Có lỗi xảy ra."', regex: /['"`]Có lỗi xảy ra\.?['"`]/i },
    { label: 'tiền tố thô "Lỗi: ..."', regex: /['"`]Lỗi\s*:/i },
    { label: 'chuỗi mã lỗi trần "HTTP 500"', regex: /['"`]HTTP\s+500['"`]/i },
  ];

  const violations: string[] = [];

  for (const filePath of files) {
    const rel = relative(webRoot, filePath);
    if (excluded.has(rel)) continue;
    const content = await readFile(filePath, 'utf8');
    for (const { label, regex } of forbiddenPatterns) {
      if (regex.test(content)) {
        violations.push(`${rel}: phát hiện ${label}`);
      }
    }
  }

  assert.deepEqual(
    violations,
    [],
    `Còn thông báo lỗi thô trong apps/web:\n${violations.join('\n')}`,
  );
});
