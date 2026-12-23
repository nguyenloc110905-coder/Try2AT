import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parse } from 'yaml';
import { z } from 'zod';
import {
  LAB_DEFAULTS,
  LAB_ID_LEGACY_PATTERN,
  LAB_ID_STRICT_PATTERN,
  LAB_SPEC_VERSION,
  REQUIRED_LAB_FILES,
  type LabClass,
  type LabDifficulty,
  type LabFlag,
  type LabMode,
  type LabSpec,
  type LabTemplate,
} from '@try2at/lab-contract';
import { FLAG_ANY_PATTERN } from './crypto.ts';
import { lintHintsContent } from './hints.ts';

// Re-export lab-contract symbols so callers importing from core/spec stay compatible.
export {
  LAB_CONTRACT_FROZEN_AT,
  LAB_DEFAULTS,
  LAB_ID_LEGACY_PATTERN,
  LAB_ID_STRICT_PATTERN,
  LAB_SPEC_VERSION,
  PORTAL_MANAGED_FIELDS,
  REQUIRED_LAB_FILES,
  type LabClass,
  type LabDifficulty,
  type LabFlag,
  type LabMode,
  type LabResources,
  type LabSpec,
  type LabTemplate,
  type VerifierLabReport,
  type VerifierRunReport,
  type VerifierStageName,
  type VerifierStageResult,
} from '@try2at/lab-contract';

export const LAB_CLASSES = ['A', 'B', 'C', 'D'] as const satisfies readonly LabClass[];
export const LAB_TEMPLATES = ['shop', 'blog', 'hr'] as const satisfies readonly LabTemplate[];
export const LAB_DIFFICULTIES = [
  'apprentice',
  'practitioner',
  'expert',
] as const satisfies readonly LabDifficulty[];
export const LAB_MODES = ['guided', 'capstone'] as const satisfies readonly LabMode[];
export const LAB_FLAGS = ['hmac', 'container-env'] as const satisfies readonly LabFlag[];

export const LabClassSchema = z.enum(LAB_CLASSES);
export const LabTemplateSchema = z.enum(LAB_TEMPLATES);
export const LabDifficultySchema = z.enum(LAB_DIFFICULTIES);
export const LabModeSchema = z.enum(LAB_MODES);
export const LabFlagSchema = z.enum(LAB_FLAGS);

export const AVAILABLE_MODULES = [
  'wallet',
  'shop',
  'approvals',
  'vendors',
  'dealers',
  'coupons',
  'reviews',
  'tickets',
  'loyalty',
  'webhooks',
  'notifications',
] as const;
export type LabModuleName = (typeof AVAILABLE_MODULES)[number];
export const LabModulesSchema = z.array(z.enum(AVAILABLE_MODULES)).default([]);

export const LabVerifySchema = z.object({
  intended: z.string().trim().min(1, 'verify.intended không được rỗng'),
  negative: z.string().trim().min(1, 'verify.negative không được rỗng'),
});

export const LabResourcesSchema = z
  .object({
    cpu: z.string().trim().min(1).optional(),
    memory: z.string().trim().min(1).optional(),
    image: z.string().trim().min(1).optional(),
    network: z.enum(['none', 'internal']).optional(),
    timeoutSec: z.number().int().min(60).max(7200).optional(),
  })
  .passthrough();

const SAFE_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const UNSAFE_AUTHOR_PATTERN = /(@|FLAG\{|sk_|ghp_|AIza|secret|password|token\s*[:=])/i;
const VULN_MARKER_PATTERN = /\/\/\s*VULN\([^)]+\)/;

