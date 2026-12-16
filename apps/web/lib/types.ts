export interface Me { id: string; name: string; role: 'student' | 'staff' }
export type Difficulty = 'easy' | 'medium' | 'hard';
export interface LabSummary { id: string; chapter: number; title: string; mode: 'guided' | 'capstone'; class: 'A' | 'B'; tags: string[]; difficulty: Difficulty | null; minutes: number | null; solved: boolean; started: boolean; locked: boolean; requires: { id: string; title: string }[] }
export interface LabDetail extends LabSummary {
  brief: string; objectives: string[]; launchable: boolean;
  progress: { activeMinutes: number; wrongSubmits: number; solvedAt: number | null };
}
export interface HintLevel { level: number; title: string; unlocked: boolean; text?: string; condition?: { need: string; have: string } }
export interface Hints { capstone: boolean; level: number; levels: HintLevel[] }
export interface Review { uid: string; labId: string; value: string; ownerUid: string; ts: number; submitter: string; owner: string }
export interface Home {
  user: Me;
  stats: { solved: number; total: number; activeMinutes: number; wrongSubmits: number };
  chapters: { chapter: number; solved: number; total: number }[];
  next: { id: string; title: string; chapter: number; tags: string[]; inProgress: boolean } | null;
  allSolved: boolean;
  pendingReviews: number | null;
}
export interface SubmissionRow { uid: string; user: string; labId: string; value: string; correct: boolean; ts: number }
export interface EventRow { uid: string; user: string; type: 'login' | 'launch' | 'solve'; labId?: string; provider?: string; ts: number }
export interface InviteRow { hash: string; userId: string; name: string; role: 'student' | 'staff'; label: string | null; createdAt: number; createdBy: string; revoked: boolean; used: boolean; lastLoginAt: number | null }
export interface NewInvite { code: string; hash: string; userId: string; name: string; role: 'student' | 'staff' }
export interface StudentRow { id: string; name: string; role: 'student' | 'staff'; disabled: boolean; createdAt: number | null; lastLoginAt: number | null; progress: Record<string, { solved: boolean; activeMinutes: number; wrongSubmits: number; lastActivityAt: number | null }> }
export interface Students { labs: { id: string; title: string; chapter: number }[]; students: StudentRow[] }
export interface Announcement { id: string; title: string; body: string; createdBy: string; createdAt: number }
export type ReportStatus = 'new' | 'accepted' | 'fixed' | 'rejected';
export interface ReportRow { id: string; title: string; body: string; status: ReportStatus; note?: string; createdAt: number; updatedAt: number; reporter?: string }
export interface Badge { id: string; title: string; desc: string; earned: boolean }
export interface Profile {
  user: Me; stats: Home['stats']; streak: { current: number; longest: number };
  activity: { date: string; n: number }[]; badges: Badge[]; certificates: { chapter: number; issuedAt: number }[];
}
export interface Certificate { name: string; chapter: number; issuedAt: number; labs: string[]; token: string }
export interface FeedbackSummary { labId: string; title: string; declared: Difficulty | null; count: number; avg: number | null; dist: number[]; comments: { user: string; difficulty: number; comment: string; ts: number }[] }
