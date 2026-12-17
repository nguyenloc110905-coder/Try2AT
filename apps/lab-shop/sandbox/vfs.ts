/**
 * @module apps/lab-shop/sandbox/vfs
 *
 * Pure in-memory per-(labId, tenantId) Virtual File Store (ZERO `node:fs` calls).
 * Provides deterministic synthetic demo files, strict containment vs. normalized
 * in-memory POSIX path resolution, validated image upload storage, directory listing,
 * and clean per-tenant reset semantics.
 */
import { posix } from 'node:path';
import { flagFor } from '../../../core/crypto.ts';
import { assertValidTenantId } from '../tenant.ts';

export type VfsContent = Buffer | string;

export interface VfsReadResult {
  ok: boolean;
  status: 200 | 400 | 403 | 404;
  path: string;
  content?: VfsContent;
  error?: string;
}

export interface VfsDirEntry {
  name: string;
  path: string;
  type: 'file' | 'dir';
  size: number;
}

export interface SaveUploadOptions {
  allowedExtensions?: readonly string[];
  allowedMimeTypes?: readonly string[];
  verifyMagicBytes?: boolean;
  maxBytes?: number;
  uploadDir?: string;
}

export interface SaveUploadResult {
  ok: boolean;
  status: 201 | 400 | 413 | 415;
  path?: string;
  filename?: string;
  contentType?: string;
  size?: number;
  error?: string;
}

export interface TenantFileStoreOptions {
  labId: string;
  tenantId: string;
  labSecret: string;
  /** Optional extra initial files seeded on construction and reset(). */
  seedFiles?: Readonly<Record<string, VfsContent>>;
}

const DEFAULT_ALLOWED_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.gif'] as const;
const DEFAULT_ALLOWED_MIME_TYPES = ['image/png', 'image/jpeg', 'image/gif'] as const;
const DEFAULT_MAX_UPLOAD_BYTES = 512 * 1024; // 512 KiB
const SAFE_FILENAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/;

// Valid minimal 1x1 transparent PNG bytes for the seeded demo upload asset.
const DEMO_PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const GIF87A_MAGIC = Buffer.from('GIF87a', 'ascii');
const GIF89A_MAGIC = Buffer.from('GIF89a', 'ascii');

export type DetectedImageFormat = 'png' | 'jpeg' | 'gif';

/** Detect PNG, JPEG, or GIF strictly from leading magic bytes. */
export function detectImageMagic(bytes: Buffer): DetectedImageFormat | null {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(PNG_MAGIC)) {
    return 'png';
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'jpeg';
  }
  if (
    bytes.length >= 6 &&
    (bytes.subarray(0, 6).equals(GIF87A_MAGIC) || bytes.subarray(0, 6).equals(GIF89A_MAGIC))
  ) {
    return 'gif';
  }
  return null;
}

function expectedFormatForMime(mime: string): DetectedImageFormat | null {
  if (mime === 'image/png') return 'png';
  if (mime === 'image/jpeg') return 'jpeg';
  if (mime === 'image/gif') return 'gif';
  return null;
}

function expectedFormatForExt(ext: string): DetectedImageFormat | null {
  if (ext === '.png') return 'png';
  if (ext === '.jpg' || ext === '.jpeg') return 'jpeg';
  if (ext === '.gif') return 'gif';
  return null;
}

function normalizePosixPath(raw: string): string {
  const slashes = raw.replace(/\\/g, '/').trim();
  const rooted = slashes.startsWith('/') ? slashes : `/${slashes}`;
  const normalized = posix.normalize(rooted);
  if (normalized.length > 1 && normalized.endsWith('/')) {
    return normalized.slice(0, -1);
  }
  return normalized;
}

function contentByteLength(val: VfsContent): number {
  return Buffer.isBuffer(val) ? val.byteLength : Buffer.byteLength(val, 'utf8');
}

function cloneContent(val: VfsContent): VfsContent {
  return Buffer.isBuffer(val) ? Buffer.from(val) : val;
}