function buildLabSpecSchema(strictId: boolean) {
  const idPattern = strictId ? LAB_ID_STRICT_PATTERN : LAB_ID_LEGACY_PATTERN;
  const idMsg = strictId
    ? 'id phải theo quy ước chNN-kebab-slug (vd: ch01-orders-idor)'
    : 'id phải là kebab-case chữ thường, số và dấu gạch ngang đơn';

  return z
    .object({
      version: z
        .number({ error: 'version phải là số nguyên dương' })
        .int('version phải là số nguyên dương')
        .min(1, 'version phải là số nguyên dương')
        .optional()
        .default(LAB_SPEC_VERSION),
      id: z.string().trim().regex(idPattern, idMsg),
      chapter: z.number().int('chapter phải là số nguyên dương').min(1, 'chapter phải >= 1'),
      order: z.number().int('order phải là số nguyên dương').min(1).optional(),
      class: LabClassSchema,
      template: LabTemplateSchema,
      theme: z.string().trim().regex(SAFE_SLUG_PATTERN, 'theme phải là kebab-case hợp lệ'),
      mode: LabModeSchema,
      examOnly: z.boolean().optional().default(LAB_DEFAULTS.examOnly),
      title: z.string().trim().min(3, 'title quá ngắn').max(160, 'title quá dài'),
      difficulty: LabDifficultySchema.optional(),
      topic: z.string().trim().min(1, 'topic phải là chuỗi không rỗng').max(80).optional(),
      tags: z
        .array(z.string().trim().regex(SAFE_SLUG_PATTERN, 'tag phải là kebab-case hợp lệ'))
        .optional()
        .default([]),
      modules: LabModulesSchema,
      ttlMinutes: z.number().int().min(5).max(480).optional().default(LAB_DEFAULTS.ttlMinutes),
      estimatedMinutes: z
        .number()
        .int()
        .min(5)
        .max(240)
        .optional()
        .default(LAB_DEFAULTS.estimatedMinutes),
      prerequisites: z
        .array(z.string().trim().regex(LAB_ID_LEGACY_PATTERN, 'prerequisite phải là lab id hợp lệ'))
        .optional()
        .default([]),
      author: z
        .string()
        .trim()
        .min(2)
        .max(80)
        .refine(
          (val) => !UNSAFE_AUTHOR_PATTERN.test(val),
          'author không được chứa email, secret hoặc flag',
        )
        .optional(),
      resources: LabResourcesSchema.optional(),
      seed: z.string().trim().min(1, 'thiếu seed'),
      flag: LabFlagSchema,
      hints: z.string().trim().min(1, 'thiếu hints'),
      brief: z.string().trim().min(1, 'brief không được rỗng').optional(),
      verify: LabVerifySchema,
    })
    .superRefine((data, ctx) => {
      // CON-011: Practice capstone labs MUST NOT declare tags (no topic spoilers).
      // Dedicated exam-only targets (examOnly: true) are isolated from public catalogs and stripped from active exam views.
      if (data.mode === 'capstone' && !data.examOnly && data.tags.length > 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['tags'],
          message: 'capstone không được có tags',
        });
      }
      // CON-012: Class B (container) labs MUST declare container resource limits in strict contract validation.
      if (strictId && data.class === 'B') {
        if (
          !data.resources ||
          (!data.resources.memory && !data.resources.cpu && !data.resources.image)
        ) {
          ctx.addIssue({
            code: 'custom',
            path: ['resources'],
            message: 'lab Class B bắt buộc khai báo resources (cpu/memory/image)',
          });
        }
      }
      if (strictId && data.class === 'A' && data.flag !== 'hmac') {
        ctx.addIssue({
          code: 'custom',
          path: ['flag'],
          message: 'lab Class A phải dùng flag: hmac',
        });
      }
    });
}

/** Strict Zod schema for `lab.yaml` (`CON-007`, enforces `^ch\d{2}-[a-z0-9-]+$`). */
export const LabSpecStrictSchema = buildLabSpecSchema(true);

/** Backward-compatible Zod schema for loading legacy test fixtures. */
export const LabSpecSchema = buildLabSpecSchema(false);

export interface LabValidationIssue {
  severity: 'error' | 'warning';
  code: string;
  field?: string;
  file?: string;
  line?: number;
  message: string;
}

export interface LabValidationResult {
  id: string;
  dir: string;
  ok: boolean;
  spec?: LabSpec;
  issues: LabValidationIssue[];
}

export const LABS_DIR = resolve(process.env.LABS_DIR ?? join(import.meta.dirname, '..', 'labs'));

function getLabsDir(override?: string): string {
  return resolve(override ?? process.env.LABS_DIR ?? join(import.meta.dirname, '..', 'labs'));
}

