import Database from 'better-sqlite3';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { SCHEMA } from '../apps/lab-shop/tenant.ts';
import { parseHints } from '../core/hints.ts';
import { loadLab } from '../core/spec.ts';
import seed from '../labs/ch01-orders-idor/seed.ts';
import { assertHintsValid } from './lab-hints-lint.ts';

interface UserRow {
  id: number;
  username: string;
  password: string;
  role: string;
  display: string;
}

interface OrderRow {
  id: number;
  user_id: number;
  total: number;
  status: string;
  note_kind: string;
  note: string | null;
}

const FIRST_LAB_ID = 'ch01-orders-idor';
const TEST_SECRET = 'uxp-010-calibration-secret-key-01';

function runSeedInMemory(tenant: string): { users: UserRow[]; orders: OrderRow[] } {
  const db = new Database(':memory:');
  try {
    db.exec(SCHEMA);
    seed(db, { secret: TEST_SECRET, tenant });
    const users = db
      .prepare('SELECT id, username, password, role, display FROM users ORDER BY id')
      .all() as UserRow[];
    const orders = db
      .prepare('SELECT id, user_id, total, status, note_kind, note FROM orders ORDER BY id')
      .all() as OrderRow[];
    return { users, orders };
  } finally {
    db.close();
  }
}

test('UXP-010: ch01-orders-idor là lab nhập môn Chương 1, Class A, đủ hồ sơ bài học', () => {
  const labYamlPath = join(process.cwd(), 'labs', FIRST_LAB_ID, 'lab.yaml');
  assert.equal(existsSync(labYamlPath), true, 'phải có labs/ch01-orders-idor/lab.yaml');

  const spec = loadLab(FIRST_LAB_ID);
  assert.equal(spec.id, FIRST_LAB_ID);
  assert.equal(spec.chapter, 1, 'lab nhập môn phải thuộc Chương 1');
  assert.equal(spec.class, 'A', 'lab nhập môn phải là Class A để mở tức thì');
  assert.equal(spec.mode, 'guided', 'lab nhập môn phải ở chế độ guided');
  assert.equal(spec.flag, 'hmac', 'giữ nguyên cơ chế flag hmac');
  assert.deepEqual(spec.modules, [], 'lab đầu tiên không bật module phụ gây nhiễu');

  assert.ok(spec.brief, 'phải khai báo brief');
  assert.ok(spec.hints, 'phải khai báo hints');
  assert.ok(spec.verify.intended, 'phải khai báo verify.intended');
  assert.ok(spec.verify.negative, 'phải khai báo verify.negative');

  for (const relPath of [
    spec.brief,
    spec.hints,
    spec.seed,
    spec.verify.intended,
    spec.verify.negative,
  ]) {
    assert.equal(
      existsSync(join(spec.dir, relPath)),
      true,
      `file ${relPath} của ${FIRST_LAB_ID} phải tồn tại`,
    );
  }
});

test('UXP-010: brief.md dẫn rõ nhịp portal ↔ lab và đặt lại dữ liệu; L0–L2 không spoiler', () => {
  const spec = loadLab(FIRST_LAB_ID);
  assert.ok(spec.brief, 'phải có brief.md');

  const brief = readFileSync(join(spec.dir, spec.brief), 'utf8');
  assert.match(brief, /alice/i, 'brief phải nêu tài khoản mẫu alice');
  assert.match(brief, /alice123/, 'brief phải nêu mật khẩu mẫu alice123');
  assert.match(brief, /portal/i, 'brief phải hướng dẫn nhịp làm quen với portal');
  assert.match(brief, /Làm lại từ đầu/i, 'brief phải hướng dẫn cách đặt lại dữ liệu');
  assert.doesNotMatch(brief, /\/api\/orders\//, 'brief không được lộ trực tiếp endpoint khai thác');

  const hintsPath = join(spec.dir, spec.hints);
  assert.doesNotThrow(() => assertHintsValid(hintsPath, FIRST_LAB_ID));
  const levels = parseHints(hintsPath);
  assert.equal(levels.length, 5);

  for (const idx of [0, 1, 2]) {
    assert.doesNotMatch(
      levels[idx],
      /\/api\/orders|GET\s+\/api/i,
      `gợi ý L${idx} không được spoiler endpoint khai thác`,
    );
  }
});

test('UXP-010: seed.ts tạo dữ liệu gọn, có đơn mẫu cho alice và đơn flag nằm sát dải ID của alice', () => {
  const { users, orders } = runSeedInMemory('u_newbie_1');

  const alice = users.find((u) => u.username === 'alice');
  assert.ok(alice, 'phải có tài khoản mẫu alice');
  assert.equal(alice.password, 'alice123', 'mật khẩu mẫu alice phải khớp form và brief');
  assert.equal(alice.role, 'customer');

  assert.ok(orders.length >= 4 && orders.length <= 15, 'tổng số đơn nên gọn (4..15 đơn)');
  const allIds = orders.map((o) => o.id);
  const idSpan = Math.max(...allIds) - Math.min(...allIds);
  assert.ok(idSpan <= 15, `dải ID toàn bộ đơn phải hẹp để dễ quan sát, nhận ${idSpan}`);

  const aliceOrders = orders.filter((o) => o.user_id === alice.id);
  assert.ok(aliceOrders.length >= 1, 'alice phải có ít nhất 1 đơn mẫu');
  assert.equal(
    aliceOrders.some((o) => o.note_kind === 'flag'),
    false,
    'đơn của alice không được chứa flag sẵn',
  );

  const flagOrders = orders.filter((o) => o.note_kind === 'flag');
  assert.equal(flagOrders.length, 1, 'phải có đúng 1 đơn mục tiêu mang note_kind = flag');
  const target = flagOrders[0];
  assert.notEqual(target.user_id, alice.id, 'đơn chứa flag phải thuộc người dùng khác alice');
  assert.equal(target.note, null, 'không được lưu plaintext flag trong DB');
  assert.equal(
    orders.some((o) => typeof o.note === 'string' && o.note.includes('FLAG{')),
    false,
    'không có dòng nào lưu sẵn chuỗi FLAG{',
  );

  const minAliceId = Math.min(...aliceOrders.map((o) => o.id));
  const maxAliceId = Math.max(...aliceOrders.map((o) => o.id));
  const distanceToAliceRange =
    target.id < minAliceId
      ? minAliceId - target.id
      : target.id > maxAliceId
        ? target.id - maxAliceId
        : 0;
  assert.ok(
    distanceToAliceRange <= 3,
    `đơn mục tiêu (${target.id}) phải nằm sát dải đơn của alice [${minAliceId}..${maxAliceId}], khoảng cách=${distanceToAliceRange}`,
  );

  const otherTenant = runSeedInMemory('u_newbie_2');
  const firstBase = Math.min(...allIds);
  const secondBase = Math.min(...otherTenant.orders.map((o) => o.id));
  assert.notEqual(firstBase, secondBase, 'mỗi tenant phải giữ dải ID riêng');
});
