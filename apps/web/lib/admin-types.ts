export interface MaintenanceState {
  enabled: boolean;
  mode?: 'banner' | 'lock';
  message: string;
  eta: string | null;
  updatedAt: number | null;
  updatedBy: string | null;
}

export interface AdminOverviewResponse {
  metrics: {
    totalUsers: number;
    totalStudents: number;
    activeStudents: number;
    disabledUsers: number;
    publishedLabs: number;
    totalLabs: number;
    totalSolves: number;
    overallSolveRate: number;
    runningInstances: number;
    queuedInstances: number;
    failingVerifiers: number;
    passingVerifiers: number;
    untestedVerifiers: number;
    pendingSuspicious: number;
    pendingWriteups: number;
    unresolvedFeedback: number;
  };
  maintenance: MaintenanceState;
  recentSuspicious: {
    id: string;
    uid: string;
    submitter: string;
    ownerUid: string;
    owner: string;
    labId: string;
    ts: number;
    status: 'pending' | 'reviewed' | 'dismissed' | 'confirmed';
    signalType: string;
    summary: string;
  }[];
  highL3Labs: {
    labId: string;
    chapter: number;
    title: string;
    startedCount: number;
    avgHintLevel: number;
    l3Count: number;
    l3Rate: number;
    avgTimeToFirstHintMinutes: number | null;
    highL3Alert: boolean;
  }[];
  cohortTimeline: {
    date: string;
    label: string;
    solves: number;
    launches: number;
    activeLearners: number;
  }[];
  health: {
    total: number;
    passing: number;
    failing: number;
    unverified: number;
    latestCheckAt: number | null;
  };
}

export interface AdminUserRow {
  id: string;
  name: string;
  role: 'student' | 'staff';
  disabled?: boolean;
  handle?: string;
  organization?: string;
  country?: string;
  createdAt?: number;
  lastLoginAt?: number;
  invitedBy?: string;
  solvedCount: number;
  activeMinutes?: number;
}

export interface AdminNoteRevision {
  text: string;
  ts: number;
}

export interface AdminNoteEntry {
  id: string;
  text: string;
  createdAt: number;
  updatedAt: number;
  revisions: AdminNoteRevision[];
}

export interface AdminHintHistoryItem {
  uid: string;
  labId: string;
  level: number;
  reason: string;
  ts: number;
}

export interface AdminUserDetailResponse {
  user: AdminUserRow;
  labs: {
    id: string;
    chapter: number;
    title: string;
    mode: 'guided' | 'capstone';
    solved: boolean;
    started: boolean;
    activeMinutes: number;
    wrongSubmits: number;
    solvedAt: number | null;
  }[];
  submissions: {
    uid: string;
    labId: string;
    value: string;
    correct: boolean;
    ts: number;
    mismatchReason?: string;
  }[];
  totalSubmissions?: number;
  notes: Record<string, string[]>;
  noteEntries?: Record<string, AdminNoteEntry[]>;
  hintLevels: Record<string, number>;
  hintHistory?: AdminHintHistoryItem[];
}

export interface AdminInviteItem {
  code: string;
  uid: string;
  name: string;
  role: 'student' | 'staff';
  expiresAt?: number;
  revoked?: boolean;
  singleUse?: boolean;
  usedAt?: number;
  usedBy?: string;
  createdAt: number;
  createdBy: string;
}

export interface AdminSuspiciousItem {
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

export interface AdminSuspiciousDetailResponse {
  review: AdminSuspiciousItem;
  submitter: AdminUserRow | null;
  owner: AdminUserRow | null;
  submitterSubmissions: {
    uid: string;
    labId: string;
    correct: boolean;
    ts: number;
    mismatchReason: string | null;
  }[];
  ownerSubmissions: {
    uid: string;
    labId: string;
    correct: boolean;
    ts: number;
    mismatchReason: string | null;
  }[];
}

export interface AdminLabItem {
  id: string;
  chapter: number;
  title: string;
  mode: 'guided' | 'capstone';
  class: 'A' | 'B';
  tags: string[];
  published: boolean;
  publishOverride: boolean | null;
  verifierStatus: 'healthy' | 'failing' | 'untested';
  checkedAt: string | null;
  durationMs: number | null;
  error: string | null;
  failedStep: string | null;
  steps: { intended?: string; negative?: string };
  started: number;
  solved: number;
  solveRate: number;
  medianActiveMinutes: number | null;
  avgActiveMinutes: number;
  avgWrongSubmits: number;
  avgHintLevel: number;
  l3Rate: number;
  highL3Alert: boolean;
  solveDurationBuckets: { label: string; count: number }[];
}

export interface AdminLabsResponse {
  summary: {
    total: number;
    published: number;
    healthy: number;
    failing: number;
    untested: number;
    highL3Count: number;
  };
  labs: AdminLabItem[];
  chapters: {
    chapter: number;
    labCount: number;
    publishedCount: number;
    avgSolveRate: number;
    avgL3Rate: number;
    outlierLabs: string[];
  }[];
}

export interface AdminInstanceItem {
  instanceId: string;
  uid: string;
  userName?: string;
  labId: string;
  labTitle: string;
  state: string;
  url?: string;
  expiresAt?: number;
  remainingSeconds?: number | null;
  waitSeconds?: number;
  updatedAt: number;
}

export interface AdminInstancesResponse {
  running: AdminInstanceItem[];
  queued: AdminInstanceItem[];
  totalRunning: number;
  totalQueued: number;
}

export interface AdminWriteupItem {
  id: string;
  uid: string;
  authorName?: string;
  labId: string;
  title: string;
  content: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: number;
  reviewedBy?: string;
  reviewedAt?: number;
  reviewNote?: string;
}

export interface AdminFeedbackItem {
  id: string;
  uid: string;
  userName?: string;
  labId: string;
  labTitle?: string;
  category: 'clarity' | 'bug' | 'difficulty' | 'other';
  rating?: number;
  message: string;
  resolved: boolean;
  resolvedBy?: string;
  resolvedAt?: number;
  resolutionNote?: string;
  createdAt: number;
}

export interface AuditLogRow {
  id?: string;
  uid: string;
  action: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
  createdAt: number;
}

export interface AuditLogPage {
  items: AuditLogRow[];
  nextCursor: string | null;
  hasMore: boolean;
  total: number;
  limit: number;
}
