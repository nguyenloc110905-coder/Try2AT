import type { BillingPlanId } from './types';

export type ExamTier = 'tcwa' | 'tcwp' | 'tcae';

export interface AdminPlan {
  uid: string;
  plan: BillingPlanId;
  effectivePlan: BillingPlanId;
  status: 'active' | 'trialing' | 'past_due' | 'canceled' | 'expired';
  provider: string | null;
  hasSubscription: boolean;
  currentPeriodEnd: number | null;
  seatLimit: number | null;
  vouchers: Record<ExamTier, number>;
  retakeCooldownUntil: number | null;
  updatedAt: number;
}

export interface AdminAccountsResponse {
  accounts: { uid: string; email: string | null; signInMethods: string[]; plan: AdminPlan }[];
}

export interface AdminSubscriptionsResponse {
  summary: { pro: number; enterprise: number; expiringSoon: number; needsAttention: number };
  rows: (AdminPlan & { userName: string; email: string | null })[];
}

export interface AdminCertificate {
  id: string;
  uid: string;
  userName?: string;
  pathId: string;
  pathTitle: string;
  issuedAt: number;
  solvedLabs: number;
  revoked: boolean;
  revokedAt: number | null;
  revokedReason: string | null;
  isStaffPractice: boolean;
}

export interface AdminUserControl {
  profile: {
    id: string;
    name: string;
    role: 'student' | 'staff';
    disabled: boolean;
    email: string | null;
    handle: string | null;
    organization: string | null;
    showOnLeaderboard: boolean;
    mfaEnabled: boolean;
    createdAt: number | null;
    lastLoginAt: number | null;
    rulesAcceptedAt: number | null;
  };
  signInMethods: string[];
  sessions: {
    id: string;
    userAgent: string | null;
    createdAt: number;
    lastSeenAt: number;
    current: boolean;
  }[];
  tokens: {
    id: string;
    name: string;
    prefix: string;
    createdAt: number;
    lastUsedAt: number | null;
    expiresAt: number | null;
  }[];
  plan: AdminPlan;
  certificates: AdminCertificate[];
  issuablePaths: { id: string; title: string }[];
  exams: {
    id: string;
    tierTitle: string;
    status: string;
    scorePct: number;
    startedAt: number;
    finishedAt: number | null;
  }[];
  organizations: { id: string; name: string; role: string }[];
  history: {
    ts: number;
    actor: string;
    action: string;
    targetId: string | null;
    metadata: Record<string, unknown> | null;
  }[];
}

export type SiteFeature =
  'signups' | 'labLaunch' | 'flagSubmit' | 'exams' | 'billing' | 'community';

export interface AdminSiteResponse {
  features: SiteFeature[];
  paused: SiteFeature[];
  updatedAt: number | null;
  maintenance: {
    enabled: boolean;
    mode?: 'banner' | 'lock';
    message: string;
    eta: string | null;
    updatedAt: number | null;
  };
}

export interface AdminSessionResponse {
  operator: { id: string; name: string };
  mfaRequired: boolean;
  mfaEnrolled: boolean;
  unlockedUntil: number | null;
  store: 'firestore' | 'demo';
  projectId: string | null;
}
