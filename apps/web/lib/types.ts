export type Difficulty = 'apprentice' | 'practitioner' | 'expert';

export type EmailDigestPreference = boolean | 'off' | 'daily' | 'weekly';

export interface UserSocialLinks {
  github?: string;
  linkedin?: string;
  website?: string;
}

export interface Me {
  id: string;
  name: string;
  role: 'student' | 'staff';
  handle?: string;
  bio?: string;
  avatarUrl?: string;
  country?: string;
  organization?: string;
  socialLinks?: UserSocialLinks;
  showOnLeaderboard?: boolean;
  leaderboardOptIn?: boolean;
  preferredDifficulty?: Difficulty;
  preferences?: {
    theme?: 'light' | 'dark' | 'system';
    defaultLabTtlMinutes?: number;
    mysteryMode?: boolean;
    emailDigest?: EmailDigestPreference;
    weeklyGoalLabs?: number;
  };
  createdAt?: number;
  lastLoginAt?: number;
  rulesAcceptedAt?: number;
  rulesVersion?: string;
}

export interface AuthConfig {
  social: boolean;
  codeLogin: boolean;
  openSignup: boolean;
  providers: {
    google: boolean;
    github: boolean;
    facebook: boolean;
    emailPassword: boolean;
    inviteCode: boolean;
  };
}

export interface ApiTokenItem {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  createdAt: number;
  lastUsedAt: number | null;
  expiresAt: number | null;
  revoked: boolean;
  revokedAt?: number | null;
}

export interface CreatedApiTokenResponse extends ApiTokenItem {
  token: string;
}

export interface SessionItem {
  id: string;
  userAgent: string;
  createdAt: number;
  lastSeenAt: number;
  expiresAt: number | null;
  revoked: boolean;
  revokedAt: number | null;
  current: boolean;
}

export interface LinkedProviderItem {
  provider: string;
  label: string;
  linked: boolean;
  lastUsedAt: number | null;
}

export interface SecurityAuditItem {
  id: string;
  type: 'login' | 'token_created' | 'token_revoked' | 'session_revoked';
  summary: string;
  provider: string | null;
  ts: number;
}

export interface SecurityOverviewResponse {
  linkedProviders: LinkedProviderItem[];
  activeSessionsCount: number;
  activeTokensCount: number;
  lastLoginAt: number | null;
  auditLog: SecurityAuditItem[];
}

export interface PublicProfileResponse {
  handle: string;
  name: string;
  avatarUrl: string | null;
  bio: string | null;
  country: string | null;
  organization: string | null;
  socialLinks: UserSocialLinks;
  joinedAt: number | null;
  rank: number | null;
  league: LeagueName;
  leagueColor: string;
  elo: number;
  eloTier: string;
  rankTier: string;
  xp: number;
  streakDays: number;
  longestStreak: number;
  firstBloods: number;
  solvedCount: number;
  totalLiveLabs: number;
  tierCounts: Record<Difficulty, number>;
  badges: BadgeProgress[];
  certificates: {
    id: string;
    pathId: string;
    pathTitle: string;
    issuedAt: number;
    solvedCount: number;
    verifyUrl: string;
    pdfUrl: string;
  }[];
  recentSolves: {
    labId: string;
    title: string;
    topic: string;
    difficulty: Difficulty;
    points: number;
    solvedAt: number;
    firstBlood: boolean;
  }[];
}

export interface LabSummary {
  id: string;
  chapter: number;
  title: string;
  mode: 'guided' | 'capstone';
  difficulty?: Difficulty;
  class?: 'A' | 'B';
  tags: string[];
  solved: boolean;
  started: boolean;
}

export interface LabDetail extends LabSummary {
  brief: string;
  launchable: boolean;
  examMode?: boolean;
  mysteryMode?: boolean;
  progress: { activeMinutes: number; wrongSubmits: number; solvedAt: number | null };
}

