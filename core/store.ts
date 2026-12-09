import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { type Progress, emptyProgress } from './hints.ts';

export interface User { id: string; name: string; role: 'student' | 'staff' }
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
  /** Trả true nếu còn trong hạn mức. Phải nguyên tử. */
  rateHit(key: string, limit: number, windowMs: number): Promise<boolean>;
}

interface Data {
  users: Record<string, User>; progress: Record<string, Progress>;
  submissions: Submission[]; notes: Record<string, string[]>; reviews: Review[];
  rate: Record<string, { start: number; n: number }>;
}

/** Dev/test: bộ nhớ, tuỳ chọn lưu JSON. Một process duy nhất nên không cần khoá. */
export class MemoryStore implements PortalStore {
  d: Data = { users: {}, progress: {}, submissions: [], notes: {}, reviews: [], rate: {} };
  constructor(private file?: string) {
    if (file && existsSync(file)) this.d = JSON.parse(readFileSync(file, 'utf8'));
  }
  private save() {
    if (!this.file) return;
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file, JSON.stringify(this.d));
  }
  async getUser(id: string) { return this.d.users[id] ?? null; }
  async putUser(u: User) { this.d.users[u.id] = u; this.save(); }
  async listUsers() { return Object.values(this.d.users); }
  async getProgress(u: string, l: string) { return this.d.progress[`${u}_${l}`] ?? emptyProgress(); }
  async putProgress(u: string, l: string, p: Progress) { this.d.progress[`${u}_${l}`] = p; this.save(); }
  async addSubmission(s: Submission) { this.d.submissions.push(s); this.save(); }
  async addNote(u: string, l: string, t: string) { (this.d.notes[`${u}_${l}`] ??= []).push(t); this.save(); }
  async listNotes(u: string, l: string) { return this.d.notes[`${u}_${l}`] ?? []; }
  async addReview(r: Review) { this.d.reviews.push(r); this.save(); }
  async listReviews() { return [...this.d.reviews].reverse(); }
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
  const modName = 'firebase-admin/app';
  const { initializeApp, applicationDefault, getApps } = await import(modName);
  const { getFirestore } = await import('firebase-admin/firestore');
  const { getApp } = await import('firebase-admin/app');
  const emulator = !!process.env.FIRESTORE_EMULATOR_HOST;
  const projectId = process.env.FIREBASE_PROJECT_ID ?? (emulator ? 'demo-try2at' : undefined);
  if (!emulator && !projectId) throw new Error('STORE=firestore cần FIREBASE_PROJECT_ID (hoặc FIRESTORE_EMULATOR_HOST khi dev)');
  if (!getApps().length)
    initializeApp(emulator ? { projectId } : { projectId, credential: applicationDefault() });  // emulator: không cần credential
  // Tên database: mặc định "(default)"; console mới có thể tạo tên "default" (không ngoặc).
  const dbId = process.env.FIRESTORE_DATABASE_ID;
  const db = dbId && dbId !== '(default)' ? getFirestore(getApp(), dbId) : getFirestore();
  const pid = (u: string, l: string) => `${u}_${l}`;
  return {
    async getUser(id) { const s = await db.doc(`users/${id}`).get(); return s.exists ? (s.data() as User) : null; },
    async putUser(u) { await db.doc(`users/${u.id}`).set(u); },
    async listUsers() { return (await db.collection('users').get()).docs.map((d: any) => d.data() as User); },
    async getProgress(u, l) { const s = await db.doc(`progress/${pid(u, l)}`).get(); return s.exists ? (s.data() as Progress) : emptyProgress(); },
    async putProgress(u, l, p) { await db.doc(`progress/${pid(u, l)}`).set(JSON.parse(JSON.stringify(p))); },
    async addSubmission(s) { await db.collection('submissions').add(s); },
    async addNote(u, l, t) { await db.collection(`progress/${pid(u, l)}/notes`).add({ text: t, ts: Date.now() }); },
    async listNotes(u, l) { return (await db.collection(`progress/${pid(u, l)}/notes`).get()).docs.map((d: any) => d.data().text as string); },
    async addReview(r) { await db.collection('reviewQueue').add(r); },
    async listReviews() { return (await db.collection('reviewQueue').orderBy('ts', 'desc').limit(200).get()).docs.map((d: any) => d.data() as Review); },
    async rateHit(key, limit, windowMs) {
      const ref = db.doc(`rate/${key}`);
      try { return await db.runTransaction(async (tx: any) => {
        const s = await tx.get(ref);
        const now = Date.now();
        const r = s.exists ? s.data() : null;
        if (!r || now - r.start >= windowMs) { tx.set(ref, { start: now, n: 1 }); return true; }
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
