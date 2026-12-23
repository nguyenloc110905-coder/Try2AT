import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { Client } from '../../cli/harness.ts';
import { flagFor, labSecret, sign } from '../../core/crypto.ts';
import { listLabIds } from '../../core/spec.ts';
import { MemoryStore } from '../../core/store.ts';
import { createServerlessLabHandler, type ServerlessLabHandler } from '../lab-shop/serverless.ts';
import { createPortalApp } from './app.ts';
import { loadConfig } from './config.ts';

const MASTER_SECRET = 'qat-e2e-journey-master-secret-0123456789abcdef';
const INTERNAL_API_KEY = 'qat-e2e-internal-service-key-0123456789';

interface E2EHarness {
  portalBase: string;
  labBase: string;
  store: MemoryStore;
  portalServer: Server;
  labServer: Server;
  labHandler: ServerlessLabHandler;
  close: () => Promise<void>;
}

async function listenLoopback(server: Server): Promise<number> {
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject);
      resolve();
    });
  });
  return (server.address() as AddressInfo).port;
}

async function closeServer(server: Server): Promise<void> {
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
  });
}

async function createE2EHarness(): Promise<E2EHarness> {
  const store = new MemoryStore();

  const labHandler = createServerlessLabHandler({
    secrets: Object.fromEntries(listLabIds().map((id) => [id, labSecret(MASTER_SECRET, id)])),
    dataDir: ':memory:',
    portalOrigin: 'http://127.0.0.1:3001',
  });
  const labServer = createServer((req, res) => {
    void labHandler(req, res);
  });
  const labPort = await listenLoopback(labServer);
  const labBase = `http://127.0.0.1:${labPort}`;

  const cfg = loadConfig({
    MASTER_SECRET,
    INTERNAL_API_KEY,
    ALLOW_UNVERIFIED: '1',
    LAB_PROGRESSION: '1',
    LAB_URL_TEMPLATE: `${labBase}/lab/{lab}`,
    WEB_ORIGIN: 'http://127.0.0.1:3001',
    INVITES: [
      'alice_code:u_e2e_alice:Alice Researcher',
      'bob_code:u_e2e_bob:Bob Learner',
      'carol_code:u_e2e_carol:Carol Privacy',
      'staff_code:u_e2e_staff:Instructor One:staff',
    ].join(','),
  });

  const portalApp = createPortalApp(cfg, store);
  const portalServer = createServer(portalApp);
  const portalPort = await listenLoopback(portalServer);
  const portalBase = `http://127.0.0.1:${portalPort}`;

  return {
    portalBase,
    labBase,
    store,
    portalServer,
    labServer,
    labHandler,
    async close() {
      await Promise.all([closeServer(portalServer), closeServer(labServer)]);
      await labHandler.close();
    },
  };
}

/** Extract path + query from an absolute launch URL targeting the local serverless lab hub. */
function toRelativePath(absoluteUrl: string): string {
  const parsed = new URL(absoluteUrl);
  return `${parsed.pathname}${parsed.search}`;
}

