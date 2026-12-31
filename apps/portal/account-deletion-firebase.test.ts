import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { it } from 'node:test';
import { Client } from '../../cli/harness.ts';
import { MemoryStore } from '../../core/store.ts';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';

it('deletes the linked Firebase identity rather than the different portal ID', async () => {
  const requests: Array<{ path: string; body: Record<string, unknown> }> = [];
  const fakeAuth = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      requests.push({ path: req.url ?? '', body: JSON.parse(body || '{}') });
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ localId: 'firebase-user-123' }));
    });
  }).listen(0);
  await new Promise<void>((resolve) => fakeAuth.once('listening', resolve));
  const previousHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  const previousProject = process.env.FIREBASE_PROJECT_ID;
  process.env.FIREBASE_AUTH_EMULATOR_HOST = `127.0.0.1:${(fakeAuth.address() as { port: number }).port}`;
  process.env.FIREBASE_PROJECT_ID = 'demo-try2at';
  const store = new MemoryStore();
  const cfg = loadConfig({
    MASTER_SECRET: 'test-master-secret-test-master-secret-00',
    ALLOW_UNVERIFIED: '1',
    HEALTH_FILE: '/nonexistent',
    LAB_URL_TEMPLATE: 'http://lab.test',
    FIREBASE_PROJECT_ID: 'demo-try2at',
    OPEN_SIGNUP: '0',
    INVITES: 'admin:u_admin:Admin:staff,learner:u_learner:Learner',
  });
  const verifier = {
    verify: async () => ({
      key: 'google.com_firebase-user-123',
      provider: 'google.com' as const,
      firebaseUid: 'firebase-user-123',
      name: 'Learner',
    }),
  };
  const portal = createApp(cfg, store, verifier).listen(0);
  await new Promise<void>((resolve) => portal.once('listening', resolve));
  try {
    await store.putUser({ id: 'portal-user-456', name: 'Learner', role: 'student' });
    await store.linkIdentity('google.com_firebase-user-123', 'portal-user-456');
    const client = new Client(`http://127.0.0.1:${(portal.address() as { port: number }).port}`);
    assert.equal((await client.post('/api/auth/social', { idToken: 'x'.repeat(40) })).status, 200);
    const deleted = await client.delete('/api/me');
    assert.equal(deleted.status, 200);
    assert.equal(deleted.json().firebaseAuthDeleted, true);
    const deletion = requests.find((request) => request.path.includes('accounts:delete'));
    assert.equal(deletion?.body.localId, 'firebase-user-123');
    assert.equal(await store.getIdentity('google.com_firebase-user-123'), null);

    await store.putUser({ id: 'portal-user-retry', name: 'Learner', role: 'student' });
    await store.linkIdentity('google.com_firebase-user-123', 'portal-user-retry');
    const retryClient = new Client(
      `http://127.0.0.1:${(portal.address() as { port: number }).port}`,
    );
    assert.equal(
      (await retryClient.post('/api/auth/social', { idToken: 'x'.repeat(40) })).status,
      200,
    );
    const cleanup = store.deleteUserIdentities;
    store.deleteUserIdentities = async () => {
      throw new Error('injected identity cleanup failure');
    };
    try {
      const interrupted = await retryClient.delete('/api/me');
      assert.equal(interrupted.status, 503);
      assert.equal(interrupted.json().code, 'account_deletion_profile_deleted');
      assert.equal(await store.canResumeAccountDeletion('portal-user-retry'), true);
    } finally {
      store.deleteUserIdentities = cleanup;
    }
    const learner = new Client(`http://127.0.0.1:${(portal.address() as { port: number }).port}`);
    assert.equal((await learner.post('/api/login', { code: 'learner' })).status, 200);
    assert.equal(
      (await learner.post('/api/admin/users/portal-user-retry/complete-deletion', {})).status,
      403,
    );
    const admin = new Client(`http://127.0.0.1:${(portal.address() as { port: number }).port}`);
    assert.equal((await admin.post('/api/login', { code: 'admin' })).status, 200);
    assert.equal(
      (await admin.post('/api/admin/users/u_learner/complete-deletion', {})).status,
      409,
    );
    assert.notEqual(await store.getUser('u_learner'), null);
    assert.equal(
      (await admin.post('/api/admin/users/portal-user-retry/complete-deletion', {})).status,
      200,
    );
    assert.equal(await store.getIdentity('google.com_firebase-user-123'), null);
    assert.equal(await store.canResumeAccountDeletion('portal-user-retry'), false);

    await store.putUser({ id: 'portal-user-admin', name: 'Learner', role: 'student' });
    await store.linkIdentity('google.com_firebase-user-123', 'portal-user-admin');
    const beforeAdminDelete = requests.filter((request) =>
      request.path.includes('accounts:delete'),
    ).length;
    assert.equal((await admin.delete('/api/admin/users/portal-user-admin')).status, 200);
    const adminDeletes = requests.filter((request) => request.path.includes('accounts:delete'));
    assert.equal(adminDeletes.length, beforeAdminDelete + 1);
    assert.equal(adminDeletes.at(-1)?.body.localId, 'firebase-user-123');
    assert.equal(await store.getIdentity('google.com_firebase-user-123'), null);

    await store.putUser({ id: 'portal-user-crashed', name: 'Learner', role: 'student' });
    await store.linkIdentity('google.com_firebase-user-123', 'portal-user-crashed');
    assert.equal((await store.beginAccountDeletion('portal-user-crashed')).status, 'started');
    assert.equal(
      (await admin.post('/api/admin/users/portal-user-crashed/complete-deletion', {})).status,
      200,
    );
    await store.finishAccountDeletion('portal-user-crashed', false);
    assert.equal(await store.getIdentity('google.com_firebase-user-123'), null);
    await assert.rejects(
      store.putUser({ id: 'portal-user-crashed', name: 'Stale', role: 'student' }),
      /already been deleted/,
    );

    await store.putUser({
      id: 'portal-user-crashed-after-profile',
      name: 'Learner',
      role: 'student',
    });
    await store.linkIdentity('google.com_firebase-user-123', 'portal-user-crashed-after-profile');
    assert.equal(
      (await store.beginAccountDeletion('portal-user-crashed-after-profile')).status,
      'started',
    );
    await store.deleteUserData('portal-user-crashed-after-profile', { preserveIdentities: true });
    assert.equal(await store.getUser('portal-user-crashed-after-profile'), null);
    assert.equal(
      (await admin.post('/api/admin/users/portal-user-crashed-after-profile/complete-deletion', {}))
        .status,
      200,
    );
    assert.equal(await store.getIdentity('google.com_firebase-user-123'), null);
    assert.equal(
      requests.filter((request) => request.path.includes('accounts:delete')).at(-1)?.body.localId,
      'firebase-user-123',
    );
  } finally {
    await new Promise<void>((resolve) => portal.close(() => resolve()));
    await new Promise<void>((resolve) => fakeAuth.close(() => resolve()));
    if (previousHost === undefined) delete process.env.FIREBASE_AUTH_EMULATOR_HOST;
    else process.env.FIREBASE_AUTH_EMULATOR_HOST = previousHost;
    if (previousProject === undefined) delete process.env.FIREBASE_PROJECT_ID;
    else process.env.FIREBASE_PROJECT_ID = previousProject;
  }
});
