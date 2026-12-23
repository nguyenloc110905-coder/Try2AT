// npm run build:server: compile the portal and the lab hub to plain JavaScript in dist/.
// Compiling TypeScript at every start costs several CPU seconds, which small instances that sleep
// (Render free) spend while a learner waits for the first page.
import { build, type Plugin } from 'esbuild';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { listLabIds, loadLab } from '../core/spec.ts';

const root = resolve(import.meta.dirname, '..');
const outdir = join(root, 'dist');

/** Sources locate labs, themes and package.json next to themselves; keep that true in dist/. */
const keepSourceDirname: Plugin = {
  name: 'keep-source-dirname',
  setup(b) {
    b.onLoad({ filter: /\.ts$/ }, ({ path }) => {
      const source = readFileSync(path, 'utf8');
      if (!source.includes('import.meta.dirname')) return undefined;
      const dir = JSON.stringify(relative(root, dirname(path)));
      return {
        contents: source.replaceAll('import.meta.dirname', `(process.cwd() + '/' + ${dir})`),
        loader: 'ts',
      };
    });
  },
};

const labs = listLabIds().map(loadLab);
const labModules = labs
  .flatMap((lab) => [join(lab.dir, lab.seed), join(lab.dir, 'routes.ts')])
  .filter((file) => existsSync(file));

rmSync(outdir, { recursive: true, force: true });
const result = await build({
  absWorkingDir: root,
  entryPoints: ['apps/portal/server.ts', 'apps/lab-shop/server.ts', ...labModules],
  outdir,
  outbase: root,
  outExtension: { '.js': '.mjs' },
  chunkNames: 'chunks/[name]-[hash]',
  bundle: true,
  // Shared chunks keep one instance of every module, as when running from source.
  splitting: true,
  format: 'esm',
  platform: 'node',
  target: 'node24',
  packages: 'external',
  define: { 'process.env.BUILT_SERVER': '"1"' },
  plugins: [keepSourceDirname],
  metafile: true,
  logLevel: 'warning',
});
writeFileSync(
  join(outdir, 'labs.json'),
  JSON.stringify(
    Object.fromEntries(labs.map(({ dir: _dir, ...manifest }) => [manifest.id, manifest])),
  ),
);
console.log(`dist/: ${Object.keys(result.metafile.outputs).length} files`);
