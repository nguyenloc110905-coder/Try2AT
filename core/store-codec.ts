import { z } from 'zod';
import type { Progress } from './hints.ts';
import type { ActivityEvent } from './schema.ts';
import type { Bookmark, Certificate, Review, Submission, User } from './store.ts';

export const UserSchema: z.ZodType<User> = z.object({
  id: z.string().min(1),
  name: z.string(),
  role: z.enum(['student', 'staff']),
  createdAt: z.number().optional(),
  lastLoginAt: z.number().optional(),
  disabled: z.boolean().optional(),
  handle: z.string().optional(),
  bio: z.string().optional(),
  showOnLeaderboard: z.boolean().optional(),
  preferredDifficulty: z.enum(['apprentice', 'practitioner', 'expert']).optional(),
});

export const BookmarkSchema: z.ZodType<Bookmark> = z.object({
  uid: z.string().min(1),
  labId: z.string().min(1),
  createdAt: z.number(),
});

export const CertificateSchema: z.ZodType<Certificate> = z.object({
  id: z.string().min(1),
  uid: z.string().min(1),
  pathId: z.string().min(1),
  pathTitle: z.string().min(1),
  issuedAt: z.number(),
  solvedLabIds: z.array(z.string()),
});

export const ProgressSchema: z.ZodType<Progress> = z.object({
  firstOpenAt: z.number(),
  lastActivityAt: z.number(),
  activeMinutes: z.number(),
  wrongSubmits: z.number(),
  solvedAt: z.number().optional(),
});

export const SubmissionSchema: z.ZodType<Submission> = z.object({
  uid: z.string().min(1),
  labId: z.string().min(1),
  value: z.string(),
  correct: z.boolean(),
  ts: z.number(),
});

export const ReviewSchema: z.ZodType<Review> = z.object({
  uid: z.string().min(1),
  labId: z.string().min(1),
  value: z.string(),
  ownerUid: z.string().min(1),
  ts: z.number(),
});

export const ActivityEventSchema: z.ZodType<ActivityEvent> = z.object({
  uid: z.string().min(1),
  type: z.enum(['login', 'launch', 'solve']),
  labId: z.string().optional(),
  provider: z.string().optional(),
  ts: z.number(),
});

/** Kiểm tra hình dạng document khi đọc; sai thì ghi log và trả null để không sập trang. */
export function parseDoc<T>(schema: z.ZodType<T>, raw: unknown, label: string): T | null {
  const res = schema.safeParse(raw);
  if (!res.success) {
    console.error(`[store] document sai hình dạng (${label}):`, res.error.issues);
    return null;
  }
  return res.data;
}

/** Lọc danh sách document đọc từ kho, bỏ qua bản ghi hỏng sau khi đã ghi log. */
export function parseDocList<T>(schema: z.ZodType<T>, rows: unknown[], label: string): T[] {
  const out: T[] = [];
  for (const row of rows) {
    const parsed = parseDoc(schema, row, label);
    if (parsed !== null) out.push(parsed);
  }
  return out;
}

/** Chuẩn hoá document trước khi ghi Firestore (kiểm tra kiểu và bỏ trường undefined). */
export function serializeDoc<T>(schema: z.ZodType<T>, doc: T): Record<string, unknown> {
  return JSON.parse(JSON.stringify(schema.parse(doc))) as Record<string, unknown>;
}
