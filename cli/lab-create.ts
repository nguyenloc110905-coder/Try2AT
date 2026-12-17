import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import {
  LAB_ID_STRICT_PATTERN,
  LAB_SPEC_VERSION,
  LABS_DIR,
  loadLab,
  validateLabDirectory,
  type LabClass,
  type LabDifficulty,
  type LabMode,
  type LabTemplate,
} from '../core/spec.ts';

export interface ScaffoldOptions {
  id: string;
  chapter: number;
  labClass: LabClass;
  template: LabTemplate | string;
  theme: string;
  mode: LabMode;
  title: string;
  difficulty?: LabDifficulty;
  topic?: string;
  tags?: string[];
  ttlMinutes?: number;
  estimatedMinutes?: number;
  labsDir?: string;
}

export interface ScaffoldPlan {
  id: string;
  dir: string;
  files: Record<string, string>;
}

/**
 * CON-028 / CON-029: Pure scaffold builder that constructs all 7 required lab files
 * with authoring guidance comments and `// VULN(...)` marker without touching disk.
 */
export function buildLabScaffold(opts: ScaffoldOptions): ScaffoldPlan {
  const id = opts.id.trim();
  if (!LAB_ID_STRICT_PATTERN.test(id)) {
    throw new Error(
      `id lab không hợp lệ (${id}): phải theo quy ước chNN-kebab-slug (vd: ch02-xss-reflected)`,
    );
  }
  const baseDir = opts.labsDir ?? LABS_DIR;
  const dir = join(baseDir, id);

  const tags = opts.mode === 'capstone' ? [] : (opts.tags ?? []);
  const difficulty = opts.difficulty ?? 'practitioner';
  const ttlMinutes = opts.ttlMinutes ?? 60;
  const estimatedMinutes = opts.estimatedMinutes ?? 20;

  const yamlLines = [
    `version: ${LAB_SPEC_VERSION}`,
    `id: ${id}`,
    `chapter: ${opts.chapter}`,
    `class: ${opts.labClass}`,
    `template: ${opts.template}`,
    `theme: ${opts.theme}`,
    `mode: ${opts.mode}`,
    `title: ${opts.title}`,
    `difficulty: ${difficulty}`,
    ...(opts.topic ? [`topic: ${opts.topic}`] : []),
    ...(tags.length ? [`tags: [${tags.join(', ')}]`] : ['tags: []']),
    'modules: []',
    `ttlMinutes: ${ttlMinutes}`,
    `estimatedMinutes: ${estimatedMinutes}`,
    ...(opts.labClass === 'B'
      ? ['resources:', '  cpu: "0.5"', '  memory: 256m', '  network: none', '  timeoutSec: 1800']
      : []),
    'seed: seed.ts',
    `flag: ${opts.labClass === 'B' ? 'container-env' : 'hmac'}`,
    'hints: hints.md',
    'brief: brief.md',
    'verify:',
    '  intended: verify.intended.ts',
    '  negative: verify.negative.ts',
    '',
  ];

  const hintsContent =
    opts.mode === 'capstone'
      ? [
          '# Capstone Challenge',
          '',
          'This capstone lab intentionally provides zero guided hints or topic tags.',
          'Map the application surface, identify chained vulnerabilities, and recover the tenant flag.',
          '',
        ].join('\n')
      : [
          '## L0',
          'Read the lab brief carefully and observe all HTTP requests and responses in your proxy or DevTools.',
          '',
          '## L1',
          'Identify user-controlled parameters, endpoints, or state transitions that influence access control.',
          '',
          '## L2',
          'Does the server verify resource ownership or role authorization against the active tenant session?',
          '',
          '## L3',
          'Test manipulating the target parameter or workflow step while authenticated as a standard tenant user.',
          '',
          '## L4',
          'Document the full exploitation path and verify how server-side authorization or input validation remediates the flaw.',
          '',
        ].join('\n');

  const files: Record<string, string> = {
    'lab.yaml': yamlLines.join('\n'),
    'brief.md': [
      `# ${opts.title}`,
      '',
      `<!-- CON-029: Describe the realistic business scenario, learner objective, and starting credentials for ${id}. -->`,
      `Target application lab \`${id}\` built on the \`${opts.template}\` template (\`${opts.theme}\` theme).`,
      '',
      '## Objective',
      '- Explore the application as an authenticated user.',
      '- Identify and exploit the intended security flaw to retrieve your unique tenant flag.',
      '- Submit the flag via the Academy banner to solve the lab.',
      '',
    ].join('\n'),
    'hints.md': hintsContent,
    'seed.ts': [
      `import { derive } from '../../core/crypto.ts';`,
      `import type { Db, SeedFn } from '../../apps/lab-shop/tenant.ts';`,
      '',
      `// CON-029: Seed per-tenant baseline data for ${id}.`,
      '// SECURITY: NEVER derive or hardcode any flag literal inside seed.ts.',
      'const seed: SeedFn = (db: Db, { secret, tenant }) => {',
      "  const adminPw = 'admin-' + derive(secret, 'pw', tenant, 'admin').slice(0, 12);",
      "  const ins = db.prepare('INSERT INTO users(username, password, role, display, email, balance) VALUES (?, ?, ?, ?, ?, ?)');",
      `  ins.run('alice', 'alice123', 'customer', 'Alice Chen', 'alice@${opts.theme}.local', 15000);`,
      `  ins.run('admin', adminPw, 'admin', 'Administrator', 'admin@${opts.theme}.local', 99900);`,
      '};',
      '',
      'export default seed;',
      '',
    ].join('\n'),
    'routes.ts': [
      `import type { Router } from 'express';`,
      `import { flagFor } from '../../core/crypto.ts';`,
      `import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';`,
      '',
      `// CON-029: Register custom lab endpoints for ${id}.`,
      '// Keep tenant isolation (ctx.needTenant) active on every route; disable ONLY the single intended check.',
      'export default function registerRoutes(router: Router, ctx: LabContext) {',
      `  // VULN(${id}): Replace this placeholder route with the single intended vulnerability.`,
      `  router.get('/api/lab-health', ctx.needTenant, (req, res) => {`,
      '    const { s } = req as LabReq;',
      '    // Example on-demand flag computation (reveal ONLY when the intended exploit condition succeeds):',
      '    void flagFor;',
      `    res.json({ lab: ctx.spec.id, tenantScoped: Boolean(s.tenant) });`,
      '  });',
      '',
      `  return { topicLabel: '${opts.topic ?? 'Web Security'}' };`,
      '}',
      '',
    ].join('\n'),
    'verify.intended.ts': [
      `import { assert, type Ctx } from '../../cli/harness.ts';`,
      '',
      `// CON-029: Intended exploit verification for ${id}.`,
      '// Must prove that exploiting the intended vulnerability yields ctx.flag(userId) for the active tenant.',
      'export default async function intended(ctx: Ctx) {',
      `  const c = await ctx.enter('u_student1');`,
      `  const login = await c.post('/api/login', { username: 'alice', password: 'alice123' });`,
      `  assert(login.status === 200, 'login as alice must succeed');`,
      `  // TODO: perform exploit steps and assert recoveredFlag === ctx.flag('u_student1').`,
      '}',
      '',
    ].join('\n'),
    'verify.negative.ts': [
      `import { assert, type Ctx } from '../../cli/harness.ts';`,
      '',
      `// CON-029: Negative & isolation verification for ${id}.`,
      '// Must prove unauthenticated users and normal non-exploit browsing cannot retrieve any flag.',
      'export default async function negative(ctx: Ctx) {',
      '  const anon = ctx.anon();',
      `  assert((await anon.get('/enter')).status === 401, '/enter without token must return 401');`,
      `  const user = await ctx.enter('u_normal');`,
      `  const home = await user.get('/');`,
      `  assert(!home.text.includes(ctx.flag('u_normal')), 'initial storefront must not leak flag');`,
      '}',
      '',
    ].join('\n'),
  };

  return { id, dir, files };
}

