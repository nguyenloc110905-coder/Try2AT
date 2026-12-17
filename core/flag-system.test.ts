import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import {
  FLAG_HEX_LENGTH,
  FLAG_PATTERN,
  FLAG_PREFIX,
  FLAG_SUFFIX,
  derive,
  deriveApiKey,
  deriveHiddenAdminEndpoint,
  deriveInternalPath,
  deriveVictimRecordId,
  detectCrossLabFlag,
  detectCrossUserFlag,
  flagFor,
  isValidFlagFormat,
  labSecret,
  normalizeFlag,
  redactFlags,
  redactSecrets,
  safeEqual,
  verifyFlag,
  verifyFlagWithLabSecret,
} from './crypto.ts';
import { MemoryStore } from './store.ts';
import { createApp } from '../apps/portal/app.ts';
import { loadConfig } from '../apps/portal/config.ts';
import { Orchestrator } from '../apps/orchestrator/index.ts';
import { Client } from '../cli/harness.ts';
import { runFlagCli } from '../cli/flag.ts';
import { runAllFlagSecurityChecks } from '../cli/check-flag-security.ts';

const FIXED_VECTORS = [
  {
    master: 'master-alpha',
    labId: 'ch01-orders-idor',
    uid: 'u1',
    secret: '8c3e2fe56ab08e3a033b97d0ce2166dc2e6102483de97e0ee377e314e7ca56c5',
    flag: 'FLAG{662a70f2f1bdf31369a0}',
  },
  {
    master: 'master-alpha',
    labId: 'ch01-orders-idor',
    uid: 'u2',
    secret: '8c3e2fe56ab08e3a033b97d0ce2166dc2e6102483de97e0ee377e314e7ca56c5',
    flag: 'FLAG{8c6f65440b9cdb87fceb}',
  },
  {
    master: 'master-alpha',
    labId: 'ch02-xss',
    uid: 'u1',
    secret: 'f41f3f7954604d34b7a50d6754f4906165f2d144d4145860d6220d86d304897a',
    flag: 'FLAG{12f43321b37462231b2a}',
  },
  {
    master: 'master-beta',
    labId: 'ch01-orders-idor',
    uid: 'u1',
    secret: '8e05f823b402ca82ebd4720d521ed2a6e266dac47c1a86026e5964706eab8f6e',
    flag: 'FLAG{9cc1fc2bc13e3dbd133c}',
  },
  {
    master: '0000000000000000',
    labId: 'lab-99',
    uid: 'student_42',
    secret: 'fb089deff424cbd46f1b7c299e8d2e49fe37522d11d9efd357f980fd989af591',
    flag: 'FLAG{7f6278b8fdd7db4fda99}',
  },
] as const;

