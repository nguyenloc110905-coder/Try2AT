import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { LABS_DIR } from '../core/spec.ts';

/** Quy ước đặt tên id lab: chữ thường, số, phân cách bằng một dấu gạch ngang. */
export const LAB_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Kiểm tra mọi lab trong thư mục gốc đều đúng quy ước tên và có `id` duy nhất. */
export function assertUniqueLabIds(labsDir = LABS_DIR): void {
  const seen = new Map<string, string>();
  for (const entry of readdirSync(labsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const yamlPath = join(labsDir, entry.name, 'lab.yaml');
    if (!existsSync(yamlPath)) continue;
    const raw = parse(readFileSync(yamlPath, 'utf8')) as { id?: unknown } | null;
    const id = typeof raw?.id === 'string' ? raw.id : entry.name;
    if (!LAB_ID_PATTERN.test(id)) {
      throw new Error(`id lab "${id}" sai quy ước đặt tên (chỉ dùng [a-z0-9] và dấu '-' đơn)`);
    }
    const prev = seen.get(id);
    if (prev) {
      throw new Error(`trùng id lab "${id}" giữa thư mục "${prev}" và "${entry.name}"`);
    }
    seen.set(id, entry.name);
  }
}
