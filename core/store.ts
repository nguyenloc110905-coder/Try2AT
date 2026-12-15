import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { adminApp } from './firebase.ts';
import { C, type ActivityEvent } from './schema.ts';
import { emptyProgress, recordCapstoneStep, type Progress } from './hints.ts';
import {
  ActivityEventSchema,
  ProgressSchema,
  ReviewSchema,
  SubmissionSchema,
  UserSchema,
  parseDoc,
  parseDocList,
  serializeDoc,
} from './store-codec.ts';

export interface User {
  id: string;
  name: string;
  role: 'student' | 'staff';
  createdAt?: number;
  lastLoginAt?: number;
  disabled?: boolean;
  sessionVersion?: number;
  rulesAcceptedAt?: number;
  passwordHash?: string;
}
export interface InviteRecord {
  code: string;
  uid: string;
  name: string;
  role: 'student' | 'staff';
  expiresAt?: number;
  revoked?: boolean;
  createdAt: number;
  createdBy: string;
}
export interface Submission {
  uid: string;
  labId: string;
  value: string;
  correct: boolean;
  ts: number;
}
export interface Review {
  uid: string;
  labId: string;
  value: string;
  ownerUid: string;
  ts: number;
  resolved?: boolean;
  resolvedNote?: string;
}
export interface LearnerWriteup {
  id: string;
  uid: string;
  labId: string;
  content: string;
  status: 'pending' | 'approved' | 'rejected';
  ts: number;
  reviewNote?: string;
}
export interface LabFeedback {
  id: string;
  uid: string;
  labId: string;
  kind: 'feedback' | 'broken';
  message: string;
  resolved: boolean;
  note?: string;
  ts: number;
}
export interface UserExport {
  exportedAt: string;
  user: User | null;
  progress: Record<string, Progress>;
  submissions: Submission[];
  notes: Record<string, string[]>;
  reviews: Review[];
  events: ActivityEvent[];
  identities: string[];
}

/** Mọi truy cập dữ liệu portal đi qua đây. Đổi Firestore sang thứ khác chỉ sửa file này. */
export interface PortalStore {
  getUser(id: string): Promise<User | null>;
  putUser(u: User): Promise<void>;
  listUsers(): Promise<User[]>;
  getProgress(uid: string, labId: string): Promise<Progress>;
  putProgress(uid: string, labId: string, p: Progress): Promise<void>;
  addSubmission(s: Submission): Promise<void>;
  addNote(uid: string, labId: string, text: string): Promise<void>;
  listNotes(uid: string, labId: string): Promise<string[]>;
  addReview(r: Review): Promise<void>;
  listReviews(): Promise<Review[]>;
  /** Log nộp flag, mới nhất trước. Lọc theo người và/hoặc bài. */
  listSubmissions(f: { uid?: string; labId?: string; limit?: number }): Promise<Submission[]>;
  addEvent(e: ActivityEvent): Promise<void>;
  listEvents(limit?: number): Promise<ActivityEvent[]>;
  /** Danh tính đăng nhập xã hội (key = provider_uid) -> userId. */
  getIdentity(key: string): Promise<string | null>;
  linkIdentity(key: string, userId: string): Promise<void>;
  /** Một mã mời chỉ gắn với một danh tính. Trả true nếu chưa ai dùng hoặc chính danh tính này đã dùng. Nguyên tử. */
  claimInvite(codeHash: string, identityKey: string): Promise<boolean>;
  /** Trả true nếu còn trong hạn mức. Phải nguyên tử. */
  rateHit(key: string, limit: number, windowMs: number): Promise<boolean>;
  /** Xuất toàn bộ dữ liệu thuộc về một người dùng (LEG-008). */
  exportUserData(uid: string): Promise<UserExport>;
  /** Xoá sạch mọi bản ghi liên quan đến một người dùng (LEG-007). */
  deleteUserData(uid: string): Promise<void>;
  /** Quản lý mã mời có thời hạn và thu hồi (AUT-041 / AUT-046 / ADM-019..023). */
  createInvite(inv: InviteRecord): Promise<void>;
  getInvite(code: string): Promise<InviteRecord | null>;
  listInvites(): Promise<InviteRecord[]>;
  revokeInvite(code: string): Promise<boolean>;
  /** LEG-005: Xoá lịch sử nộp flag quá hạn lưu trữ. */
  pruneOldSubmissions(maxAgeMs: number): Promise<number>;
  /** API-054 / API-055: Ghi nhận và đọc số bước capstone đã đạt. */
  addCapstoneStep(uid: string, labId: string, stepId: string): Promise<number>;
  getCapstoneSteps(uid: string, labId: string): Promise<number>;
  /** HNT-042 / ADM-043 / ADM-044: Writeup của người học và hàng chờ duyệt. */
  submitWriteup(w: LearnerWriteup): Promise<void>;
  listWriteups(status?: string): Promise<LearnerWriteup[]>;
  reviewWriteup(id: string, status: 'approved' | 'rejected', note?: string): Promise<boolean>;
  /** PAG-074 / UXP-028 / ADM-045 / ADM-046: Phản hồi & báo hỏng lab. */
  addFeedback(f: LabFeedback): Promise<void>;
  listFeedback(): Promise<LabFeedback[]>;
  resolveFeedback(id: string, note?: string): Promise<boolean>;
  /** ADM-025 / ADM-026: Đánh dấu mục đáng ngờ đã xử lý kèm ghi chú. */
  resolveReview(idx: number, note?: string): Promise<boolean>;
}

