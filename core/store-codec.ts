import { z } from 'zod';
import type { Progress } from './hints.ts';
import {
  QuoteRequestSchema,
  type ActivityEvent,
  type AuditLogEntry,
  type NoteRecord,
  type SchemaMeta,
  type SeasonRecord,
} from './schema.ts';

export { QuoteRequestSchema };
import type {
  ApiTokenRecord,
  BillingReceiptRecord,
  Bookmark,
  Certificate,
  CommunityWriteup,
  EntitlementRecord,
  ExamAttemptRecord,
  ExamVoucherInventory,
  FlagIndexEntry,
  InviteRecord,
  MissionClaimRecord,
  OrgInviteRecord,
  OrganizationAssignment,
  OrganizationCohort,
  OrganizationMember,
  OrganizationRecord,
  OrganizationSsoConfig,
  PlatformStateRecord,
  ProcessedWebhookRecord,
  Review,
  StoredProgress,
  Submission,
  TopicProgressEntry,
  TopicProgressRecord,
  User,
  UserPreferences,
  UserSession,
  UserSocialLinks,
} from './store.ts';

const EpochMs = z.number().finite().nonnegative();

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
  id: z.string().min(1).max(128),
  name: z.string().max(120),
  role: z.enum(['student', 'staff']),
  email: z.string().max(254).optional(),
  createdAt: EpochMs.optional(),
  lastLoginAt: EpochMs.optional(),
  disabled: z.boolean().optional(),
  invitedBy: z.string().min(1).max(128).optional(),
  rulesAcceptedAt: EpochMs.optional(),
  rulesVersion: z.string().min(1).max(32).optional(),
  handle: z.string().max(64).optional(),
  handleLower: z.string().max(64).optional(),
  bio: z.string().max(500).optional(),
  avatarUrl: z.string().max(512).optional(),
  country: z.string().max(64).optional(),
  organization: z.string().max(128).optional(),
  xp: z.number().finite().nonnegative().optional(),
  leaderboardOptIn: z.boolean().optional(),
  showOnLeaderboard: z.boolean().optional(),
  preferredDifficulty: z.enum(['apprentice', 'practitioner', 'expert']).optional(),
  socialLinks: UserSocialLinksSchema.optional(),
  preferences: UserPreferencesSchema.optional(),
  mfaEnabled: z.boolean().optional(),
  mfaSecret: z.string().max(128).optional(),
  mfaPendingSecret: z.string().max(128).optional(),
  mfaBackupCodeHashes: z.array(z.string().min(16).max(128)).max(20).optional(),
  mfaEnabledAt: EpochMs.optional(),
});

export const BookmarkSchema: z.ZodType<Bookmark> = z.object({
  uid: z.string().min(1).max(128),
  labId: z.string().min(1).max(128),
  createdAt: EpochMs,
});

export const CertificateSchema: z.ZodType<Certificate> = z.object({
  id: z.string().min(1).max(128),
  uid: z.string().min(1).max(128),
  pathId: z.string().min(1).max(128),
  pathTitle: z.string().min(1).max(200),
  issuedAt: EpochMs,
  solvedLabIds: z.array(z.string().min(1).max(128)).max(200),
  revoked: z.boolean().optional(),
  revokedAt: EpochMs.optional(),
  revokedReason: z.string().max(400).optional(),
  isStaffPractice: z.boolean().optional(),
});

export const ProgressSchema: z.ZodType<Progress> = z.object({
  firstOpenAt: EpochMs.optional(),
  lastActivityAt: EpochMs.optional(),
  activeMinutes: z.number().finite().nonnegative(),
  wrongSubmits: z.number().int().nonnegative(),
  solvedAt: EpochMs.optional(),
  earlyL2Unlocked: z.boolean().optional(),
});

export const StoredProgressSchema: z.ZodType<StoredProgress> = z.object({
  uid: z.string().min(1).max(128).optional(),
  labId: z.string().min(1).max(128).optional(),
  updatedAt: EpochMs.optional(),
  firstOpenAt: EpochMs.optional(),
  lastActivityAt: EpochMs.optional(),
  activeMinutes: z.number().finite().nonnegative(),
  wrongSubmits: z.number().int().nonnegative(),
  solvedAt: EpochMs.optional(),
  earlyL2Unlocked: z.boolean().optional(),
});

export const NoteRecordSchema: z.ZodType<NoteRecord> = z.object({
  text: z.string().min(1).max(16_384),
  ts: EpochMs,
});

export const SubmissionSchema: z.ZodType<Submission> = z.object({
  uid: z.string().min(1).max(128),
  labId: z.string().min(1).max(128),
  value: z.string().max(256),
  correct: z.boolean(),
  ts: EpochMs,
  mismatchReason: z.enum(['other_user', 'wrong_lab']).optional(),
  matchedLabId: z.string().min(1).max(128).optional(),
});

