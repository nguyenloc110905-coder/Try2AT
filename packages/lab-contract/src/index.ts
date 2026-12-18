/**
 * lab-contract: shared types, constants, and verifier report schemas for `lab.yaml`.
 *
 * Single source of truth for lab metadata shared across portal, web UI, core, and CLI.
 * Zero Node.js runtime dependencies so every workspace package can import it safely.
 */

/**
 * Lab isolation class:
 * - A = shared multi-tenant (per-tenant SQLite or :memory:)
 * - B = isolated per-session container / sandbox
 * - C = client/browser sandbox
 * - D = stateless/serverless
 */
export type LabClass = 'A' | 'B' | 'C' | 'D';

/** Target application template. */
export type LabTemplate = 'shop' | 'blog' | 'hr';

/** Academy difficulty tier. */
export type LabDifficulty = 'apprentice' | 'practitioner' | 'expert';

/** Learning mode. */
export type LabMode = 'guided' | 'capstone';

/** Flag provisioning strategy. */
export type LabFlag = 'hmac' | 'container-env';

/** Mandatory verification scripts declared in `lab.yaml`. */
export interface LabVerify {
  intended: string;
  negative: string;
}

/** Container/sandbox resource limits (required for Class B labs). */
export interface LabResources {
  cpu?: string;
  memory?: string;
  image?: string;
  network?: 'none' | 'internal';
  timeoutSec?: number;
  [key: string]: unknown;
}

/** Current frozen `lab.yaml` schema version. */
export const LAB_SPEC_VERSION = 1;

/** Schema freeze date for v1 (`CON-006`). */
export const LAB_CONTRACT_FROZEN_AT = '2026-04-01';

/** Strict canonical lab ID format (`CON-010`): `chNN-kebab-slug`. */
export const LAB_ID_STRICT_PATTERN = /^ch\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Legacy lowercase kebab-case lab ID format (retained for backward-compatible loader fixtures). */
export const LAB_ID_LEGACY_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Standard 7 files expected in every lab directory (`CON-039`). */
export const REQUIRED_LAB_FILES = [
  'lab.yaml',
  'brief.md',
  'hints.md',
  'seed.ts',
  'routes.ts',
  'verify.intended.ts',
  'verify.negative.ts',
] as const;

/** Default values for optional `lab.yaml` fields (`CON-004`). */
export const LAB_DEFAULTS = {
  version: LAB_SPEC_VERSION,
  tags: [] as string[],
  modules: [] as string[],
  ttlMinutes: 60,
  estimatedMinutes: 20,
  prerequisites: [] as string[],
  difficulty: 'practitioner' as LabDifficulty,
  examOnly: false,
} as const;

/**
 * Portal-managed catalog fields that repo-to-Firestore sync MUST NEVER overwrite (`CON-025`).
 */
export const PORTAL_MANAGED_FIELDS = [
  'published',
  'healthy',
  'lastVerifiedAt',
  'solveCount',
  'featured',
] as const;

/**
 * Normalized shape of a lab loaded from `lab.yaml`.
 *
 * All fields except `dir` originate from `lab.yaml`; `dir` is attached by the loader at runtime.
 */
export interface LabSpec {
  version: number;
  id: string;
  chapter: number;
  order?: number;
  class: LabClass;
  template: LabTemplate;
  theme: string;
  mode: LabMode;
  examOnly?: boolean;
  title: string;
  difficulty?: LabDifficulty;
  topic?: string;
  tags: string[];
  seed: string;
  flag: LabFlag;
  hints: string;
  verify: LabVerify;
  modules: string[];
  ttlMinutes?: number;
  estimatedMinutes?: number;
  prerequisites?: string[];
  author?: string;
  resources?: LabResources;
  brief?: string;
  dir: string;
}

/** Stages of the 4-stage Auto Lab Verifier pipeline (`VER`). */
export type VerifierStageName =
  'contract-lint' | 'initial-zero-flag' | 'intended' | 'negative-isolation';

export interface VerifierStageResult {
  stage: VerifierStageName;
  ok: boolean;
  durationMs: number;
  attempts: number;
  error?: string;
}

export interface VerifierLabReport {
  id: string;
  ok: boolean;
  durationMs: number;
  retries: number;
  flaky: boolean;
  failedStage?: VerifierStageName;
  error?: string;
  stages: VerifierStageResult[];
  verifiedAt: string;
  budgetExceeded?: boolean;
}

export interface VerifierRunReport {
  schemaVersion: 1;
  generatedAt: string;
  totalLabs: number;
  passed: number;
  failed: number;
  flakyCount: number;
  durationMs: number;
  timeoutMs: number;
  durationBudgetMs: number;
  budgetExceeded: boolean;
  exitCode: 0 | 1 | 2;
  labs: VerifierLabReport[];
}
