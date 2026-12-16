// npm run dev: chạy portal + web + orchestrator + lab (+ emulator nếu bật) cùng lúc. Ctrl-C tắt hết.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { labSecret } from '../core/crypto.ts';
import { listLabIds, loadLab } from '../core/spec.ts';

if (!existsSync('.env')) {
  console.error('Chưa có .env. Chạy: npm run setup');
  process.exit(1);
}
process.loadEnvFile('.env');
const env = { ...process.env, ALLOW_UNVERIFIED: process.env.ALLOW_UNVERIFIED ?? '1' } as Record<
  string,
  string
>;
const master = env.MASTER_SECRET;
if (!master || master.length < 32) {
  console.error('MASTER_SECRET thiếu hoặc quá ngắn');
  process.exit(1);
}

const binExt = process.platform === 'win32' ? '.cmd' : '';
const tsxBin = join('node_modules', '.bin', `tsx${binExt}`);
const nextBin = join('node_modules', '.bin', `next${binExt}`);
const orchPort = env.ORCHESTRATOR_PORT ?? '4010';
const withEmulator =
  process.argv.includes('--emulator') || env.WITH_EMULATOR === '1' || env.STORE === 'firestore';

const labs = listLabIds()
  .map(loadLab)
  .filter((l) => l.class === 'A');
const labSecrets: Record<string, string> = {};
for (const l of labs) labSecrets[l.id] = labSecret(master, l.id);

const portalEnv: Record<string, string | undefined> = {
  ...env,
  LAB_URL_TEMPLATE:
    env.LAB_URL_TEMPLATE && env.LAB_URL_TEMPLATE.includes('{lab}')
      ? env.LAB_URL_TEMPLATE
      : 'http://127.0.0.1:4100/lab/{lab}',
};

const kids: Array<
  readonly [string, string, readonly string[], Record<string, string | undefined>]
> = [
  ['portal', tsxBin, ['apps/portal/server.ts'], portalEnv],
  ['web   ', nextBin, ['dev', 'apps/web', '-p', '3001'], env],
  ['orch  ', tsxBin, ['apps/orchestrator/server.ts'], { ...env, ORCHESTRATOR_PORT: orchPort }],
  // Multi-lab hub only receives derived per-lab secrets, never MASTER_SECRET.
  [
    'labs  ',
    tsxBin,
    ['apps/lab-shop/server.ts'],
    {
      PATH: env.PATH,
      SystemRoot: env.SystemRoot,
      ComSpec: env.ComSpec,
      TEMP: env.TEMP,
      TMP: env.TMP,
      MULTI_LAB: '1',
      LAB_SECRETS_JSON: JSON.stringify(labSecrets),
      WEB_ORIGIN: env.WEB_ORIGIN ?? 'http://localhost:3001',
      PORT: '4100',
    },
  ] as const,
  ...(withEmulator
    ? [
        [
          'emul  ',
          `firebase${binExt}`,
          [
            'emulators:start',
            '--only',
            'firestore,auth',
            '--project',
            env.FIREBASE_PROJECT_ID || 'demo-try2at',
          ],
          env,
        ] as const,
      ]
    : []),
];

const procs = kids.map(([name, bin, args, e]) => {
  const c = spawn(bin, args, {
    env: e as NodeJS.ProcessEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: process.platform === 'win32',
  });
  const pipe = (s: NodeJS.ReadableStream) =>
    s.on('data', (d) =>
      String(d)
        .split('\n')
        .filter(Boolean)
        .forEach((l) => console.log(`[${name}] ${l}`)),
    );
  pipe(c.stdout!);
  pipe(c.stderr!);
  c.on('exit', (code) => {
    console.log(`[${name}] thoát (${code}), tắt tất cả`);
    stop();
  });
  return c;
});
function stop() {
  procs.forEach((p) => p.kill());
  setTimeout(() => process.exit(0), 300);
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

const codes = (env.INVITES ?? '')
  .split(',')
  .map((x) => x.trim().split(':'))
  .filter((p) => p[0]);
setTimeout(() => {
  console.log('\n  Web:          http://localhost:3001');
  console.log(`  Orchestrator: http://127.0.0.1:${orchPort}/healthz`);
  console.log('  Store:        ' + (env.STORE ?? 'memory') + (withEmulator ? ' (emulator)' : ''));
  console.log(
    '  Mã mời:       ' +
      codes.map(([c, , n, r]) => `${c} (${n ?? ''}${r === 'staff' ? ', staff' : ''})`).join(' | ') +
      '\n',
  );
}, 6000);
