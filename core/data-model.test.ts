import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { flagFor, labSecret } from './crypto.ts';
import { emptyProgress } from './hints.ts';
import { MIGRATIONS, pruneRetentionData, runStoreMigrations } from './migrations.ts';
import {
  C,
  QuoteRequestSchema,
  ROOT_COLLECTIONS,
  SCHEMA_VERSION,
  bookmarkDocId,
  certificateDocId,
  docPath,
  identityDocId,
  normalizeTimestamp,
  nowMs,
  progressDocId,
} from './schema.ts';
import { MemoryStore } from './store.ts';
import {
  ActivityEventSchema,
  ApiTokenSchema,
  AuditLogSchema,
  BookmarkSchema,
  CertificateSchema,
  CommunityWriteupSchema,
  ExamAttemptSchema,
  FlagIndexSchema,
  InviteRecordSchema,
  MissionClaimSchema,
  NoteRecordSchema,
  OrgInviteSchema,
  PlatformStateSchema,
  ProgressSchema,
  ReviewSchema,
  SchemaMetaSchema,
  SeasonSchema,
  StoredProgressSchema,
  SubmissionSchema,
  TopicProgressRecordSchema,
  UserSchema,
  UserSessionSchema,
  parseDoc,
  parseDocList,
  serializeDoc,
} from './store-codec.ts';

const REPO_ROOT = join(import.meta.dirname, '..');

describe('DAT-002..015: Schema v5 constants, paths, composite IDs & timestamps', () => {
  it('declares all 28 Schema v5 root collections and never declares a flags collection', () => {
    assert.equal(SCHEMA_VERSION, 5);
    assert.equal(ROOT_COLLECTIONS.length, 28);
    assert.ok((ROOT_COLLECTIONS as readonly string[]).includes('account_deletions'));
    assert.equal((ROOT_COLLECTIONS as readonly string[]).includes('flags'), false);
    for (const col of ROOT_COLLECTIONS) {
      assert.ok(
        Object.values(C).includes(col as never),
        `ROOT_COLLECTIONS entry "${col}" must be declared in C`,
      );
    }
  });

  it('generates deterministic composite IDs and centralized document paths', () => {
    assert.equal(progressDocId('u_alice', 'ch01-orders-idor'), 'u_alice_ch01-orders-idor');
    assert.equal(bookmarkDocId('u_alice', 'ch01-orders-idor'), 'u_alice_ch01-orders-idor');
    assert.equal(certificateDocId('u_alice', 'owasp-core'), 'u_alice_owasp-core');
    assert.equal(identityDocId('google.com', 'fb123'), 'google.com_fb123');

    assert.equal(docPath.user('u1'), 'users/u1');
    assert.equal(docPath.progress('u1', 'lab1'), 'progress/u1_lab1');
    assert.equal(docPath.notes('u1', 'lab1'), 'progress/u1_lab1/notes');
    assert.equal(docPath.bookmark('u1', 'lab1'), 'bookmarks/u1_lab1');
    assert.equal(docPath.certificate('u1', 'path1'), 'certificates/u1_path1');
    assert.equal(docPath.apiToken('tok1'), 'api_tokens/tok1');
    assert.equal(docPath.session('sess1'), 'sessions/sess1');
    assert.equal(docPath.identity('google.com_1'), 'identities/google.com_1');
    assert.equal(docPath.inviteClaim('abc'), 'inviteClaims/abc');
    assert.equal(docPath.invite('code1'), 'invites/code1');
    assert.equal(docPath.rate('login_1'), 'rate/login_1');
    assert.equal(docPath.meta(), 'meta/schema');
    assert.equal(docPath.auditLog('log1'), 'audit_logs/log1');
    assert.equal(docPath.season('s1'), 'seasons/s1');
    assert.equal(docPath.examAttempt('exam_1'), 'exam_attempts/exam_1');
    assert.equal(
      docPath.missionClaim('u1', '2026-12-17', 'daily-solve'),
      'mission_claims/u1_2026-12-17_daily-solve',
    );
    assert.equal(docPath.communityWriteup('cw-1'), 'community_writeups/cw-1');
    assert.equal(docPath.topicProgress('u1'), 'topic_progress/u1');
    assert.equal(docPath.platformState('maintenance_state'), 'platform_state/maintenance_state');
    assert.equal(docPath.flagIndex('a'.repeat(64)), `flag_index/${'a'.repeat(64)}`);
    assert.equal(docPath.entitlement('ent_1'), 'entitlements/ent_1');
    assert.equal(docPath.organization('org_1'), 'organizations/org_1');
    assert.equal(docPath.orgInvite('oinv_1'), 'org_invites/oinv_1');
    assert.equal(docPath.quoteRequest('qreq_1'), 'quote_requests/qreq_1');
    assert.equal(docPath.processedWebhook('evt_1'), 'processed_webhooks/evt_1');
  });

  it('normalizes timestamps consistently into Unix epoch milliseconds (DAT-015)', () => {
    const t = nowMs();
    assert.ok(Number.isInteger(t) && t > 1_700_000_000_000);
    assert.equal(normalizeTimestamp(1_700_000_000_123.9), 1_700_000_000_123);
    assert.equal(normalizeTimestamp(new Date(1_700_000_000_000)), 1_700_000_000_000);
    assert.equal(
      normalizeTimestamp('2026-01-01T00:00:00.000Z'),
      Date.parse('2026-01-01T00:00:00.000Z'),
    );
    assert.equal(normalizeTimestamp({ toMillis: () => 1_700_000_000_555 }), 1_700_000_000_555);

    assert.equal(normalizeTimestamp(-1), null);
    assert.equal(normalizeTimestamp(Number.NaN), null);
    assert.equal(normalizeTimestamp('not-a-date'), null);
    assert.equal(normalizeTimestamp(null), null);
  });
});