export interface InstanceStatusResponse {
  labId: string;
  class?: 'A' | 'B';
  status:
    | 'idle'
    | 'ready'
    | 'unavailable'
    | 'queued'
    | 'starting'
    | 'running'
    | 'stopping'
    | 'stopped'
    | 'expired'
    | 'error';
  launchable: boolean;
  instanceId?: string | null;
  url?: string | null;
  expiresAt?: number | null;
  remainingSeconds?: number | null;
  queuePosition?: number | null;
  estimatedWaitSeconds?: number | null;
  updatedAt?: number | null;
}

export interface CapstoneStepsResponse {
  labId: string;
  completedCount: number;
  totalSteps: number;
}

export interface LabNoteItem {
  id: string;
  text: string;
  createdAt: number;
  updatedAt?: number;
}

export type LabProxyMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS';

export interface LabProxyRequest {
  method?: LabProxyMethod;
  path?: string;
  headers?: Record<string, string>;
  body?: string;
  rawRequest?: string;
  callerCookies?: Record<string, string>;
  resetCookies?: boolean;
  intruderLite?: boolean;
  batch?: boolean;
}

export interface LabProxyResponse {
  ok: true;
  request: {
    method: LabProxyMethod;
    path: string;
    headers: Record<string, string>;
    body: string;
    rawRequest: string;
  };
  response: {
    status: number;
    statusText: string;
    durationMs: number;
    headers: Record<string, string>;
    setCookies: string[];
    body: string;
    sizeBytes: number;
    responseLength: number;
    truncated: boolean;
    contentType: string;
    rawResponse: string;
  };
  rawRequest: string;
  rawResponse: string;
  requestHeaders: Record<string, string>;
  responseHeaders: Record<string, string>;
  status: number;
  statusText: string;
  body: string;
  durationMs: number;
  responseLength: number;
  cookies: Array<{ name: string; value: string }>;
}

export interface LabTrafficEntry {
  id: number;
  ts: number;
  method: string;
  path: string;
  httpVersion: string;
  source: 'target' | 'repeater';
  requestHeaders: Record<string, string>;
  requestBody: string;
  requestTruncated: boolean;
  status: number;
  statusText: string;
  responseHeaders: Record<string, string>;
  responseBody: string;
  responseLength: number;
  responseTruncated: boolean;
  contentType: string;
  durationMs: number;
  rawRequest: string;
  rawResponse: string;
}

export interface LabTrafficResponse {
  ok: true;
  labId: string;
  entries: LabTrafficEntry[];
  latestId: number;
  runId?: string;
}

export interface CommunityWriteupItem {
  id: string;
  uid: string;
  authorName?: string;
  title: string;
  content: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: number;
}

export interface HintLevel {
  level: number;
  title: string;
  unlocked: boolean;
  text?: string;
  condition?: { need: string; have: string };
}

export interface Hints {
  capstone: boolean;
  level: number;
  levels: HintLevel[];
}

export interface Review {
  id?: string;
  uid: string;
  labId: string;
  value: string;
  ownerUid: string;
  ts: number;
  signalType?: string;
  summary?: string;
  status?: 'pending' | 'reviewed' | 'dismissed' | 'confirmed';
  resolutionNote?: string;
  resolvedBy?: string;
  resolvedAt?: number;
  signals?: { type: string; summary: string; ts: number }[];
  submitter: string;
  owner: string;
}

export interface Home {
  user: Me;
  stats: { solved: number; total: number; activeMinutes: number; wrongSubmits: number };
  chapters: { chapter: number; solved: number; total: number }[];
  next: { id: string; title: string; chapter: number; tags: string[]; inProgress: boolean } | null;
  allSolved: boolean;
  pendingReviews: number | null;
}

export interface SubmissionRow {
  uid: string;
  user: string;
  labId: string;
  value: string;
  correct: boolean;
  ts: number;
}

export interface EventRow {
  uid: string;
  user: string;
  type: 'login' | 'launch' | 'solve';
  labId?: string;
  provider?: string;
  ts: number;
}

export type LeaderboardWindow = 'all' | 'season' | '30d' | '7d';
export type LeagueName = 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Diamond' | 'Master';
export type LeagueZone = 'promotion' | 'safe';

