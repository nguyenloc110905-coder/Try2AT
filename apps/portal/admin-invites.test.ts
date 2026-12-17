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

    const list = await staff.get('/api/admin/invites');
    assert.equal(list.status, 200);
    assert.ok(list.json().invites.length >= 3);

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
});
