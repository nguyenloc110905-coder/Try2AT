// npm run typecheck gọi file này. Dò đồ thị import tĩnh bằng regex thay vì AST
// đầy đủ — đủ cho quy ước import của repo (luôn có dấu chấm phẩy, mỗi câu lệnh
// import/export/require một dòng) và tránh thêm phụ thuộc chỉ để làm việc này.
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(import.meta.dirname, '..');

const SOURCE_EXT = ['.ts', '.tsx', '.js', '.jsx'];
const SCAN_SKIP = new Set(['node_modules', '.next', 'dist', 'data']);

const DEFAULT_DIRS = [
  'core',
  'apps/portal',
  'apps/lab-shop',
  'cli',
  'labs',
  'packages',
  'apps/web',
].map((d) => join(ROOT, d));

// Nhóm bắt "type " ngay sau import/export để loại import chỉ-kiểu: nó biến
// mất lúc biên dịch, không tạo phụ thuộc runtime, nên không thể là vòng thật.
const IMPORT_EXPORT_FROM_RE = /\b(?:import|export)\s+(type\s+)?[^'";]*?\bfrom\s*['"]([^'"]+)['"]/g;
const BARE_IMPORT_RE = /\bimport\s*['"]([^'"]+)['"]/g;
const DYNAMIC_IMPORT_RE = /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
const REQUIRE_RE = /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g;

interface Specifier {
  value: string;
  typeOnly: boolean;
}

function listSourceFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || SCAN_SKIP.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listSourceFiles(full));
    else if (SOURCE_EXT.includes(extname(entry.name)) && !entry.name.endsWith('.d.ts'))
      out.push(full);
  }
  return out;
}

function extractSpecifiers(file: string): Specifier[] {
  const src = readFileSync(file, 'utf8');
  const out: Specifier[] = [];
  for (const m of src.matchAll(IMPORT_EXPORT_FROM_RE))
    out.push({ value: m[2]!, typeOnly: Boolean(m[1]) });
  for (const re of [BARE_IMPORT_RE, DYNAMIC_IMPORT_RE, REQUIRE_RE]) {
    for (const m of src.matchAll(re)) out.push({ value: m[1]!, typeOnly: false });
  }
  return out;
}

function resolveWithExtension(path: string): string | null {
  if (existsSync(path) && statSync(path).isFile()) return path;
  for (const ext of SOURCE_EXT) if (existsSync(path + ext)) return path + ext;
  for (const ext of SOURCE_EXT) {
    const idx = join(path, 'index' + ext);
    if (existsSync(idx)) return idx;
  }
  return null;
}

/**
 * Gói nội bộ (`@try2at/shared`, `cli` của orchestrator…) được npm workspaces
 * symlink vào node_modules. Theo symlink thay vì liệt kê alias cứng để gói mới
 * thêm sau vẫn được dò mà không phải sửa file này.
 */
function resolveWorkspacePackage(specifier: string): string | null {
  const parts = specifier.split('/');
  const pkgName = specifier.startsWith('@') ? parts.slice(0, 2).join('/') : (parts[0] ?? '');
  const subpath = specifier.startsWith('@') ? parts.slice(2).join('/') : parts.slice(1).join('/');
  if (!pkgName) return null;
  const linkDir = join(ROOT, 'node_modules', ...pkgName.split('/'));
  if (!existsSync(linkDir)) return null;
  let real: string;
  try {
    real = realpathSync(linkDir);
  } catch {
    return null;
  }
  if (!real.startsWith(ROOT + sep) || real.includes(`${sep}node_modules${sep}`)) return null; // gói thật ngoài repo
  if (subpath) return resolveWithExtension(join(real, subpath));
  const pkgJsonPath = join(real, 'package.json');
  if (!existsSync(pkgJsonPath)) return null;
  const pkg = JSON.parse(readFileSync(pkgJsonPath, 'utf8')) as {
    exports?: string | Record<string, unknown>;
    main?: string;
    types?: string;
  };
  const exp = pkg.exports;
  const entry =
    typeof exp === 'string'
      ? exp
      : typeof exp?.['.'] === 'string'
        ? (exp['.'] as string)
        : (pkg.main ?? pkg.types);
  return typeof entry === 'string' ? resolveWithExtension(join(real, entry)) : null;
}

export function resolveSpecifier(fromFile: string, specifier: string): string | null {
  if (specifier.startsWith('./') || specifier.startsWith('../')) {
    return resolveWithExtension(resolve(dirname(fromFile), specifier));
  }
  if (specifier.startsWith('@core/')) {
    return resolveWithExtension(join(ROOT, 'core', specifier.slice('@core/'.length)));
  }
  if (specifier.startsWith('@/')) {
    return resolveWithExtension(join(ROOT, 'apps', 'web', specifier.slice('@/'.length)));
  }
  if (specifier.startsWith('.') || specifier.startsWith('/')) return null; // đường dẫn lạ, không suy được
  return resolveWorkspacePackage(specifier);
}

export function buildImportGraph(dirs: string[]): Map<string, Set<string>> {
  const files = new Set(dirs.flatMap((d) => listSourceFiles(resolve(d))));
  const graph = new Map<string, Set<string>>();
  for (const file of files) {
    const deps = new Set<string>();
    for (const { value: specifier, typeOnly } of extractSpecifiers(file)) {
      if (typeOnly) continue;
      const resolved = resolveSpecifier(file, specifier);
      if (resolved && files.has(resolved)) deps.add(resolved);
    }
    graph.set(file, deps);
  }
  return graph;
}

/** Tarjan: trả các nhóm liên thông mạnh có từ hai file trở lên (vòng import). */
export function findCycles(graph: Map<string, Set<string>>): string[][] {
  let counter = 0;
  const indexOf = new Map<string, number>();
  const lowlink = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const result: string[][] = [];

  function visit(v: string) {
    indexOf.set(v, counter);
    lowlink.set(v, counter);
    counter++;
    stack.push(v);
    onStack.add(v);

    for (const w of graph.get(v) ?? []) {
      if (!indexOf.has(w)) {
        visit(w);
        lowlink.set(v, Math.min(lowlink.get(v)!, lowlink.get(w)!));
      } else if (onStack.has(w)) {
        lowlink.set(v, Math.min(lowlink.get(v)!, indexOf.get(w)!));
      }
    }

    if (lowlink.get(v) === indexOf.get(v)) {
      const scc: string[] = [];
      let w: string;
      do {
        w = stack.pop()!;
        onStack.delete(w);
        scc.push(w);
      } while (w !== v);
      const selfLoop = scc.length === 1 && (graph.get(scc[0]!) ?? new Set()).has(scc[0]!);
      if (scc.length > 1 || selfLoop) result.push(scc);
    }
  }

  for (const v of graph.keys()) if (!indexOf.has(v)) visit(v);
  return result;
}

export function assertNoCircularImports(dirs: string[] = DEFAULT_DIRS): void {
  const cycles = findCycles(buildImportGraph(dirs));
  if (cycles.length === 0) return;
  const detail = cycles
    .map((scc) => `  - ${scc.map((f) => relative(ROOT, f)).join(' <-> ')}`)
    .join('\n');
  throw new Error(`phát hiện import vòng (${cycles.length} nhóm):\n${detail}`);
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    assertNoCircularImports();
    console.log('không có import vòng.');
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
}