test('QAT E2E Journey 1: Learner Onboarding -> Live Lab Solve -> Leaderboard & Analytics -> PDF Certificate -> Public Showcase', async () => {
  const env = await createE2EHarness();
  try {
    // Verify both services respond healthy over loopback HTTP.
    const [pHealth, lHealth] = await Promise.all([
      fetch(`${env.portalBase}/api/healthz`).then((r) => r.json()),
      fetch(`${env.labBase}/healthz`).then((r) => r.json()),
    ]);
    assert.equal(pHealth.ok, true);
    assert.equal(lHealth.ok, true);
    assert.equal(lHealth.mode, 'serverless');

    // 1. Login as Alice & verify onboarding state.
    const alice = new Client(env.portalBase);
    const loginRes = await alice.post('/api/login', { code: 'alice_code' });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.json().id, 'u_e2e_alice');

    // 2. Accept academy ethics/rules agreement.
    const rulesRes = await alice.post('/api/me/accept-rules', { version: '2026-01' });
    assert.equal(rulesRes.status, 200);
    const rulesBody = rulesRes.json();
    assert.equal(rulesBody.ok, true);
    assert.equal(rulesBody.rulesVersion, '2026-01');
    assert.ok(typeof rulesBody.rulesAcceptedAt === 'number' && rulesBody.rulesAcceptedAt > 0);

    // 3. Configure unique @handle, profile metadata, and weekly goal.
    const patchRes = await alice.patch('/api/me', {
      handle: 'alice_sec',
      bio: 'Application security researcher practicing OWASP Top 10.',
      organization: 'Try2AT Cohort A',
      weeklyGoalLabs: 2,
      showOnLeaderboard: true,
    });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.json().handle, 'alice_sec');

    // Another user cannot steal Alice's handle (409 HANDLE_TAKEN).
    const bobCheck = new Client(env.portalBase);
    assert.equal((await bobCheck.post('/api/login', { code: 'bob_code' })).status, 200);
    const dupHandle = await bobCheck.patch('/api/me', { handle: 'alice_sec' });
    assert.equal(dupHandle.status, 409);
    assert.equal(dupHandle.json().code, 'HANDLE_TAKEN');

    // 4. Browse lab catalog and confirm owasp-core live labs are listed.
    const catalogRes = await alice.get('/api/labs');
    assert.equal(catalogRes.status, 200);
    const catalog = catalogRes.json() as { id: string; locked?: boolean }[];
    assert.ok(catalog.some((l) => l.id === 'ch01-orders-idor'));
    assert.ok(catalog.some((l) => l.id === 'ch01-admin-access'));

    // 5. Open ch01-orders-idor -> receive signed launch URL pointing at serverless lab hub.
    const openRes = await alice.post('/api/labs/ch01-orders-idor/open', {});
    assert.equal(openRes.status, 200);
    const openBody = openRes.json();
    assert.ok(typeof openBody.firstOpenAt === 'number');
    assert.ok(openBody.url.startsWith(`${env.labBase}/lab/ch01-orders-idor/enter?token=`));

    // 6. Enter live lab-shop via signed URL, authenticate as alice, exploit IDOR to get tenant flag.
    const labClient = new Client(env.labBase);
    const enterRes = await labClient.get(toRelativePath(openBody.url));
    assert.equal(enterRes.status, 302);

    const shopLogin = await labClient.post('/lab/ch01-orders-idor/api/login', {
      username: 'alice',
      password: 'alice123',
    });
    assert.equal(shopLogin.status, 200);

    const myOrders = (await labClient.get('/lab/ch01-orders-idor/api/orders')).json() as {
      id: number;
    }[];
    assert.ok(myOrders.length > 0);
    const lo = Math.min(...myOrders.map((o) => o.id)) - 3;
    const hi = Math.max(...myOrders.map((o) => o.id)) + 3;
    let extractedIdorFlag = '';
    for (let id = lo; id <= hi && !extractedIdorFlag; id++) {
      const r = await labClient.get(`/lab/ch01-orders-idor/api/orders/${id}`);
      if (r.status === 200) {
        const note = r.json().note;
        if (typeof note === 'string' && note.startsWith('FLAG{')) {
          extractedIdorFlag = note;
        }
      }
    }
    const expectedIdorFlag = flagFor(labSecret(MASTER_SECRET, 'ch01-orders-idor'), 'u_e2e_alice');
    assert.equal(extractedIdorFlag, expectedIdorFlag);

    // 7. Submit extracted flag to Portal -> verify solvedAt is recorded.
    const submit1 = await alice.post('/api/labs/ch01-orders-idor/submit', {
      flag: extractedIdorFlag,
    });
    assert.equal(submit1.status, 200);
    assert.equal(submit1.json().correct, true);
    assert.equal(submit1.json().solved, true);

    const detail1 = (await alice.get('/api/labs/ch01-orders-idor')).json();
    assert.ok(typeof detail1.progress.solvedAt === 'number' && detail1.progress.solvedAt > 0);

    // 8. Launch & exploit second owasp-core live lab (ch01-admin-access, Practitioner tier -> requires Pro) to complete the Learning Path!
    await env.store.saveEntitlement({
      uid: 'u_e2e_alice',
      plan: 'pro',
      status: 'active',
      vouchers: { tcwa: 1, tcwp: 1, tcae: 1 },
      updatedAt: Date.now(),
    });
    const launch2 = await alice.post('/api/labs/ch01-admin-access/launch', {});
    assert.equal(launch2.status, 200);
    const labClient2 = new Client(env.labBase);
    assert.equal((await labClient2.get(toRelativePath(launch2.json().url))).status, 302);
    assert.equal(
      (
        await labClient2.post('/lab/ch01-admin-access/api/login', {
          username: 'alice',
          password: 'alice123',
        })
      ).status,
      200,
    );
    const adminPage = await labClient2.get('/lab/ch01-admin-access/admin-console');
    assert.equal(adminPage.status, 200);
    const flagMatch = adminPage.text.match(/FLAG\{[0-9a-fA-F]{8,64}\}/);
    assert.ok(flagMatch, 'ch01-admin-access admin-console must contain tenant flag');
    const extractedAdminFlag = flagMatch[0];
    assert.equal(
      extractedAdminFlag,
      flagFor(labSecret(MASTER_SECRET, 'ch01-admin-access'), 'u_e2e_alice'),
    );

    const submit2 = await alice.post('/api/labs/ch01-admin-access/submit', {
      flag: extractedAdminFlag,
    });
    assert.equal(submit2.status, 200);
    assert.equal(submit2.json().correct, true);

    // 8b. Solve third owasp-core live lab (ch01-info-errors) to complete the 3-lab Learning Path!
    const expectedInfoFlag = flagFor(labSecret(MASTER_SECRET, 'ch01-info-errors'), 'u_e2e_alice');
    const submit3 = await alice.post('/api/labs/ch01-info-errors/submit', {
      flag: expectedInfoFlag,
    });
    assert.equal(submit3.status, 200);
    assert.equal(submit3.json().correct, true);

    // 9. Verify Leaderboard reflects XP, ELO, League, First Bloods, and rank 1.
    const lbRes = await alice.get('/api/leaderboard');
    assert.equal(lbRes.status, 200);
    const lb = lbRes.json();
    assert.ok(lb.myEntry, 'Alice must appear in leaderboard myEntry');
    assert.equal(lb.myEntry.rank, 1);
    assert.ok(lb.myEntry.points > 0);
    assert.ok(lb.myEntry.eloRating > 1000);
    assert.ok(lb.myEntry.firstBloods >= 2);
    assert.ok(typeof lb.myEntry.league === 'string' && lb.myEntry.league.length > 0);

    // 10. Verify Analytics, Weekly Goal progress, Badges, and Auto-Issued Path Certificate.
    const analyticsRes = await alice.get('/api/me/analytics');
    assert.equal(analyticsRes.status, 200);
    const analytics = analyticsRes.json();
    assert.equal(analytics.solvedCount, 3);
    assert.ok(analytics.totalPoints > 0);
    assert.ok(
      Array.isArray(analytics.weeklyVelocity),
      'analytics must include weeklyVelocity series',
    );
    assert.ok(analytics.studyPlan, 'analytics must include studyPlan');
    assert.equal(analytics.studyPlan.weeklyGoalLabs, 2);
    assert.ok(analytics.studyPlan.solvesThisWeek >= 2);
    assert.equal(analytics.studyPlan.goalMet, true);
    assert.ok(
      analytics.badges.some(
        (b: { id: string; unlocked: boolean }) => b.id === 'first-blood' && b.unlocked,
      ),
    );
    assert.ok(
      analytics.certificates.length >= 1,
      'completing all live labs in owasp-core must auto-issue certificate',
    );
    const cert = analytics.certificates.find((c: { pathId: string }) => c.pathId === 'owasp-core');
    assert.ok(cert, 'owasp-core certificate must exist');

    // 11. Download PDF 1.4 Certificate and verify binary structure.
    const pdfRes = await fetch(
      `${env.portalBase}/api/certificates/${encodeURIComponent(cert.id)}/pdf`,
    );
    assert.equal(pdfRes.status, 200);
    assert.equal(pdfRes.headers.get('content-type'), 'application/pdf');
    const pdfText = Buffer.from(await pdfRes.arrayBuffer()).toString('latin1');
    assert.ok(pdfText.startsWith('%PDF-1.4'), 'PDF certificate must start with %PDF-1.4 header');
    assert.ok(pdfText.includes('%%EOF'), 'PDF certificate must terminate with %%EOF');

    // 12. Verify unauthenticated public certificate endpoint.
    const anon = new Client(env.portalBase);
    const pubCertRes = await anon.get(`/api/public/certificates/${encodeURIComponent(cert.id)}`);
    assert.equal(pubCertRes.status, 200);
    const pubCert = pubCertRes.json();
    assert.equal(pubCert.valid, true);
    assert.equal(pubCert.certId, cert.id);
    assert.equal(pubCert.recipientHandle, 'alice_sec');
    assert.equal(pubCert.pathId, 'owasp-core');
    assert.equal('uid' in pubCert, false, 'public certificate must not expose internal uid');

    // 13. Verify unauthenticated public researcher portfolio by @handle.
    const pubUserRes = await anon.get('/api/public/users/alice_sec');
    assert.equal(pubUserRes.status, 200);
    const pubUser = pubUserRes.json();
    assert.equal(pubUser.handle, 'alice_sec');
    assert.equal(pubUser.solvedCount, 3);
    assert.ok(pubUser.xp > 0);
    assert.ok(pubUser.certificates.some((c: { id: string }) => c.id === cert.id));
    assert.equal('tokenHash' in pubUser, false);
    assert.equal('email' in pubUser, false);
  } finally {
    await env.close();
  }
});

