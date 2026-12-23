import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import { MemoryStore } from '../../core/store.ts';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';

const env = {
  MASTER_SECRET: 'test-master-secret-test-master-secret-00',
  ALLOW_UNVERIFIED: '1',
  HEALTH_FILE: '/nonexistent',
  LAB_URL_TEMPLATE: 'http://lab.test',
  INVITES: 'a:u_a:An',
  FIREBASE_PROJECT_ID: 'test',
} as NodeJS.ProcessEnv;

let srv: Server;
let base: string;

before(() => {
  srv = createApp(loadConfig(env), new MemoryStore()).listen(0);
  base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
});

after(() => srv.close());

describe('API-015: X-Request-Id tracing', () => {
  it('tự sinh X-Request-Id khi client không gửi và giữ nguyên khi client gửi hợp lệ', async () => {
    const r1 = await fetch(`${base}/healthz`);
    assert.equal(r1.status, 200);
    const id1 = r1.headers.get('x-request-id');
    assert.ok(id1 && id1.length >= 16);

    const r2 = await fetch(`${base}/api/auth/config`, {
      headers: { 'x-request-id': 'trace-abc-123' },
    });
    assert.equal(r2.status, 200);
    assert.equal(r2.headers.get('x-request-id'), 'trace-abc-123');
  });
});