describe('FLG cryptographic derivation & vectors (FLG-001..014)', () => {
  it('FLG-001 / FLG-002: canonical format FLAG{<20 lowercase hex>} & validation', () => {
    assert.equal(FLAG_PREFIX, 'FLAG{');
    assert.equal(FLAG_SUFFIX, '}');
    assert.equal(FLAG_HEX_LENGTH, 20);
    for (const v of FIXED_VECTORS) {
      assert.match(v.flag, FLAG_PATTERN);
      assert.equal(isValidFlagFormat(v.flag), true);
      assert.equal(isValidFlagFormat(`  \t${v.flag}\n`), true);
    }
    assert.equal(isValidFlagFormat('FLAG{short}'), false);
    assert.equal(isValidFlagFormat('FLAG{ZZZZZZZZZZZZZZZZZZZZ}'), false);
    assert.equal(isValidFlagFormat('not-a-flag'), false);
  });

  it('FLG-003 / FLG-008: fixed labSecret vectors + key-version isolation', () => {
    for (const v of FIXED_VECTORS) {
      assert.equal(labSecret(v.master, v.labId), v.secret);
      assert.equal(labSecret(v.master, v.labId, 'v1'), v.secret);
    }
    const v1 = labSecret('master-alpha', 'ch01-orders-idor', 'v1');
    const v2 = labSecret('master-alpha', 'ch01-orders-idor', 'v2');
    assert.notEqual(v1, v2);
    // Rotating one lab's keyVersion must not affect another lab
    assert.equal(labSecret('master-alpha', 'ch02-xss'), FIXED_VECTORS[2].secret);
  });

  it('FLG-004 / FLG-009: 5 fixed flag vectors match identically', () => {
    for (const v of FIXED_VECTORS) {
      assert.equal(flagFor(v.secret, v.uid), v.flag);
    }
  });

  it('FLG-010: two different uids on the same lab produce distinct flags', () => {
    const s = labSecret('master-alpha', 'ch01-orders-idor');
    assert.notEqual(flagFor(s, 'student_a'), flagFor(s, 'student_b'));
  });

  it('FLG-011: same uid on two different labs produces distinct flags', () => {
    const s1 = labSecret('master-alpha', 'ch01-orders-idor');
    const s2 = labSecret('master-alpha', 'ch01-admin-access');
    assert.notEqual(flagFor(s1, 'student_a'), flagFor(s2, 'student_a'));
  });

  it('FLG-012: changing MASTER_SECRET invalidates/changes every derived flag', () => {
    const labs = ['ch01-orders-idor', 'ch01-admin-access', 'ch05-api-docs'];
    const uids = ['u_1', 'u_2', 'u_3'];
    for (const lab of labs) {
      for (const uid of uids) {
        const fOld = flagFor(labSecret('master-old-secret-aaaaaaaaaaaaaaaa', lab), uid);
        const fNew = flagFor(labSecret('master-new-secret-bbbbbbbbbbbbbbbb', lab), uid);
        assert.notEqual(fOld, fNew);
      }
    }
  });

  it('FLG-014: flag derivation performance is well below bottleneck threshold', () => {
    const secret = labSecret('perf-master-secret-0123456789abcdef', 'ch01-orders-idor');
    const iterations = 5000;
    const t0 = performance.now();
    for (let i = 0; i < iterations; i++) {
      flagFor(secret, `user_${i}`);
    }
    const elapsedMs = performance.now() - t0;
    assert.ok(
      elapsedMs < 2000,
      `Expected ${iterations} flag derivations under 2000ms, took ${elapsedMs.toFixed(1)}ms`,
    );
  });
});

describe('FLG derived secondary values (FLG-005, FLG-028..031)', () => {
  const secret = labSecret('secondary-master-secret-0123456789ab', 'ch01-orders-idor');

  it('FLG-005: different labels yield different derived values', () => {
    assert.notEqual(derive(secret, 'path', 'u1'), derive(secret, 'apikey', 'u1'));
    assert.notEqual(derive(secret, 'victim', 'u1'), derive(secret, 'victim', 'u2'));
  });

  it('FLG-028: deriveInternalPath differs per user and is deterministic', () => {
    const p1 = deriveInternalPath(secret, 'u1', 'diag');
    const p2 = deriveInternalPath(secret, 'u2', 'diag');
    assert.ok(p1.startsWith('/diag-'));
    assert.equal(p1, deriveInternalPath(secret, 'u1', 'diag'));
    assert.notEqual(p1, p2);
  });

  it('FLG-029: deriveApiKey differs per user and is deterministic', () => {
    const k1 = deriveApiKey(secret, 'u1');
    const k2 = deriveApiKey(secret, 'u2');
    assert.ok(k1.startsWith('t2a_lab_'));
    assert.equal(k1, deriveApiKey(secret, 'u1'));
    assert.notEqual(k1, k2);
  });

  it('FLG-030: deriveVictimRecordId differs per user, stays in bounds, and is stable', () => {
    const id1 = deriveVictimRecordId(secret, 'u1', 'order', 1000, 9999);
    const id2 = deriveVictimRecordId(secret, 'u2', 'order', 1000, 9999);
    assert.ok(id1 >= 1000 && id1 <= 9999);
    assert.ok(id2 >= 1000 && id2 <= 9999);
    assert.equal(id1, deriveVictimRecordId(secret, 'u1', 'order', 1000, 9999));
    assert.notEqual(id1, id2);
  });

  it('FLG-031: deriveHiddenAdminEndpoint differs per user and is deterministic', () => {
    const e1 = deriveHiddenAdminEndpoint(secret, 'u1');
    const e2 = deriveHiddenAdminEndpoint(secret, 'u2');
    assert.ok(e1.startsWith('/admin-'));
    assert.equal(e1, deriveHiddenAdminEndpoint(secret, 'u1'));
    assert.notEqual(e1, e2);
  });
});

