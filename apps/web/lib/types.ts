export interface Me { id: string; name: string; role: 'student' | 'staff' }
export interface LabSummary { id: string; chapter: number; title: string; mode: 'guided' | 'capstone'; class: 'A' | 'B'; tags: string[]; solved: boolean; started: boolean }
export interface LabDetail extends LabSummary {
  brief: string; launchable: boolean;
  progress: { activeMinutes: number; wrongSubmits: number; solvedAt: number | null };
}
export interface HintLevel { level: number; title: string; unlocked: boolean; text?: string; condition?: { need: string; have: string } }
export interface Hints { capstone: boolean; level: number; levels: HintLevel[] }
export interface Review { uid: string; labId: string; value: string; ownerUid: string; ts: number; submitter: string; owner: string }
