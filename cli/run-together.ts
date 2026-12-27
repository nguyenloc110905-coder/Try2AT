import { execFileSync, spawn, type ChildProcess } from 'node:child_process';

export interface KidSpec {
  readonly name: string;
  readonly command: string;
  readonly args: readonly string[];
  readonly env: Record<string, string | undefined>;
}

/** Runs several servers side by side with prefixed logs; when one exits or Ctrl-C comes, all stop. */
export function runTogether(kids: readonly KidSpec[]): void {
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
}