describe('DAT-011 / DAT-014 / DAT-027 / DAT-028: Strict Zod codecs & oversized/type rejection', () => {
  it('validates and serializes every Schema v4 document type cleanly', () => {
    const now = nowMs();
    assert.ok(
      UserSchema.safeParse({
        id: 'u1',
        name: 'Alice',
        role: 'student',
        createdAt: now,
        invitedBy: 'u_staff',
        rulesAcceptedAt: now,
        rulesVersion: '2026-01',
      }).success,
    );
    assert.ok(
      StoredProgressSchema.safeParse({
        uid: 'u1',
        labId: 'ch01-orders-idor',
        updatedAt: now,
        firstOpenAt: now,
        activeMinutes: 12,
        wrongSubmits: 2,
      }).success,
    );
    assert.ok(
      NoteRecordSchema.safeParse({ text: 'Tried ID 1001\nTried ID 1002\nFound IDOR', ts: now })
        .success,
    );
    const sampleFlag = flagFor(
      labSecret('unit-test-secret-0123456789abcdef', 'ch01-orders-idor'),
      'u1',
    );
    assert.ok(
      SubmissionSchema.safeParse({
        uid: 'u1',
        labId: 'ch01-orders-idor',
        value: sampleFlag,
        correct: true,
        ts: now,
      }).success,
    );
    assert.ok(
      ReviewSchema.safeParse({
        uid: 'u1',
        labId: 'ch01-orders-idor',
        value: sampleFlag,
        ownerUid: 'u2',
        ts: now,
      }).success,
    );
    assert.ok(
      ActivityEventSchema.safeParse({ uid: 'u1', type: 'solve', labId: 'ch01', ts: now }).success,
    );
    assert.ok(
      AuditLogSchema.safeParse({
        uid: 'u_staff',
        action: 'admin_update_role',
        targetId: 'u1',
        metadata: { from: 'student', to: 'staff' },
        createdAt: now,
      }).success,
    );
    assert.ok(
      InviteRecordSchema.safeParse({
        code: 'inv-abc123',
        uid: 'u_new',
        name: 'New Learner',
        role: 'student',
        singleUse: true,
        expiresAt: now + 3600_000,
        createdAt: now,
        createdBy: 'u_staff',
      }).success,
    );
    assert.ok(BookmarkSchema.safeParse({ uid: 'u1', labId: 'ch01', createdAt: now }).success);
    assert.ok(
      CertificateSchema.safeParse({
        id: 'T2A-OWASP-12345678',
        uid: 'u1',
        pathId: 'owasp-core',
        pathTitle: 'OWASP Core',
        issuedAt: now,
        solvedLabIds: ['ch01-orders-idor'],
      }).success,
    );
    assert.ok(
      ApiTokenSchema.safeParse({
        id: 'tok_1',
        uid: 'u1',
        name: 'CLI',
        prefix: 'try2at_abcd123',
        tokenHash: 'a'.repeat(64),
        scopes: ['read:labs'],
        createdAt: now,
        revoked: false,
      }).success,
    );
    assert.ok(
      UserSessionSchema.safeParse({
        id: 'sess_1',
        uid: 'u1',
        userAgent: 'Mozilla/5.0',
        ipHash: 'b'.repeat(24),
        createdAt: now,
        lastSeenAt: now,
        revoked: false,
      }).success,
    );
    assert.ok(
      SeasonSchema.safeParse({
        id: '2026-q1',
        title: 'Season 1',
        startsAt: now,
        endsAt: now + 86_400_000,
        active: true,
      }).success,
    );
    assert.ok(
      SchemaMetaSchema.safeParse({
        version: SCHEMA_VERSION,
        collections: [...ROOT_COLLECTIONS],
        updatedAt: now,
        appliedMigrations: [{ id: '001', description: 'init', appliedAt: now }],
      }).success,
    );
    assert.ok(
      ExamAttemptSchema.safeParse({
        id: 'exam_tcwa_1234',
        uid: 'u1',
        tierId: 'tcwa',
        tierCode: 'TCWA',
        tierTitle: 'Try2AT Certified Web Associate (TCWA)',
        durationMinutes: 45,
        status: 'in_progress',
        startedAt: now,
        expiresAt: now + 45 * 60_000,
        finishedAt: null,
        durationSeconds: null,
        scorePct: 0,
        certificateId: null,
        stages: [
          {
            stageIndex: 0,
            label: 'Stage 1 — Live Target',
            labId: 'ch01-orders-idor',
            launched: false,
            solved: false,
            solvedAt: null,
            attempts: 0,
          },
        ],
      }).success,
    );
    assert.ok(
      MissionClaimSchema.safeParse({
        id: 'u1_2026-12-17_daily-solve',
        uid: 'u1',
        periodKey: '2026-12-17',
        missionId: 'daily-solve',
        rewardXp: 50,
        claimedAt: now,
      }).success,
    );
    assert.ok(
      CommunityWriteupSchema.safeParse({
        id: 'cw-1',
        uid: 'u1',
        labId: 'ch01-orders-idor',
        title: 'Clean IDOR Audit Notes',
        content: 'Detailed remediation steps for horizontal access control.',
        status: 'approved',
        upvoterUids: ['u1'],
        createdAt: now,
        updatedAt: now,
      }).success,
    );
    assert.ok(
      TopicProgressRecordSchema.safeParse({
        uid: 'u1',
        topics: { 'access-control': { read: true, readAt: now, quizMastered: true } },
        updatedAt: now,
      }).success,
    );
    assert.ok(
      PlatformStateSchema.safeParse({
        key: 'maintenance_state',
        value: { enabled: false, message: '' },
        updatedAt: now,
      }).success,
    );
    assert.ok(
      FlagIndexSchema.safeParse({
        hash: 'a'.repeat(64),
        uid: 'u1',
        labId: 'ch01-orders-idor',
        createdAt: now,
      }).success,
    );
    assert.equal(
      FlagIndexSchema.safeParse({
        hash: sampleFlag,
        uid: 'u1',
        labId: 'ch01-orders-idor',
        createdAt: now,
      }).success,
      false,
      'FlagIndexSchema must strictly reject plaintext flags',
    );
    assert.ok(
      OrgInviteSchema.safeParse({
        id: 'oinv_1',
        orgId: 'org_1',
        orgName: 'Acme Sec',
        email: 'member@acme.test',
        role: 'member',
        invitedBy: 'u_owner',
        status: 'pending',
        createdAt: now,
        expiresAt: now + 7 * 86_400_000,
      }).success,
    );
    assert.ok(
      QuoteRequestSchema.safeParse({
        id: 'qreq_1',
        uid: 'u1',
        orgName: 'Acme Sec',
        contactEmail: 'security@acme.test',
        seats: 50,
        status: 'pending',
        createdAt: now,
      }).success,
    );

    const serialized = serializeDoc(UserSchema, {
      id: 'u1',
      name: 'Alice',
      role: 'student',
      bio: undefined,
    });
    assert.equal('bio' in serialized, false);
  });

  it('rejects oversized fields, wrong types, negative counters, and unknown roles', () => {
    const origErr = console.error;
    const errors: unknown[][] = [];
    console.error = (...args: unknown[]) => errors.push(args);
    try {
      // Oversized user name / bio (DAT-027)
      assert.equal(
        parseDoc(UserSchema, { id: 'u1', name: 'A'.repeat(200), role: 'student' }, 'users/big'),
        null,
      );
      assert.equal(
        parseDoc(
          UserSchema,
          { id: 'u1', name: 'Ok', role: 'student', bio: 'B'.repeat(600) },
          'users/bio',
        ),
        null,
      );
      // Invalid role injection (DAT-028 / AUT-038)
      assert.equal(
        parseDoc(UserSchema, { id: 'u1', name: 'Ok', role: 'superadmin' }, 'users/role'),
        null,
      );
      // Negative progress counters / float wrongSubmits
      assert.equal(
        parseDoc(ProgressSchema, { activeMinutes: -5, wrongSubmits: 0 }, 'progress/neg'),
        null,
      );
      assert.equal(
        parseDoc(ProgressSchema, { activeMinutes: 1, wrongSubmits: 1.5 }, 'progress/float'),
        null,
      );
      // Oversized note (above the 16,384-character storage limit)
      assert.equal(
        parseDoc(NoteRecordSchema, { text: 'x'.repeat(16385), ts: nowMs() }, 'notes/huge'),
        null,
      );
      // Malformed invites dropped cleanly in parseDocList
      const goodInvites = parseDocList(
        InviteRecordSchema,
        [
          {
            code: 'ok',
            uid: 'u1',
            name: 'A',
            role: 'student',
            createdAt: 1000,
            createdBy: 'staff',
          },
          { code: '', uid: 'u2', name: 'B', role: 'admin', createdAt: 'bad', createdBy: 'staff' },
        ],
        'invites',
      );
      assert.equal(goodInvites.length, 1);
      assert.equal(goodInvites[0].code, 'ok');
      assert.ok(errors.length >= 6);
    } finally {
      console.error = origErr;
    }
  });
});

