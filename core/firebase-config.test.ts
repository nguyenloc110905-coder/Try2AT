import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { needsSignIn } from '../apps/web/lib/site-lock.ts';
import { parse as parseYaml } from 'yaml';
import { getFirebaseHealth, revokeUserTokens, syncUserRoleClaim } from './firebase.ts';
import { emptyProgress } from './hints.ts';
import { C, ROOT_COLLECTIONS } from './schema.ts';
import { ApiTokenSchema, ProgressSchema, UserSchema, UserSessionSchema } from './store-codec.ts';
import { MemoryStore, openStore } from './store.ts';

const ROOT = join(import.meta.dirname, '..');

function readRoot(rel: string): string {
  return readFileSync(join(ROOT, rel), 'utf8');
}

describe('Firebase production configuration (FB-01, FB-02, FB-03)', () => {
  it('firebase.json defines firestore, storage, functions v2, hosting rewrites & headers, and emulators', () => {
    const cfg = JSON.parse(readRoot('firebase.json'));

    assert.equal(cfg.firestore.rules, 'firestore.rules');
    assert.equal(cfg.firestore.indexes, 'firestore.indexes.json');
    assert.equal(cfg.storage.rules, 'storage.rules');

    assert.ok(Array.isArray(cfg.functions) && cfg.functions.length >= 1);
    assert.equal(cfg.functions[0].source, 'functions');
    assert.equal(cfg.functions[0].runtime, 'nodejs22');
    assert.ok(Array.isArray(cfg.functions[0].predeploy) && cfg.functions[0].predeploy.length >= 1);

    const rewrites: Array<{ source: string; function?: { functionId: string } }> =
      cfg.hosting.rewrites;
    assert.ok(
      rewrites.some((r) => r.source === '/api/**' && r.function?.functionId === 'portalApi'),
      'missing /api/** -> portalApi rewrite',
    );
    assert.ok(
      !rewrites.some((r) => r.source === '/lab/**' || r.function?.functionId === 'labHub'),
      'P0-2: Portal hosting must NEVER rewrite /lab/** on the same origin as Portal',
    );

    const allHeaders = new Map<string, string>();
    for (const block of cfg.hosting.headers ?? []) {
      for (const h of block.headers ?? []) allHeaders.set(h.key, h.value);
    }
    assert.equal(allHeaders.get('X-Content-Type-Options'), 'nosniff');
    assert.equal(allHeaders.get('X-Frame-Options'), 'SAMEORIGIN');
    assert.equal(allHeaders.get('Referrer-Policy'), 'strict-origin-when-cross-origin');

    for (const emu of ['auth', 'firestore', 'functions', 'storage', 'hosting', 'ui']) {
      assert.ok(cfg.emulators[emu], `missing emulator config: ${emu}`);
    }
    assert.equal(cfg.emulators.singleProjectMode, true);
  });

  it('firestore.indexes.json contains all required composite indexes and TTL/field overrides', () => {
    const idx = JSON.parse(readRoot('firestore.indexes.json')) as {
      indexes: Array<{
        collectionGroup: string;
        fields: Array<{ fieldPath: string; order: string }>;
      }>;
      fieldOverrides: Array<{
        collectionGroup: string;
        fieldPath: string;
        ttl?: boolean;
        indexes: Array<{ order: string; queryScope: string }>;
      }>;
    };

    const hasComposite = (col: string, fields: Array<[string, 'ASCENDING' | 'DESCENDING']>) =>
      idx.indexes.some(
        (entry) =>
          entry.collectionGroup === col &&
          entry.fields.length === fields.length &&
          entry.fields.every((f, i) => f.fieldPath === fields[i][0] && f.order === fields[i][1]),
      );

    assert.ok(
      hasComposite('progress', [
        ['uid', 'ASCENDING'],
        ['solvedAt', 'DESCENDING'],
      ]),
    );
    assert.ok(
      hasComposite('progress', [
        ['labId', 'ASCENDING'],
        ['solvedAt', 'DESCENDING'],
      ]),
    );
    assert.ok(
      hasComposite('progress', [
        ['uid', 'ASCENDING'],
        ['updatedAt', 'DESCENDING'],
      ]),
    );
    assert.ok(
      hasComposite('submissions', [
        ['uid', 'ASCENDING'],
        ['createdAt', 'DESCENDING'],
      ]),
    );
    assert.ok(
      hasComposite('submissions', [
        ['labId', 'ASCENDING'],
        ['createdAt', 'DESCENDING'],
      ]),
    );
    assert.ok(
      hasComposite('audit_logs', [
        ['uid', 'ASCENDING'],
        ['createdAt', 'DESCENDING'],
      ]),
    );
    assert.ok(
      hasComposite('audit_logs', [
        ['action', 'ASCENDING'],
        ['createdAt', 'DESCENDING'],
      ]),
    );
    assert.ok(
      hasComposite('bookmarks', [
        ['uid', 'ASCENDING'],
        ['createdAt', 'DESCENDING'],
      ]),
    );
    assert.ok(
      hasComposite('certificates', [
        ['uid', 'ASCENDING'],
        ['issuedAt', 'DESCENDING'],
      ]),
    );
    assert.ok(
      hasComposite('api_tokens', [
        ['uid', 'ASCENDING'],
        ['revoked', 'ASCENDING'],
        ['createdAt', 'DESCENDING'],
      ]),
    );
    assert.ok(
      hasComposite('sessions', [
        ['uid', 'ASCENDING'],
        ['revoked', 'ASCENDING'],
        ['lastSeenAt', 'DESCENDING'],
      ]),
    );
    assert.ok(
      hasComposite('users', [
        ['leaderboardOptIn', 'ASCENDING'],
        ['xp', 'DESCENDING'],
      ]),
    );

    const rateTtl = idx.fieldOverrides.find(
      (f) => f.collectionGroup === 'rate' && f.fieldPath === 'expireAt',
    );
    assert.equal(rateTtl?.ttl, true);

    const tokenHashIdx = idx.fieldOverrides.find(
      (f) => f.collectionGroup === 'api_tokens' && f.fieldPath === 'tokenHash',
    );
    assert.ok(tokenHashIdx?.indexes.some((i) => i.order === 'ASCENDING'));

    const handleIdx = idx.fieldOverrides.find(
      (f) => f.collectionGroup === 'users' && f.fieldPath === 'handle',
    );
    assert.ok(handleIdx?.indexes.some((i) => i.order === 'ASCENDING'));
  });

  it('storage.rules enforces deny-by-default, public certificate PDF reads, and validated 2MB owner avatars', () => {
    const rules = readRoot('storage.rules');
    assert.match(rules, /rules_version\s*=\s*'2'/);
    assert.match(rules, /match\s+\/certificates\/\{certFile\}/);
    assert.match(rules, /allow write:\s*if false/);
    assert.match(rules, /match\s+\/avatars\/\{uid\}\/\{file\}/);
    assert.match(rules, /request\.auth\.uid\s*==\s*uid/);
    assert.match(rules, /2\s*\*\s*1024\s*\*\s*1024/);
    assert.match(rules, /image\/\(png\|jpeg\|webp\|gif\)/);
    assert.match(rules, /match\s+\/\{allPaths=\*\*\}\s*\{\s*allow read, write:\s*if false;\s*\}/);
  });

  it('apphosting.yaml configures Next.js SSR runConfig and secret declarations', () => {
    const cfg = parseYaml(readRoot('apphosting.yaml')) as {
      runConfig: {
        minInstances: number;
        maxInstances: number;
        concurrency: number;
        memoryMiB: number;
      };
      env: Array<{ variable: string; secret?: string; value?: string }>;
    };

    assert.equal(typeof cfg.runConfig.minInstances, 'number');
    assert.ok(cfg.runConfig.maxInstances >= 1);
    assert.ok(cfg.runConfig.concurrency >= 1);
    assert.ok(cfg.runConfig.memoryMiB >= 512);

    const secretVars = new Map(cfg.env.filter((e) => e.secret).map((e) => [e.variable, e.secret]));
    assert.equal(secretVars.get('MASTER_SECRET'), 'MASTER_SECRET');
    assert.equal(secretVars.get('PORTAL_API_URL'), 'PORTAL_API_URL');
    assert.equal(secretVars.get('LAB_HUB_URL'), 'LAB_HUB_URL');
  });

  it('functions/ package and entrypoints export portalApi and labHub', () => {
    const pkg = JSON.parse(readRoot('functions/package.json'));
    assert.equal(pkg.engines.node, '22');
    assert.ok(pkg.dependencies['firebase-functions']);
    assert.ok(pkg.scripts.build);

    const idxSrc = readRoot('functions/src/index.ts');
    assert.match(idxSrc, /export const portalApi\s*=\s*onRequest/);
    assert.match(idxSrc, /export const labHub\s*=\s*onRequest/);
  });

  it('apps/web/middleware.ts protects authenticated routes while leaving public routes accessible', () => {
    for (const route of ['lab/a', 'labs/a', 'progress', 'leaderboard', 'profile', 'account'])
      assert.ok(needsSignIn(`/${route}`), `/${route} must need a session`);
    for (const route of ['admin', 'staff', 'paths/x', 'billing', 'home', 'exam', 'org'])
      assert.ok(needsSignIn(`/${route}`), `/${route} must need a session`);
    for (const pub of ['/', '/login', '/welcome', '/rules', '/privacy', '/verify/x', '/u/x'])
      assert.ok(!needsSignIn(pub), `${pub} must stay public`);
    // Pages only: the API and files never go through the middleware.
    const mw = readRoot('apps/web/middleware.ts');
    assert.match(mw, /needsSignIn\(pathname\)/);
    assert.match(mw, /\(\?!api\/\|_next\//);
  });
});

describe('Firebase Admin helpers & graceful fallback (FB-04)', () => {
  it('getFirebaseHealth returns structured diagnostics for memory, emulator, and production modes', async () => {
    const mem = await getFirebaseHealth({});
    assert.equal(mem.mode, 'memory');
    assert.equal(mem.projectId, null);
    assert.equal(typeof mem.initialized, 'boolean');
    assert.equal(typeof mem.hasAuth, 'boolean');
    assert.equal(typeof mem.hasFirestore, 'boolean');

    const emu = await getFirebaseHealth({
      FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
      FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
    });
    assert.equal(emu.mode, 'emulator');
    assert.equal(emu.projectId, 'demo-try2at');
    assert.equal(emu.hasAuth, true);
    assert.equal(emu.hasFirestore, true);

    const prod = await getFirebaseHealth({
      FIREBASE_PROJECT_ID: 'try2at-prod',
      GOOGLE_APPLICATION_CREDENTIALS: '/run/secrets/firebase.json',
    });
    assert.equal(prod.mode, 'production');
    assert.equal(prod.projectId, 'try2at-prod');
    assert.equal(prod.hasAuth, true);
    assert.equal(prod.hasFirestore, true);
  });

  it('syncUserRoleClaim and revokeUserTokens gracefully no-op when unconfigured', async () => {
    const prevProj = process.env.FIREBASE_PROJECT_ID;
    const prevFs = process.env.FIRESTORE_EMULATOR_HOST;
    const prevAuth = process.env.FIREBASE_AUTH_EMULATOR_HOST;
    const prevSa = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    const prevGac = process.env.GOOGLE_APPLICATION_CREDENTIALS;
    delete process.env.FIREBASE_PROJECT_ID;
    delete process.env.FIRESTORE_EMULATOR_HOST;
    delete process.env.FIREBASE_AUTH_EMULATOR_HOST;
    delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
    try {
      assert.equal(await syncUserRoleClaim('u_test', 'admin'), false);
      assert.equal(await revokeUserTokens('u_test'), false);
    } finally {
      if (prevProj !== undefined) process.env.FIREBASE_PROJECT_ID = prevProj;
      if (prevFs !== undefined) process.env.FIRESTORE_EMULATOR_HOST = prevFs;
      if (prevAuth !== undefined) process.env.FIREBASE_AUTH_EMULATOR_HOST = prevAuth;
      if (prevSa !== undefined) process.env.FIREBASE_SERVICE_ACCOUNT_JSON = prevSa;
      if (prevGac !== undefined) process.env.GOOGLE_APPLICATION_CREDENTIALS = prevGac;
    }
  });

  it('openStore falls back to MemoryStore when STORE=firestore has no credentials unless REQUIRE_FIRESTORE=1', async () => {
    const prevStore = process.env.STORE;
    const prevReq = process.env.REQUIRE_FIRESTORE;
    const prevProj = process.env.FIREBASE_PROJECT_ID;
    const prevFs = process.env.FIRESTORE_EMULATOR_HOST;
    const prevAuth = process.env.FIREBASE_AUTH_EMULATOR_HOST;
    const prevFile = process.env.STORE_FILE;
    process.env.STORE = 'firestore';
    delete process.env.REQUIRE_FIRESTORE;
    delete process.env.FIREBASE_PROJECT_ID;
    delete process.env.FIRESTORE_EMULATOR_HOST;
    delete process.env.FIREBASE_AUTH_EMULATOR_HOST;
    delete process.env.STORE_FILE;
    try {
      const store = await openStore();
      assert.ok(store instanceof MemoryStore);

      process.env.REQUIRE_FIRESTORE = '1';
      await assert.rejects(() => openStore());
    } finally {
      if (prevStore !== undefined) process.env.STORE = prevStore;
      else delete process.env.STORE;
      if (prevReq !== undefined) process.env.REQUIRE_FIRESTORE = prevReq;
      else delete process.env.REQUIRE_FIRESTORE;
      if (prevProj !== undefined) process.env.FIREBASE_PROJECT_ID = prevProj;
      if (prevFs !== undefined) process.env.FIRESTORE_EMULATOR_HOST = prevFs;
      if (prevAuth !== undefined) process.env.FIREBASE_AUTH_EMULATOR_HOST = prevAuth;
      if (prevFile !== undefined) process.env.STORE_FILE = prevFile;
    }
  });
});

describe('Commercial PortalStore methods & codecs (FB-05)', () => {
  it('schema exports commercial collections (audit_logs, api_tokens, sessions, seasons)', () => {
    assert.equal(C.auditLogs, 'audit_logs');
    assert.equal(C.apiTokens, 'api_tokens');
    assert.equal(C.sessions, 'sessions');
    assert.equal(C.seasons, 'seasons');
    for (const col of ['audit_logs', 'api_tokens', 'sessions', 'seasons'] as const) {
      assert.ok((ROOT_COLLECTIONS as readonly string[]).includes(col));
    }
  });

  it('supports normalized handle lookup and extended User profile/preferences fields', async () => {
    const store = new MemoryStore();
    await store.putUser({
      id: 'u_alice',
      name: 'Alice Nguyen',
      role: 'student',
      handle: 'AliceSec',
      avatarUrl: 'https://storage.googleapis.com/demo/avatars/u_alice/p.png',
      country: 'VN',
      organization: 'Try2AT Research',
      xp: 1250,
      leaderboardOptIn: true,
      socialLinks: {
        github: 'https://github.com/alicesec',
        linkedin: 'https://linkedin.com/in/alicesec',
        website: 'https://alicesec.dev',
      },
      preferences: {
        theme: 'dark',
        defaultLabTtlMinutes: 60,
        mysteryMode: true,
        emailDigest: false,
        weeklyGoalLabs: 5,
      },
    });

    const found1 = await store.findUserByHandle('alicesec');
    const found2 = await store.findUserByHandle('@ALICESEC');
    assert.equal(found1?.id, 'u_alice');
    assert.equal(found2?.id, 'u_alice');
    assert.equal(await store.findUserByHandle('unknown_user'), null);

    const parsed = UserSchema.parse(found1);
    assert.equal(parsed.country, 'VN');
    assert.equal(parsed.organization, 'Try2AT Research');
    assert.equal(parsed.socialLinks?.github, 'https://github.com/alicesec');
    assert.equal(parsed.preferences?.weeklyGoalLabs, 5);
  });

  it('persists uid/labId metadata on progress and scopes listUserProgress(uid)', async () => {
    const store = new MemoryStore();
    await store.putProgress('u_one', 'ch01-orders-idor', {
      ...emptyProgress(),
      firstOpenAt: 1000,
      lastActivityAt: 2000,
      solvedAt: 3000,
    });
    await store.putProgress('u_two', 'ch02-sqli-auth', {
      ...emptyProgress(),
      firstOpenAt: 1500,
    });

    // Verify stored metadata includes uid & labId for indexed querying
    const raw = store.d.progress['u_one_ch01-orders-idor'];
    assert.equal(raw.uid, 'u_one');
    assert.equal(raw.labId, 'ch01-orders-idor');
    assert.ok(typeof raw.updatedAt === 'number');

    const u1 = await store.listUserProgress('u_one');
    assert.equal(u1.length, 1);
    assert.equal(u1[0].labId, 'ch01-orders-idor');
    assert.equal(ProgressSchema.parse(u1[0].progress).solvedAt, 3000);
  });

  it('creates, looks up by hash, lists, and owner-scoped revokes API tokens', async () => {
    const store = new MemoryStore();
    const t1 = ApiTokenSchema.parse({
      id: 'tok_1',
      uid: 'u_alice',
      name: 'CLI Automation',
      prefix: 't2a_live_abc',
      tokenHash: 'a'.repeat(64),
      scopes: ['labs:read', 'flags:submit'],
      createdAt: 1000,
      revoked: false,
    });
    const t2 = ApiTokenSchema.parse({
      id: 'tok_2',
      uid: 'u_alice',
      name: 'CI Runner',
      prefix: 't2a_live_def',
      tokenHash: 'b'.repeat(64),
      scopes: ['labs:read'],
      createdAt: 2000,
      revoked: false,
    });

    await store.createApiToken(t1);
    await store.createApiToken(t2);

    const list = await store.listApiTokens('u_alice');
    assert.deepEqual(
      list.map((t) => t.id),
      ['tok_2', 'tok_1'],
    );

    const byHash = await store.findApiTokenByHash('a'.repeat(64));
    assert.equal(byHash?.id, 'tok_1');
    assert.equal(await store.findApiTokenByHash('c'.repeat(64)), null);

    // Cross-user revocation must fail
    assert.equal(await store.revokeApiToken('u_bob', 'tok_1'), false);
    assert.equal((await store.findApiTokenByHash('a'.repeat(64)))?.revoked, false);

    // Owner revocation succeeds
    assert.equal(await store.revokeApiToken('u_alice', 'tok_1'), true);
    assert.equal((await store.findApiTokenByHash('a'.repeat(64)))?.revoked, true);
  });

  it('records, lists, owner-scoped revokes sessions, and deletes all user data cleanly', async () => {
    const store = new MemoryStore();
    await store.putUser({ id: 'u_alice', name: 'Alice', role: 'student' });
    await store.putUser({ id: 'u_bob', name: 'Bob', role: 'student' });

    const s1 = UserSessionSchema.parse({
      id: 'sess_1',
      uid: 'u_alice',
      userAgent: 'Mozilla/5.0 Chrome',
      ipHash: 'hash1',
      createdAt: 1000,
      lastSeenAt: 1500,
      revoked: false,
    });
    const s2 = UserSessionSchema.parse({
      id: 'sess_2',
      uid: 'u_alice',
      userAgent: 'Mozilla/5.0 Firefox',
      ipHash: 'hash2',
      createdAt: 1200,
      lastSeenAt: 3000,
      revoked: false,
    });
    const sBob = UserSessionSchema.parse({
      id: 'sess_bob',
      uid: 'u_bob',
      createdAt: 1000,
      lastSeenAt: 2000,
      revoked: false,
    });

    await store.recordSession(s1);
    await store.recordSession(s2);
    await store.recordSession(sBob);

    const sessions = await store.listSessions('u_alice');
    assert.deepEqual(
      sessions.map((s) => s.id),
      ['sess_2', 'sess_1'],
    );

    assert.equal(await store.revokeSession('u_bob', 'sess_1'), false);
    assert.equal(await store.revokeSession('u_alice', 'sess_1'), true);
    assert.equal(
      (await store.listSessions('u_alice')).find((s) => s.id === 'sess_1')?.revoked,
      true,
    );

    await store.putProgress('u_alice', 'ch01-orders-idor', emptyProgress());
    await store.createApiToken({
      id: 'tok_del',
      uid: 'u_alice',
      name: 'Temp',
      prefix: 't2a_tmp',
      tokenHash: 'f'.repeat(64),
      scopes: ['labs:read'],
      createdAt: 1000,
      revoked: false,
    });

    await store.deleteUserData('u_alice');
    assert.equal(await store.getUser('u_alice'), null);
    assert.equal((await store.listUserProgress('u_alice')).length, 0);
    assert.equal((await store.listApiTokens('u_alice')).length, 0);
    assert.equal((await store.listSessions('u_alice')).length, 0);
    // Bob's data remains untouched
    assert.equal((await store.listSessions('u_bob')).length, 1);
  });
});
