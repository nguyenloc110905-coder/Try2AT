import { z } from 'zod';
import type { Progress } from './hints.ts';
import type { ActivityEvent } from './schema.ts';
import type {
  ApiTokenRecord,
  Bookmark,
  Certificate,
  Review,
  Submission,
  User,
  UserPreferences,
  UserSession,
  UserSocialLinks,
} from './store.ts';

export const UserSocialLinksSchema: z.ZodType<UserSocialLinks> = z.object({
  github: z.string().max(256).optional(),
  linkedin: z.string().max(256).optional(),
  website: z.string().max(256).optional(),
});

export const UserPreferencesSchema: z.ZodType<UserPreferences> = z.object({
  theme: z.enum(['light', 'dark', 'system']).optional(),
  defaultLabTtlMinutes: z.number().int().min(10).max(480).optional(),
  mysteryMode: z.boolean().optional(),
  emailDigest: z.union([z.boolean(), z.enum(['off', 'daily', 'weekly'])]).optional(),
  weeklyGoalLabs: z.number().int().min(1).max(100).optional(),
});

export const UserSchema: z.ZodType<User> = z.object({
  id: z.string().min(1),
  name: z.string(),
  role: z.enum(['student', 'staff']),
  createdAt: z.number().optional(),
  lastLoginAt: z.number().optional(),
  disabled: z.boolean().optional(),
  handle: z.string().optional(),
  handleLower: z.string().optional(),
  bio: z.string().optional(),
  avatarUrl: z.string().optional(),
  country: z.string().optional(),
  organization: z.string().optional(),
  xp: z.number().optional(),
  leaderboardOptIn: z.boolean().optional(),
  showOnLeaderboard: z.boolean().optional(),
  preferredDifficulty: z.enum(['apprentice', 'practitioner', 'expert']).optional(),
  socialLinks: UserSocialLinksSchema.optional(),
  preferences: UserPreferencesSchema.optional(),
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
  firstOpenAt: z.number().optional(),
  lastActivityAt: z.number().optional(),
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
  mismatchReason: z.enum(['other_user', 'wrong_lab']).optional(),
  matchedLabId: z.string().min(1).optional(),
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

export const ApiTokenSchema: z.ZodType<ApiTokenRecord> = z.object({
  id: z.string().min(1),
  uid: z.string().min(1),
  name: z.string().min(1).max(100),
  prefix: z.string().min(1).max(32),
  tokenHash: z.string().min(16),
  scopes: z.array(z.string()),
  createdAt: z.number(),
  lastUsedAt: z.number().optional(),
  expiresAt: z.number().optional(),
  revoked: z.boolean(),
  revokedAt: z.number().optional(),
});

export const UserSessionSchema: z.ZodType<UserSession> = z.object({
  id: z.string().min(1),
  uid: z.string().min(1),
  userAgent: z.string().max(512).optional(),
  ipHash: z.string().max(128).optional(),
  createdAt: z.number(),
  lastSeenAt: z.number(),
  expiresAt: z.number().optional(),
  revoked: z.boolean(),
  revokedAt: z.number().optional(),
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