export const ReviewSignalSchema = z.object({
  type: z.enum([
    'cross_user_flag',
    'zero_activity_solve',
    'fast_solve',
    'submission_burst',
    'identical_wrong_sequence',
    'shared_session_context',
  ]),
  summary: z.string().min(1).max(256),
  ts: EpochMs,
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const ReviewSchema: z.ZodType<Review> = z.object({
  id: z.string().min(1).max(128).optional(),
  uid: z.string().min(1).max(128),
  labId: z.string().min(1).max(128),
  value: z.string().max(256),
  ownerUid: z.string().max(128),
  ts: EpochMs,
  signalType: z
    .enum([
      'cross_user_flag',
      'zero_activity_solve',
      'fast_solve',
      'submission_burst',
      'identical_wrong_sequence',
      'shared_session_context',
    ])
    .optional(),
  summary: z.string().max(256).optional(),
  signals: z.array(ReviewSignalSchema).max(50).optional(),
  status: z.enum(['pending', 'reviewed', 'dismissed', 'confirmed']).optional(),
  resolutionNote: z.string().max(2000).optional(),
  resolvedBy: z.string().min(1).max(128).optional(),
  resolvedAt: EpochMs.optional(),
  updatedAt: EpochMs.optional(),
});

export const ActivityEventSchema: z.ZodType<ActivityEvent> = z.object({
  uid: z.string().min(1).max(128),
  type: z.enum(['login', 'launch', 'solve']),
  labId: z.string().max(128).optional(),
  provider: z.string().max(64).optional(),
  ts: EpochMs,
});

export const AuditLogSchema: z.ZodType<AuditLogEntry> = z.object({
  uid: z.string().min(1).max(128),
  action: z.string().min(1).max(128),
  targetId: z.string().max(128).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  createdAt: EpochMs,
});

export const InviteRecordSchema: z.ZodType<InviteRecord> = z.object({
  code: z.string().min(1).max(128),
  uid: z.string().min(1).max(128),
  name: z.string().min(1).max(120),
  role: z.enum(['student', 'staff']),
  expiresAt: EpochMs.optional(),
  revoked: z.boolean().optional(),
  singleUse: z.boolean().optional(),
  usedAt: EpochMs.optional(),
  usedBy: z.string().min(1).max(128).optional(),
  createdAt: EpochMs,
  createdBy: z.string().min(1).max(128),
});

export const ApiTokenSchema: z.ZodType<ApiTokenRecord> = z.object({
  id: z.string().min(1).max(128),
  uid: z.string().min(1).max(128),
  name: z.string().min(1).max(100),
  prefix: z.string().min(1).max(32),
  tokenHash: z.string().min(16).max(128),
  scopes: z.array(z.string().min(1).max(64)).max(20),
  createdAt: EpochMs,
  lastUsedAt: EpochMs.optional(),
  expiresAt: EpochMs.optional(),
  revoked: z.boolean(),
  revokedAt: EpochMs.optional(),
});

export const UserSessionSchema: z.ZodType<UserSession> = z.object({
  id: z.string().min(1).max(128),
  uid: z.string().min(1).max(128),
  userAgent: z.string().max(512).optional(),
  ipHash: z.string().max(128).optional(),
  createdAt: EpochMs,
  lastSeenAt: EpochMs,
  expiresAt: EpochMs.optional(),
  revoked: z.boolean(),
  revokedAt: EpochMs.optional(),
});

export const SeasonSchema: z.ZodType<SeasonRecord> = z.object({
  id: z.string().min(1).max(64),
  title: z.string().min(1).max(120),
  startsAt: EpochMs,
  endsAt: EpochMs,
  active: z.boolean(),
  number: z.number().int().nonnegative().optional(),
  shortName: z.string().min(1).max(64).optional(),
  theme: z.string().min(1).max(120).optional(),
  highlights: z.string().max(400).optional(),
});

export const ExamStageSchema = z.object({
  stageIndex: z.number().int().min(0).max(20),
  stageToken: z.string().min(1).max(64).optional(),
  label: z.string().min(1).max(120),
  labId: z.string().min(1).max(128),
  launched: z.boolean(),
  solved: z.boolean(),
  solvedAt: EpochMs.nullable(),
  attempts: z.number().int().nonnegative(),
});

export const ExamAttemptSchema: z.ZodType<ExamAttemptRecord> = z.object({
  id: z.string().min(1).max(128),
  uid: z.string().min(1).max(128),
  tierId: z.enum(['tcwa', 'tcwp', 'tcae']),
  tierCode: z.enum(['TCWA', 'TCWP', 'TCAE']),
  tierTitle: z.string().min(1).max(200),
  durationMinutes: z.number().int().positive().max(600),
  attemptSeed: z.string().min(8).max(128).optional(),
  status: z.enum(['in_progress', 'passed', 'failed', 'expired']),
  startedAt: EpochMs,
  expiresAt: EpochMs,
  finishedAt: EpochMs.nullable(),
  durationSeconds: z.number().int().nonnegative().nullable(),
  scorePct: z.number().min(0).max(100),
  certificateId: z.string().min(1).max(128).nullable(),
  isStaffPractice: z.boolean().optional(),
  stages: z.array(ExamStageSchema).max(20),
});

export const MissionClaimSchema: z.ZodType<MissionClaimRecord> = z.object({
  id: z.string().min(1).max(200).optional(),
  uid: z.string().min(1).max(128),
  periodKey: z.string().min(1).max(32),
  missionId: z.string().min(1).max(64),
  rewardXp: z.number().int().nonnegative().max(10_000),
  claimedAt: EpochMs,
});

export const CommunityWriteupSchema: z.ZodType<CommunityWriteup> = z.object({
  id: z.string().min(1).max(128),
  uid: z.string().min(1).max(128),
  labId: z.string().min(1).max(128),
  title: z.string().min(1).max(200),
  summary: z.string().max(500).optional(),
  content: z.string().min(1).max(40_000),
  status: z.enum(['pending', 'approved', 'rejected']),
  authorName: z.string().max(120).optional(),
  authorHandle: z.string().max(64).nullable().optional(),
  upvoterUids: z.array(z.string().min(1).max(128)).max(50_000).optional(),
  createdAt: EpochMs,
  updatedAt: EpochMs,
  reviewedBy: z.string().min(1).max(128).optional(),
  reviewedAt: EpochMs.optional(),
  reviewNote: z.string().max(1000).optional(),
});

export const TopicProgressEntrySchema: z.ZodType<TopicProgressEntry> = z.object({
  read: z.boolean(),
  revision: z.number().int().nonnegative().optional(),
  readAt: EpochMs.optional(),
  quizScore: z.number().int().nonnegative().max(100).optional(),
  quizTotal: z.number().int().nonnegative().max(100).optional(),
  quizMastered: z.boolean().optional(),
  checklistDone: z.array(z.number().int().nonnegative().max(200)).max(200).optional(),
});

export const TopicProgressRecordSchema: z.ZodType<TopicProgressRecord> = z.object({
  uid: z.string().min(1).max(128),
  topics: z.record(z.string().min(1).max(80), TopicProgressEntrySchema),
  updatedAt: EpochMs,
});

export const PlatformStateSchema: z.ZodType<PlatformStateRecord> = z.object({
  key: z.string().min(1).max(128),
  value: z.unknown(),
  updatedAt: EpochMs,
});

/**
 * Invariant #5: `flag_index` stores ONLY a 64-char lowercase hex keyed HMAC digest,
 * NEVER plaintext `FLAG{...}` tokens.
 */
export const FlagIndexSchema: z.ZodType<FlagIndexEntry> = z.object({
  hash: z.string().regex(/^[0-9a-f]{64}$/),
  uid: z.string().min(1).max(128),
  labId: z.string().min(1).max(128),
  createdAt: EpochMs,
});

export const ExamVoucherInventorySchema: z.ZodType<ExamVoucherInventory> = z.object({
  tcwa: z.number().int().nonnegative().max(10_000),
  tcwp: z.number().int().nonnegative().max(10_000),
  tcae: z.number().int().nonnegative().max(10_000),
});

export const BillingReceiptSchema: z.ZodType<BillingReceiptRecord> = z.object({
  id: z.string().min(1).max(128),
  provider: z.enum(['stripe', 'payos', 'sandbox', 'manual']),
  eventId: z.string().min(1).max(200),
  kind: z.enum(['plan', 'voucher']),
  itemId: z.string().min(1).max(64),
  amountUsd: z.number().finite().nonnegative().max(1_000_000),
  amountVnd: z.number().finite().nonnegative().max(100_000_000_000).optional(),
  currency: z.string().min(3).max(12),
  status: z.enum(['paid', 'refunded']),
  createdAt: EpochMs,
});

export const EntitlementSchema: z.ZodType<EntitlementRecord> = z.object({
  uid: z.string().min(1).max(128),
  plan: z.enum(['free', 'pro', 'enterprise']),
  status: z.enum(['active', 'past_due', 'canceled', 'trialing']),
  provider: z.enum(['stripe', 'payos', 'sandbox', 'manual']).optional(),
  customerId: z.string().max(128).optional(),
  subscriptionId: z.string().max(128).optional(),
  subscriptionEventAt: EpochMs.optional(),
  currentPeriodEnd: EpochMs.optional(),
  seatLimit: z.number().int().min(1).max(100_000).optional(),
  vouchers: ExamVoucherInventorySchema,
  retakeCooldownUntil: EpochMs.optional(),
  receipts: z.array(BillingReceiptSchema).max(200).optional(),
  updatedAt: EpochMs,
});

export const ProcessedWebhookSchema: z.ZodType<ProcessedWebhookRecord> = z.object({
  eventId: z.string().min(1).max(200),
  provider: z.string().min(1).max(64),
  processedAt: EpochMs,
});

export const OrganizationMemberSchema: z.ZodType<OrganizationMember> = z.object({
  uid: z.string().min(1).max(128),
  email: z.string().max(254).optional(),
  displayName: z.string().max(120).optional(),
  role: z.enum(['owner', 'manager', 'member']),
  cohortId: z.string().max(128).optional(),
  joinedAt: EpochMs,
  consentedAt: z.string().max(64).optional(),
  provisionedBy: z.enum(['manual', 'scim', 'sso', 'invite']).optional(),
  externalId: z.string().max(200).optional(),
});

export const OrgInviteSchema: z.ZodType<OrgInviteRecord> = z.object({
  id: z.string().min(1).max(128),
  orgId: z.string().min(1).max(128),
  orgName: z.string().min(1).max(140),
  email: z.string().min(3).max(254),
  displayName: z.string().max(120).optional(),
  role: z.enum(['manager', 'member']),
  cohortId: z.string().max(128).optional(),
  invitedBy: z.string().min(1).max(128),
  status: z.enum(['pending', 'accepted', 'declined']),
  createdAt: EpochMs,
  expiresAt: EpochMs,
  respondedAt: EpochMs.optional(),
});

export const OrganizationCohortSchema: z.ZodType<OrganizationCohort> = z.object({
  id: z.string().min(1).max(128),
  name: z.string().min(1).max(120),
  createdAt: EpochMs,
});

export const OrganizationAssignmentSchema: z.ZodType<OrganizationAssignment> = z.object({
  id: z.string().min(1).max(128),
  title: z.string().min(1).max(200),
  labIds: z.array(z.string().min(1).max(128)).min(1).max(100),
  dueAt: EpochMs,
  cohortId: z.string().max(128).optional(),
  createdBy: z.string().min(1).max(128),
  createdAt: EpochMs,
});

export const OrganizationSsoConfigSchema: z.ZodType<OrganizationSsoConfig> = z.object({
  protocol: z.enum(['saml2', 'oidc']),
  enabled: z.boolean(),
  allowedDomain: z.string().min(3).max(253),
  idpEntityId: z.string().max(512).optional(),
  ssoUrl: z.string().max(512).optional(),
  issuerUrl: z.string().max(512).optional(),
  clientId: z.string().max(256).optional(),
  oidcClientSecretEnc: z.string().max(4096).optional(),
  certificateFingerprint: z.string().max(256).optional(),
  secondaryCertificateFingerprint: z.string().max(256).optional(),
  idpCertificatePem: z.string().max(16_384).optional(),
  secondaryIdpCertificatePem: z.string().max(16_384).optional(),
  updatedAt: EpochMs,
});

export const OrganizationSchema: z.ZodType<OrganizationRecord> = z.object({
  id: z.string().min(1).max(128),
  name: z.string().min(1).max(140),
  slug: z.string().min(2).max(80),
  ownerUid: z.string().min(1).max(128),
  seatLimit: z.number().int().min(1).max(100_000),
  ssoDomain: z.string().max(253).optional(),
  ssoConfig: OrganizationSsoConfigSchema.optional(),
  scimTokenHash: z.string().max(128).optional(),
  scimTokenPrefix: z.string().max(32).optional(),
  memberUids: z.array(z.string().min(1).max(128)).max(100_000).optional(),
  members: z.array(OrganizationMemberSchema).max(100_000),
  cohorts: z.array(OrganizationCohortSchema).max(500),
  assignments: z.array(OrganizationAssignmentSchema).max(500),
  createdAt: EpochMs,
  updatedAt: EpochMs,
});

export const SchemaMetaSchema: z.ZodType<SchemaMeta> = z.object({
  version: z.number().int().positive(),
  collections: z.array(z.string().min(1)),
  createdAt: EpochMs.optional(),
  updatedAt: EpochMs,
  appliedMigrations: z
    .array(
      z.object({
        id: z.string().min(1).max(128),
        description: z.string().min(1).max(256),
        appliedAt: EpochMs,
      }),
    )
    .optional(),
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