/** CON-008: Locate 1-based line number of a field key inside raw `lab.yaml` text. */
export function findYamlFieldLine(rawYaml: string, fieldPath: string): number | undefined {
  if (!fieldPath) return undefined;
  const parts = fieldPath.split('.').filter(Boolean);
  const lines = rawYaml.split(/\r?\n/);
  const topKey = parts[0];
  let topLine: number | undefined;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (new RegExp(`^${topKey}\\s*:`).test(line)) {
      topLine = i + 1;
      if (parts.length === 1) return topLine;
      const subKey = parts[1];
      for (let j = i + 1; j < lines.length; j++) {
        if (/^[a-zA-Z0-9_-]+\s*:/.test(lines[j])) break;
        if (new RegExp(`^\\s+${subKey}\\s*:`).test(lines[j])) {
          return j + 1;
        }
      }
      return topLine;
    }
  }
  return topLine;
}

/** Validate raw `lab.yaml` YAML string with field- and line-accurate diagnostics (`CON-007`/`CON-008`). */
export function validateLabYaml(
  rawYaml: string,
  expectedId?: string,
  opts: { strictId?: boolean } = {},
): { ok: true; data: Omit<LabSpec, 'dir'> } | { ok: false; issues: LabValidationIssue[] } {
  const issues: LabValidationIssue[] = [];
  let parsed: unknown;
  try {
    parsed = parse(rawYaml);
  } catch (err) {
    issues.push({
      severity: 'error',
      code: 'YAML_PARSE_ERROR',
      file: 'lab.yaml',
      message: `Không đọc được YAML: ${err instanceof Error ? err.message : String(err)}`,
    });
    return { ok: false, issues };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    issues.push({
      severity: 'error',
      code: 'YAML_NOT_OBJECT',
      file: 'lab.yaml',
      line: 1,
      message: 'lab.yaml phải là một object YAML hợp lệ',
    });
    return { ok: false, issues };
  }

  const schema = opts.strictId === false ? LabSpecSchema : LabSpecStrictSchema;
  const res = schema.safeParse(parsed);
  if (!res.success) {
    for (const issue of res.error.issues) {
      const field = issue.path.map(String).join('.');
      const line = findYamlFieldLine(rawYaml, field);
      issues.push({
        severity: 'error',
        code: 'SCHEMA_INVALID',
        file: 'lab.yaml',
        field: field || undefined,
        line,
        message: field
          ? `${field}${line ? ` (line ${line})` : ''}: ${issue.message}`
          : issue.message,
      });
    }
    return { ok: false, issues };
  }

  if (expectedId && res.data.id !== expectedId) {
    const line = findYamlFieldLine(rawYaml, 'id');
    issues.push({
      severity: 'error',
      code: 'ID_MISMATCH',
      file: 'lab.yaml',
      field: 'id',
      line,
      message: `id (${res.data.id}) phải trùng tên thư mục (${expectedId})${line ? ` (line ${line})` : ''}`,
    });
    return { ok: false, issues };
  }

  const modules = [...new Set(res.data.modules)];
  return {
    ok: true,
    data: {
      ...res.data,
      modules,
    } as Omit<LabSpec, 'dir'>,
  };
}

function resolveThemesDir(template: string): string {
  const templateThemesDir = join(import.meta.dirname, '..', 'apps', `lab-${template}`, 'themes');
  const sharedThemesDir = join(import.meta.dirname, '..', 'apps', 'lab-shop', 'themes');
  return existsSync(templateThemesDir) ? templateThemesDir : sharedThemesDir;
}

/**
 * Full lab contract validator (`CON-007`..`CON-017`).
 * Collects ALL contract, file, hints, capstone, flag-safety, and `// VULN(...)` issues without stopping early.
 */