/** Generate a new lab directory on disk with all 7 contract-compliant files (`CON-028`). */
export function scaffoldLab(opts: ScaffoldOptions): string {
  const plan = buildLabScaffold(opts);
  if (existsSync(plan.dir)) {
    throw new Error(`thư mục lab đã tồn tại: ${plan.dir}`);
  }
  mkdirSync(plan.dir, { recursive: true });
  for (const [name, content] of Object.entries(plan.files)) {
    writeFileSync(join(plan.dir, name), content, 'utf8');
  }
  return plan.dir;
}

function getFlag(args: string[], name: string): string | undefined {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && i + 1 < args.length && !args[i + 1].startsWith('--') ? args[i + 1] : undefined;
}

/** Run interactive or flag-driven `lab create` / `lab scaffold` CLI. */
export async function runCreateCli(
  args: string[],
  opts: { dryRunAllowed?: boolean } = {},
): Promise<void> {
  const positionalId = args.find((a) => !a.startsWith('--'));
  const dryRun = Boolean(opts.dryRunAllowed && args.includes('--dry-run'));
  const asJson = args.includes('--json');
  const nonInteractive =
    args.includes('--yes') || dryRun || Boolean(positionalId && getFlag(args, 'template'));
  const rl = nonInteractive
    ? null
    : createInterface({ input: process.stdin, output: process.stdout });

  const ask = async (label: string, fallback: string) => {
    if (!rl) return fallback;
    const ans = (await rl.question(`${label} [${fallback}]: `)).trim();
    return ans || fallback;
  };

  try {
    const id = positionalId ?? (await ask('Mã lab (vd ch02-xss-stored)', 'ch02-new-lab'));
    const inferredChapter = /^ch(\d{2})-/.exec(id)?.[1];
    const chapter = Number(
      getFlag(args, 'chapter') ??
        (await ask('Chương (số)', inferredChapter ? String(Number(inferredChapter)) : '1')),
    );
    const rawClass = (getFlag(args, 'class') ?? (await ask('Class (A|B|C|D)', 'A'))).toUpperCase();
    const labClass: LabClass = (
      ['A', 'B', 'C', 'D'].includes(rawClass) ? rawClass : 'A'
    ) as LabClass;
    const template = getFlag(args, 'template') ?? (await ask('Template (shop|blog|hr)', 'shop'));
    const defaultTheme =
      template === 'blog' ? 'pulseblog' : template === 'hr' ? 'corporate' : 'minimart';
    const theme = getFlag(args, 'theme') ?? (await ask('Theme', defaultTheme));
    const rawMode = getFlag(args, 'mode') ?? (await ask('Mode (guided|capstone)', 'guided'));
    const mode: LabMode = rawMode === 'capstone' ? 'capstone' : 'guided';
    const title = getFlag(args, 'title') ?? (await ask('Tiêu đề bài lab', id));
    const difficultyRaw = getFlag(args, 'difficulty') ?? 'practitioner';
    const difficulty = (
      ['apprentice', 'practitioner', 'expert'].includes(difficultyRaw)
        ? difficultyRaw
        : 'practitioner'
    ) as LabDifficulty;
    const topic = getFlag(args, 'topic');
    const rawTags =
      getFlag(args, 'tags') ??
      (mode === 'guided' ? await ask('Tags (phân tách dấu phẩy)', '') : '');
    const tags = rawTags
      ? rawTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
      : [];

    const scaffoldOpts: ScaffoldOptions = {
      id,
      chapter,
      labClass,
      template,
      theme,
      mode,
      title,
      difficulty,
      topic,
      tags,
    };

    if (dryRun) {
      const plan = buildLabScaffold(scaffoldOpts);
      if (asJson) {
        console.log(
          JSON.stringify(
            {
              dryRun: true,
              id: plan.id,
              dir: plan.dir,
              files: Object.keys(plan.files),
              contents: plan.files,
            },
            null,
            2,
          ),
        );
      } else {
        console.log(`[dry-run] Would scaffold lab "${plan.id}" at ${plan.dir}:`);
        for (const name of Object.keys(plan.files)) {
          console.log(`  + ${name} (${plan.files[name].length} bytes)`);
        }
      }
      return;
    }

    const dir = scaffoldLab(scaffoldOpts);
    loadLab(id);
    const check = validateLabDirectory(id);
    if (!check.ok) {
      throw new Error(check.issues.map((i) => i.message).join('; '));
    }
    if (asJson) {
      console.log(JSON.stringify({ dryRun: false, id, dir, ok: true }, null, 2));
    } else {
      console.log(`Đã tạo khung lab hợp lệ tại ${dir}`);
    }
  } finally {
    rl?.close();
  }
}