export interface SeasonMeta {
  id: string;
  number: number;
  name: string;
  shortName: string;
  theme: string;
  status: 'active' | 'archived';
  startsAt: number;
  endsAt: number;
  highlights?: string;
  remainingMs: number;
  remainingDays: number;
  progressPercent: number;
  participantCount?: number;
  totalSolves?: number;
}

export interface LeagueDef {
  name: LeagueName;
  tier: number;
  minPoints: number;
  color: string;
  accentBg: string;
  description: string;
}

export interface LeagueSummaryItem {
  name: LeagueName;
  tier: number;
  minPoints: number;
  color: string;
  accentBg: string;
  count: number;
  promotionCutoffRank: number;
}

export interface TopicOption {
  slug: string;
  title: string;
  labCount: number;
}

export interface LeaderboardEntry {
  rank: number;
  uid: string;
  name: string;
  handle: string | null;
  country: string | null;
  points: number;
  basePoints: number;
  bonusPoints: number;
  firstBloodBonus: number;
  precisionBonus: number;
  speedBonus: number;
  firstBloods: number;
  cleanSolves: number;
  fastSolves: number;
  solvedCount: number;
  apprenticeSolved: number;
  practitionerSolved: number;
  expertSolved: number;
  streak: number;
  eloRating: number;
  eloTier: string;
  league: LeagueName;
  leagueColor: string;
  leagueRank: number;
  leagueSize: number;
  zone: LeagueZone;
  nextLeague: LeagueName | null;
  nextLeaguePoints: number | null;
  pointsToNextLeague: number;
  leagueProgressPercent: number;
  rankTier: string;
  tierBadge: string;
  lastSolvedAt: number | null;
  isMe: boolean;
}

export interface LeaderboardResponse {
  window: LeaderboardWindow;
  topic: string | null;
  league: LeagueName | null;
  q: string | null;
  items: LeaderboardEntry[];
  entries: LeaderboardEntry[];
  top3: LeaderboardEntry[];
  total: number;
  totalRanked: number;
  page: number;
  limit: number;
  totalPages: number;
  season: SeasonMeta;
  myEntry: LeaderboardEntry | null;
  me: LeaderboardEntry | null;
  aroundMe: LeaderboardEntry[];
  leagueSummary: LeagueSummaryItem[];
  availableTopics: TopicOption[];
}

export interface FirstBloodItem {
  labId: string;
  labTitle: string;
  difficulty: Difficulty;
  topicSlug: string;
  topicTitle: string;
  uid: string;
  name: string;
  handle: string | null;
  country: string | null;
  solvedAt: number;
  bonusXp: number;
}

export interface FirstBloodsResponse {
  total: number;
  items: FirstBloodItem[];
}

export interface SeasonsResponse {
  active: SeasonMeta;
  seasons: SeasonMeta[];
  leagues: LeagueDef[];
}

export interface CertificateRecord {
  id: string;
  uid: string;
  pathId: string;
  pathTitle: string;
  issuedAt: number;
  solvedLabIds: string[];
  revoked?: boolean;
  isStaffPractice?: boolean;
  revokedAt?: number | null;
  revokedReason?: string | null;
}

export interface LearningPathProgress {
  id: string;
  title: string;
  subtitle: string;
  difficulty: Difficulty;
  availableLabIds: string[];
  solvedLabIds: string[];
  totalCount: number;
  solvedCount: number;
  percent: number;
  completed: boolean;
  certificateId: string | null;
  certificateRevoked: boolean;
  certificateRemaining: number;
  certificateUnavailable: number;
}

export interface BadgeProgress {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  progress: string;
}

export interface EfficiencyTelemetry {
  medianSolveMinutes: number | null;
  averageSolveMinutes: number | null;
  firstTryAccuracyPct: number;
  totalAttempts: number;
  totalActiveMinutes: number;
  fastestSolve: { labId: string; title: string; minutes: number } | null;
}

export interface WeeklyVelocityPoint {
  weekLabel: string;
  weekStart: string;
  solves: number;
  xpEarned: number;
  activeMinutes: number;
}

