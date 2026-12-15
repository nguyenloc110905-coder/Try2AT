import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { adminApp } from './firebase.ts';
import { C, type ActivityEvent } from './schema.ts';
import { type Progress, emptyProgress } from './hints.ts';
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

export interface User { id: string; name: string; role: 'student' | 'staff'; createdAt?: number; lastLoginAt?: number }
export interface Submission { uid: string; labId: string; value: string; correct: boolean; ts: number }
export interface Review { uid: string; labId: string; value: string; ownerUid: string; ts: number }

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
}

interface Data {
  users: Record<string, User>; progress: Record<string, Progress>;
  submissions: Submission[]; notes: Record<string, string[]>; reviews: Review[];
  rate: Record<string, { start: number; n: number }>;
  identities: Record<string, string>; claims: Record<string, string>; events: ActivityEvent[];
}

/** Dev/test: bộ nhớ, tuỳ chọn lưu JSON. Một process duy nhất nên không cần khoá. */
export class MemoryStore implements PortalStore {
  d: Data = { users: {}, progress: {}, submissions: [], notes: {}, reviews: [], rate: {}, identities: {}, claims: {}, events: [] };
  constructor(private file?: string) {
    if (file && existsSync(file)) this.d = { identities: {}, claims: {}, events: [], ...JSON.parse(readFileSync(file, 'utf8')) };
  }
  private save() {
    if (!this.file) return;
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file, JSON.stringify(this.d));
  }
  async getUser(id: string) { return this.d.users[id] ?? null; }
  async putUser(u: User) { const o = this.d.users[u.id]; this.d.users[u.id] = { ...o, ...u, createdAt: o?.createdAt ?? u.createdAt ?? Date.now() }; this.save(); }
  async listUsers() { return Object.values(this.d.users); }
  async getProgress(u: string, l: string) { return this.d.progress[`${u}_${l}`] ?? emptyProgress(); }
  async putProgress(u: string, l: string, p: Progress) { this.d.progress[`${u}_${l}`] = p; this.save(); }
  async addSubmission(s: Submission) { this.d.submissions.push(s); this.save(); }
  async addNote(u: string, l: string, t: string) { (this.d.notes[`${u}_${l}`] ??= []).push(t); this.save(); }
  async listNotes(u: string, l: string) { return this.d.notes[`${u}_${l}`] ?? []; }
  async addReview(r: Review) { this.d.reviews.push(r); this.save(); }
  async listReviews() { return [...this.d.reviews].reverse(); }
  async listSubmissions(f: { uid?: string; labId?: string; limit?: number }) {
    return this.d.submissions.filter((x) => (!f.uid || x.uid === f.uid) && (!f.labId || x.labId === f.labId)).sort((a, b) => b.ts - a.ts).slice(0, f.limit ?? 100);
  }
  async addEvent(e: ActivityEvent) { this.d.events.push(e); this.save(); }
  async listEvents(limit = 100) { return [...this.d.events].sort((a, b) => b.ts - a.ts).slice(0, limit); }
  async getIdentity(k: string) { return this.d.identities[k] ?? null; }
  async linkIdentity(k: string, u: string) { this.d.identities[k] = u; this.save(); }
  async claimInvite(h: string, k: string) {
    const cur = this.d.claims[h];
    if (cur && cur !== k) return false;
    this.d.claims[h] = k; this.save(); return true;
  }
  async rateHit(key: string, limit: number, windowMs: number) {
    const now = Date.now();
    const r = this.d.rate[key];
    if (!r || now - r.start >= windowMs) { this.d.rate[key] = { start: now, n: 1 }; return true; }
    if (r.n >= limit) return false;
    r.n++; return true;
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
        const existingCreatedAt = x.exists && typeof x.data()?.createdAt === 'number' ? x.data().createdAt : undefined;
        tx.set(ref, serializeDoc(UserSchema, { ...u, createdAt: existingCreatedAt ?? u.createdAt ?? Date.now() }), { merge: true });
      });
    },
    async listUsers() {
      return parseDocList(UserSchema, (await db.collection(C.users).get()).docs.map((d: any) => d.data()), C.users);
    },
    async getProgress(u, l) {
      const s = await db.doc(`${C.progress}/${pid(u, l)}`).get();
      return s.exists ? (parseDoc(ProgressSchema, s.data(), `progress/${pid(u, l)}`) ?? emptyProgress()) : emptyProgress();
    },
    async putProgress(u, l, p) { await db.doc(`${C.progress}/${pid(u, l)}`).set(serializeDoc(ProgressSchema, p)); },
    async addSubmission(s) { await db.collection(C.submissions).add(serializeDoc(SubmissionSchema, s)); },
    async addNote(u, l, t) { await db.collection(C.notes(pid(u, l))).add({ text: t, ts: Date.now() }); },
    async listNotes(u, l) {
      return (await db.collection(C.notes(pid(u, l))).get()).docs
        .map((d: any) => d.data()?.text)
        .filter((t: unknown): t is string => typeof t === 'string');
    },
    async addReview(r) { await db.collection(C.reviewQueue).add(serializeDoc(ReviewSchema, r)); },
    async getIdentity(k) { const x = await db.doc(`${C.identities}/${k}`).get(); return x.exists ? (x.data()!.userId as string) : null; },
    async linkIdentity(k, u) { await db.doc(`${C.identities}/${k}`).set({ userId: u, ts: Date.now() }); },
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
      if (f.uid) q = q.where('uid', '==', f.uid); else if (f.labId) q = q.where('labId', '==', f.labId);
      else q = q.orderBy('ts', 'desc');
      const rows = parseDocList(SubmissionSchema, (await q.limit(500).get()).docs.map((d: any) => d.data()), C.submissions);
      return rows.filter((x: Submission) => !f.labId || x.labId === f.labId).sort((a: Submission, b: Submission) => b.ts - a.ts).slice(0, f.limit ?? 100);
    },
    async addEvent(e) { await db.collection(C.events).add(serializeDoc(ActivityEventSchema, e)); },
    async listEvents(limit = 100) {
      return parseDocList(ActivityEventSchema, (await db.collection(C.events).orderBy('ts', 'desc').limit(limit).get()).docs.map((d: any) => d.data()), C.events);
    },
    async listReviews() {
      return parseDocList(ReviewSchema, (await db.collection(C.reviewQueue).orderBy('ts', 'desc').limit(200).get()).docs.map((d: any) => d.data()), C.reviewQueue);
    },
    async rateHit(key, limit, windowMs) {
      const ref = db.doc(`${C.rate}/${key}`);
      try { return await db.runTransaction(async (tx: any) => {
        const s = await tx.get(ref);
        const now = Date.now();
        const r = s.exists ? s.data() : null;
        if (!r || now - r.start >= windowMs) { tx.set(ref, { start: now, n: 1, expireAt: new Date(now + windowMs + 3600_000) }); return true; }
        if (r.n >= limit) return false;
        tx.update(ref, { n: r.n + 1 }); return true;
      }, { maxAttempts: 10 }); }
      catch (e: any) { if (e?.code === 10 || e?.code === 'aborted') return false; throw e; }  // tranh chấp quá nặng (nộp song song dồn dập): coi như vượt hạn mức
    },
  };
}

export async function openStore(): Promise<PortalStore> {
  return process.env.STORE === 'firestore' ? firestoreStore() : new MemoryStore(process.env.STORE_FILE ?? 'data/portal.json');
}
