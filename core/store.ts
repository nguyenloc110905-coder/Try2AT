import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { adminApp } from './firebase.ts';
import { C, type ActivityEvent } from './schema.ts';
import { type Progress, emptyProgress } from './hints.ts';

export interface User { id: string; name: string; role: 'student' | 'staff'; createdAt?: number; lastLoginAt?: number; disabled?: boolean }
/** Lời mời tạo trong hệ thống. Chỉ lưu băm của mã; mã hiển thị đúng một lần lúc tạo. */
export interface InviteRec { hash: string; userId: string; name: string; role: 'student' | 'staff'; label?: string; createdBy: string; createdAt: number; revoked: boolean }
export interface Feedback { uid: string; labId: string; difficulty: number; comment?: string; ts: number }
export interface Announcement { id: string; title: string; body: string; createdBy: string; createdAt: number }
export type ReportStatus = 'new' | 'accepted' | 'fixed' | 'rejected';
export interface Report { id: string; uid: string; title: string; body: string; status: ReportStatus; note?: string; createdAt: number; updatedAt: number }
export interface ProgressRow { uid: string; labId: string; progress: Progress }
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
  /** Kiểm tra kết nối cho /readyz. */
  ping(): Promise<void>;
  setUserDisabled(uid: string, disabled: boolean): Promise<void>;
  listAllProgress(): Promise<ProgressRow[]>;
  /** Tạo lời mời; false nếu băm đã tồn tại. */
  createInvite(i: InviteRec): Promise<boolean>;
  getInvite(hash: string): Promise<InviteRec | null>;
  listInvites(): Promise<InviteRec[]>;
  setInviteRevoked(hash: string, revoked: boolean): Promise<void>;
  putFeedback(f: Feedback): Promise<void>;
  getFeedback(uid: string, labId: string): Promise<Feedback | null>;
  listFeedback(): Promise<Feedback[]>;
  addAnnouncement(a: Omit<Announcement, 'id'>): Promise<string>;
  listAnnouncements(limit?: number): Promise<Announcement[]>;
  deleteAnnouncement(id: string): Promise<void>;
  addReport(r: Omit<Report, 'id'>): Promise<string>;
  listReports(f?: { uid?: string }): Promise<Report[]>;
  updateReport(id: string, patch: { status: ReportStatus; note?: string }): Promise<boolean>;
  listEventsByUid(uid: string, limit?: number): Promise<ActivityEvent[]>;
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
  identities: Record<string, string>; claims: Record<string, string>; events: ActivityEvent[]; invites: Record<string, InviteRec>;
  feedback: Record<string, Feedback>; announcements: Announcement[]; reports: Report[]; seq: number;
}

