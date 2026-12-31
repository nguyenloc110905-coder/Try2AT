import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmdirSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { emptyProgress } from './hints.ts';
import { MemoryStore, firestoreStore, type PortalStore } from './store.ts';
import { C, docPath, progressDocId } from './schema.ts';
import {
  applyBillingFulfillment,
  applySubscriptionLifecycleEvent,
} from '../apps/portal/billing.ts';

it('recovers an interrupted deletion after the file-backed store restarts', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'try2at-delete-restart-'));
  const file = join(dir, 'store.json');
  try {
    const beforeRestart = new MemoryStore(file);
    await beforeRestart.putUser({ id: 'restart-learner', name: 'Learner', role: 'student' });
    assert.equal((await beforeRestart.beginAccountDeletion('restart-learner')).status, 'started');
    const afterRestart = new MemoryStore(file);
    assert.equal(await afterRestart.isAccountDeletionBlocking('restart-learner'), true);
    assert.equal(
      (await afterRestart.claimAccountDeletionRecovery('restart-learner')).status,
      'started',
    );
    await afterRestart.deleteUserData('restart-learner', { preserveIdentities: true });
    await afterRestart.finishAccountDeletion('restart-learner', true, { recovery: true });
    const afterRecovery = new MemoryStore(file);
    assert.equal(await afterRecovery.getUser('restart-learner'), null);
    await assert.rejects(
      afterRecovery.putUser({ id: 'restart-learner', name: 'Stale', role: 'student' }),
      /already been deleted/,
    );
  } finally {
    if (existsSync(file)) unlinkSync(file);
    rmdirSync(dir);
  }
});

it('remembers a Journal request after a file-backed store restarts', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'try2at-note-retry-'));
  const file = join(dir, 'store.json');
  const requestId = '0123456789abcdef0123456789abcdef';
  try {
    const first = await new MemoryStore(file).addNoteOnce(
      'learner',
      'lab',
      'Saved once',
      requestId,
    );
    const reopened = new MemoryStore(file);
    const retry = await reopened.addNoteOnce('learner', 'lab', 'Saved once', requestId);
    assert.equal(first.status, 'created');
    assert.equal(retry.status, 'existing');
    assert.deepEqual(await reopened.listNotes('learner', 'lab'), ['Saved once']);
  } finally {
    if (existsSync(file)) unlinkSync(file);
    rmdirSync(dir);
  }
});

it('keeps legacy Journal entries visible when a new entry is saved', async () => {
  const store = new MemoryStore();
  store.d.notes['legacy_lab'] = ['An older reflection'];
  await store.addNoteEntry('legacy', 'lab', 'A new reflection');
  assert.deepEqual(
    (await store.listNoteEntries('legacy', 'lab')).map((entry) => entry.text),
    ['An older reflection', 'A new reflection'],
  );
  store.d.notes['legacy_retry_lab'] = ['Another older reflection'];
  await store.addNoteOnce(
    'legacy_retry',
    'lab',
    'Another new reflection',
    '0123456789abcdef0123456789abcdef',
  );
  assert.deepEqual(
    (await store.listNoteEntries('legacy_retry', 'lab')).map((entry) => entry.text),
    ['Another older reflection', 'Another new reflection'],
  );
  store.d.notes['recovered_lab'] = ['Previously hidden', 'Newer note'];
  (store.d.noteEntries ??= {})['recovered_lab'] = [
    {
      id: 'note_newer',
      text: 'Newer note',
      createdAt: 10,
      updatedAt: 10,
      revisions: [{ text: 'Newer note', ts: 10 }],
    },
  ];
  assert.deepEqual(
    (await store.listNoteEntries('recovered', 'lab')).map((entry) => entry.text),
    ['Previously hidden', 'Newer note'],
  );
  await store.updateNoteEntry('recovered', 'lab', 'note_newer', 'Edited newer note', 20);
  assert.deepEqual(await store.listNotes('recovered', 'lab'), [
    'Previously hidden',
    'Edited newer note',
  ]);
});

it('retains migrated legacy notes after restarting the file-backed store', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'try2at-legacy-notes-'));
  const file = join(dir, 'store.json');
  try {
    const store = new MemoryStore(file);
    store.d.notes['learner_lab'] = ['Legacy reflection'];
    await store.addNoteOnce('learner', 'lab', 'New reflection', 'abcdef0123456789abcdef0123456789');
    const reopened = new MemoryStore(file);
    assert.deepEqual(
      (await reopened.listNoteEntries('learner', 'lab')).map((entry) => entry.text),
      ['Legacy reflection', 'New reflection'],
    );
  } finally {
    if (existsSync(file)) unlinkSync(file);
    rmdirSync(dir);
  }
});

// Cùng một bộ kiểm cho mọi bản cài PortalStore. Firestore chỉ chạy khi có emulator.
const impls: [string, () => Promise<PortalStore>][] = [['memory', async () => new MemoryStore()]];
if (process.env.FIRESTORE_EMULATOR_HOST || process.env.FIRESTORE_LIVE === '1')
  impls.push(['firestore', firestoreStore]);

