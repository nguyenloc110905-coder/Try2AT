import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import { flagFor, labSecret } from '../../core/crypto.ts';
import { MemoryStore } from '../../core/store.ts';
import { Client } from '../../cli/harness.ts';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';

const MASTER = 'test-master-secret-test-master-secret-00';
const env = {
  MASTER_SECRET: MASTER,
  ALLOW_UNVERIFIED: '1',
  HEALTH_FILE: '/nonexistent',
  LAB_URL_TEMPLATE: 'http://lab.test',
  INVITES: 'staff1:u_staff:GV:staff,stu1:u_stu:HV,stu2:u_stu2:HV2',
  FIREBASE_PROJECT_ID: 'test',
} as NodeJS.ProcessEnv;

let srv: Server;
let base: string;

before(async () => {
  srv = createApp(loadConfig(env), new MemoryStore()).listen(0);
  base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
});

after(() => srv.close());

describe('Mega-Batch 1: capstone steps, writeups, feedback, auth lifecycle & admin moderation', () => {
  it('API-054/055: POST & GET /api/labs/:id/steps trả đúng 1 con số và chống đếm trùng', async () => {
    const stu = new Client(base);
    await stu.post('/api/login', { code: 'stu1' });
    assert.equal((await stu.post('/api/labs/ch01-shop-capstone/open', {})).status, 200);
    assert.equal(
      (await stu.post('/api/labs/ch01-shop-capstone/steps', { step: 's1' })).json().count,
      1,
    );
    assert.equal(
      (await stu.post('/api/labs/ch01-shop-capstone/steps', { step: 's1' })).json().count,
      1,
    );
    assert.equal(
      (await stu.post('/api/labs/ch01-shop-capstone/steps', { step: 's2' })).json().count,
      2,
    );
    assert.equal((await stu.get('/api/labs/ch01-shop-capstone/steps')).json().count, 2);
  });

  it('HNT-042, PAG-074, ADM-043..046, ADM-025/026: writeup, feedback & xử lý mục đáng ngờ', async () => {
    const stu = new Client(base);
    await stu.post('/api/login', { code: 'stu1' });
    const staff = new Client(base);
    await staff.post('/api/login', { code: 'staff1' });

    // Chưa giải thì không được gửi writeup
    assert.equal(
      (
        await stu.post('/api/labs/ch01-orders-idor/writeup', {
          content: 'Bài giải chi tiết hơn 20 ký tự của tôi',
        })
      ).status,
      403,
    );

    // Nộp flag người khác -> vào review queue -> staff resolve
    await new Client(base).post('/api/login', { code: 'stu2' });
    const flagOther = flagFor(labSecret(MASTER, 'ch01-orders-idor'), 'u_stu2');
    await stu.post('/api/labs/ch01-orders-idor/submit', { flag: flagOther });
    assert.equal((await staff.get('/api/admin/reviews/0')).status, 200);
    assert.equal(
      (await staff.post('/api/admin/reviews/0/resolve', { note: 'Đã nhắc nhở' })).status,
      200,
    );

    // Giải đúng -> gửi writeup -> staff duyệt
    const myFlag = flagFor(labSecret(MASTER, 'ch01-orders-idor'), 'u_stu');
    await stu.post('/api/labs/ch01-orders-idor/submit', { flag: myFlag });
    const wu = await stu.post('/api/labs/ch01-orders-idor/writeup', {
      content: 'Writeup chi tiết cách tìm IDOR qua dải ID đơn hàng.',
    });
    assert.equal(wu.status, 201);
    assert.equal((await staff.get('/api/admin/writeups?status=pending')).json().writeups.length, 1);
    assert.equal(
      (
        await staff.post(`/api/admin/writeups/${wu.json().id}/review`, {
          status: 'approved',
          note: 'Tốt',
        })
      ).status,
      200,
    );

    // Gửi feedback / báo hỏng -> staff resolve
    const fb = await stu.post('/api/labs/ch01-orders-idor/feedback', {
      kind: 'broken',
      message: 'Lab chậm',
    });
    assert.equal(fb.status, 201);
    assert.equal((await staff.get('/api/admin/feedback')).json().feedback.length, 1);
    assert.equal(
      (await staff.post(`/api/admin/feedback/${fb.json().id}/resolve`, { note: 'Đã kiểm tra' }))
        .status,
      200,
    );
  });

  it('PAG-056/057/064, AUT-052..055 & ADM-015/030/031/041/042: vòng đời phiên, mật khẩu & điều khiển hệ thống', async () => {
    const dev1 = new Client(base);
    const dev2 = new Client(base);
    await dev1.post('/api/login', { code: 'stu2' });
    await dev2.post('/api/login', { code: 'stu2' });

    assert.ok((await dev1.get('/api/me/logins')).json().logins.length >= 2);
    assert.equal((await dev1.post('/api/me/consent', {})).status, 200);
    assert.equal((await dev1.post('/api/me/password', { newPassword: 'short' })).status, 400);
    assert.equal(
      (await dev1.post('/api/me/password', { newPassword: 'SafePassword123!' })).status,
      200,
    );

    // Đăng xuất mọi thiết bị: cả dev1 lẫn dev2 đều mất phiên
    assert.equal((await dev1.post('/api/me/logout-all', {})).status, 200);
    assert.equal((await dev2.get('/api/me')).status, 401);

    // Quên mật khẩu không lộ email + rate limit 3 lần
    for (let i = 0; i < 3; i++) {
      const f = await new Client(base).post('/api/password/forgot', { email: 'nobody@test.local' });
      assert.equal(f.status, 200);
    }
    assert.equal(
      (await new Client(base).post('/api/password/forgot', { email: 'nobody@test.local' })).status,
      429,
    );

    // Admin controls
    const staff = new Client(base);
    await staff.post('/api/login', { code: 'staff1' });
    assert.equal(
      (await staff.post('/api/admin/labs/ch01-orders-idor/publish', { published: false })).status,
      200,
    );
    assert.equal(
      (
        await staff.post('/api/admin/labs/ch01-orders-idor/verify-status', {
          ok: false,
          report: 'timeout',
        })
      ).status,
      200,
    );
    assert.equal((await staff.get('/api/admin/labs')).status, 200);
    assert.equal(
      (await staff.post('/api/admin/users/u_stu2/role', { role: 'staff' })).json().role,
      'staff',
    );
    assert.equal(
      (await staff.post('/api/admin/system/maintenance', { enabled: true })).json().maintenanceMode,
      true,
    );
    assert.equal(
      (await staff.post('/api/admin/system/stop-all', {})).json().labsEmergencyStopped,
      true,
    );
  });
});