describe('FLG verification, normalization, timing-safety & detection (FLG-015..020)', () => {
  const master = 'verify-master-secret-0123456789abcdef';
  const prevMaster = 'previous-master-secret-0123456789abcd';
  const labA = 'ch01-orders-idor';
  const labB = 'ch01-admin-access';

  it('FLG-015 / FLG-016 / FLG-019: verifyFlag, safeEqual, normalizeFlag & rotation grace window', () => {
    const expected = flagFor(labSecret(master, labA), 'u_alice');
    assert.equal(normalizeFlag(` \t\n\u200B${expected}\uFEFF \r\n`), expected);
    assert.equal(verifyFlag(master, labA, 'u_alice', `  ${expected}\n`), true);
    assert.equal(
      verifyFlagWithLabSecret(labSecret(master, labA), 'u_alice', ` ${expected} `),
      true,
    );
    assert.equal(verifyFlag(master, labA, 'u_alice', 'FLAG{00000000000000000000}'), false);
    assert.equal(safeEqual('abc', 'abc'), true);
    assert.equal(safeEqual('abc', 'abcd'), false);

    // Rotation grace window via previousMasters
    const oldFlag = flagFor(labSecret(prevMaster, labA), 'u_alice');
    assert.equal(verifyFlag(master, labA, 'u_alice', oldFlag), false);
    assert.equal(
      verifyFlag(master, labA, 'u_alice', oldFlag, { previousMasters: [prevMaster] }),
      true,
    );
  });

  it('FLG-017 / FLG-018: detectCrossUserFlag and detectCrossLabFlag identify mismatches', () => {
    const secA = labSecret(master, labA);
    const secB = labSecret(master, labB);
    const peerFlag = flagFor(secA, 'u_bob');
    const otherLabFlag = flagFor(secB, 'u_alice');

    assert.equal(
      detectCrossUserFlag(secA, 'u_alice', ['u_alice', 'u_bob', 'u_carol'], peerFlag),
      'u_bob',
    );
    assert.equal(detectCrossUserFlag(secA, 'u_bob', ['u_alice', 'u_bob'], peerFlag), null);
    assert.equal(detectCrossLabFlag(master, 'u_alice', labA, [labA, labB], otherLabFlag), labB);
    assert.equal(detectCrossLabFlag(master, 'u_alice', labA, [labA, labB], 'not-a-flag'), null);
  });
});