export interface SkillRadarAxis {
  key: string;
  label: string;
  shortLabel: string;
  score: number;
  solved: number;
  total: number;
  points: number;
}

export interface StudyRecommendation {
  labId: string;
  title: string;
  difficulty: Difficulty;
  topic: string;
  domain: string;
  estimatedMinutes: number;
  xpValue: number;
  inProgress: boolean;
  reasonTag: string;
  pathId: string | null;
  pathTitle: string | null;
}

export interface AdaptiveStudyPlan {
  weeklyGoalLabs: number;
  solvesThisWeek: number;
  goalPercent: number;
  goalMet: boolean;
  weakestDomain: { key: string; label: string; score: number } | null;
  recommendations: StudyRecommendation[];
}

export type ActivityFilterType = 'all' | 'solve' | 'launch' | 'login';

export interface EnrichedActivityItem {
  id: string;
  type: 'solve' | 'launch' | 'login';
  ts: number;
  isoTime: string;
  labId: string | null;
  labTitle: string | null;
  difficulty: Difficulty | null;
  topic: string | null;
  provider: string | null;
  xpAwarded: number | null;
  summary: string;
}

export interface ActivityTimelineResponse {
  type: ActivityFilterType;
  total: number;
  items: EnrichedActivityItem[];
}

export interface LearningPathStep {
  order: number;
  labId: string;
  title: string;
  topic: string;
  difficulty: Difficulty;
  availability: 'live' | 'upcoming';
  status: 'solved' | 'in_progress' | 'not_started';
  prerequisites: string[];
  estimatedMinutes: number;
  xpValue: number;
  solvedAt: number | null;
  activeMinutes: number;
  wrongSubmits: number;
}

export interface LearningPathDetail {
  id: string;
  title: string;
  subtitle: string;
  difficulty: Difficulty;
  totalSteps: number;
  liveSteps: number;
  upcomingSteps: number;
  solvedSteps: number;
  percent: number;
  estimatedTotalMinutes: number;
  totalXp: number;
  earnedXp: number;
  completed: boolean;
  certificateEligible: boolean;
  certificateRemaining: number;
  certificateUnavailable: number;
  certificateId: string | null;
  certificateRevoked: boolean;
  issuedAt: number | null;
  nextLabId: string | null;
  steps: LearningPathStep[];
}

export interface LearningPathsResponse {
  paths: LearningPathDetail[];
}

export interface PublicCertificateResponse {
  valid: boolean;
  revoked?: boolean;
  isStaffPractice?: boolean;
  status?: string;
  revokedAt?: number | null;
  revokedReason?: string | null;
  signatureDigest?: string | null;
  certId: string;
  recipientName: string;
  recipientHandle: string | null;
  pathId: string;
  pathTitle: string;
  issuedAt: number;
  solvedCount: number;
  solvedLabIds: string[];
  issuer: string;
  pdfUrl: string | null;
}

export interface AnalyticsResponse {
  totalPoints: number;
  missionBonusXp?: number;
  rankTier: string;
  tierBadge: string;
  nextTier: string | null;
  pointsToNext: number;
  rankPosition: number | null;
  totalRankedUsers: number;
  eloRating: number;
  eloTier: string;
  league: LeagueName;
  firstBloods: number;
  solvedCount: number;
  totalLiveLabs: number;
  activeMinutes: number;
  currentStreak: number;
  longestStreak: number;
  tierBreakdown: Record<Difficulty, { solved: number; total: number }>;
  topicProgress: { slug: string; title: string; solved: number; total: number; points: number }[];
  heatmap84Days: { date: string; count: number; level: 0 | 1 | 2 | 3 | 4 }[];
  learningPaths: LearningPathProgress[];
  badges: BadgeProgress[];
  certificates: CertificateRecord[];
  bookmarks: string[];
  solveHistory: {
    labId: string;
    title: string;
    topic: string;
    difficulty: Difficulty;
    points: number;
    solvedAt: number;
  }[];
  efficiency: EfficiencyTelemetry;
  weeklyVelocity: WeeklyVelocityPoint[];
  skillRadar: SkillRadarAxis[];
  studyPlan: AdaptiveStudyPlan;
  dailyFeaturedLab: {
    id: string;
    title: string;
    difficulty: Difficulty;
    topic: string;
  } | null;
}