describe('DAT-017..050: Static verification of firestore.rules & firestore.indexes.json', () => {
  it('verifies firestore.rules explicitly denies client access on all 28 Schema v5 collections, notes, and deny-by-default catch-all', () => {
    const rules = readFileSync(join(REPO_ROOT, 'firestore.rules'), 'utf8');
    assert.match(rules, /rules_version\s*=\s*'2'/);
    for (const col of ROOT_COLLECTIONS) {
      assert.ok(
        rules.includes(`match /${col}/`),
        `firestore.rules must explicitly declare match block for /${col}/`,
      );
    }
    assert.ok(
      rules.includes('match /notes/{noteId}'),
      'firestore.rules must cover progress/*/notes',
    );
    assert.ok(
      rules.includes('match /{document=**}'),
      'firestore.rules must include catch-all fallback covering all Schema v5 collections',
    );
    assert.equal(
      /allow\s+(read|write|get|list|create|update|delete)\s*:\s*if\s+(true|request\.)/i.test(rules),
      false,
      'Admin-SDK-only firestore.rules must never allow direct client reads or writes',
    );
  });

  it('verifies firestore.indexes.json declares required composite indexes and TTL/single-field overrides', () => {
    const raw = JSON.parse(readFileSync(join(REPO_ROOT, 'firestore.indexes.json'), 'utf8')) as {
      indexes: Array<{ collectionGroup: string; fields: Array<{ fieldPath: string }> }>;
      fieldOverrides: Array<{ collectionGroup: string; fieldPath: string; ttl?: boolean }>;
    };
    assert.ok(Array.isArray(raw.indexes) && raw.indexes.length >= 15);
    const hasIndex = (col: string, fields: string[]) =>
      raw.indexes.some(
        (idx) =>
          idx.collectionGroup === col &&
          idx.fields.length === fields.length &&
          idx.fields.every((f, i) => f.fieldPath === fields[i]),
      );

    assert.ok(hasIndex('progress', ['uid', 'solvedAt']));
    assert.ok(hasIndex('progress', ['uid', 'updatedAt']));
    assert.ok(hasIndex('submissions', ['uid', 'ts']));
    assert.ok(hasIndex('submissions', ['uid', 'labId', 'ts']));
    assert.ok(hasIndex('events', ['uid', 'ts']));
    assert.ok(hasIndex('audit_logs', ['uid', 'createdAt']));
    assert.ok(hasIndex('api_tokens', ['uid', 'revoked', 'createdAt']));
    assert.ok(hasIndex('sessions', ['uid', 'revoked', 'lastSeenAt']));
    assert.ok(hasIndex('users', ['leaderboardOptIn', 'xp']));
    assert.ok(hasIndex('org_invites', ['email', 'status', 'createdAt']));
    assert.ok(hasIndex('org_invites', ['orgId', 'createdAt']));
    assert.ok(hasIndex('quote_requests', ['uid', 'createdAt']));
    assert.ok(hasIndex('quote_requests', ['status', 'createdAt']));

    assert.ok(
      raw.fieldOverrides.some(
        (o) => o.collectionGroup === 'rate' && o.fieldPath === 'expireAt' && o.ttl === true,
      ),
      'rate.expireAt TTL override must be configured',
    );
    assert.ok(
      raw.fieldOverrides.some(
        (o) => o.collectionGroup === 'api_tokens' && o.fieldPath === 'tokenHash',
      ),
    );
    assert.ok(
      raw.fieldOverrides.some(
        (o) => o.collectionGroup === 'users' && o.fieldPath === 'handleLower',
      ),
    );
  });
});