describe('FLG portal integration: anti-oracle, cross-user/cross-lab & log redaction (FLG-017..025)', () => {
  const MASTER = 'portal-flg-master-secret-0123456789ab';
  const LAB_A = 'ch01-orders-idor';
  const LAB_B = 'ch01-admin-access';
  let srv: Server;
  let base: string;
  let store: MemoryStore;

  const login = async (code: string) => {
    const c = new Client(base);
    const r = await c.post('/api/login', { code });
    assert.equal(r.status, 200);
    return c;
  };

  before(() => {
    store = new MemoryStore();
    const cfg = loadConfig({
      MASTER_SECRET: MASTER,
      ALLOW_UNVERIFIED: '1',
      HEALTH_FILE: '/nonexistent',
      LAB_URL_TEMPLATE: 'http://lab.test',
      INVITES: 'a:u_a:An,b:u_b:Bình,t:u_t:Staff:staff',
    } as NodeJS.ProcessEnv);
    srv = createApp(cfg, store).listen(0);
    const addr = srv.address();
    assert.ok(addr && typeof addr === 'object');
    base = `http://127.0.0.1:${addr.port}`;
  });

  after(() => srv.close());

  it('FLG-019: whitespace around a valid flag still solves the lab', async () => {
    const b = await login('b');
    const flagB = flagFor(labSecret(MASTER, LAB_A), 'u_b');
    const res = await b.post(`/api/labs/${LAB_A}/submit`, { flag: `  \t${flagB}\n ` });
    assert.equal(res.status, 200);
    assert.deepEqual(res.json(), { correct: true, solved: true });
  });

  it('FLG-017 / FLG-018 / FLG-020: wrong flag, peer flag, and cross-lab flag return identical responses', async () => {
    const a = await login('a');
    const wrongFlag = 'FLAG{00000000000000000000}';
    const peerFlag = flagFor(labSecret(MASTER, LAB_A), 'u_b');
    const crossLabFlag = flagFor(labSecret(MASTER, LAB_B), 'u_a');

    const rWrong = await a.post(`/api/labs/${LAB_A}/submit`, { flag: wrongFlag });
    const rPeer = await a.post(`/api/labs/${LAB_A}/submit`, { flag: peerFlag });
    const rCrossLab = await a.post(`/api/labs/${LAB_A}/submit`, { flag: crossLabFlag });

    assert.equal(rWrong.status, 200);
    assert.equal(rPeer.status, 200);
    assert.equal(rCrossLab.status, 200);
    // Identical response body for all three failure cases (zero oracle leak)
    assert.deepEqual(rWrong.json(), { correct: false, solved: false });
    assert.deepEqual(rPeer.json(), { correct: false, solved: false });
    assert.deepEqual(rCrossLab.json(), { correct: false, solved: false });

    // Cross-user recorded silently in reviewQueue
    const reviews = await store.listReviews();
    assert.equal(reviews.length, 1);
    assert.equal(reviews[0].uid, 'u_a');
    assert.equal(reviews[0].ownerUid, 'u_b');

    // Cross-lab and cross-user annotated internally on submissions
    const subs = await store.listSubmissions({ uid: 'u_a', labId: LAB_A });
    const peerSub = subs.find((s) => s.value === peerFlag);
    const crossLabSub = subs.find((s) => s.value === crossLabFlag);
    assert.equal(peerSub?.mismatchReason, 'other_user');
    assert.equal(crossLabSub?.mismatchReason, 'wrong_lab');
    assert.equal(crossLabSub?.matchedLabId, LAB_B);
  });

  it('FLG-024 / FLG-025: flag values are redacted by helper and never written to portal console logs', async () => {
    const sampleFlag = flagFor(labSecret(MASTER, LAB_A), 'u_a');
    assert.equal(
      redactFlags(`error submitting ${sampleFlag} for u_a`),
      'error submitting FLAG{[REDACTED]} for u_a',
    );
    assert.equal(
      redactSecrets(`secret=${MASTER} flag=${sampleFlag}`, [MASTER]),
      'secret=[REDACTED] flag=FLAG{[REDACTED]}',
    );

    const captured: string[] = [];
    const origLog = console.log;
    const origErr = console.error;
    const origWarn = console.warn;
    console.log = (...args: unknown[]) => captured.push(args.map(String).join(' '));
    console.error = (...args: unknown[]) => captured.push(args.map(String).join(' '));
    console.warn = (...args: unknown[]) => captured.push(args.map(String).join(' '));
    try {
      const a = await login('a');
      const r = await a.post(`/api/labs/${LAB_A}/submit`, { flag: sampleFlag });
      assert.equal(r.status, 200);
      assert.equal(r.json().correct, true);
    } finally {
      console.log = origLog;
      console.error = origErr;
      console.warn = origWarn;
    }
    const allLogs = captured.join('\n');
    assert.equal(
      allLogs.includes(sampleFlag),
      false,
      'Submitted flag must never appear in console logs',
    );
    assert.equal(
      allLogs.includes(MASTER),
      false,
      'MASTER_SECRET must never appear in console logs',
    );
  });
});