export type ExamTierId = 'tcwa' | 'tcwp' | 'tcae';
export type ExamStatus = 'in_progress' | 'passed' | 'failed' | 'expired';

export interface ExamTierOverview {
  id: ExamTierId;
  access: {
    voucherCount: number | null;
    blockedBy: 'voucher_required' | 'retake_cooldown' | null;
  };
  code: 'TCWA' | 'TCWP' | 'TCAE';
  title: string;
  shortTitle: string;
  durationMinutes: number;
  stageCount: number;
  difficultyLabel: string;
  passThresholdPct: number;
  summary: string;
  rules: string[];
  badgeTone: 'associate' | 'practitioner' | 'expert';
  earnedCertificateId: string | null;
  earnedAt: number | null;
  pdfUrl: string | null;
  verifyUrl: string | null;
}

export interface ExamStageView {
  stageIndex: number;
  stageToken: string;
  label: string;
  labId?: string;
  labTitle?: string;
  examOnly?: boolean;
  domainLabel?: string;
  launched: boolean;
  solved: boolean;
  solvedAt: number | null;
  attempts: number;
  workspaceUrl: string;
}

export interface ExamAttemptView {
  id: string;
  tierId: ExamTierId;
  tierCode: 'TCWA' | 'TCWP' | 'TCAE';
  tierTitle: string;
  status: ExamStatus;
  startedAt: number;
  expiresAt: number;
  finishedAt: number | null;
  durationMinutes: number;
  remainingSeconds: number;
  durationSeconds: number | null;
  solvedCount: number;
  totalStages: number;
  scorePct: number;
  certificateId: string | null;
  pdfUrl: string | null;
  verifyUrl: string | null;
  stages: ExamStageView[];
}

export interface ExamHistoryItem {
  id: string;
  tierId: ExamTierId;
  tierCode: 'TCWA' | 'TCWP' | 'TCAE';
  tierTitle: string;
  status: ExamStatus;
  startedAt: number;
  expiresAt: number;
  finishedAt: number | null;
  durationMinutes: number;
  durationSeconds: number | null;
  solvedCount: number;
  totalStages: number;
  scorePct: number;
  certificateId: string | null;
  pdfUrl: string | null;
  verifyUrl: string | null;
}

export interface ExamOverviewResponse {
  tiers: ExamTierOverview[];
  activeAttempt: ExamAttemptView | null;
  history: ExamHistoryItem[];
}

export interface ExamLaunchStageResponse {
  ok: true;
  stageIndex: number;
  stageToken: string;
  label: string;
  labId?: string;
  url: string;
  runtime: 'hub' | 'sandbox' | 'orchestrator';
  class?: 'A' | 'B';
  workspaceUrl: string;
}

export interface ExamSubmitFlagResponse {
  correct: boolean;
  stageIndex: number;
  stageSolved: boolean;
  passed: boolean;
  newlyPassed: boolean;
  attempt: ExamAttemptView;
}

export type MissionCadence = 'daily' | 'weekly';

export interface MissionItem {
  id: string;
  cadence: MissionCadence;
  title: string;
  description: string;
  rewardXp: number;
  current: number;
  target: number;
  completed: boolean;
  claimed: boolean;
}

export interface MissionsResponse {
  daily: MissionItem[];
  weekly: MissionItem[];
  claimedXpTotal: number;
  resetAtDaily: number;
  resetAtWeekly: number;
}

export interface ClaimMissionResponse extends MissionsResponse {
  ok: true;
  claimedMissionId: string;
  awardedXp: number;
}

