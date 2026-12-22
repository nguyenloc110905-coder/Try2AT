/** Every inline script served by a lab page must at least parse: the API verifiers never run them. */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { describe, it } from 'node:test';
import { Script } from 'node:vm';
import { examStageAlias, labSecret, sign } from '../../core/crypto.ts';
import { listLabIds, loadLab } from '../../core/spec.ts';
import { createServerlessLabHandler } from './serverless.ts';

const MASTER = 'lab-pages-test-master-secret-0123456789abcdef';

describe('lab pages', () => {
  it('serves every lab landing page, workbench and exploit page with scripts that parse', async () => {
    const specs = listLabIds().map((id) => loadLab(id));
    const secrets = Object.fromEntries(specs.map((s) => [s.id, labSecret(MASTER, s.id)]));
    const handler = createServerlessLabHandler({ secrets, specs, dataDir: ':memory:' });
    const server = createServer((req, res) => void handler(req, res));
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    const broken: string[] = [];
    try {
      const mounted = await handler.getMountedLabs();
      assert.equal(mounted.length, specs.length, 'every lab is mounted');
      for (const spec of specs) {
        const secret = secrets[spec.id]!;
        const path = mounted.find((m) => m.id === spec.id)!.path.replace(/\/$/, '');
        const lab = spec.examOnly ? examStageAlias(secret, spec.id) : spec.id;
        const enter = await fetch(
          `${base}${path}/enter?token=${sign(secret, { uid: 'u1', lab }, 300)}`,
          {
            redirect: 'manual',
          },
        );
        const cookie = enter.headers
          .getSetCookie()
          .map((c) => c.split(';')[0])
          .join('; ');
        for (const page of ['/', '/workbench', '/exploit', '/http', '/socket']) {
          const res = await fetch(base + path + page, { headers: { cookie } });
          const html = await res.text();
          if (res.status >= 500) broken.push(`${spec.id}${page}: HTTP ${res.status}`);
          if (!res.ok || !(res.headers.get('content-type') ?? '').includes('html')) continue;
          for (const [, attrs, source] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
            if (/type=["'](?!text\/javascript|module)/.test(attrs!) || !source!.trim()) continue;
            try {
              new Script(source!);
            } catch (err) {
              broken.push(`${spec.id}${page}: ${(err as Error).message}`);
            }
          }
        }
      }
    } finally {
      server.close();
      await handler.close();
    }
    assert.deepEqual(broken, []);
  });
});
