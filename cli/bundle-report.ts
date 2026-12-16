import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

export interface BundleAsset {
  file: string;
  rawBytes: number;
  gzipBytes: number;
  packages: string[];
}

export interface BundleReport {
  totalRawBytes: number;
  totalGzipBytes: number;
  assets: BundleAsset[];
  heaviestPackages: Array<{ name: string; rawBytes: number; gzipBytes: number }>;
}

const KNOWN_PKG_PATTERNS: ReadonlyArray<{ name: string; pattern: RegExp }> = [
  { name: 'firebase', pattern: /firebase|@firebase\//i },
  { name: 'react-dom', pattern: /react-dom|__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED/ },
  { name: 'react', pattern: /react\.production|react-jsx-runtime/ },
  { name: 'next', pattern: /next\/dist|__NEXT_DATA__|next-router/ },
  { name: 'zod', pattern: /ZodError|zod/ },
];

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function walkFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else if (/\.(js|css)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function detectPackages(content: string): string[] {
  const found: string[] = [];
  for (const { name, pattern } of KNOWN_PKG_PATTERNS) {
    if (pattern.test(content)) found.push(name);
  }
  return found.length > 0 ? found : ['app-code'];
}

/** Phân tích kích thước các chunk tĩnh của apps/web/.next/static và ước lượng package nặng nhất. */
export function analyzeBundleDir(staticDir: string): BundleReport {
  const files = walkFiles(staticDir);
  const assets: BundleAsset[] = [];
  const pkgTotals = new Map<string, { rawBytes: number; gzipBytes: number }>();

  for (const full of files) {
    const buf = readFileSync(full);
    const rawBytes = statSync(full).size;
    const gzipBytes = gzipSync(buf).length;
    const packages = full.endsWith('.js') ? detectPackages(buf.toString('utf8')) : ['css'];
    assets.push({
      file: relative(staticDir, full).replace(/\\/g, '/'),
      rawBytes,
      gzipBytes,
      packages,
    });
    const shareRaw = Math.round(rawBytes / packages.length);
    const shareGzip = Math.round(gzipBytes / packages.length);
    for (const pkg of packages) {
      const cur = pkgTotals.get(pkg) ?? { rawBytes: 0, gzipBytes: 0 };
      cur.rawBytes += shareRaw;
      cur.gzipBytes += shareGzip;
      pkgTotals.set(pkg, cur);
    }
  }

  assets.sort((a, b) => b.gzipBytes - a.gzipBytes);
  const heaviestPackages = [...pkgTotals.entries()]
    .map(([name, size]) => ({ name, ...size }))
    .sort((a, b) => b.gzipBytes - a.gzipBytes);

  return {
    totalRawBytes: assets.reduce((s, a) => s + a.rawBytes, 0),
    totalGzipBytes: assets.reduce((s, a) => s + a.gzipBytes, 0),
    assets,
    heaviestPackages,
  };
}

export function renderReport(report: BundleReport): string {
  const lines: string[] = [
    `Tổng kích thước bundle tĩnh: ${formatBytes(report.totalRawBytes)} thô (${formatBytes(report.totalGzipBytes)} gzip)`,
    '',
    'Top 10 chunk nặng nhất (theo gzip):',
  ];
  for (const a of report.assets.slice(0, 10)) {
    lines.push(
      `  - ${a.file}: ${formatBytes(a.rawBytes)} thô / ${formatBytes(a.gzipBytes)} gzip [${a.packages.join(', ')}]`,
    );
  }
  lines.push('', 'Ước lượng theo nhóm package:');
  for (const p of report.heaviestPackages) {
    lines.push(`  - ${p.name}: ${formatBytes(p.rawBytes)} thô / ${formatBytes(p.gzipBytes)} gzip`);
  }
  return lines.join('\n');
}

const isEntry =
  process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntry) {
  const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
  const staticDir = join(root, 'apps', 'web', '.next', 'static');
  if (process.argv.includes('--build') || !existsSync(staticDir)) {
    execFileSync('npm', ['run', 'web:build'], { cwd: root, stdio: 'inherit' });
  }
  const report = analyzeBundleDir(staticDir);
  console.log(renderReport(report));
}
