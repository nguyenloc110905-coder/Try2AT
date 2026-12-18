// npm run dev: chạy portal + web + orchestrator + lab (+ emulator nếu bật) cùng lúc. Ctrl-C tắt hết.
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { labSecret } from '../core/crypto.ts';
import { listLabIds, loadLab } from '../core/spec.ts';
import { resolveDevStoreAndEmulator } from './dev-helpers.ts';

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

const tsxCli = resolve('node_modules', 'tsx', 'dist', 'cli.mjs');
const nextCli = resolve('node_modules', 'next', 'dist', 'bin', 'next');
const firebaseCli = resolve('node_modules', 'firebase-tools', 'lib', 'bin', 'firebase.js');
const orchPort = env.ORCHESTRATOR_PORT ?? '4010';
const runtime = resolveDevStoreAndEmulator({
  argv: process.argv,
  env,
  firebaseCliPath: firebaseCli,
});
if (runtime.fellBackToMemory) {
  console.warn(runtime.warning);
  env.STORE = 'memory';
  env.WITH_EMULATOR = '0';
}
const withEmulator = runtime.withEmulator;

const labs = listLabIds()
  .map(loadLab)
  .filter((l) => l.class === 'A');
const labSecrets: Record<string, string> = {};
for (const l of labs) labSecrets[l.id] = labSecret(master, l.id);

// Default to 127.0.0.1 (distinct host from http://localhost:3001) so portal `psess` cookies are NEVER sent to labs.
const rawTemplate = env.LAB_URL_TEMPLATE?.trim();
const portalEnv: Record<string, string | undefined> = {
  ...env,
  LAB_URL_TEMPLATE:
    rawTemplate && rawTemplate.includes('{lab}') ? rawTemplate : 'http://127.0.0.1:4100/lab/{lab}',
};

interface KidSpec {
  readonly name: string;
  readonly command: string;
  readonly args: readonly string[];
  readonly env: Record<string, string | undefined>;
}

const emulatorArgs = [
  'emulators:start',
  '--only',
  'firestore,auth',
  '--project',
  env.FIREBASE_PROJECT_ID || 'demo-try2at',
];

const kids: KidSpec[] = [
  {
    name: 'portal',
    command: process.execPath,
    args: [tsxCli, 'apps/portal/server.ts'],
    env: portalEnv,
  },
  {
    name: 'web   ',
    command: process.execPath,
    args: [nextCli, 'dev', 'apps/web', '-p', '3001'],
    env,
  },
  {
    name: 'orch  ',
    command: process.execPath,
    args: [tsxCli, 'apps/orchestrator/server.ts'],
    env: { ...env, ORCHESTRATOR_PORT: orchPort },
  },
  // Multi-lab hub only receives derived per-lab secrets, never MASTER_SECRET.
  {
    name: 'labs  ',
    command: process.execPath,
    args: [tsxCli, 'apps/lab-shop/server.ts'],
    env: {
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
  },
  ...(withEmulator
    ? [
        runtime.useLocalFirebaseCli
          ? {
              name: 'emul  ',
              command: process.execPath,
              args: [firebaseCli, ...emulatorArgs],
              env,
            }
          : process.platform === 'win32'
            ? {
                name: 'emul  ',
                command: env.ComSpec || 'cmd.exe',
                args: ['/d', '/s', '/c', 'firebase.cmd', ...emulatorArgs],
                env,
              }
            : {
                name: 'emul  ',
                command: 'firebase',
                args: emulatorArgs,
                env,
              },
      ]
    : []),
];

let stopping = false;
const procs: ChildProcess[] = kids.map((kid) => {
  // Spawn directly via process.execPath with `shell: false` (eliminates Node 24 DEP0190 & orphan shells).
  const c = spawn(kid.command, kid.args, {
    env: kid.env as NodeJS.ProcessEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: false,
  });
  const pipe = (s: NodeJS.ReadableStream) =>
    s.on('data', (d) =>
      String(d)
        .split('\n')
        .filter(Boolean)
        .forEach((l) => console.log(`[${kid.name}] ${l}`)),
    );
  pipe(c.stdout!);
  pipe(c.stderr!);
  c.on('exit', (code) => {
    if (!stopping) {
      console.log(`[${kid.name}] thoát (${code}), tắt tất cả`);
      stop();
    }
  });
  return c;
});

function stop() {
  if (stopping) return;
  stopping = true;
  for (const p of procs) {
    if (!p.pid || p.killed || p.exitCode !== null) continue;
    if (process.platform === 'win32') {
      try {
        execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' });
      } catch {
        // Ignore already-exited child processes cleanly
      }
    } else {
      try {
        p.kill('SIGTERM');
      } catch {
        // Ignore already-exited child processes cleanly
      }
    }
  }
  setTimeout(() => process.exit(0), 250).unref();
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
  console.log('  Store:        ' + runtime.store + (withEmulator ? ' (emulator)' : ''));
  console.log(
    '  Invite codes: ' +
      codes.map(([c, , n, r]) => `${c} (${n ?? ''}${r === 'staff' ? ', staff' : ''})`).join(' | ') +
      '\n',
  );
}, 6000);
