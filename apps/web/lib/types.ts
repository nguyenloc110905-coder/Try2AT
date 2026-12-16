export interface Me {
  id: string;
  name: string;
  role: 'student' | 'staff';
}
export interface LabSummary {
  id: string;
  chapter: number;
  title: string;
  mode: 'guided' | 'capstone';
  class: 'A' | 'B';
  tags: string[];
  solved: boolean;
  started: boolean;
}
export interface LabInstanceStatus {
  labId: string;
  status: string;
  launchable: boolean;
  expiresAt?: string | number | null;
}
export interface LabDetail extends LabSummary {
  brief: string;
  launchable: boolean;
  progress: { activeMinutes: number; wrongSubmits: number; solvedAt: number | null };
  expiresAt?: string | number | null;
  instance?: { status?: string; expiresAt?: string | number | null } | null;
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
  uid: string;
  labId: string;
  value: string;
  ownerUid: string;
  ts: number;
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