test('QAT E2E Journey 2: Hints & Reflection Notes -> Anti-Cheat Cross-User Flag -> Staff Review & Audit Logs', async () => {
  const env = await createE2EHarness();
  try {
    // Seed Alice and Bob sessions.
    const alice = new Client(env.portalBase);
    assert.equal((await alice.post('/api/login', { code: 'alice_code' })).status, 200);
    await env.store.saveEntitlement({
      uid: 'u_e2e_alice',
      plan: 'pro',
      status: 'active',
      vouchers: { tcwa: 0, tcwp: 0, tcae: 0 },
      updatedAt: Date.now(),
    });
    assert.equal((await alice.post('/api/labs/ch01-orders-idor/open', {})).status, 200);

    const bob = new Client(env.portalBase);
    assert.equal((await bob.post('/api/login', { code: 'bob_code' })).status, 200);
    assert.equal((await bob.post('/api/labs/ch01-orders-idor/open', {})).status, 200);

    // Initially only L0-L1 are unlocked; L2 and L3 are locked.
    let hints = (await bob.get('/api/labs/ch01-orders-idor/hints')).json();
    assert.equal(hints.level, 1);
    assert.equal((await bob.post('/api/labs/ch01-orders-idor/hints/3', {})).status, 403);

    // Submit 5 wrong flags to unlock L2 (still need a valid reflection note for L3).
    for (let i = 0; i < 5; i++) {
      const r = await bob.post('/api/labs/ch01-orders-idor/submit', {
        flag: `FLAG{deadbeef0000000${i}}`,
      });
      assert.equal(r.status, 200);
      assert.equal(r.json().correct, false);
    }
    hints = (await bob.get('/api/labs/ch01-orders-idor/hints')).json();
    assert.equal(hints.level, 2);

    // Invalid / spam note must be marked valid=false and MUST NOT unlock L3.
    const spamNote = await bob.post('/api/labs/ch01-orders-idor/notes', {
      text: 'aaaaaaaaaa\naaaaaaaaaa\naaaaaaaaaa',
    });
    assert.equal(spamNote.status, 200);
    assert.equal(spamNote.json().valid, false);
    assert.equal(spamNote.json().code, 'repetitive_spam');
    assert.equal((await bob.post('/api/labs/ch01-orders-idor/hints/3', {})).status, 403);

    // Valid 3-line reflection note unlocks L3!
    const validNote = await bob.post('/api/labs/ch01-orders-idor/notes', {
      text: [
        '1. Logged in as alice and inspected GET /api/orders to observe sequential integer order IDs.',
        '2. Tested fetching /api/orders/:id with adjacent IDs outside alice account range.',
        '3. Hypothesizing missing ownership check on the order detail controller before returning note.',
      ].join('\n'),
    });
    assert.equal(validNote.status, 200);
    assert.equal(validNote.json().valid, true);

    const unlockL3 = await bob.post('/api/labs/ch01-orders-idor/hints/3', {});
    assert.equal(unlockL3.status, 200);
    assert.equal(unlockL3.json().unlocked, true);
    assert.equal(unlockL3.json().level, 3);

    // Cross-user flag anti-cheat: Bob submits Alice's valid flag!
    const aliceFlag = flagFor(labSecret(MASTER_SECRET, 'ch01-orders-idor'), 'u_e2e_alice');
    const crossSubmit = await bob.post('/api/labs/ch01-orders-idor/submit', { flag: aliceFlag });
    assert.equal(crossSubmit.status, 200);
    const crossBody = crossSubmit.json();
    // Must return identical generic wrong response without accusing or revealing Alice.
    assert.deepEqual(crossBody, { correct: false, solved: false });

    // Student cannot access admin suspicious queue (403 forbidden).
    const studentDenied = await bob.get('/api/admin/suspicious');
    assert.equal(studentDenied.status, 403);

    // Staff logs in, inspects pending review queue, and resolves with a neutral note.
    const staff = new Client(env.portalBase);
    assert.equal((await staff.post('/api/login', { code: 'staff_code' })).status, 200);

    const queueRes = await staff.get('/api/admin/suspicious?status=pending');
    assert.equal(queueRes.status, 200);
    const queue = queueRes.json() as {
      id: string;
      uid: string;
      ownerUid: string;
      labId: string;
      signalType: string;
      status: string;
    }[];
    const match = queue.find(
      (item) =>
        item.uid === 'u_e2e_bob' &&
        item.ownerUid === 'u_e2e_alice' &&
        item.labId === 'ch01-orders-idor' &&
        item.signalType === 'cross_user_flag',
    );
    assert.ok(match, 'silent cross_user_flag entry must appear in staff reviewQueue');

    const resolveRes = await staff.patch(`/api/admin/suspicious/${encodeURIComponent(match.id)}`, {
      status: 'reviewed',
      resolutionNote: 'Followed up with learner; clarified independent lab exploitation workflow.',
    });
    assert.equal(resolveRes.status, 200);
    assert.equal(resolveRes.json().status, 'reviewed');

    // Verify audit_logs recorded the staff review resolution.
    const auditRes = await staff.get('/api/admin/audit-logs');
    assert.equal(auditRes.status, 200);
    const auditItems = auditRes.json().items as {
      action: string;
      targetId?: string;
      uid: string;
    }[];
    assert.ok(
      auditItems.some((entry) => entry.uid === 'u_e2e_staff' && entry.targetId === match.id),
      'audit_logs must record staff resolution of suspicious review item',
    );
  } finally {
    await env.close();
  }
});