interface Data {
  users: Record<string, User>;
  progress: Record<string, Progress>;
  submissions: Submission[];
  notes: Record<string, string[]>;
  reviews: Review[];
  rate: Record<string, { start: number; n: number }>;
  identities: Record<string, string>;
  claims: Record<string, string>;
  events: ActivityEvent[];
  invites?: Record<string, InviteRecord>;
  steps?: Record<string, string[]>;
  writeups?: Record<string, LearnerWriteup>;
  feedback?: Record<string, LabFeedback>;
}

/** Dev/test: bộ nhớ, tuỳ chọn lưu JSON. Một process duy nhất nên không cần khoá. */
export class MemoryStore implements PortalStore {
  d: Data = {
    users: {},
    progress: {},
    submissions: [],
    notes: {},
    reviews: [],
    rate: {},
    identities: {},
    claims: {},
    events: [],
  };
  constructor(private file?: string) {
    if (file && existsSync(file))
      this.d = {
        identities: {},
        claims: {},
        events: [],
        ...JSON.parse(readFileSync(file, 'utf8')),
      };
  }
  private save() {
    if (!this.file) return;
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file, JSON.stringify(this.d));
  }
  async getUser(id: string) {
    return this.d.users[id] ?? null;
  }
  async putUser(u: User) {
    const o = this.d.users[u.id];
    this.d.users[u.id] = { ...o, ...u, createdAt: o?.createdAt ?? u.createdAt ?? Date.now() };
    this.save();
  }
  async listUsers() {
    return Object.values(this.d.users);
  }
  async getProgress(u: string, l: string) {
    return this.d.progress[`${u}_${l}`] ?? emptyProgress();
  }
  async putProgress(u: string, l: string, p: Progress) {
    this.d.progress[`${u}_${l}`] = p;
    this.save();
  }
  async addSubmission(s: Submission) {
    this.d.submissions.push(s);
    this.save();
  }
  async addNote(u: string, l: string, t: string) {
    (this.d.notes[`${u}_${l}`] ??= []).push(t);
    this.save();
  }
  async listNotes(u: string, l: string) {
    return this.d.notes[`${u}_${l}`] ?? [];
  }
  async addReview(r: Review) {
    this.d.reviews.push(r);
    this.save();
  }
  async listReviews() {
    return [...this.d.reviews].reverse();
  }
  async listSubmissions(f: { uid?: string; labId?: string; limit?: number }) {
    return this.d.submissions
      .filter((x) => (!f.uid || x.uid === f.uid) && (!f.labId || x.labId === f.labId))
      .sort((a, b) => b.ts - a.ts)
      .slice(0, f.limit ?? 100);
  }
  async addEvent(e: ActivityEvent) {
    this.d.events.push(e);
    this.save();
  }
  async listEvents(limit = 100) {
    return [...this.d.events].sort((a, b) => b.ts - a.ts).slice(0, limit);
  }
  async getIdentity(k: string) {
    return this.d.identities[k] ?? null;
  }
  async linkIdentity(k: string, u: string) {
    this.d.identities[k] = u;
    this.save();
  }
  async claimInvite(h: string, k: string) {
    const cur = this.d.claims[h];
    if (cur && cur !== k) return false;
    this.d.claims[h] = k;
    this.save();
    return true;
  }
  async rateHit(key: string, limit: number, windowMs: number) {
    const now = Date.now();
    const r = this.d.rate[key];
    if (!r || now - r.start >= windowMs) {
      this.d.rate[key] = { start: now, n: 1 };
      return true;
    }
    if (r.n >= limit) return false;
    r.n++;
    return true;
  }
  async exportUserData(uid: string): Promise<UserExport> {
    const prefix = `${uid}_`;
    const progress: Record<string, Progress> = {};
    for (const [k, v] of Object.entries(this.d.progress)) {
      if (k.startsWith(prefix)) progress[k.slice(prefix.length)] = v;
    }
    const notes: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(this.d.notes)) {
      if (k.startsWith(prefix)) notes[k.slice(prefix.length)] = [...v];
    }
    return {
      exportedAt: new Date().toISOString(),
      user: this.d.users[uid] ?? null,
      progress,
      submissions: this.d.submissions.filter((s) => s.uid === uid),
      notes,
      reviews: this.d.reviews.filter((r) => r.uid === uid),
      events: this.d.events.filter((e) => e.uid === uid),
      identities: Object.entries(this.d.identities)
        .filter(([, u]) => u === uid)
        .map(([k]) => k),
    };
  }
  async deleteUserData(uid: string): Promise<void> {
    const prefix = `${uid}_`;
    delete this.d.users[uid];
    for (const k of Object.keys(this.d.progress))
      if (k.startsWith(prefix)) delete this.d.progress[k];
    for (const k of Object.keys(this.d.notes)) if (k.startsWith(prefix)) delete this.d.notes[k];
    this.d.submissions = this.d.submissions.filter((s) => s.uid !== uid);
    this.d.reviews = this.d.reviews.filter((r) => r.uid !== uid);
    this.d.events = this.d.events.filter((e) => e.uid !== uid);
    for (const [k, u] of Object.entries(this.d.identities))
      if (u === uid) delete this.d.identities[k];
    this.save();
  }
  async createInvite(inv: InviteRecord): Promise<void> {
    (this.d.invites ??= {})[inv.code] = inv;
    this.save();
  }
  async getInvite(code: string): Promise<InviteRecord | null> {
    return this.d.invites?.[code] ?? null;
  }
  async listInvites(): Promise<InviteRecord[]> {
    return Object.values(this.d.invites ?? {}).sort((a, b) => b.createdAt - a.createdAt);
  }
  async revokeInvite(code: string): Promise<boolean> {
    const inv = this.d.invites?.[code];
    if (!inv) return false;
    inv.revoked = true;
    this.save();
    return true;
  }
  async pruneOldSubmissions(maxAgeMs: number): Promise<number> {
    const cutoff = Date.now() - maxAgeMs;
    const before = this.d.submissions.length;
    this.d.submissions = this.d.submissions.filter((s) => s.ts >= cutoff);
    const removed = before - this.d.submissions.length;
    if (removed > 0) this.save();
    return removed;
  }
  async addCapstoneStep(uid: string, labId: string, stepId: string): Promise<number> {
    const k = `${uid}_${labId}`;
    const cur = (this.d.steps ??= {})[k] ?? [];
    const next = recordCapstoneStep(cur, stepId);
    this.d.steps[k] = next;
    if (next.length !== cur.length) this.save();
    return next.length;
  }
  async getCapstoneSteps(uid: string, labId: string): Promise<number> {
    return (this.d.steps?.[`${uid}_${labId}`] ?? []).length;
  }
  async submitWriteup(w: LearnerWriteup): Promise<void> {
    (this.d.writeups ??= {})[w.id] = w;
    this.save();
  }
  async listWriteups(status?: string): Promise<LearnerWriteup[]> {
    const all = Object.values(this.d.writeups ?? {}).sort((a, b) => b.ts - a.ts);
    return status ? all.filter((w) => w.status === status) : all;
  }
  async reviewWriteup(
    id: string,
    status: 'approved' | 'rejected',
    note?: string,
  ): Promise<boolean> {
    const w = this.d.writeups?.[id];
    if (!w) return false;
    w.status = status;
    w.reviewNote = note;
    this.save();
    return true;
  }
  async addFeedback(f: LabFeedback): Promise<void> {
    (this.d.feedback ??= {})[f.id] = f;
    this.save();
  }
  async listFeedback(): Promise<LabFeedback[]> {
    return Object.values(this.d.feedback ?? {}).sort((a, b) => b.ts - a.ts);
  }
  async resolveFeedback(id: string, note?: string): Promise<boolean> {
    const f = this.d.feedback?.[id];
    if (!f) return false;
    f.resolved = true;
    f.note = note;
    this.save();
    return true;
  }
  async resolveReview(idx: number, note?: string): Promise<boolean> {
    const revList = [...this.d.reviews].reverse();
    const target = revList[idx];
    if (!target) return false;
    target.resolved = true;
    target.resolvedNote = note;
    this.save();
    return true;
  }
}