describe('FLG runtime isolation, Class B env, CLI & CI checks (FLG-021, FLG-023, FLG-034..042)', () => {
  it('FLG-021: lab-shop server refuses to start when MASTER_SECRET is accidentally injected', () => {
    const res = spawnSync(process.execPath, ['--import', 'tsx', 'apps/lab-shop/server.ts'], {
      env: {
        ...process.env,
        MASTER_SECRET: 'accidentally-leaked-master-secret-0000',
        LAB_ID: 'ch01-orders-idor',
        LAB_SECRET: labSecret('accidentally-leaked-master-secret-0000', 'ch01-orders-idor'),
      },
      encoding: 'utf8',
      timeout: 15000,
    });
    assert.notEqual(res.status, 0);
    assert.match(res.stderr, /FLG-021/);
  });

  it('FLG-023: Class B Orchestrator passes exact per-user derived FLAG via container env', async () => {
    const master = 'class-b-master-secret-0123456789abcd';
    const labId = 'ch08-cmdi-sandbox';
    const uid = 'u_learner_7';
    const expectedFlag = flagFor(labSecret(master, labId), uid);
    const orch = new Orchestrator();
    const res = await orch.launch({ uid, labId, flag: expectedFlag });
    assert.equal(res.state, 'ready');
    assert.equal(res.instance.env.FLAG, expectedFlag);
    assert.equal(res.instance.env.TENANT_UID, uid);
    assert.equal(res.instance.env.MASTER_SECRET, undefined);
  });

  it('FLG-034 / FLG-035 / FLG-036 / FLG-039 / FLG-040: automated flag security scan passes on repo', () => {
    const issues = runAllFlagSecurityChecks(process.cwd());
    assert.deepEqual(issues, []);
  });

  it('FLG-041 / FLG-042: staff flag CLI computes/verifies flags and audit-logs without leaking values', () => {
    const dir = mkdtempSync(join(tmpdir(), 'flag-cli-'));
    const auditLogPath = join(dir, 'audit.jsonl');
    const master = 'staff-cli-master-secret-0123456789ab';
    try {
      const comp = runFlagCli({
        action: 'compute',
        labId: 'ch01-orders-idor',
        uid: 'u_student_99',
        operator: 'staff_an',
        reason: 'Ticket #412 learner flag verification',
        masterSecret: master,
        auditLogPath,
      });
      const expected = flagFor(labSecret(master, 'ch01-orders-idor'), 'u_student_99');
      assert.equal(comp.output, expected);

      const ver = runFlagCli({
        action: 'verify',
        labId: 'ch01-orders-idor',
        uid: 'u_student_99',
        flag: comp.output,
        operator: 'staff_an',
        reason: 'Ticket #412 confirm submission',
        masterSecret: master,
        auditLogPath,
      });
      assert.equal(ver.valid, true);
      assert.equal(ver.output, 'VALID');

      const logContent = readFileSync(auditLogPath, 'utf8');
      const lines = logContent
        .trim()
        .split('\n')
        .map((l) => JSON.parse(l));
      assert.equal(lines.length, 2);
      assert.equal(lines[0].operator, 'staff_an');
      assert.equal(lines[0].targetUid, 'u_student_99');
      assert.equal(lines[0].labId, 'ch01-orders-idor');
      assert.equal(lines[0].action, 'compute');
      assert.ok(lines[0].ts);
      // Audit log must NEVER leak the computed flag or MASTER_SECRET
      assert.equal(logContent.includes(expected), false);
      assert.equal(logContent.includes(master), false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