export interface CommunityHubWriteup {
  id: string;
  labId: string;
  labTitle: string;
  topicSlug: string;
  topicTitle: string;
  difficulty: Difficulty;
  title: string;
  summary?: string;
  body?: string;
  authorUid: string;
  authorName: string;
  authorHandle: string | null;
  createdAt: number;
  readingTimeMin: number;
  upvoteCount: number;
  upvoted: boolean;
  locked: boolean;
  lockReason: string | null;
  flagsScrubbed?: boolean;
}

export interface CommunityHubWriteupsResponse {
  items: CommunityHubWriteup[];
  total: number;
  solvedLabIds: string[];
}

export interface CommunityUpvoteResponse {
  id: string;
  upvoted: boolean;
  upvoteCount: number;
}

export interface MfaStatusResponse {
  enabled: boolean;
  pendingSetup: boolean;
  backupCodesRemaining: number;
  enabledAt: number | null;
}

export interface MfaSetupResponse {
  secret: string;
  otpauthUri: string;
  qrSvg?: string;
  qrDataUri?: string;
  issuer: string;
  digits: number;
  period: number;
}

export interface MfaEnableResponse {
  ok: boolean;
  enabled: boolean;
  backupCodes: string[];
  enabledAt: number;
}

export interface MfaDisableResponse {
  ok: boolean;
  enabled: boolean;
}

export type BillingPlanId = 'free' | 'pro' | 'enterprise';
export type BillingProvider = 'stripe' | 'payos' | 'sandbox' | 'manual';

export interface BillingPlanSpec {
  id: BillingPlanId;
  name: string;
  tagline: string;
  priceUsdMonthly: number | null;
  priceVndMonthly: number | null;
  priceLabel: string;
  priceLabelVnd: string;
  billingCycle: 'free' | 'monthly' | 'custom';
  highlighted: boolean;
  features: string[];
  highlights: string[];
}

export interface ExamVoucherSku {
  tierId: ExamTierId;
  code: 'TCWA' | 'TCWP' | 'TCAE';
  title: string;
  priceUsd: number;
  priceVnd: number;
  retakeCooldownHours: number;
  description: string;
}

export interface BillingReceiptItem {
  id: string;
  provider: BillingProvider;
  eventId: string;
  kind: 'plan' | 'voucher';
  itemId: string;
  amountUsd: number;
  amountVnd?: number;
  currency: string;
  status: 'paid' | 'refunded';
  createdAt: number;
}

export interface BillingPlansResponse {
  plans: BillingPlanSpec[];
  voucherSkus: ExamVoucherSku[];
  providers: ('stripe' | 'payos')[];
  /** False while purchases are paused, or when no payment provider is set up. */
  checkoutOpen: boolean;
  quoteRequestsPaused: boolean;
  sandboxEnabled: boolean;
}

export interface BillingMeResponse {
  uid: string;
  plan: BillingPlanId;
  subscribedPlan: BillingPlanId;
  planSpec: BillingPlanSpec;
  seatLimit?: number | null;
  status: 'active' | 'past_due' | 'canceled' | 'trialing';
  provider: BillingProvider | null;
  hasStripeCustomer?: boolean;
  currentPeriodEnd: number | null;
  features: string[];
  vouchers: { tcwa: number; tcwp: number; tcae: number };
  retakeCooldownUntil: number | null;
  receipts: BillingReceiptItem[];
  updatedAt: number;
  sandboxEnabled: boolean;
}

export interface BillingCheckoutResponse {
  ok: boolean;
  mode: 'live' | 'sandbox';
  activated: boolean;
  sessionId: string;
  checkoutId: string;
  provider: 'stripe' | 'payos';
  itemType: 'plan' | 'voucher';
  itemId: string;
  quantity?: number;
  amountUsd: number;
  amountCents?: number;
  amountVnd?: number;
  currency: string;
  checkoutUrl: string | null;
  sandboxConfirmPath?: string;
}

export interface BillingPortalResponse {
  ok: boolean;
  mode: 'live' | 'sandbox';
  portalUrl: string | null;
  message?: string;
}

export interface QuoteRequestItem {
  id: string;
  uid: string;
  orgName: string;
  contactEmail: string;
  seats: number;
  notes?: string;
  status: 'pending' | 'contacted' | 'closed';
  createdAt: number;
}