/** Dev/test: bộ nhớ, tuỳ chọn lưu JSON. Một process duy nhất nên không cần khoá. */
export class MemoryStore implements PortalStore {
  d: Data = { users: {}, progress: {}, submissions: [], notes: {}, reviews: [], rate: {}, identities: {}, claims: {}, events: [], invites: {}, feedback: {}, announcements: [], reports: [], seq: 0 };
  constructor(private file?: string) {
    if (file && existsSync(file)) this.d = { identities: {}, claims: {}, events: [], invites: {}, feedback: {}, announcements: [], reports: [], seq: 0, ...JSON.parse(readFileSync(file, 'utf8')) };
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
  async ping() {}
  private id() { return `m${++this.d.seq}`; }
  async putFeedback(f: Feedback) { this.d.feedback[`${f.uid}_${f.labId}`] = f; this.save(); }
  async getFeedback(u: string, l: string) { return this.d.feedback[`${u}_${l}`] ?? null; }
  async listFeedback() { return Object.values(this.d.feedback); }
  async addAnnouncement(a: Omit<Announcement, 'id'>) { const id = this.id(); this.d.announcements.push({ id, ...a }); this.save(); return id; }
  async listAnnouncements(limit = 20) { return [...this.d.announcements].sort((a, b) => b.createdAt - a.createdAt).slice(0, limit); }
  async deleteAnnouncement(id: string) { this.d.announcements = this.d.announcements.filter((x) => x.id !== id); this.save(); }
  async addReport(r: Omit<Report, 'id'>) { const id = this.id(); this.d.reports.push({ id, ...r }); this.save(); return id; }
  async listReports(f: { uid?: string } = {}) { return this.d.reports.filter((r) => !f.uid || r.uid === f.uid).sort((a, b) => b.createdAt - a.createdAt); }
  async updateReport(id: string, patch: { status: ReportStatus; note?: string }) {
    const r = this.d.reports.find((x) => x.id === id); if (!r) return false;
    r.status = patch.status; r.updatedAt = Date.now(); if (patch.note !== undefined) r.note = patch.note; this.save(); return true;
  }
  async listEventsByUid(uid: string, limit = 1000) { return this.d.events.filter((e) => e.uid === uid).sort((a, b) => b.ts - a.ts).slice(0, limit); }
  async setUserDisabled(uid: string, disabled: boolean) { const u = this.d.users[uid]; if (u) { u.disabled = disabled; this.save(); } }
  async listAllProgress() { return Object.entries(this.d.progress).map(([k, progress]) => { const i = k.lastIndexOf('_'); return { uid: k.slice(0, i), labId: k.slice(i + 1), progress }; }); }
  async createInvite(i: InviteRec) { if (this.d.invites[i.hash]) return false; this.d.invites[i.hash] = i; this.save(); return true; }
  async getInvite(h: string) { return this.d.invites[h] ?? null; }
  async listInvites() { return Object.values(this.d.invites).sort((a, b) => b.createdAt - a.createdAt); }
  async setInviteRevoked(h: string, revoked: boolean) { const i = this.d.invites[h]; if (i) { i.revoked = revoked; this.save(); } }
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
    async getUser(id) { const s = await db.doc(`${C.users}/${id}`).get(); return s.exists ? (s.data() as User) : null; },
    async putUser(u) {
      const ref = db.doc(`${C.users}/${u.id}`);
      await db.runTransaction(async (tx: any) => {
        const x = await tx.get(ref);
        // createdAt chỉ đặt lần đầu; các lần sau giữ nguyên, merge để không mất trường khác.
        tx.set(ref, JSON.parse(JSON.stringify({ ...u, createdAt: x.exists ? x.data().createdAt ?? u.createdAt : (u.createdAt ?? Date.now()) })), { merge: true });
      });
    },
    async listUsers() { return (await db.collection(C.users).get()).docs.map((d: any) => d.data() as User); },
    async getProgress(u, l) { const s = await db.doc(`${C.progress}/${pid(u, l)}`).get(); return s.exists ? (s.data() as Progress) : emptyProgress(); },
    async putProgress(u, l, p) { await db.doc(`${C.progress}/${pid(u, l)}`).set(JSON.parse(JSON.stringify({ ...p, uid: u, labId: l }))); },
    async addSubmission(s) { await db.collection(C.submissions).add(s); },
    async addNote(u, l, t) { await db.collection(C.notes(pid(u, l))).add({ text: t, ts: Date.now() }); },
    async listNotes(u, l) { return (await db.collection(C.notes(pid(u, l))).get()).docs.map((d: any) => d.data().text as string); },
    async addReview(r) { await db.collection(C.reviewQueue).add(r); },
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
      const rows = (await q.limit(500).get()).docs.map((d: any) => d.data() as Submission);
      return rows.filter((x: Submission) => !f.labId || x.labId === f.labId).sort((a: Submission, b: Submission) => b.ts - a.ts).slice(0, f.limit ?? 100);
    },
    async ping() { await db.doc(`${C.meta}/schema`).get(); },
    async putFeedback(f) { await db.doc(`${C.feedback}/${pid(f.uid, f.labId)}`).set(JSON.parse(JSON.stringify(f))); },
    async getFeedback(u, l) { const x = await db.doc(`${C.feedback}/${pid(u, l)}`).get(); return x.exists ? (x.data() as Feedback) : null; },
    async listFeedback() { return (await db.collection(C.feedback).limit(2000).get()).docs.map((d: any) => d.data() as Feedback); },
    async addAnnouncement(a) { return (await db.collection(C.announcements).add(a)).id; },
    async listAnnouncements(limit = 20) { return (await db.collection(C.announcements).orderBy('createdAt', 'desc').limit(limit).get()).docs.map((d: any) => ({ id: d.id, ...d.data() }) as Announcement); },
    async deleteAnnouncement(id) { await db.doc(`${C.announcements}/${id}`).delete(); },
    async addReport(r) { return (await db.collection(C.reports).add(JSON.parse(JSON.stringify(r)))).id; },
    async listReports(f = {}) {
      const q: any = f.uid ? db.collection(C.reports).where('uid', '==', f.uid) : db.collection(C.reports).orderBy('createdAt', 'desc');
      return (await q.limit(500).get()).docs.map((d: any) => ({ id: d.id, ...d.data() }) as Report).sort((a: Report, b: Report) => b.createdAt - a.createdAt);
    },
    async updateReport(id, patch) {
      const ref = db.doc(`${C.reports}/${id}`);
      if (!(await ref.get()).exists) return false;
      await ref.set(JSON.parse(JSON.stringify({ status: patch.status, updatedAt: Date.now(), ...(patch.note !== undefined ? { note: patch.note } : {}) })), { merge: true });
      return true;
    },
    async listEventsByUid(uid, limit = 1000) {
      const rows = (await db.collection(C.events).where('uid', '==', uid).limit(limit).get()).docs.map((d: any) => d.data() as ActivityEvent);
      return rows.sort((a: ActivityEvent, b: ActivityEvent) => b.ts - a.ts);
    },
    async setUserDisabled(uid, disabled) { await db.doc(`${C.users}/${uid}`).set({ disabled }, { merge: true }); },
    async listAllProgress() {
      return (await db.collection(C.progress).get()).docs.map((d: any) => {
        const x = d.data();
        const cut = d.id.lastIndexOf('_');   // id lab chỉ có chữ thường, số, '-' nên '_' cuối cùng là chỗ ngăn
        return { uid: x.uid ?? d.id.slice(0, cut), labId: x.labId ?? d.id.slice(cut + 1), progress: x as Progress };
      });
    },
    async createInvite(i) {
      const ref = db.doc(`${C.invites}/${i.hash}`);
      return db.runTransaction(async (tx: any) => { if ((await tx.get(ref)).exists) return false; tx.set(ref, JSON.parse(JSON.stringify(i))); return true; });
    },
    async getInvite(h) { const x = await db.doc(`${C.invites}/${h}`).get(); return x.exists ? (x.data() as InviteRec) : null; },
    async listInvites() { return (await db.collection(C.invites).orderBy('createdAt', 'desc').limit(500).get()).docs.map((d: any) => d.data() as InviteRec); },
    async setInviteRevoked(h, revoked) { await db.doc(`${C.invites}/${h}`).set({ revoked }, { merge: true }); },
    async addEvent(e) { await db.collection(C.events).add(JSON.parse(JSON.stringify(e))); },
    async listEvents(limit = 100) { return (await db.collection(C.events).orderBy('ts', 'desc').limit(limit).get()).docs.map((d: any) => d.data() as ActivityEvent); },
    async listReviews() { return (await db.collection(C.reviewQueue).orderBy('ts', 'desc').limit(200).get()).docs.map((d: any) => d.data() as Review); },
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