test('QAT E2E Journey 3: API Token & Session Revocation -> GDPR Export -> Self-Delete & Data Purge', async () => {
  const env = await createE2EHarness();
  try {
    // 1. Login Carol on primary device & configure handle.
    const carol = new Client(env.portalBase);
    assert.equal((await carol.post('/api/login', { code: 'carol_code' })).status, 200);
    assert.equal((await carol.patch('/api/me', { handle: 'carol_gdpr' })).status, 200);

    // 2. Create API token (returns plaintext try2at_... token once).
    const tokRes = await carol.post('/api/me/tokens', {
      name: 'CLI Automation Key',
      scopes: ['read:profile', 'read:labs', 'read:progress'],
      expiresInDays: 30,
    });
    assert.equal(tokRes.status, 201);
    const tokBody = tokRes.json();
    assert.ok(tokBody.token.startsWith('try2at_'));
    const tokenId = tokBody.id as string;
    const rawToken = tokBody.token as string;

    // Listing tokens never returns token or tokenHash.
    const listTok = (await carol.get('/api/me/tokens')).json();
    assert.equal(listTok.tokens.length, 1);
    assert.equal('token' in listTok.tokens[0], false);
    assert.equal('tokenHash' in listTok.tokens[0], false);

    // 3. Call Portal API using Bearer token WITHOUT cookies.
    const bearerMe = await fetch(`${env.portalBase}/api/me`, {
      headers: { Authorization: `Bearer ${rawToken}` },
    });
    assert.equal(bearerMe.status, 200);
    assert.equal((await bearerMe.json()).id, 'u_e2e_carol');

    const bearerLabs = await fetch(`${env.portalBase}/api/labs`, {
      headers: { Authorization: `Bearer ${rawToken}` },
    });
    assert.equal(bearerLabs.status, 200);

    // 4. Revoke token -> immediate 401 on Bearer calls.
    const revTok = await carol.delete(`/api/me/tokens/${encodeURIComponent(tokenId)}`);
    assert.equal(revTok.status, 200);

    const revokedCall = await fetch(`${env.portalBase}/api/me`, {
      headers: { Authorization: `Bearer ${rawToken}` },
    });
    assert.equal(revokedCall.status, 401);
    assert.equal((await revokedCall.json()).code, 'invalid_token');

    // 5. Open a second device session and revoke-others.
    const carolDevice2 = new Client(env.portalBase);
    assert.equal((await carolDevice2.post('/api/login', { code: 'carol_code' })).status, 200);
    const sessionsBefore = (await carol.get('/api/me/sessions')).json().sessions;
    assert.ok(sessionsBefore.length >= 2);

    const revOthers = await carol.post('/api/me/sessions/revoke-others', {});
    assert.equal(revOthers.status, 200);
    assert.ok(revOthers.json().revokedCount >= 1);

    // Device 2 session is immediately revoked; Device 1 remains valid.
    assert.equal((await carolDevice2.get('/api/me')).status, 401);
    assert.equal((await carol.get('/api/me')).status, 200);

    // 6. Export GDPR user JSON archive.
    const exportRes = await carol.get('/api/me/export');
    assert.equal(exportRes.status, 200);
    assert.ok(
      exportRes.headers.get('content-disposition')?.includes('try2at-export-u_e2e_carol.json'),
    );
    const exported = exportRes.json();
    assert.equal(exported.user.id, 'u_e2e_carol');
    assert.equal(exported.user.handle, 'carol_gdpr');

    // 7. Self-delete account -> verify full purge & session invalidation.
    const savedCookie = carol.jar.get('psess');
    assert.ok(savedCookie, 'session cookie must exist before delete');

    const delRes = await carol.delete('/api/me');
    assert.equal(delRes.status, 200);
    assert.equal(delRes.json().ok, true);

    // Replaying old session cookie returns 401.
    const replay = await fetch(`${env.portalBase}/api/me`, {
      headers: { Cookie: `psess=${savedCookie}` },
    });
    assert.equal(replay.status, 401);

    // Store records purged and public profile returns 404.
    assert.equal(await env.store.getUser('u_e2e_carol'), null);
    assert.equal((await env.store.listSessions('u_e2e_carol')).length, 0);
    const pubAfter = await fetch(`${env.portalBase}/api/public/users/carol_gdpr`);
    assert.equal(pubAfter.status, 404);
  } finally {
    await env.close();
  }
});