describe('DAT-051..055: Idempotent migrations, retention pruning, full export & GDPR deletion', () => {
  it('runs migrations in dry-run without mutating data, applies once, and is idempotent on re-run', async () => {
    const store = new MemoryStore();
    // Seed legacy records bypassing normalization
    store.d.users['u_legacy'] = {
      id: 'u_legacy',
      name: 'Legacy User',
      role: 'student',
      handle: 'Legacy_Handle',
      showOnLeaderboard: true,
    };
    store.d.progress[progressDocId('u_legacy', 'ch01-orders-idor')] = {
      uid: 'u_legacy',
      labId: 'ch01-orders-idor',
      firstOpenAt: 1000,
      activeMinutes: 5,
      wrongSubmits: 1,
    };

    // Dry-run does not mutate
    const dry = await runStoreMigrations(store, { dryRun: true });
    assert.equal(dry.dryRun, true);
    assert.equal(dry.appliedMigrations.length, 0);
    assert.equal(dry.steps.length, MIGRATIONS.length);
    assert.ok(dry.steps.some((s) => s.updated > 0));
    assert.equal(store.d.users['u_legacy'].createdAt, undefined);
    assert.equal(store.d.users['u_legacy'].handleLower, undefined);

    // Apply migrations
    const first = await runStoreMigrations(store, { dryRun: false });
    assert.equal(first.appliedMigrations.length, MIGRATIONS.length);
    assert.ok(typeof store.d.users['u_legacy'].createdAt === 'number');
    assert.equal(store.d.users['u_legacy'].handleLower, 'legacy_handle');
    assert.equal(store.d.users['u_legacy'].leaderboardOptIn, true);
    assert.equal((await store.getProgress('u_legacy', 'ch01-orders-idor')).lastActivityAt, 1000);

    // Re-running with applied history skips every migration
    const second = await runStoreMigrations(store, {
      dryRun: false,
      applied: first.appliedMigrations,
    });
    assert.ok(second.steps.every((s) => s.skipped));

    // Re-running even WITHOUT applied history makes zero updates (true idempotency)
    const forcedRerun = await runStoreMigrations(store, { dryRun: false, applied: [] });
    assert.ok(forcedRerun.steps.every((s) => s.updated === 0));
  });

  it('prunes expired submissions with dry-run support while keeping recent ones (DAT-054)', async () => {
    const store = new MemoryStore();
    const now = nowMs();
    const oldTs = now - 120 * 24 * 3600_000;
    await store.addSubmission({
      uid: 'u1',
      labId: 'ch01',
      value: 'sub-old',
      correct: false,
      ts: oldTs,
    });
    await store.addSubmission({
      uid: 'u1',
      labId: 'ch01',
      value: 'sub-new',
      correct: true,
      ts: now,
    });

    const dry = await pruneRetentionData(store, { submissionMaxAgeDays: 90, dryRun: true });
    assert.equal(dry.submissionsPruned, 1);
    assert.equal((await store.listSubmissions({ uid: 'u1' })).length, 2);

    const real = await pruneRetentionData(store, { submissionMaxAgeDays: 90, dryRun: false });
    assert.equal(real.submissionsPruned, 1);
    const remaining = await store.listSubmissions({ uid: 'u1' });
    assert.equal(remaining.length, 1);
    assert.equal(remaining[0].value, 'sub-new');
  });

  it('exports all user collections without tokenHash and deletes all user records cleanly (DAT-055 / AUT-051)', async () => {
    const store = new MemoryStore();
    const now = nowMs();
    await store.putUser({ id: 'u_target', name: 'Target', role: 'student', handle: 'target_u' });
    await store.putUser({ id: 'u_other', name: 'Other', role: 'student', handle: 'other_u' });

    await store.putProgress('u_target', 'ch01-orders-idor', {
      ...emptyProgress(),
      firstOpenAt: now,
      solvedAt: now,
    });
    await store.addNote('u_target', 'ch01-orders-idor', 'my note');
    await store.addSubmission({
      uid: 'u_target',
      labId: 'ch01-orders-idor',
      value: 'sub-a',
      correct: true,
      ts: now,
    });
    await store.addReview({
      uid: 'u_target',
      labId: 'ch01-orders-idor',
      value: 'sub-b',
      ownerUid: 'u_other',
      ts: now,
    });
    await store.addEvent({ uid: 'u_target', type: 'solve', labId: 'ch01-orders-idor', ts: now });
    await store.linkIdentity('google.com_target', 'u_target');
    await store.addBookmark('u_target', 'ch01-orders-idor');
    await store.putCertificate({
      id: 'T2A-TEST-11111111',
      uid: 'u_target',
      pathId: 'owasp-core',
      pathTitle: 'OWASP Core',
      issuedAt: now,
      solvedLabIds: ['ch01-orders-idor'],
    });
    await store.createApiToken({
      id: 'tok_t1',
      uid: 'u_target',
      name: 'My Token',
      prefix: 'try2at_1234567',
      tokenHash: 'f'.repeat(64),
      scopes: ['read:profile'],
      createdAt: now,
      revoked: false,
    });
    await store.recordSession({
      id: 'sess_t1',
      uid: 'u_target',
      userAgent: 'TestAgent',
      createdAt: now,
      lastSeenAt: now,
      revoked: false,
    });

    await store.addSubmission({
      uid: 'u_other',
      labId: 'ch01-orders-idor',
      value: 'sub-other',
      correct: true,
      ts: now,
    });

    const exported = await store.exportUserData('u_target');
    assert.equal(exported.user?.id, 'u_target');
    assert.ok(exported.progress['ch01-orders-idor']?.solvedAt);
    assert.equal(exported.notes['ch01-orders-idor']?.[0], 'my note');
    assert.equal(exported.submissions.length, 1);
    assert.equal(exported.reviews.length, 1);
    assert.equal(exported.events.length, 1);
    assert.deepEqual(exported.identities, ['google.com_target']);
    assert.equal(exported.bookmarks?.length, 1);
    assert.equal(exported.certificates?.length, 1);
    assert.equal(exported.apiTokens?.length, 1);
    assert.equal('tokenHash' in (exported.apiTokens?.[0] ?? {}), false);
    assert.equal(exported.sessions?.length, 1);

    await store.deleteUserData('u_target');
    const afterDelete = await store.exportUserData('u_target');
    assert.equal(afterDelete.user, null);
    assert.deepEqual(afterDelete.progress, {});
    assert.deepEqual(afterDelete.notes, {});
    assert.deepEqual(afterDelete.submissions, []);
    assert.deepEqual(afterDelete.reviews, []);
    assert.deepEqual(afterDelete.events, []);
    assert.deepEqual(afterDelete.identities, []);
    assert.deepEqual(afterDelete.bookmarks, []);
    assert.deepEqual(afterDelete.certificates, []);
    assert.deepEqual(afterDelete.apiTokens, []);
    assert.deepEqual(afterDelete.sessions, []);

    // Other user remains completely intact
    const otherData = await store.exportUserData('u_other');
    assert.equal(otherData.user?.id, 'u_other');
    assert.equal(otherData.submissions.length, 1);
  });
});