/**
 * Per-(labId, tenantId) in-memory virtual filesystem backed exclusively by a `Map`.
 * Guarantees zero host filesystem access and strict isolation between tenants.
 */
export class TenantFileStore {
  public readonly labId: string;
  public readonly tenantId: string;
  private readonly labSecret: string;
  private readonly extraSeedFiles: Readonly<Record<string, VfsContent>>;
  private readonly files = new Map<string, VfsContent>();

  constructor(opts: TenantFileStoreOptions) {
    this.labId = opts.labId.trim();
    if (!this.labId) {
      throw new Error('TenantFileStore requires a non-empty labId.');
    }
    this.tenantId = assertValidTenantId(opts.tenantId);
    this.labSecret = opts.labSecret;
    this.extraSeedFiles = opts.seedFiles ?? {};
    this.reset();
  }

  /** Reset this tenant's virtual filesystem back to its deterministic seeded state. */
  reset(): void {
    this.files.clear();

    const tenantFlag = flagFor(this.labSecret, this.tenantId);

    this.files.set(
      '/public/catalog.txt',
      [
        `# Try2AT Synthetic Catalog Export`,
        `lab=${this.labId}`,
        `tenant=${this.tenantId}`,
        `sku_001=Artisan Coffee Roast,1499`,
        `sku_002=Ceramic Pour-Over Dripper,3299`,
        `sku_003=Organic Matcha Tin,2199`,
      ].join('\n'),
    );

    this.files.set(
      '/public/readme.txt',
      `Public static assets for ${this.labId} (tenant: ${this.tenantId}).`,
    );

    this.files.set(
      '/config/service-info.txt',
      [
        `service=lab-shop-sandbox`,
        `lab_id=${this.labId}`,
        `tenant_id=${this.tenantId}`,
        `storage_mode=in-memory-vfs`,
      ].join('\n'),
    );

    this.files.set('/uploads/welcome-banner.png', Buffer.from(DEMO_PNG_BYTES));

    this.files.set(
      '/home/demo/secret.txt',
      `# Demo Sandbox Secret\nlab=${this.labId}\ntenant=${this.tenantId}\ntoken=${tenantFlag}\n`,
    );

    for (const [rawPath, content] of Object.entries(this.extraSeedFiles)) {
      this.files.set(normalizePosixPath(rawPath), cloneContent(content));
    }
  }

  /** Write a file strictly into this tenant's in-memory Map. */
  writeFile(rawPath: string, content: VfsContent): string {
    if (rawPath.includes('\0')) {
      throw new Error('Null bytes are not permitted in virtual paths.');
    }
    const norm = normalizePosixPath(rawPath);
    this.files.set(norm, cloneContent(content));
    return norm;
  }

  /** Check whether a normalized path exists in this tenant's in-memory Map. */
  has(rawPath: string): boolean {
    if (rawPath.includes('\0')) return false;
    return this.files.has(normalizePosixPath(rawPath));
  }

  /** Delete a file from this tenant's in-memory Map. */
  deleteFile(rawPath: string): boolean {
    if (rawPath.includes('\0')) return false;
    return this.files.delete(normalizePosixPath(rawPath));
  }

  /** Return all normalized file paths stored for this tenant. */
  keys(): string[] {
    return [...this.files.keys()].sort();
  }

