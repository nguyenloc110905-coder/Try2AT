import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const TARGETS = ['apps/web/.next', 'apps/web/.next-admin', '.next', 'dist', 'data'];

/** Dọn các thư mục sản phẩm build và dữ liệu tạm cục bộ. */
export function cleanBuildArtifacts(root = process.cwd(), dryRun = false): string[] {
  const removed: string[] = [];
  for (const rel of TARGETS) {
    const abs = join(root, rel);
    if (!existsSync(abs)) continue;
    if (!dryRun) rmSync(abs, { recursive: true, force: true });
    removed.push(rel);
  }
  return removed;
}

const isMain =
  process.argv[1] !== undefined &&
  import.meta.url === new URL(`file:///${process.argv[1].replace(/\\/g, '/')}`).href;

if (isMain) {
  const dry = process.argv.includes('--dry-run');
  const list = cleanBuildArtifacts(process.cwd(), dry);
  console.log(
    list.length
      ? `${dry ? '[dry-run] ' : ''}Đã dọn: ${list.join(', ')}`
      : 'Không có sản phẩm build cần dọn.',
  );
}
