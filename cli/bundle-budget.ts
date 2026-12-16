import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

export interface BundleBudget {
  maxTotalGzipBytes: number;
  maxChunkGzipBytes: number;
}

export const DEFAULT_BUDGET: BundleBudget = {
  maxTotalGzipBytes: 400 * 1024,
  maxChunkGzipBytes: 150 * 1024,
};

export interface BudgetResult {
  totalGzipBytes: number;
  warnings: string[];
}

function walkAssets(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkAssets(full));
    else if (/\.(js|css)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const kb = (n: number) => `${(n / 1024).toFixed(1)} KB`;

/** REP-048: Kiểm tra kích thước bundle theo ngưỡng cảnh báo (không chặn build). */
export function evaluateBundleBudget(
  staticDir: string,
  budget: BundleBudget = DEFAULT_BUDGET,
): BudgetResult {
  const files = walkAssets(staticDir);
  const warnings: string[] = [];
  let totalGzipBytes = 0;

  for (const full of files) {
    const gzipBytes = gzipSync(readFileSync(full)).length;
    totalGzipBytes += gzipBytes;
    if (gzipBytes > budget.maxChunkGzipBytes) {
      const rel = relative(staticDir, full).replace(/\\/g, '/');
      warnings.push(
        `Cảnh báo: chunk ${rel} (${kb(gzipBytes)} gzip) vượt ngưỡng ${kb(budget.maxChunkGzipBytes)}.`,
      );
    }
  }

  if (totalGzipBytes > budget.maxTotalGzipBytes) {
    warnings.push(
      `Cảnh báo: tổng kích thước bundle (${kb(totalGzipBytes)} gzip) vượt ngưỡng ${kb(budget.maxTotalGzipBytes)}.`,
    );
  }

  return { totalGzipBytes, warnings };
}

const isEntry =
  process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntry) {
  const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
  const staticDir = join(root, 'apps', 'web', '.next', 'static');
  if (!existsSync(staticDir)) {
    console.warn(
      'Chưa có sản phẩm build tại apps/web/.next/static. Hãy chạy npm run web:build trước.',
    );
    process.exit(0);
  }
  const budget: BundleBudget = {
    maxTotalGzipBytes: Number(process.env.BUNDLE_MAX_TOTAL_KB ?? 400) * 1024,
    maxChunkGzipBytes: Number(process.env.BUNDLE_MAX_CHUNK_KB ?? 150) * 1024,
  };
  const result = evaluateBundleBudget(staticDir, budget);
  if (result.warnings.length === 0) {
    console.log(`Bundle trong ngưỡng cho phép (${kb(result.totalGzipBytes)} gzip).`);
  } else {
    for (const w of result.warnings) console.warn(w);
  }
  // REP-048: chỉ cảnh báo, chưa chặn CI.
  process.exit(0);
}
