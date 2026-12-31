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
  INVITES: 'a:u_a:An,b:u_b:Bình,c:u_c:Chi,d:u_d:Dung',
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

describe('PAG-054 / LEG-008 / LEG-007: /api/me account lifecycle', () => {
  it('PATCH /api/me từ chối chưa đăng nhập và tên rỗng, cập nhật tên hợp lệ', async () => {
    const anon = await new Client(base).patch('/api/me', { name: 'X' });
    assert.equal(anon.status, 401);

    const a = new Client(base);
    assert.equal((await a.post('/api/login', { code: 'a' })).status, 200);

    const blank = await a.patch('/api/me', { name: '   ' });
    assert.equal(blank.status, 400);

    const ok = await a.patch('/api/me', { name: '  An Nguyễn  ' });
    assert.equal(ok.status, 200);
    assert.equal(ok.json().name, 'An Nguyễn');

    const me = await a.get('/api/me');
    assert.equal(me.status, 200);
    assert.equal(me.json().name, 'An Nguyễn');
  });

  it('GET /api/me/export xuất đủ collection của người gọi và không lộ người khác', async () => {
    const anon = await new Client(base).get('/api/me/export');
    assert.equal(anon.status, 401);

    const a = new Client(base);
    assert.equal((await a.post('/api/login', { code: 'a' })).status, 200);
    await a.post('/api/labs/ch01-orders-idor/submit', { flag: 'FLAG{sai}' });
    const profile = (await store.getUser('u_a'))!;
    await store.putUser({
      ...profile,
      mfaSecret: 'export-secret',
      mfaPendingSecret: 'pending-secret',
      mfaBackupCodeHashes: ['backup-hash'],
    });
    const note = await store.addNoteEntry('u_a', 'ch01-orders-idor', 'ghi chú riêng của An');
    await store.updateNoteEntry('u_a', 'ch01-orders-idor', note.id, 'ghi chú đã sửa của An');
    await store.linkIdentity('google:a-sub', 'u_a');

    const b = new Client(base);
    assert.equal((await b.post('/api/login', { code: 'b' })).status, 200);
    await b.post('/api/labs/ch01-orders-idor/submit', { flag: 'FLAG{sai_b}' });

    const exp = await a.get('/api/me/export');
    assert.equal(exp.status, 200);
    assert.match(
      exp.headers.get('content-disposition') ?? '',
      /attachment; filename="try2at-export-u_a\.json"/,
    );

    const body = exp.json();
    assert.equal(body.user.id, 'u_a');
    assert.equal(Object.hasOwn(body.user, 'mfaSecret'), false);
    assert.equal(Object.hasOwn(body.user, 'mfaPendingSecret'), false);
    assert.equal(Object.hasOwn(body.user, 'mfaBackupCodeHashes'), false);
    assert.equal((await store.getUser('u_a'))?.mfaSecret, 'export-secret');
    assert.ok(body.progress['ch01-orders-idor']);
    assert.equal(body.notes['ch01-orders-idor'][0], 'ghi chú đã sửa của An');
    assert.deepEqual(
      body.noteEntries['ch01-orders-idor'][0].revisions.map(
        (entry: { text: string }) => entry.text,
      ),
      ['ghi chú riêng của An', 'ghi chú đã sửa của An'],
    );
    assert.ok(body.submissions.every((s: { uid: string }) => s.uid === 'u_a'));
    assert.ok(body.events.every((e: { uid: string }) => e.uid === 'u_a'));
    assert.deepEqual(body.identities, ['google:a-sub']);
  });

  it('requires an owner to transfer the organization before account deletion', async () => {
    const a = new Client(base);
    const b = new Client(base);
    assert.equal((await a.post('/api/login', { code: 'a' })).status, 200);
    assert.equal((await b.post('/api/login', { code: 'b' })).status, 200);
    const now = Date.now();
    await store.saveOrganization({
      id: 'org-deletion-test',
      name: 'Test organization',
      slug: 'test-organization',
      ownerUid: 'u_a',
      seatLimit: 5,
      members: [
        { uid: 'u_a', role: 'owner', joinedAt: now },
        { uid: 'u_b', role: 'member', joinedAt: now },
      ],
      cohorts: [],
      assignments: [],
      createdAt: now,
      updatedAt: now,
    });
    await store.createOrgInvite({
      id: 'invite-deletion-test',
      orgId: 'org-deletion-test',
      orgName: 'Test organization',
      email: 'pending@example.test',
      role: 'member',
      invitedBy: 'u_a',
      status: 'pending',
      createdAt: now,
      expiresAt: now + 86_400_000,
    });
    const blocked = await a.delete('/api/me');
    assert.equal(blocked.status, 409);
    assert.equal(blocked.json().code, 'organization_ownership_transfer_required');
    assert.equal((await a.get('/api/me')).status, 200);
    assert.equal(
      (await b.post('/api/orgs/org-deletion-test/transfer-ownership', { memberUid: 'u_b' })).status,
      403,
    );
    assert.equal((await store.beginAccountDeletion('u_b')).status, 'started');
    const unavailable = await a.post('/api/orgs/org-deletion-test/transfer-ownership', {
      memberUid: 'u_b',
    });
    assert.equal(unavailable.status, 409);
    assert.equal(unavailable.json().code, 'organization_owner_unavailable');
    await store.finishAccountDeletion('u_b', false);
    assert.equal(
      (await a.post('/api/orgs/org-deletion-test/transfer-ownership', { memberUid: 'u_b' })).status,
      200,
    );
    const org = await store.getOrganization('org-deletion-test');
    assert.equal(org?.ownerUid, 'u_b');
    assert.equal(org?.members.find((member) => member.uid === 'u_b')?.role, 'owner');
    assert.equal((await store.getOrgInvite('invite-deletion-test'))?.status, 'pending');
  });

  it('temporarily blocks existing sessions while deletion is in progress', async () => {
    const a = new Client(base);
    assert.equal((await a.post('/api/login', { code: 'a' })).status, 200);
    assert.equal((await store.beginAccountDeletion('u_a')).status, 'started');
    const during = await a.get('/api/me');
    assert.equal(during.status, 409);
    assert.equal(during.json().code, 'account_deletion_in_progress');
    await store.finishAccountDeletion('u_a', false);
    assert.equal((await a.get('/api/me')).status, 200);
  });

  it('reports an interrupted deletion without revoking sessions before the store runs', async () => {
    const a = new Client(base);
    const other = new Client(base);
    assert.equal((await a.post('/api/login', { code: 'a' })).status, 200);
    assert.equal((await other.post('/api/login', { code: 'a' })).status, 200);
    const original = store.deleteUserData;
    store.deleteUserData = async () => {
      throw new Error('injected store failure');
    };
    try {
      const result = await a.delete('/api/me');
      assert.equal(result.status, 503);
      assert.equal(result.json().code, 'account_deletion_incomplete');
      assert.equal(result.json().profileStatus, 'exists');
      assert.match(result.json().error, /some data may already have been removed/);
      assert.equal((await a.get('/api/me')).status, 200);
      assert.equal((await other.get('/api/me')).status, 200);
    } finally {
      store.deleteUserData = original;
    }
  });

  it('allows sign-in and retry if deletion fails after sessions were removed', async () => {
    const a = new Client(base);
    assert.equal((await a.post('/api/login', { code: 'a' })).status, 200);
    const original = store.deleteUserData;
    store.deleteUserData = async (uid) => {
      await store.revokeAllSessions(uid);
      throw new Error('injected partial deletion');
    };
    try {
      const result = await a.delete('/api/me');
      assert.equal(result.status, 503);
      assert.equal(result.json().profileStatus, 'exists');
      assert.equal((await a.get('/api/me')).status, 401);
      const recovered = new Client(base);
      assert.equal((await recovered.post('/api/login', { code: 'a' })).status, 200);
      assert.equal((await recovered.get('/api/me')).status, 200);
      assert.equal((await store.beginAccountDeletion('u_a')).status, 'started');
      await store.finishAccountDeletion('u_a', false);
    } finally {
      store.deleteUserData = original;
    }
  });

  it('allows an authenticated retry when an error occurs after the profile is removed', async () => {
    const c = new Client(base);
    assert.equal((await c.post('/api/login', { code: 'c' })).status, 200);
    const original = store.deleteUserData;
    store.deleteUserData = async (uid) => {
      await original.call(store, uid);
      throw new Error('injected post-deletion failure');
    };
    try {
      const result = await c.delete('/api/me');
      assert.equal(result.status, 503);
      assert.equal(result.json().code, 'account_deletion_profile_deleted');
      assert.equal(result.json().profileStatus, 'deleted');
    } finally {
      store.deleteUserData = original;
    }
    const retry = new Client(base);
    assert.equal((await retry.post('/api/login', { code: 'c' })).status, 200);
    assert.equal((await retry.delete('/api/me')).status, 200);
    assert.equal(await store.getUser('u_c'), null);
  });

  it('reports an unknown status if the deletion guard itself cannot be finalized', async () => {
    const d = new Client(base);
    assert.equal((await d.post('/api/login', { code: 'd' })).status, 200);
    const deleteOriginal = store.deleteUserData;
    const finishOriginal = store.finishAccountDeletion;
    store.deleteUserData = async () => {
      throw new Error('injected deletion failure');
    };
    store.finishAccountDeletion = async () => {
      throw new Error('injected guard failure');
    };
    try {
      const result = await d.delete('/api/me');
      assert.equal(result.status, 503);
      assert.equal(result.json().code, 'account_deletion_status_unknown');
      assert.equal(result.json().profileStatus, 'unknown');
    } finally {
      store.deleteUserData = deleteOriginal;
      store.finishAccountDeletion = finishOriginal;
      await store.finishAccountDeletion('u_d', false);
    }
  });

  it('DELETE /api/me xoá sạch dữ liệu của người gọi và giữ nguyên người khác', async () => {
    const anon = await new Client(base).delete('/api/me');
    assert.equal(anon.status, 401);

    const a = new Client(base);
    assert.equal((await a.post('/api/login', { code: 'a' })).status, 200);

    const del = await a.delete('/api/me');
    assert.equal(del.status, 200);
    assert.equal(del.json().ok, true);
    const retainedOrg = await store.getOrganization('org-deletion-test');
    assert.equal(retainedOrg?.ownerUid, 'u_b');
    assert.equal(
      retainedOrg?.members.some((member) => member.uid === 'u_a'),
      false,
    );
    assert.equal((await store.getOrgInvite('invite-deletion-test'))?.status, 'pending');

    const afterMe = await a.get('/api/me');
    assert.equal(afterMe.status, 401);

    const remainingA = await store.exportUserData('u_a');
    assert.equal(remainingA.user, null);
    assert.deepEqual(remainingA.progress, {});
    assert.deepEqual(remainingA.submissions, []);
    assert.deepEqual(remainingA.notes, {});
    assert.deepEqual(remainingA.reviews, []);
    assert.deepEqual(remainingA.events, []);
    assert.deepEqual(remainingA.identities, []);

    const remainingB = await store.exportUserData('u_b');
    assert.equal(remainingB.user?.id, 'u_b');
    assert.ok(remainingB.submissions.length >= 1);
  });
});
