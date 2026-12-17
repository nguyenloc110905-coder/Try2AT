import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import { MemoryStore } from '../../core/store.ts';
import { Client } from '../../cli/harness.ts';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';

const env = {
  MASTER_SECRET: 'e2e-auth-master-secret-e2e-auth-0000',
  ALLOW_UNVERIFIED: '1',
  HEALTH_FILE: '/nonexistent',
  LAB_URL_TEMPLATE: 'http://lab.test',
  INVITES: 'c1:u_c1:Chi',
  FIREBASE_PROJECT_ID: 'test',
} as NodeJS.ProcessEnv;

let srv: Server;
let base: string;

before(() => {
  srv = createApp(loadConfig(env), new MemoryStore()).listen(0);
  base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
});

after(() => srv.close());

describe('AUT-059: test đầu cuối luồng đăng nhập và đăng xuất', () => {
  it('chưa đăng nhập -> login sai -> login đúng -> đọc /api/me -> logout -> /api/me bị 401', async () => {
    const c = new Client(base);

    assert.equal((await c.get('/api/me')).status, 401);
    assert.equal((await c.post('/api/login', { code: 'sai-ma' })).status, 401);

    const loginRes = await c.post('/api/login', { code: 'c1' });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.json().id, 'u_c1');

    const meRes = await c.get('/api/me');
    assert.equal(meRes.status, 200);
    assert.equal(meRes.json().id, 'u_c1');

    const logoutRes = await c.post('/api/logout', {});
    assert.equal(logoutRes.status, 200);
    assert.equal(logoutRes.json().ok, true);

    assert.equal((await c.get('/api/me')).status, 401);
  });
});