  /**
   * Strict normalized containment read inside `baseDir`.
   * Rejects any input that escapes `baseDir` (e.g. `..`, absolute paths outside `baseDir`, or null bytes).
   */
  readContained(baseDir: string, inputPath: string): VfsReadResult {
    if (typeof inputPath !== 'string' || inputPath.includes('\0') || baseDir.includes('\0')) {
      return { ok: false, status: 400, path: '', error: 'Invalid path input.' };
    }

    const normBase = normalizePosixPath(baseDir);
    const sanitizedInput = inputPath.replace(/\\/g, '/').trim();
    if (!sanitizedInput) {
      return { ok: false, status: 400, path: normBase, error: 'Empty file path.' };
    }

    const resolved = sanitizedInput.startsWith('/')
      ? posix.normalize(sanitizedInput)
      : posix.normalize(`${normBase}/${sanitizedInput}`);

    const cleanResolved =
      resolved.length > 1 && resolved.endsWith('/') ? resolved.slice(0, -1) : resolved;

    const isInside =
      normBase === '/'
        ? cleanResolved.startsWith('/')
        : cleanResolved === normBase || cleanResolved.startsWith(`${normBase}/`);

    if (!isInside) {
      return {
        ok: false,
        status: 403,
        path: cleanResolved,
        error: 'Access denied: path escapes allowed base directory.',
      };
    }

    const content = this.files.get(cleanResolved);
    if (content === undefined) {
      return {
        ok: false,
        status: 404,
        path: cleanResolved,
        error: 'File not found in virtual store.',
      };
    }

    return {
      ok: true,
      status: 200,
      path: cleanResolved,
      content: cloneContent(content),
    };
  }

  /**
   * Resolve POSIX path segments relative to `baseDir` strictly inside this tenant's in-memory `Map`.
   * NEVER touches the host filesystem or any other tenant's files.
   */
  readNormalized(baseDir: string, inputPath: string): VfsReadResult {
    if (typeof inputPath !== 'string' || inputPath.includes('\0') || baseDir.includes('\0')) {
      return { ok: false, status: 400, path: '', error: 'Invalid path input.' };
    }

    const normBase = normalizePosixPath(baseDir);
    const sanitizedInput = inputPath.replace(/\\/g, '/').trim();
    if (!sanitizedInput) {
      return { ok: false, status: 400, path: normBase, error: 'Empty file path.' };
    }

    const resolved = sanitizedInput.startsWith('/')
      ? posix.normalize(sanitizedInput)
      : posix.normalize(`${normBase}/${sanitizedInput}`);
    const cleanResolved =
      resolved.length > 1 && resolved.endsWith('/') ? resolved.slice(0, -1) : resolved;

    const content = this.files.get(cleanResolved);
    if (content === undefined) {
      return {
        ok: false,
        status: 404,
        path: cleanResolved,
        error: 'File not found in virtual store.',
      };
    }

    return {
      ok: true,
      status: 200,
      path: cleanResolved,
      content: cloneContent(content),
    };
  }

  /**
   * Validate MIME type, extension allowlist, and magic bytes (PNG/JPEG/GIF) cleanly
   * and store uploaded bytes under `/uploads/` scoped strictly to this tenant.
   */
  saveUpload(
    filename: string,
    contentType: string,
    bytes: Buffer | Uint8Array,
    opts: SaveUploadOptions = {},
  ): SaveUploadResult {
    const allowedExtensions = (opts.allowedExtensions ?? DEFAULT_ALLOWED_EXTENSIONS).map((e) =>
      e.toLowerCase(),
    );
    const allowedMimeTypes = (opts.allowedMimeTypes ?? DEFAULT_ALLOWED_MIME_TYPES).map((m) =>
      m.toLowerCase(),
    );
    const verifyMagicBytes = opts.verifyMagicBytes ?? true;
    const maxBytes = opts.maxBytes ?? DEFAULT_MAX_UPLOAD_BYTES;
    const uploadDir = normalizePosixPath(opts.uploadDir ?? '/uploads');

    if (typeof filename !== 'string' || !filename.trim() || filename.includes('\0')) {
      return { ok: false, status: 400, error: 'Invalid filename.' };
    }

    // Reject path separators in uploaded filenames rather than silently traversing.
    if (filename.includes('/') || filename.includes('\\') || filename.includes('..')) {
      return { ok: false, status: 400, error: 'Filename must not contain path separators.' };
    }

    const cleanName = filename.trim();
    if (!SAFE_FILENAME_RE.test(cleanName)) {
      return { ok: false, status: 400, error: 'Filename contains disallowed characters.' };
    }

    const ext = posix.extname(cleanName).toLowerCase();
    if (!ext || !allowedExtensions.includes(ext)) {
      return {
        ok: false,
        status: 415,
        error: `Unsupported file extension "${ext || '(none)'}".`,
      };
    }

    const normMime = (contentType || '').split(';')[0].trim().toLowerCase();
    if (!normMime || !allowedMimeTypes.includes(normMime)) {
      return {
        ok: false,
        status: 415,
        error: `Unsupported MIME type "${normMime || '(empty)'}".`,
      };
    }

    const buf = Buffer.isBuffer(bytes) ? Buffer.from(bytes) : Buffer.from(bytes);
    if (buf.byteLength === 0) {
      return { ok: false, status: 400, error: 'Uploaded file is empty.' };
    }
    if (buf.byteLength > maxBytes) {
      return {
        ok: false,
        status: 413,
        error: `Uploaded file exceeds maximum allowed size of ${maxBytes} bytes.`,
      };
    }

    if (verifyMagicBytes) {
      const detected = detectImageMagic(buf);
      if (!detected) {
        return {
          ok: false,
          status: 415,
          error:
            'File content failed magic-byte signature verification (expected PNG, JPEG, or GIF).',
        };
      }
      const mimeFmt = expectedFormatForMime(normMime);
      const extFmt = expectedFormatForExt(ext);
      if ((mimeFmt && mimeFmt !== detected) || (extFmt && extFmt !== detected)) {
        return {
          ok: false,
          status: 415,
          error: `File signature (${detected}) does not match declared extension (${ext}) and MIME type (${normMime}).`,
        };
      }
    }

    const targetPath = normalizePosixPath(`${uploadDir}/${cleanName}`);
    this.files.set(targetPath, buf);

    return {
      ok: true,
      status: 201,
      path: targetPath,
      filename: cleanName,
      contentType: normMime,
      size: buf.byteLength,
    };
  }

