import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

/** URL of a lab's seed or routes module: its source, or its copy in dist/ when running a build. */
export function labModuleUrl(file: string): string {
  // Replaced with "1" by cli/build-server.ts.
  if (process.env.BUILT_SERVER !== '1') return pathToFileURL(file).href;
  const compiled = relative(process.cwd(), file).replace(/\.ts$/, '.mjs');
  return pathToFileURL(join(process.cwd(), 'dist', compiled)).href;
}