export interface QuoteRequestResponse {
  ok: boolean;
  quote: QuoteRequestItem;
}

export interface SsoLookupResponse {
  ok: boolean;
  slug: string;
  orgName: string;
  protocol: 'saml2' | 'oidc';
  allowedDomain: string;
  oidcStartUrl: string;
  samlMetadataUrl: string;
  samlAcsUrl: string;
  idpSsoUrl: string | null;
}

export type OrgMemberRole = 'owner' | 'manager' | 'member';

export interface OrgSeatUsage {
  used: number;
  limit: number;
  remaining: number;
  utilizationPct: number;
}

export interface OrgMemberItem {
  uid: string;
  email?: string;
  displayName?: string;
  role: OrgMemberRole;
  cohortId?: string;
  joinedAt: number;
  consentedAt?: string;
  provisionedBy?: 'manual' | 'scim' | 'sso' | 'invite';
  externalId?: string;
}

export interface OrgInviteItem {
  id: string;
  orgId: string;
  orgName: string;
  email: string;
  displayName?: string;
  role: 'manager' | 'member';
  cohortId?: string;
  invitedBy: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: number;
  expiresAt: number;
  respondedAt?: number;
}

export interface OrgCohortItem {
  id: string;
  name: string;
  createdAt: number;
}

export interface OrgSsoConfig {
  protocol: 'saml2' | 'oidc';
  enabled: boolean;
  allowedDomain: string;
  idpEntityId?: string;
  ssoUrl?: string;
  issuerUrl?: string;
  clientId?: string;
  hasOidcClientSecret?: boolean;
  certificateFingerprint?: string;
  secondaryCertificateFingerprint?: string;
  idpCertificatePem?: string;
  secondaryIdpCertificatePem?: string;
  updatedAt: number;
}

export interface OrgSummaryItem {
  id: string;
  name: string;
  slug: string;
  ownerUid: string;
  seatLimit: number;
  ssoDomain: string | null;
  ssoConfig: OrgSsoConfig | null;
  scimEnabled: boolean;
  scimTokenPrefix: string | null;
  members: OrgMemberItem[];
  cohorts: OrgCohortItem[];
  createdAt: number;
  updatedAt: number;
  myRole?: OrgMemberRole;
  seatUsage?: OrgSeatUsage;
}

export interface OrgLeaderboardItem {
  rank: number;
  uid: string;
  displayName: string;
  role: OrgMemberRole;
  cohortId: string | null;
  solvedCount: number;
  points: number;
  activeMinutes: number;
  lastSolvedAt: number | null;
}

export interface OrgOwaspSkillItem {
  topic: string;
  totalLabs: number;
  memberSolves: number;
  possibleSolves: number;
  coveragePct: number;
}

export interface OrgAssignmentMemberProgress {
  uid: string;
  displayName: string;
  completedLabIds: string[];
  completedCount: number;
  totalLabs: number;
  completionPct: number;
}

export interface OrgAssignmentItem {
  id: string;
  title: string;
  labIds: string[];
  labLinks: { id: string; title: string; status: 'open' | 'hidden' | 'unavailable' }[];
  dueAt: number;
  cohortId?: string;
  createdBy: string;
  createdAt: number;
  averageCompletionPct: number;
  completedMembersCount: number;
  totalMembersCount: number;
  memberProgress: OrgAssignmentMemberProgress[];
}

export interface OrgDetailResponse {
  organization: OrgSummaryItem;
  myRole: OrgMemberRole;
  seatUsage: OrgSeatUsage;
  cohorts: OrgCohortItem[];
  assignments: OrgAssignmentItem[];
  assignableLabs: { id: string; title: string }[];
  leaderboard: OrgLeaderboardItem[];
  owaspSkillMatrix: OrgOwaspSkillItem[];
  totalLiveLabs: number;
  pendingInvites?: OrgInviteItem[];
}

export interface CreateOrgResponse {
  organization: OrgSummaryItem;
  seatUsage: OrgSeatUsage;
  scimToken: string;
}
