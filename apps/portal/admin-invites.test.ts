import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import { MemoryStore } from '../../core/store.ts';
import { Client } from '../../cli/harness.ts';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';

const env = {
  MASTER_SECRET: 'test-master-secret-test-master-secret-00',
  ALLOW_UNVERIFIED: '1',
  HEALTH_FILE: '/nonexistent',
  LAB_URL_TEMPLATE: 'http://lab.test',
  INVITES: 'staff1:u_staff:Giảng Viên:staff,stu1:u_stu:Học Viên',
  FIREBASE_PROJECT_ID: 'test',
} as NodeJS.ProcessEnv;

let srv: Server;
let base: string;
let store: MemoryStore;

before(async () => {
  store = new MemoryStore();
  srv = createApp(loadConfig(env), store).listen(0);
  base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
});

after(() => srv.close());

describe('AUT-041/046/048/049 & ADM-019/021/022/023: quản lý lời mời & vô hiệu hoá tài khoản', () => {
  it('staff tạo lời mời có thời hạn, đăng nhập được, thu hồi/gia hạn được, bulk invite hoạt động', async () => {
    const staff = new Client(base);
    assert.equal((await staff.post('/api/login', { code: 'staff1' })).status, 200);

    const created = await staff.post('/api/admin/invites', {
      uid: 'u_new1',
      name: 'Tân Binh',
      ttlHours: 24,
    });
    assert.equal(created.status, 201);
    const code1 = created.json().code as string;

    const studentNew = new Client(base);
    assert.equal((await studentNew.post('/api/login', { code: code1 })).status, 200);

    const bulk = await staff.post('/api/admin/invites/bulk', {
      items: [
        { uid: 'u_b1', name: 'B1' },
        { uid: 'u_b2', name: 'B2' },
      ],
    });
    assert.equal(bulk.status, 201);
    assert.equal(bulk.json().invites.length, 2);

    const sameLocalPart = await staff.post('/api/admin/invites/bulk', {
      items: [
        { email: 'same@class-one.example', name: 'Học viên một', line: 1 },
        { email: 'same@class-two.example', name: 'Học viên hai', line: 2 },
      ],
    });
    assert.equal(sameLocalPart.status, 201);
    assert.deepEqual(
      sameLocalPart.json().invites.map((invite: { uid: string }) => invite.uid),
      ['same@class-one.example', 'same@class-two.example'],
    );
    const duplicate = await staff.post('/api/admin/invites/bulk', {
      items: [
        { email: 'dup@class-one.example', name: 'Học viên ba', line: 1 },
        { email: 'DUP@class-one.example', name: 'Học viên bốn', line: 3 },
      ],
    });
    assert.equal(duplicate.status, 400);
    assert.equal(duplicate.json().code, 'duplicate_invitee');
    assert.match(duplicate.json().error, /Dòng 3.*dòng 1/);

    const list = await staff.get('/api/admin/invites');
    assert.equal(list.status, 200);
    assert.ok(list.json().invites.length >= 3);
    assert.ok(
      !list
        .json()
        .invites.some((invite: { uid: string }) => invite.uid === 'dup@class-one.example'),
    );

    const resent = await staff.post(`/api/admin/invites/${code1}/resend`, {});
    assert.equal(resent.status, 200);
    assert.ok(resent.json().expiresAt > Date.now());

    const rev = await staff.delete(`/api/admin/invites/${code1}`);
    assert.equal(rev.status, 200);
    assert.equal((await new Client(base).post('/api/login', { code: code1 })).status, 401);
  });

  it('AUT-049: staff vô hiệu hoá tài khoản chặn ngay truy cập và đăng nhập lại', async () => {
    const stu = new Client(base);
    assert.equal((await stu.post('/api/login', { code: 'stu1' })).status, 200);
    assert.equal((await stu.get('/api/me')).status, 200);

    const staff = new Client(base);
    assert.equal((await staff.post('/api/login', { code: 'staff1' })).status, 200);

    const dis = await staff.post('/api/admin/users/u_stu/disable', { disabled: true });
    assert.equal(dis.status, 200);
    assert.equal(dis.json().disabled, true);

    assert.equal((await stu.get('/api/me')).status, 403);
    assert.equal((await new Client(base).post('/api/login', { code: 'stu1' })).status, 403);

    const en = await staff.post('/api/admin/users/u_stu/disable', { disabled: false });
    assert.equal(en.status, 200);
    // Old session was revoked upon disable (AUT-049); fresh login succeeds after re-enable (AUT-050).
    assert.equal((await stu.get('/api/me')).status, 401);
    const stuRelogin = new Client(base);
    assert.equal((await stuRelogin.post('/api/login', { code: 'stu1' })).status, 200);
    assert.equal((await stuRelogin.get('/api/me')).status, 200);
  });

  it('counts only active invites toward both creation limits', async () => {
    const staff = new Client(base);
    assert.equal((await staff.post('/api/login', { code: 'staff1' })).status, 200);
    for (const invite of await store.listInvites()) await store.revokeInvite(invite.code);
    const now = Date.now();
    for (let i = 0; i < 50; i++) {
      await store.createInvite({
        code: `expired-${i}`,
        uid: `u_expired_${i}`,
        name: 'Expired learner',
        role: 'student',
        createdBy: 'u_staff',
        createdAt: now - 20_000,
        expiresAt: now - 10_000,
      });
    }
    await store.createInvite({
      code: 'used-once',
      uid: 'u_used_once',
      name: 'Used learner',
      role: 'student',
      singleUse: true,
      createdBy: 'u_staff',
      createdAt: now - 2_000,
      usedAt: now - 1_000,
    });
    const items = Array.from({ length: 49 }, (_, i) => ({ uid: `u_active_${i}`, name: 'Learner' }));
    assert.equal((await staff.post('/api/admin/invites/bulk', { items })).status, 201);
    assert.equal(
      (await staff.post('/api/admin/invites', { uid: 'u_last', name: 'Last learner' })).status,
      201,
    );
    const extra = { uid: 'u_extra', name: 'Extra learner' };
    assert.equal((await staff.post('/api/admin/invites', extra)).status, 429);
    assert.equal((await staff.post('/api/admin/invites/bulk', { items: [extra] })).status, 429);
  });
});