  /** List direct child files and virtual directories inside `dir` for this tenant. */
  listDir(dir: string): VfsDirEntry[] {
    if (dir.includes('\0')) return [];
    const normDir = normalizePosixPath(dir);
    const prefix = normDir === '/' ? '/' : `${normDir}/`;
    const entries = new Map<string, VfsDirEntry>();

    for (const [fullPath, value] of this.files.entries()) {
      if (!fullPath.startsWith(prefix)) continue;
      const remainder = fullPath.slice(prefix.length);
      if (!remainder) continue;

      const slashIdx = remainder.indexOf('/');
      if (slashIdx === -1) {
        entries.set(remainder, {
          name: remainder,
          path: fullPath,
          type: 'file',
          size: contentByteLength(value),
        });
      } else {
        const subDirName = remainder.slice(0, slashIdx);
        if (!entries.has(subDirName)) {
          entries.set(subDirName, {
            name: subDirName,
            path: normDir === '/' ? `/${subDirName}` : `${normDir}/${subDirName}`,
            type: 'dir',
            size: 0,
          });
        }
      }
    }

    return [...entries.values()].sort((a, b) => {
      if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }
}

/**
 * Registry isolating `TenantFileStore` instances strictly per `(labId, tenantId)`.
 */
export class TenantFileStoreRegistry {
  private readonly stores = new Map<string, TenantFileStore>();

  private key(labId: string, tenantId: string): string {
    return `${labId.trim()}::${assertValidTenantId(tenantId)}`;
  }

  get(
    labId: string,
    tenantId: string,
    labSecret: string,
    seedFiles?: Readonly<Record<string, VfsContent>>,
  ): TenantFileStore {
    const k = this.key(labId, tenantId);
    let store = this.stores.get(k);
    if (!store) {
      store = new TenantFileStore({ labId, tenantId, labSecret, seedFiles });
      this.stores.set(k, store);
    }
    return store;
  }

  reset(labId: string, tenantId: string): boolean {
    const store = this.stores.get(this.key(labId, tenantId));
    if (!store) return false;
    store.reset();
    return true;
  }

  delete(labId: string, tenantId: string): boolean {
    return this.stores.delete(this.key(labId, tenantId));
  }

  clear(): void {
    this.stores.clear();
  }
}