/**
 * Firestore. firebase-admin nạp động để dev không cần cài.
 * Không có collection flag. Security rules: deny all, client không nói chuyện trực tiếp.
 */
export async function firestoreStore(): Promise<PortalStore> {
  const app = await adminApp();
  const { getFirestore } = await import('firebase-admin/firestore');
  // Tên database: mặc định "(default)"; console mới có thể tạo tên "default" (không ngoặc).
  const dbId = process.env.FIRESTORE_DATABASE_ID;
  const db = dbId && dbId !== '(default)' ? getFirestore(app, dbId) : getFirestore();
  const pid = (u: string, l: string) => `${u}_${l}`;
  return {
    async getUser(id) {
      const s = await db.doc(`${C.users}/${id}`).get();
      return s.exists ? parseDoc(UserSchema, s.data(), `users/${id}`) : null;
    },
    async putUser(u) {
      const ref = db.doc(`${C.users}/${u.id}`);
      await db.runTransaction(async (tx: any) => {
        const x = await tx.get(ref);
        // createdAt chỉ đặt lần đầu; các lần sau giữ nguyên, merge để không mất trường khác.
        const existingCreatedAt =
          x.exists && typeof x.data()?.createdAt === 'number' ? x.data().createdAt : undefined;
        tx.set(
          ref,
          serializeDoc(UserSchema, {
            ...u,
            createdAt: existingCreatedAt ?? u.createdAt ?? Date.now(),
          }),
          { merge: true },
        );
      });
    },
    async listUsers() {
      return parseDocList(
        UserSchema,
        (await db.collection(C.users).get()).docs.map((d: any) => d.data()),
        C.users,
      );
    },
    async getProgress(u, l) {
      const s = await db.doc(`${C.progress}/${pid(u, l)}`).get();
      return s.exists
        ? (parseDoc(ProgressSchema, s.data(), `progress/${pid(u, l)}`) ?? emptyProgress())
        : emptyProgress();
    },
    async putProgress(u, l, p) {
      await db.doc(`${C.progress}/${pid(u, l)}`).set(serializeDoc(ProgressSchema, p));
    },
    async addSubmission(s) {
      await db.collection(C.submissions).add(serializeDoc(SubmissionSchema, s));
    },
    async addNote(u, l, t) {
      await db.collection(C.notes(pid(u, l))).add({ text: t, ts: Date.now() });
    },
    async listNotes(u, l) {
      return (await db.collection(C.notes(pid(u, l))).get()).docs
        .map((d: any) => d.data()?.text)
        .filter((t: unknown): t is string => typeof t === 'string');
    },
    async addReview(r) {
      await db.collection(C.reviewQueue).add(serializeDoc(ReviewSchema, r));
    },
    async getIdentity(k) {
      const x = await db.doc(`${C.identities}/${k}`).get();
      return x.exists ? (x.data()!.userId as string) : null;
    },
    async linkIdentity(k, u) {
      await db.doc(`${C.identities}/${k}`).set({ userId: u, ts: Date.now() });
    },
    async claimInvite(h, k) {
      const ref = db.doc(`${C.inviteClaims}/${h}`);
      return db.runTransaction(async (tx: any) => {
        const x = await tx.get(ref);
        if (x.exists && x.data().identity !== k) return false;
        if (!x.exists) tx.set(ref, { identity: k, ts: Date.now() });
        return true;
      });
    },
    async listSubmissions(f) {
      // Lọc một trường + sắp xếp trong bộ nhớ: tránh phải tạo composite index.
      let q: any = db.collection(C.submissions);
      if (f.uid) q = q.where('uid', '==', f.uid);
      else if (f.labId) q = q.where('labId', '==', f.labId);
      else q = q.orderBy('ts', 'desc');
      const rows = parseDocList(
        SubmissionSchema,
        (await q.limit(500).get()).docs.map((d: any) => d.data()),
        C.submissions,
      );
      return rows
        .filter((x: Submission) => !f.labId || x.labId === f.labId)
        .sort((a: Submission, b: Submission) => b.ts - a.ts)
        .slice(0, f.limit ?? 100);
    },
    async addEvent(e) {
      await db.collection(C.events).add(serializeDoc(ActivityEventSchema, e));
    },
    async listEvents(limit = 100) {
      return parseDocList(
        ActivityEventSchema,
        (await db.collection(C.events).orderBy('ts', 'desc').limit(limit).get()).docs.map(
          (d: any) => d.data(),
        ),
        C.events,
      );
    },
    async listReviews() {
      return parseDocList(
        ReviewSchema,
        (await db.collection(C.reviewQueue).orderBy('ts', 'desc').limit(200).get()).docs.map(
          (d: any) => d.data(),
        ),
        C.reviewQueue,
      );
    },
    async rateHit(key, limit, windowMs) {
      const ref = db.doc(`${C.rate}/${key}`);
      try {
        return await db.runTransaction(
          async (tx: any) => {
            const s = await tx.get(ref);
            const now = Date.now();
            const r = s.exists ? s.data() : null;
            if (!r || now - r.start >= windowMs) {
              tx.set(ref, { start: now, n: 1, expireAt: new Date(now + windowMs + 3600_000) });
              return true;
            }
            if (r.n >= limit) return false;
            tx.update(ref, { n: r.n + 1 });
            return true;
          },
          { maxAttempts: 10 },
        );
      } catch (e: any) {
        if (e?.code === 10 || e?.code === 'aborted') return false;
        throw e;
      } // tranh chấp quá nặng (nộp song song dồn dập): coi như vượt hạn mức
    },
    async exportUserData(uid) {
      const prefix = `${uid}_`;
      const userSnap = await db.doc(`${C.users}/${uid}`).get();
      const user = userSnap.exists
        ? parseDoc(UserSchema, userSnap.data(), `${C.users}/${uid}`)
        : null;
      const progress: Record<string, Progress> = {};
      const notes: Record<string, string[]> = {};
      for (const doc of (await db.collection(C.progress).get()).docs) {
        if (doc.id.startsWith(prefix)) {
          const labId = doc.id.slice(prefix.length);
          const parsed = parseDoc(ProgressSchema, doc.data(), `${C.progress}/${doc.id}`);
          if (parsed) progress[labId] = parsed;
          const noteDocs = (await db.collection(C.notes(doc.id)).get()).docs;
          if (noteDocs.length) notes[labId] = noteDocs.map((n: any) => String(n.data().text ?? ''));
        }
      }
      const submissions = parseDocList(
        SubmissionSchema,
        (await db.collection(C.submissions).where('uid', '==', uid).get()).docs.map((d: any) =>
          d.data(),
        ),
        C.submissions,
      );
      const reviews = parseDocList(
        ReviewSchema,
        (await db.collection(C.reviewQueue).where('uid', '==', uid).get()).docs.map((d: any) =>
          d.data(),
        ),
        C.reviewQueue,
      );
      const events = parseDocList(
        ActivityEventSchema,
        (await db.collection(C.events).where('uid', '==', uid).get()).docs.map((d: any) =>
          d.data(),
        ),
        C.events,
      );
      const identities = (await db.collection(C.identities).where('uid', '==', uid).get()).docs.map(
        (d: any) => d.id,
      );
      return {
        exportedAt: new Date().toISOString(),
        user,
        progress,
        submissions,
        notes,
        reviews,
        events,
        identities,
      };
    },
    async deleteUserData(uid) {
      const prefix = `${uid}_`;
      const refs: any[] = [db.doc(`${C.users}/${uid}`)];
      for (const doc of (await db.collection(C.progress).get()).docs) {
        if (doc.id.startsWith(prefix)) {
          for (const nd of (await db.collection(C.notes(doc.id)).get()).docs) refs.push(nd.ref);
          refs.push(doc.ref);
        }
      }
      for (const col of [C.submissions, C.reviewQueue, C.events, C.identities]) {
        for (const doc of (await db.collection(col).where('uid', '==', uid).get()).docs)
          refs.push(doc.ref);
      }
      await Promise.all(refs.map((ref) => ref.delete()));
    },
    async createInvite(inv) {
      await db.doc(`${C.invites}/${inv.code}`).set(inv);
    },
    async getInvite(code) {
      const s = await db.doc(`${C.invites}/${code}`).get();
      return s.exists ? (s.data() as InviteRecord) : null;
    },
    async listInvites() {
      const snap = await db.collection(C.invites).orderBy('createdAt', 'desc').get();
      return snap.docs.map((d: any) => d.data() as InviteRecord);
    },
    async revokeInvite(code) {
      const ref = db.doc(`${C.invites}/${code}`);
      const s = await ref.get();
      if (!s.exists) return false;
      await ref.update({ revoked: true });
      return true;
    },
    async pruneOldSubmissions(maxAgeMs) {
      const cutoff = Date.now() - maxAgeMs;
      const snap = await db.collection(C.submissions).where('ts', '<', cutoff).get();
      await Promise.all(snap.docs.map((d: any) => d.ref.delete()));
      return snap.size;
    },
    async addCapstoneStep(uid, labId, stepId) {
      const ref = db.doc(`${C.steps}/${pid(uid, labId)}`);
      const s = await ref.get();
      const cur: string[] = s.exists ? (s.data()?.items ?? []) : [];
      const next = recordCapstoneStep(cur, stepId);
      await ref.set({ uid, labId, items: next });
      return next.length;
    },
    async getCapstoneSteps(uid, labId) {
      const s = await db.doc(`${C.steps}/${pid(uid, labId)}`).get();
      return s.exists ? ((s.data()?.items as string[] | undefined)?.length ?? 0) : 0;
    },
    async submitWriteup(w) {
      await db.doc(`${C.writeups}/${w.id}`).set(w);
    },
    async listWriteups(status) {
      const snap = await db.collection(C.writeups).orderBy('ts', 'desc').get();
      const all = snap.docs.map((d: any) => d.data() as LearnerWriteup);
      return status ? all.filter((w: LearnerWriteup) => w.status === status) : all;
    },
    async reviewWriteup(id, status, note) {
      const ref = db.doc(`${C.writeups}/${id}`);
      if (!(await ref.get()).exists) return false;
      await ref.update({ status, reviewNote: note ?? '' });
      return true;
    },
    async addFeedback(f) {
      await db.doc(`${C.feedback}/${f.id}`).set(f);
    },
    async listFeedback() {
      const snap = await db.collection(C.feedback).orderBy('ts', 'desc').get();
      return snap.docs.map((d: any) => d.data() as LabFeedback);
    },
    async resolveFeedback(id, note) {
      const ref = db.doc(`${C.feedback}/${id}`);
      if (!(await ref.get()).exists) return false;
      await ref.update({ resolved: true, note: note ?? '' });
      return true;
    },
    async resolveReview(idx, note) {
      const snap = await db.collection(C.reviewQueue).orderBy('ts', 'desc').limit(200).get();
      const doc = snap.docs[idx];
      if (!doc) return false;
      await doc.ref.update({ resolved: true, resolvedNote: note ?? '' });
      return true;
    },
  };
}

export async function openStore(): Promise<PortalStore> {
  return process.env.STORE === 'firestore'
    ? firestoreStore()
    : new MemoryStore(process.env.STORE_FILE ?? 'data/portal.json');
}