export function validateLabDirectory(
  id: string,
  opts: { labsDir?: string; strictId?: boolean } = {},
): LabValidationResult {
  const dir = join(getLabsDir(opts.labsDir), id);
  const issues: LabValidationIssue[] = [];
  const yamlPath = join(dir, 'lab.yaml');

  if (!existsSync(yamlPath)) {
    issues.push({
      severity: 'error',
      code: 'MISSING_FILE',
      file: 'lab.yaml',
      message: `Thiếu file bắt buộc lab.yaml tại ${yamlPath}`,
    });
    return { id, dir, ok: false, issues };
  }

  const rawYaml = readFileSync(yamlPath, 'utf8');
  const yamlRes = validateLabYaml(rawYaml, id, { strictId: opts.strictId ?? true });
  let spec: LabSpec | undefined;

  if (!yamlRes.ok) {
    issues.push(...yamlRes.issues);
  } else {
    spec = { ...yamlRes.data, dir };
  }

  // 1. Required 7 files check (`CON-015`, `CON-039`).
  for (const requiredFile of REQUIRED_LAB_FILES) {
    const filePath = join(dir, requiredFile);
    if (!existsSync(filePath)) {
      issues.push({
        severity: 'error',
        code: 'MISSING_REQUIRED_FILE',
        file: requiredFile,
        message: `Thiếu file bắt buộc ${requiredFile} (${filePath})`,
      });
    }
  }

  if (spec) {
    // 2. Referenced files exist (`CON-015`).
    const referenced = [
      spec.seed,
      spec.hints,
      spec.verify.intended,
      spec.verify.negative,
      ...(spec.brief ? [spec.brief] : []),
    ];
    for (const f of referenced) {
      const target = join(dir, f);
      if (!existsSync(target)) {
        issues.push({
          severity: 'error',
          code: 'MISSING_REFERENCED_FILE',
          file: f,
          message: `Không thấy file tham chiếu ${f} tại ${target}`,
        });
      }
    }

    // 3. Theme exists (`CON-014`).
    const themesDir = resolveThemesDir(spec.template);
    if (existsSync(themesDir) && !existsSync(join(themesDir, `${spec.theme}.json`))) {
      const line = findYamlFieldLine(rawYaml, 'theme');
      issues.push({
        severity: 'error',
        code: 'UNKNOWN_THEME',
        file: 'lab.yaml',
        field: 'theme',
        line,
        message: `Không thấy theme "${spec.theme}" trong ${themesDir}${line ? ` (line ${line})` : ''}`,
      });
    }

    // 4. Hints validation (`HNT-002`, `HNT-003`, `CON-011` capstone zero-hint rule).
    const hintsPath = join(dir, spec.hints);
    if (existsSync(hintsPath)) {
      const hintsRaw = readFileSync(hintsPath, 'utf8');
      if (spec.mode === 'capstone') {
        if (/^##\s+L[1-4]\b/im.test(hintsRaw)) {
          issues.push({
            severity: 'error',
            code: 'CAPSTONE_HINTS_FORBIDDEN',
            file: spec.hints,
            message: 'Lab capstone không được chứa gợi ý hướng dẫn mức L1-L4 trong hints.md',
          });
        }
      } else {
        for (const hIssue of lintHintsContent(hintsRaw, spec.id)) {
          issues.push({
            severity: hIssue.severity,
            code: hIssue.code,
            file: spec.hints,
            message: hIssue.message,
          });
        }
      }
    }

    // 5. No hardcoded flags in any lab file, and seed.ts must never invoke flagFor.
    const scanFiles = [...new Set([...REQUIRED_LAB_FILES, ...referenced])];
    for (const rel of scanFiles) {
      const full = join(dir, rel);
      if (!existsSync(full)) continue;
      const content = readFileSync(full, 'utf8');
      const flagRegex = new RegExp(FLAG_ANY_PATTERN.source);
      if (flagRegex.test(content)) {
        issues.push({
          severity: 'error',
          code: 'HARDCODED_FLAG',
          file: rel,
          message: `Phát hiện chuỗi FLAG{...} cố định trong ${rel}`,
        });
      }
      if (rel === spec.seed && /\bflagFor\s*\(/.test(content)) {
        issues.push({
          severity: 'error',
          code: 'SEED_CALLS_FLAGFOR',
          file: rel,
          message: `${rel} không được gọi flagFor() — flag phải tính on-demand theo phiên tenant`,
        });
      }
    }

    // 6. `// VULN(...)` marker presence check in `routes.ts` (or `seed.ts`).
    const routesPath = join(dir, 'routes.ts');
    const seedPath = join(dir, spec.seed);
    const routesSrc = existsSync(routesPath) ? readFileSync(routesPath, 'utf8') : '';
    const seedSrc = existsSync(seedPath) ? readFileSync(seedPath, 'utf8') : '';
    if (!VULN_MARKER_PATTERN.test(routesSrc) && !VULN_MARKER_PATTERN.test(seedSrc)) {
      issues.push({
        severity: 'error',
        code: 'MISSING_VULN_MARKER',
        file: 'routes.ts',
        message: `Thiếu chú thích đánh dấu lỗ hổng "// VULN(${spec.id}): ..." trong routes.ts hoặc ${spec.seed}`,
      });
    }
  }

  const ok = !issues.some((i) => i.severity === 'error');
  return { id, dir, ok, spec, issues };
}

export interface ValidateAllResult {
  ok: boolean;
  results: LabValidationResult[];
  globalErrors: string[];
}

/**
 * Validate every lab under `labs/` and verify cross-lab invariants (`CON-009`, `CON-016`, `CON-017`).
 */
export function validateAllLabs(labsDir?: string): ValidateAllResult {
  const root = getLabsDir(labsDir);
  const ids = listLabIds(root);
  const results = ids.map((id) => validateLabDirectory(id, { labsDir: root, strictId: true }));
  const globalErrors: string[] = [];

  // CON-009: unique lab id across directories.
  const seenIds = new Map<string, string>();
  // CON-016: unique (chapter, order) across labs when order is specified.
  const seenOrder = new Map<string, string>();
  const allIdSet = new Set(ids);

  for (const r of results) {
    if (!r.spec) continue;
    const prevDir = seenIds.get(r.spec.id);
    if (prevDir) {
      globalErrors.push(`Trùng id lab "${r.spec.id}" giữa "${prevDir}" và "${r.dir}"`);
    } else {
      seenIds.set(r.spec.id, r.dir);
    }

    if (r.spec.order !== undefined) {
      const key = `ch${r.spec.chapter}#${r.spec.order}`;
      const prevLab = seenOrder.get(key);
      if (prevLab) {
        globalErrors.push(
          `Trùng thứ tự (${key}) trong chương ${r.spec.chapter} giữa "${prevLab}" và "${r.spec.id}"`,
        );
      } else {
        seenOrder.set(key, r.spec.id);
      }
    }

    for (const prereq of r.spec.prerequisites ?? []) {
      if (!allIdSet.has(prereq)) {
        globalErrors.push(`Lab "${r.spec.id}" tham chiếu prerequisite không tồn tại: "${prereq}"`);
      }
    }
  }

  const ok = globalErrors.length === 0 && results.every((r) => r.ok);
  return { ok, results, globalErrors };
}

let builtManifests: Record<string, Omit<LabSpec, 'dir'>> | undefined;

/**
 * `npm run build:server` saves every checked manifest in dist/labs.json: parsing 147 YAML files
 * costs a small server over a second, which the first visitor would wait for.
 */
function builtManifest(id: string): Omit<LabSpec, 'dir'> | undefined {
  if (process.env.BUILT_SERVER !== '1' || process.env.LABS_DIR) return undefined;
  const file = resolve('dist/labs.json');
  builtManifests ??= existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  return structuredClone(builtManifests?.[id]);
}

/**
 * Runtime loader for a single lab directory.
 * Preserves backward compatibility for legacy fixtures lacking `version` or `chNN-` prefix.
 */
export function loadLab(id: string): LabSpec {
  const dir = join(getLabsDir(), id);
  const built = builtManifest(id);
  if (built) return { ...built, dir };
  const rawYaml = readFileSync(join(dir, 'lab.yaml'), 'utf8');
  const parsed = validateLabYaml(rawYaml, id, { strictId: false });
  if (!parsed.ok) {
    const msg = parsed.issues.map((i) => i.message).join('; ');
    throw new Error(`lab.yaml của ${id} không hợp lệ: ${msg}`);
  }
  const spec = parsed.data;
  const errs: string[] = [];
  for (const f of [
    spec.seed,
    spec.hints,
    spec.verify.intended,
    spec.verify.negative,
    ...(spec.brief ? [spec.brief] : []),
  ]) {
    if (!existsSync(join(dir, f))) errs.push(`không thấy file ${f}`);
  }
  const themesDir = resolveThemesDir(spec.template);
  if (existsSync(themesDir) && !existsSync(join(themesDir, `${spec.theme}.json`))) {
    errs.push(`không thấy theme ${spec.theme} trong ${themesDir}`);
  }
  if (errs.length) throw new Error(`lab ${id}: ${errs.join('; ')}`);
  return { ...spec, dir };
}

export function listLabIds(labsDir?: string): string[] {
  const root = getLabsDir(labsDir);
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(root, d.name, 'lab.yaml')))
    .map((d) => d.name)
    .sort();
}