for (const [name, make] of impls) {
  describe(`PortalStore: ${name}`, async () => {
    const s = await make();
    const run = `r${Date.now()}`; // tách dữ liệu giữa các lần chạy trên emulator
    const u = (x: string) => `${run}_${x}`;

    if (name === 'firestore')
      it('exports and deletes orphan notes without touching another learner', async () => {
        const { getFirestore } = await import('firebase-admin/firestore');
        const db = getFirestore();
        const uid = u('legacy-notes');
        const other = `${uid}_other`;
        const lab = 'retired-lab';
        await s.putUser({ id: uid, name: 'Legacy learner', role: 'student' });
        await s.putUser({ id: other, name: 'Other learner', role: 'student' });
        const note = (owner: string) =>
          db.collection(C.notes(progressDocId(owner, lab))).doc('legacy');
        await note(uid).set({ text: 'Legacy private note', ts: 1 });
        await note(other).set({ text: 'Other private note', ts: 2 });
        const partialLab = 'older-lab';
        const partialParent = db.doc(docPath.progress(uid, partialLab));
        await partialParent.set({ labId: partialLab });
        const partialNote = partialParent.collection('notes').doc('partial');
        await partialNote.set({ text: 'Partially indexed note', ts: 3 });
        assert.equal((await db.doc(docPath.progress(uid, lab)).get()).exists, false);
        const exported = await s.exportUserData(uid);
        assert.deepEqual(exported.notes[lab], ['Legacy private note']);
        assert.deepEqual(exported.notes[partialLab], ['Partially indexed note']);
        assert.equal(JSON.stringify(exported).includes('Other private note'), false);
        assert.equal((await s.beginAccountDeletion(uid)).status, 'started');
        await s.deleteUserData(uid);
        assert.equal((await note(uid).get()).exists, false);
        assert.equal((await partialNote.get()).exists, false);
        assert.equal((await partialParent.get()).exists, false);
        assert.equal((await note(other).get()).exists, true);
        await s.finishAccountDeletion(uid, true);
      });

    if (name === 'firestore')
      it('refuses export and deletion when legacy note ownership conflicts', async () => {
        const { getFirestore } = await import('firebase-admin/firestore');
        const db = getFirestore();
        const uid = u('conflicting-notes');
        await s.putUser({ id: uid, name: 'Learner', role: 'student' });
        const parent = db.doc(docPath.progress(uid, 'retired-lab'));
        await parent.set({ uid: 'another-owner', labId: 'retired-lab' });
        const note = parent.collection('notes').doc('legacy');
        await note.set({ text: 'Private note', ts: 1 });
        await assert.rejects(s.exportUserData(uid), /Conflicting legacy note ownership/);
        assert.equal((await s.beginAccountDeletion(uid)).status, 'started');
        await assert.rejects(s.deleteUserData(uid), /Conflicting legacy note ownership/);
        assert.equal((await note.get()).exists, true);
        await s.finishAccountDeletion(uid, false);
      });

    it('deduplicates concurrent Journal retries and isolates their request IDs', async () => {
      assert.ok(s.addNoteOnce, 'store must support safe Journal retries');
      const add = s.addNoteOnce.bind(s);
      const uid = u('note-retry');
      const requestId = 'abcdef0123456789abcdef0123456789';
      const text = 'x'.repeat(5000);
      const results = await Promise.all(
        Array.from({ length: 5 }, () => add(uid, 'lab', text, requestId)),
      );
      assert.equal(results.filter((result) => result.status === 'created').length, 1);
      assert.equal(results.filter((result) => result.status === 'existing').length, 4);
      assert.deepEqual(await s.listNotes(uid, 'lab'), [text]);
      assert.equal((await add(uid, 'lab', 'different', requestId)).status, 'conflict');
      assert.equal(
        (await add(u('other-note-retry'), 'lab', 'other learner', requestId)).status,
        'created',
      );
      assert.equal((await add(uid, 'other-lab', 'other lab', requestId)).status, 'created');
      await assert.rejects(add(uid, 'lab', text, '../bad'), /Invalid note request ID/);
    });

    it('exports and deletes notes saved before any lab progress, and blocks writes during deletion', async () => {
      assert.ok(s.addNoteOnce, 'store must support safe Journal retries');
      for (const method of ['legacy', 'once'] as const) {
        const uid = u(`note-before-progress-${method}`);
        await s.putUser({ id: uid, name: 'Journal learner', role: 'student' });
        const text = `A note saved before progress (${method})`;
        if (method === 'legacy') await s.addNote(uid, 'lab', text);
        else await s.addNoteOnce(uid, 'lab', text, '0123456789abcdef0123456789abcdef');
        const exported = await s.exportUserData(uid);
        assert.deepEqual(exported.notes.lab, [text]);
        assert.equal((await s.beginAccountDeletion(uid)).status, 'started');
        await assert.rejects(s.addNote(uid, 'lab', 'late note'));
        await assert.rejects(
          s.addNoteOnce(uid, 'lab', 'late note', 'abcdef0123456789abcdef0123456789'),
        );
        await s.deleteUserData(uid);
        assert.deepEqual(await s.listNotes(uid, 'lab'), []);
        await s.finishAccountDeletion(uid, true);
        await assert.rejects(s.addNote(uid, 'lab', 'after deletion'));
        await assert.rejects(
          s.addNoteOnce(uid, 'lab', 'after deletion', 'fedcba9876543210fedcba9876543210'),
        );
      }
    });

    it('does not leave a note behind when a save races account deletion', async () => {
      assert.ok(s.addNoteOnce, 'store must support safe Journal retries');
      const uid = u('note-deletion-race');
      await s.putUser({ id: uid, name: 'Race learner', role: 'student' });
      const [deletion, save] = await Promise.allSettled([
        s.beginAccountDeletion(uid),
        s.addNoteOnce(uid, 'lab', 'Concurrent note', 'abcdef0123456789abcdef0123456789'),
      ]);
      assert.equal(deletion.status, 'fulfilled');
      if (deletion.status !== 'fulfilled') return;
      assert.equal(deletion.value.status, 'started');
      if (save.status === 'fulfilled') assert.equal(save.value.status, 'created');
      await s.deleteUserData(uid);
      assert.deepEqual(await s.listNotes(uid, 'lab'), []);
      await s.finishAccountDeletion(uid, true);
      await assert.rejects(
        s.addNoteOnce(uid, 'lab', 'late note', '11111111111111111111111111111111'),
      );
    });

    it('rejects stale organization saves after ownership transfer', async () => {
      const now = Date.now();
      const id = u('org-transfer');
      await s.saveOrganization({
        id,
        name: 'Transfer test',
        slug: id,
        ownerUid: u('owner'),
        seatLimit: 3,
        members: [
          { uid: u('owner'), role: 'owner', joinedAt: now },
          { uid: u('member'), role: 'member', joinedAt: now },
        ],
        cohorts: [],
        assignments: [],
        createdAt: now,
        updatedAt: now,
      });
      const stale = (await s.getOrganization(id))!;
      await s.updateOrganization(id, (current) => {
        const org = current!;
        org.ownerUid = u('member');
        org.members = org.members.map((member) => ({
          ...member,
          role: member.uid === u('member') ? 'owner' : 'manager',
        }));
        return { organization: org, result: undefined };
      });
      await assert.rejects(s.saveOrganization(stale), /ownership changed/);
      assert.equal((await s.getOrganization(id))?.ownerUid, u('member'));
    });

    it('serializes account deletion against organization creation and transfer', async () => {
      const now = Date.now();
      for (const action of ['create', 'transfer'] as const) {
        const target = u(`delete-race-${action}`);
        const owner = u(`current-owner-${action}`);
        const id = u(`org-race-${action}`);
        await s.putUser({ id: target, name: 'Target', role: 'student' });
        const org = {
          id,
          name: 'Race test',
          slug: id,
          ownerUid: action === 'create' ? target : owner,
          seatLimit: 3,
          members: [
            { uid: owner, role: 'owner' as const, joinedAt: now },
            { uid: target, role: 'member' as const, joinedAt: now },
          ],
          cohorts: [],
          assignments: [],
          createdAt: now,
          updatedAt: now,
        };
        if (action === 'transfer') await s.saveOrganization(org);
        const mutation = () =>
          action === 'create'
            ? s.saveOrganization(org)
            : s.updateOrganization(id, (current) => ({
                organization: {
                  ...current!,
                  ownerUid: target,
                  members: current!.members.map((member) => ({
                    ...member,
                    role: member.uid === target ? ('owner' as const) : ('manager' as const),
                  })),
                },
                result: undefined,
              }));
        const [deletion, change] = await Promise.allSettled([
          s.beginAccountDeletion(target),
          mutation(),
        ]);
        assert.equal(deletion.status, 'fulfilled');
        if (deletion.value.status === 'started') {
          assert.equal(change.status, 'rejected');
          assert.notEqual((await s.getOrganization(id))?.ownerUid, target);
          await s.finishAccountDeletion(target, false);
          await mutation();
          assert.equal((await s.getOrganization(id))?.ownerUid, target);
        } else {
          assert.equal(deletion.value.status, 'owns_organizations');
          assert.equal(change.status, 'fulfilled');
          assert.equal((await s.getOrganization(id))?.ownerUid, target);
        }
      }
    });

    it('keeps a deletion fence after the account has been removed', async () => {
      const uid = u('deleted-owner');
      const now = Date.now();
      await s.putUser({ id: uid, name: 'Deleted owner', role: 'student' });
      assert.equal((await s.beginAccountDeletion(uid)).status, 'started');
      await assert.rejects(
        s.putUser({ id: uid, name: 'Concurrent login', role: 'student' }),
        /being deleted/,
      );
      await s.deleteUserData(uid);
      await s.finishAccountDeletion(uid, true);
      await assert.rejects(
        s.putUser({ id: uid, name: 'Stale login', role: 'student' }),
        /already been deleted/,
      );
      await assert.rejects(
        s.saveOrganization({
          id: u('deleted-owner-org'),
          name: 'Stale request',
          slug: u('deleted-owner-org'),
          ownerUid: uid,
          seatLimit: 1,
          members: [{ uid, role: 'owner', joinedAt: now }],
          cohorts: [],
          assignments: [],
          createdAt: now,
          updatedAt: now,
        }),
        /account is being deleted/,
      );
    });

    it('allows retry after a failure occurring after the profile was removed', async () => {
      const uid = u('deletion-retry');
      await s.putUser({ id: uid, name: 'Retry learner', role: 'student' });
      assert.equal((await s.beginAccountDeletion(uid)).status, 'started');
      await s.deleteUserData(uid);
      await s.finishAccountDeletion(uid, false);
      await s.putUser({ id: uid, name: 'Retry learner', role: 'student' });
      assert.equal((await s.beginAccountDeletion(uid)).status, 'started');
      await s.deleteUserData(uid);
      await s.finishAccountDeletion(uid, true);
      assert.equal(await s.getUser(uid), null);
    });

    it('keeps an interrupted deletion fenced during staff recovery and ignores stale worker completion', async () => {
      for (const profileAlreadyRemoved of [false, true]) {
        const uid = u(`interrupted-${profileAlreadyRemoved}`);
        await s.putUser({ id: uid, name: 'Interrupted learner', role: 'student' });
        assert.equal((await s.beginAccountDeletion(uid)).status, 'started');
        if (profileAlreadyRemoved) await s.deleteUserData(uid, { preserveIdentities: true });
        assert.equal((await s.claimAccountDeletionRecovery(uid)).status, 'started');
        await s.finishAccountDeletion(uid, false);
        await assert.rejects(
          s.putUser({ id: uid, name: 'Stale login', role: 'student' }),
          /being deleted/,
        );
        await s.finishAccountDeletion(uid, false, { recovery: true });
        await assert.rejects(
          s.putUser({ id: uid, name: 'Stale login', role: 'student' }),
          /being deleted/,
        );
        assert.equal((await s.claimAccountDeletionRecovery(uid)).status, 'started');
        await s.deleteUserData(uid, { preserveIdentities: true });
        await s.finishAccountDeletion(uid, true, { recovery: true });
        await s.finishAccountDeletion(uid, false);
        await assert.rejects(
          s.putUser({ id: uid, name: 'Stale login', role: 'student' }),
          /already been deleted/,
        );
        assert.equal((await s.claimAccountDeletionRecovery(uid)).status, 'not_found');
      }
    });

    it('does not let staff resume a failed deletion after the learner restored their profile', async () => {
      const uid = u('restored-before-recovery');
      await s.putUser({ id: uid, name: 'Learner', role: 'student' });
      assert.equal((await s.beginAccountDeletion(uid)).status, 'started');
      await s.deleteUserData(uid, { preserveIdentities: true });
      await s.finishAccountDeletion(uid, false);
      await s.putUser({ id: uid, name: 'Restored learner', role: 'student' });
      assert.equal((await s.claimAccountDeletionRecovery(uid)).status, 'profile_exists');
      assert.equal((await s.getUser(uid))?.name, 'Restored learner');
    });

    it('never reopens an account when recovery attempts finish out of order', async () => {
      const uid = u('concurrent-recovery');
      await s.putUser({ id: uid, name: 'Learner', role: 'student' });
      assert.equal((await s.beginAccountDeletion(uid)).status, 'started');
      const claims = await Promise.all([
        s.claimAccountDeletionRecovery(uid),
        s.claimAccountDeletionRecovery(uid),
      ]);
      assert.ok(claims.every((claim) => claim.status === 'started'));
      await s.finishAccountDeletion(uid, false, { recovery: true });
      await assert.rejects(
        s.putUser({ id: uid, name: 'Blocked', role: 'student' }),
        /being deleted/,
      );
      await s.deleteUserData(uid, { preserveIdentities: true });
      await s.finishAccountDeletion(uid, true, { recovery: true });
      await s.finishAccountDeletion(uid, false, { recovery: true });
      await s.finishAccountDeletion(uid, false);
      await assert.rejects(
        s.putUser({ id: uid, name: 'Blocked', role: 'student' }),
        /already been deleted/,
      );
    });

    it('blocks new sessions and identity links while account deletion is fenced', async () => {
      const uid = u('deletion-auth-fence');
      const now = Date.now();
      await s.putUser({ id: uid, name: 'Learner', role: 'student' });
      assert.equal((await s.beginAccountDeletion(uid)).status, 'started');
      assert.equal(await s.isAccountDeletionBlocking(uid), true);
      await assert.rejects(s.linkIdentity(`google.com_${uid}`, uid), /being deleted/);
      await assert.rejects(
        s.recordSession({
          id: u('late-session'),
          uid,
          createdAt: now,
          lastSeenAt: now,
          revoked: false,
        }),
        /being deleted/,
      );
      assert.equal((await s.claimAccountDeletionRecovery(uid)).status, 'started');
      await assert.rejects(s.linkIdentity(`google.com_${uid}`, uid), /being deleted/);
      await s.finishAccountDeletion(uid, false, { recovery: true });
      assert.equal(await s.isAccountDeletionBlocking(uid), true);
    });

    it('retains linked identities for deletion recovery until cleanup succeeds', async () => {
      const uid = u('identity-deletion-retry');
      const identity = `google.com_${u('firebase')}`;
      await s.putUser({ id: uid, name: 'Recovery learner', role: 'student' });
      await s.linkIdentity(identity, uid);
      assert.equal((await s.beginAccountDeletion(uid)).status, 'started');
      await s.deleteUserData(uid, { preserveIdentities: true });
      await s.finishAccountDeletion(uid, false);
      assert.equal(await s.getIdentity(identity), uid);
      assert.equal(await s.canResumeAccountDeletion(uid), true);
      await s.deleteUserIdentities(uid);
      assert.equal(await s.getIdentity(identity), null);
    });

    it('serializes staff recovery against a user signing in again', async () => {
      const uid = u('staff-recovery-race');
      await s.putUser({ id: uid, name: 'Learner', role: 'student' });
      assert.equal((await s.beginAccountDeletion(uid)).status, 'started');
      await s.deleteUserData(uid);
      await s.finishAccountDeletion(uid, false);
      const [recovery, signIn] = await Promise.allSettled([
        s.beginAccountDeletion(uid, { requireMissingUser: true }),
        s.putUser({ id: uid, name: 'Learner', role: 'student' }),
      ]);
      assert.equal(recovery.status, 'fulfilled');
      if (recovery.value.status === 'started') {
        assert.equal(signIn.status, 'rejected');
        assert.equal(await s.getUser(uid), null);
        await s.finishAccountDeletion(uid, false);
      } else {
        assert.equal(recovery.value.status, 'profile_exists');
        assert.equal(signIn.status, 'fulfilled');
      }
    });

    it('user: ghi rồi đọc, không có thì null', async () => {
      assert.equal(await s.getUser(u('nobody')), null);
      await s.putUser({ id: u('a'), name: 'An', role: 'student' });
      const got = (await s.getUser(u('a')))!;
      assert.equal(got.id, u('a'));
      assert.equal(got.name, 'An');
      assert.equal(got.role, 'student');
      assert.ok(got.createdAt! > 0, 'có createdAt');
      assert.ok((await s.listUsers()).some((x) => x.id === u('a')));
    });

    it('exports profile data without MFA secrets while leaving the stored account intact', async () => {
      const uid = u('safe-export');
      await s.putUser({
        id: uid,
        name: 'Export learner',
        role: 'student',
        email: 'learner@example.test',
        mfaEnabled: true,
        mfaEnabledAt: 1234,
        mfaSecret: 'stored-secret',
        mfaPendingSecret: 'pending-secret',
        mfaBackupCodeHashes: ['backup-hash-0123456789'],
      });
      const exported = await s.exportUserData(uid);
      assert.equal(exported.user?.email, 'learner@example.test');
      assert.equal(exported.user?.mfaEnabled, true);
      assert.equal(exported.user?.mfaEnabledAt, 1234);
      for (const field of ['mfaSecret', 'mfaPendingSecret', 'mfaBackupCodeHashes']) {
        assert.equal(Object.hasOwn(exported.user!, field), false, field);
      }
      const stored = await s.getUser(uid);
      assert.equal(stored?.mfaSecret, 'stored-secret');
      assert.equal(stored?.mfaPendingSecret, 'pending-secret');
      assert.deepEqual(stored?.mfaBackupCodeHashes, ['backup-hash-0123456789']);
    });

    it('progress: mặc định rỗng, field undefined không làm hỏng ghi', async () => {
      assert.deepEqual(await s.getProgress(u('a'), 'lab'), emptyProgress());
      await s.putProgress(u('a'), 'lab', {
        ...emptyProgress(),
        firstOpenAt: 5,
        solvedAt: undefined,
        wrongSubmits: 2,
      });
      const p = await s.getProgress(u('a'), 'lab');
      assert.equal(p.wrongSubmits, 2);
      assert.equal(p.firstOpenAt, 5);
      assert.equal(p.solvedAt, undefined);
    });

    it('ghi chú: giữ nội dung', async () => {
      await s.addNote(u('a'), 'lab', 'một\nhai\nba');
      assert.deepEqual(await s.listNotes(u('a'), 'lab'), ['một\nhai\nba']);
      assert.deepEqual(await s.listNotes(u('khac'), 'lab'), []);
    });

    it('exports note entries with the revisions retained by the store', async () => {
      const uid = u('note-export');
      await s.putProgress(uid, 'lab', emptyProgress());
      if (s.addNoteEntry && s.updateNoteEntry) {
        const note = await s.addNoteEntry(uid, 'lab', 'First version', 1000);
        await s.updateNoteEntry(uid, 'lab', note.id, 'Second version', 2000);
        const exported = await s.exportUserData(uid);
        assert.deepEqual(exported.notes.lab, ['Second version']);
        assert.deepEqual(exported.noteEntries.lab?.[0]?.revisions, [
          { text: 'First version', ts: 1000 },
          { text: 'Second version', ts: 2000 },
        ]);
      } else {
        await s.addNote(uid, 'lab', 'Retained note');
        const exported = await s.exportUserData(uid);
        assert.deepEqual(exported.notes.lab, ['Retained note']);
        const entry = exported.noteEntries.lab?.[0];
        assert.ok(entry?.createdAt);
        assert.deepEqual(entry.revisions, [{ text: 'Retained note', ts: entry.createdAt }]);
      }
    });

    it('commits billing events and entitlements together and serializes distinct events', async () => {
      const uid = u('billing-atomic');
      const apply = (eventId: string, fail = false) =>
        s.fulfillBillingEvent(uid, eventId, 'stripe', Date.now(), (current) => {
          if (fail) throw new Error('injected failure');
          const next = current ?? {
            uid,
            plan: 'free' as const,
            status: 'active' as const,
            vouchers: { tcwa: 0, tcwp: 0, tcae: 0 },
            receipts: [],
            updatedAt: Date.now(),
          };
          return { ...next, vouchers: { ...next.vouchers, tcwa: next.vouchers.tcwa + 1 } };
        });
      await assert.rejects(apply(u('failed-event'), true), /injected failure/);
      assert.equal(await s.hasProcessedWebhook(u('failed-event')), false);
      await Promise.all([apply(u('event-one')), apply(u('event-two'))]);
      assert.equal((await s.getEntitlement(uid))?.vouchers.tcwa, 2);
      assert.equal((await apply(u('event-one'))).duplicate, true);
      assert.equal((await apply(u('failed-event'))).duplicate, false);
      assert.equal((await s.getEntitlement(uid))?.vouchers.tcwa, 3);
    });

    it('fulfills simultaneous voucher payments once with both receipts and recovers from a failed update', async () => {
      const uid = u('voucher-fulfillment');
      const event = (id: string) => ({
        uid,
        eventId: u(id),
        provider: 'stripe' as const,
        voucherTier: 'tcwa' as const,
      });
      const original = s.fulfillBillingEvent.bind(s);
      let fail = true;
      s.fulfillBillingEvent = (user, id, provider, ts, update) =>
        original(user, id, provider, ts, (current) => {
          const next = update(current);
          if (fail) throw new Error('injected failure');
          return next;
        });
      try {
        await assert.rejects(
          applyBillingFulfillment(s, event('failed-voucher')),
          /injected failure/,
        );
        assert.equal(await s.hasProcessedWebhook(u('failed-voucher')), false);
        assert.equal(await s.getEntitlement(uid), null);
        fail = false;
        await Promise.all([
          applyBillingFulfillment(s, event('failed-voucher')),
          applyBillingFulfillment(s, event('second-voucher')),
        ]);
        const entitlement = await s.getEntitlement(uid);
        assert.equal(entitlement?.vouchers.tcwa, 2);
        assert.deepEqual(
          new Set(entitlement?.receipts?.map((receipt) => receipt.eventId)),
          new Set([u('failed-voucher'), u('second-voucher')]),
        );
        assert.equal((await applyBillingFulfillment(s, event('failed-voucher'))).duplicate, true);
        assert.equal((await s.getEntitlement(uid))?.vouchers.tcwa, 2);
      } finally {
        s.fulfillBillingEvent = original;
      }
    });

    it('atomically creates one exam attempt and consumes one voucher', async () => {
      const uid = u('exam-atomic');
      const now = Date.now();
      await s.saveEntitlement({
        uid,
        plan: 'free',
        status: 'active',
        vouchers: { tcwa: 1, tcwp: 0, tcae: 0 },
        updatedAt: now,
      });
      const attempt = {
        id: u('exam-attempt'),
        uid,
        tierId: 'tcwa' as const,
        tierCode: 'TCWA' as const,
        tierTitle: 'Test',
        durationMinutes: 45,
        status: 'in_progress' as const,
        startedAt: now,
        expiresAt: now + 2_700_000,
        finishedAt: null,
        durationSeconds: null,
        scorePct: 0,
        certificateId: null,
        stages: [],
      };
      await assert.rejects(s.startExamAttemptAtomic({ ...attempt, tierTitle: '' }, true));
      assert.equal((await s.getEntitlement(uid))?.vouchers.tcwa, 1);
      assert.equal(await s.getExamAttempt(attempt.id), null);
      if (s instanceof MemoryStore) {
        const storage = s as unknown as { save: () => void };
        const save = storage.save;
        storage.save = () => {
          throw new Error('injected storage failure');
        };
        try {
          await assert.rejects(s.startExamAttemptAtomic(attempt, true), /injected storage failure/);
        } finally {
          storage.save = save;
        }
        assert.equal((await s.getEntitlement(uid))?.vouchers.tcwa, 1);
        assert.equal(await s.getExamAttempt(attempt.id), null);
      }
      const results = await Promise.all([
        s.startExamAttemptAtomic(attempt, true),
        s.startExamAttemptAtomic(attempt, true),
      ]);
      assert.deepEqual(results.map((item) => item.status).sort(), ['created', 'replayed']);
      assert.equal((await s.getEntitlement(uid))?.vouchers.tcwa, 0);
      assert.equal((await s.getExamAttempt(attempt.id))?.uid, uid);
      assert.equal(
        (await s.startExamAttemptAtomic({ ...attempt, id: u('other-attempt') }, true)).status,
        'active',
      );
    });

    it('enforces retake waiting after a failed or expired attempt', async () => {
      const uid = u('retake-wait');
      const now = Date.now();
      await s.saveEntitlement({
        uid,
        plan: 'free',
        status: 'active',
        vouchers: { tcwa: 2, tcwp: 0, tcae: 0 },
        updatedAt: now,
      });
      const attempt = {
        id: u('failed-attempt'),
        uid,
        tierId: 'tcwa' as const,
        tierCode: 'TCWA' as const,
        tierTitle: 'Test',
        durationMinutes: 45,
        status: 'failed' as const,
        startedAt: now - 1000,
        expiresAt: now + 2_700_000,
        finishedAt: now,
        durationSeconds: 1,
        scorePct: 0,
        certificateId: null,
        stages: [],
      };
      await s.saveExamAttempt(attempt);
      const next = {
        ...attempt,
        id: u('retake-attempt'),
        status: 'in_progress' as const,
        startedAt: now + 2_000,
        expiresAt: now + 2_702_000,
        finishedAt: null,
        durationSeconds: null,
      };
      assert.equal(
        (await s.startExamAttemptAtomic(next, true, 24 * 3_600_000)).status,
        'retake_cooldown',
      );
      assert.equal((await s.getEntitlement(uid))?.vouchers.tcwa, 2);
      const afterWait = {
        ...next,
        startedAt: now + 24 * 3_600_000,
        expiresAt: now + 25 * 3_600_000,
      };
      assert.equal(
        (await s.startExamAttemptAtomic(afterWait, true, 24 * 3_600_000)).status,
        'created',
      );
    });

    it('credits a voucher without changing the source or expiry of the existing plan', async () => {
      const uid = u('voucher-plan-source');
      const expired = Date.now() - 60_000;
      await s.saveEntitlement({
        uid,
        plan: 'pro',
        status: 'active',
        provider: 'manual',
        currentPeriodEnd: expired,
        vouchers: { tcwa: 0, tcwp: 0, tcae: 0 },
        updatedAt: expired,
      });
      await applyBillingFulfillment(s, {
        uid,
        eventId: u('stripe-voucher'),
        provider: 'stripe',
        voucherTier: 'tcwa',
        customerId: 'voucher-customer',
        subscriptionId: 'voucher-subscription',
      });
      const saved = await s.getEntitlement(uid);
      assert.equal(saved?.provider, 'manual');
      assert.equal(saved?.currentPeriodEnd, expired);
      assert.equal(saved?.customerId, undefined);
      assert.equal(saved?.subscriptionId, undefined);
      assert.equal(saved?.vouchers.tcwa, 1);
      assert.equal(saved?.receipts?.[0]?.provider, 'stripe');
    });

    it('ignores lifecycle events for old subscriptions and late failures after cancellation', async () => {
      const uid = u('subscription-order');
      const now = Date.now();
      await s.saveEntitlement({
        uid,
        plan: 'enterprise',
        status: 'active',
        provider: 'stripe',
        subscriptionId: 'sub-current',
        customerId: 'customer',
        vouchers: { tcwa: 0, tcwp: 0, tcae: 0 },
        updatedAt: now,
      });
      const apply = (
        id: string,
        subscriptionId: string,
        eventType: 'customer.subscription.deleted' | 'invoice.payment_failed',
      ) =>
        applySubscriptionLifecycleEvent(s, {
          uid,
          eventId: u(id),
          provider: 'stripe',
          subscriptionId,
          eventType,
        });
      await apply('old-cancel', 'sub-old', 'customer.subscription.deleted');
      assert.equal((await s.getEntitlement(uid))?.plan, 'enterprise');
      assert.equal((await s.getEntitlement(uid))?.subscriptionId, 'sub-current');
      await apply('current-cancel', 'sub-current', 'customer.subscription.deleted');
      await apply('late-failure', 'sub-current', 'invoice.payment_failed');
      assert.equal((await s.getEntitlement(uid))?.status, 'canceled');
      assert.equal((await s.getEntitlement(uid))?.plan, 'free');
      await applyBillingFulfillment(s, {
        uid,
        eventId: u('new-subscription'),
        provider: 'stripe',
        planId: 'enterprise',
        subscriptionId: 'sub-new',
        eventCreatedAt: now + 2000,
      });
      await applySubscriptionLifecycleEvent(s, {
        uid,
        eventId: u('old-timestamp'),
        provider: 'stripe',
        subscriptionId: 'sub-new',
        eventType: 'customer.subscription.deleted',
        eventCreatedAt: now + 1000,
      });
      const active = await s.getEntitlement(uid);
      assert.equal(active?.plan, 'enterprise');
      assert.equal(active?.subscriptionId, 'sub-new');
      assert.equal(active?.status, 'active');
    });

    it('hàng chờ: mới nhất lên đầu', async () => {
      const t = Date.now();
      await s.addReview({ uid: u('a'), labId: 'lab', value: 'v1', ownerUid: u('b'), ts: t });
      await s.addReview({ uid: u('a'), labId: 'lab', value: 'v2', ownerUid: u('b'), ts: t + 1 });
      const rows = (await s.listReviews()).filter((r) => r.uid === u('a'));
      assert.deepEqual(
        rows.map((r) => r.value),
        ['v2', 'v1'],
      );
    });

    it('user: createdAt giữ nguyên, lastLoginAt cập nhật', async () => {
      await s.putUser({ id: u('lg'), name: 'L', role: 'student', createdAt: 1000 });
      await s.putUser({ id: u('lg'), name: 'L', role: 'student', lastLoginAt: 5000 });
      const x = (await s.getUser(u('lg')))!;
      assert.equal(x.createdAt, 1000);
      assert.equal(x.lastLoginAt, 5000);
    });

    it('log nộp flag: lọc theo người / bài, mới nhất trước', async () => {
      const t = Date.now();
      await s.addSubmission({ uid: u('s1'), labId: u('labA'), value: 'v1', correct: false, ts: t });
      await s.addSubmission({
        uid: u('s1'),
        labId: u('labB'),
        value: 'v2',
        correct: true,
        ts: t + 1,
      });
      await s.addSubmission({
        uid: u('s2'),
        labId: u('labA'),
        value: 'v3',
        correct: false,
        ts: t + 2,
      });
      assert.deepEqual(
        (await s.listSubmissions({ uid: u('s1') })).map((x) => x.value),
        ['v2', 'v1'],
      );
      assert.deepEqual(
        (await s.listSubmissions({ labId: u('labA') })).map((x) => x.value),
        ['v3', 'v1'],
      );
      assert.deepEqual(
        (await s.listSubmissions({ uid: u('s1'), labId: u('labA') })).map((x) => x.value),
        ['v1'],
      );
    });

    it('nhật ký hoạt động: mới nhất trước, giới hạn số lượng', async () => {
      const t = Date.now() + 10_000;
      await s.addEvent({ uid: u('e'), type: 'login', provider: 'code', ts: t });
      await s.addEvent({ uid: u('e'), type: 'launch', labId: 'x', ts: t + 1 });
      const ev = await s.listEvents(2);
      assert.equal(ev.length, 2);
      assert.equal(ev[0].type, 'launch');
    });

    it('danh tính: gắn rồi đọc lại; chưa gắn thì null', async () => {
      assert.equal(await s.getIdentity(u('g_none')), null);
      await s.linkIdentity(u('g_1'), 'user1');
      assert.equal(await s.getIdentity(u('g_1')), 'user1');
    });

    it('mã mời: một mã một danh tính, 10 danh tính tranh nhau song song chỉ một thắng', async () => {
      const code = u('code');
      const rs = await Promise.all(
        Array.from({ length: 10 }, (_, i) => s.claimInvite(code, `id${i}`)),
      );
      assert.equal(rs.filter(Boolean).length, 1);
      const winner = rs.findIndex(Boolean);
      assert.equal(await s.claimInvite(code, `id${winner}`), true, 'người thắng dùng lại vẫn được');
    });

    it('rateHit: nguyên tử, 25 lần song song với hạn mức 10 đúng 10 lần qua', async () => {
      const rs = await Promise.all(Array.from({ length: 25 }, () => s.rateHit(u('k'), 10, 60_000)));
      assert.equal(rs.filter(Boolean).length, 10);
    });

    it('rateHit: khoá riêng không ảnh hưởng nhau, hết cửa sổ thì reset', async () => {
      assert.equal(await s.rateHit(u('k2'), 1, 2000), true);
      assert.equal(await s.rateHit(u('k2'), 1, 2000), false);
      assert.equal(await s.rateHit(u('k3'), 1, 2000), true);
      await new Promise((r) => setTimeout(r, 2100));
      assert.equal(await s.rateHit(u('k2'), 1, 2000), true);
    });
  });
}
