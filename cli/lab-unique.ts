import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { LABS_DIR } from '../core/spec.ts';

/** Kiểm tra mọi lab trong thư mục gốc đều có `id` duy nhất. */
export function assertUniqueLabIds(labsDir = LABS_DIR): void {
  const seen = new Map<string, string>();
  for (const entry of readdirSync(labsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const yamlPath = join(labsDir, entry.name, 'lab.yaml');
    if (!existsSync(yamlPath)) continue;
    const raw = parse(readFileSync(yamlPath, 'utf8')) as { id?: unknown } | null;
    const id = typeof raw?.id === 'string' ? raw.id : entry.name;
    const prev = seen.get(id);
    if (prev) {
      throw new Error(`trùng id lab "${id}" giữa thư mục "${prev}" và "${entry.name}"`);
    }
    seen.set(id, entry.name);
  }
}