test('QAT E2E Journey 4: Capstone Step Telemetry, Zero Hints & Expired Token Handling', async () => {
  const env = await createE2EHarness();
  try {
    const alice = new Client(env.portalBase);
    assert.equal((await alice.post('/api/login', { code: 'alice_code' })).status, 200);
    await env.store.saveEntitlement({
      uid: 'u_e2e_alice',
      plan: 'pro',
      status: 'active',
      vouchers: { tcwa: 0, tcwp: 0, tcae: 0 },
      updatedAt: Date.now(),
    });

    // Before prerequisites are solved, capstone is locked (403 lab_locked).
    const lockedRes = await alice.get('/api/labs/ch01-capstone/hints');
    assert.equal(lockedRes.status, 403);
    assert.equal(lockedRes.json().code, 'lab_locked');

    // Complete all Chapter 1 prerequisites so ch01-capstone unlocks.
    const prereqs = [
      'ch01-orders-idor',
      'ch01-info-errors',
      'ch01-admin-access',
      'ch01-checkout-workflow',
      'ch01-price-trust',
    ];
    const now = Date.now();
    for (const labId of prereqs) {
      await env.store.putProgress('u_e2e_alice', labId, {
        firstOpenAt: now - 600_000,
        lastActivityAt: now - 60_000,
        activeMinutes: 10,
        wrongSubmits: 0,
        solvedAt: now - 30_000,
      });
    }

    // Capstone strictly disallows hints (hints endpoint returns capstone: true, level: -1; direct unlock returns 403).
    const capHints = await alice.get('/api/labs/ch01-capstone/hints');
    assert.equal(capHints.status, 200);
    assert.equal(capHints.json().capstone, true);
    assert.equal(capHints.json().level, -1);
    assert.equal((await alice.post('/api/labs/ch01-capstone/hints/0', {})).status, 403);

    // Internal step report via X-Internal-Key records numeric progress only.
    const stepRes = await fetch(`${env.portalBase}/api/labs/ch01-capstone/steps`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Key': INTERNAL_API_KEY,
      },
      body: JSON.stringify({ uid: 'u_e2e_alice', stepIndex: 0, totalSteps: 3 }),
    });
    assert.equal(stepRes.status, 200);
    assert.equal((await stepRes.json()).completedCount, 1);

    const learnerSteps = (await alice.get('/api/labs/ch01-capstone/steps')).json();
    assert.deepEqual(learnerSteps, { labId: 'ch01-capstone', completedCount: 1, totalSteps: 3 });

    // Expired/forged session cookie returns clean 401 (no stack trace / no 500).
    const expiredSess = sign(MASTER_SECRET, { uid: 'u_e2e_alice', sid: 'sess_expired' }, -30);
    const expiredPortalRes = await fetch(`${env.portalBase}/api/me`, {
      headers: { Cookie: `psess=${expiredSess}` },
    });
    assert.equal(expiredPortalRes.status, 401);
    assert.equal((await expiredPortalRes.json()).code, 'unauthenticated');

    // Expired lab launch token returns clean 401 on live lab-shop.
    const expiredLabTok = sign(
      labSecret(MASTER_SECRET, 'ch01-orders-idor'),
      { uid: 'u_e2e_alice', lab: 'ch01-orders-idor' },
      -15,
    );
    const expiredLabRes = await fetch(
      `${env.labBase}/lab/ch01-orders-idor/enter?token=${encodeURIComponent(expiredLabTok)}`,
      { redirect: 'manual' },
    );
    assert.equal(expiredLabRes.status, 401);
  } finally {
    await env.close();
  }
});
