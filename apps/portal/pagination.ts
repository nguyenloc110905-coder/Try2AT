import type { Response } from 'express';
import { HttpError } from './http.ts';

export const DEFAULT_PAGE_LIMIT = 20;
export const MAX_PAGE_LIMIT = 100;

export interface CursorPage<T> {
  items: T[];
  nextCursor: string | null;
  limit: number;
  total: number;
}

export interface ParsedPagination {
  limit: number;
  offset: number;
  wantsEnvelope: boolean;
}

interface CursorPayload {
  v: 1;
  o: number;
}

/** Encode a non-negative offset into an opaque URL-safe base64 cursor token. */
export function encodeCursor(offset: number): string {
  const safeOffset = Math.max(0, Math.trunc(offset));
  const payload: CursorPayload = { v: 1, o: safeOffset };
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

/** Decode and strictly validate an opaque cursor token. Throws 400 `invalid_cursor` on tamper/malform. */
export function decodeCursor(raw: string): number {
  if (!raw || raw.length > 128 || !/^[A-Za-z0-9_-]+$/.test(raw)) {
    throw new HttpError(400, 'Cursor phân trang không hợp lệ.', 'invalid_cursor');
  }
  try {
    const parsed = JSON.parse(
      Buffer.from(raw, 'base64url').toString('utf8'),
    ) as Partial<CursorPayload>;
    if (
      parsed &&
      parsed.v === 1 &&
      typeof parsed.o === 'number' &&
      Number.isInteger(parsed.o) &&
      parsed.o >= 0
    ) {
      return parsed.o;
    }
  } catch {
    // fall through to 400
  }
  throw new HttpError(400, 'Cursor phân trang không hợp lệ.', 'invalid_cursor');
}

/**
 * Parse `limit`, `cursor`, and `paginated` query parameters.
 * - Default limit: 20, max limit: 100.
 * - `wantsEnvelope` is true when `cursor` or `paginated=1|true` is present.
 */
export function parsePaginationQuery(
  query: Record<string, unknown>,
  opts: { defaultLimit?: number; maxLimit?: number } = {},
): ParsedPagination {
  const defaultLimit = opts.defaultLimit ?? DEFAULT_PAGE_LIMIT;
  const maxLimit = opts.maxLimit ?? MAX_PAGE_LIMIT;

  let limit = defaultLimit;
  if (query.limit !== undefined && query.limit !== '') {
    const raw = String(query.limit).trim();
    if (!/^\d+$/.test(raw)) {
      throw new HttpError(400, 'Tham số limit phải là số nguyên dương.', 'invalid_limit');
    }
    const parsed = Number.parseInt(raw, 10);
    if (parsed < 1) {
      throw new HttpError(400, 'Tham số limit phải >= 1.', 'invalid_limit');
    }
    limit = Math.min(maxLimit, parsed);
  }

  let offset = 0;
  const hasCursor = typeof query.cursor === 'string' && query.cursor.trim().length > 0;
  if (hasCursor) {
    offset = decodeCursor((query.cursor as string).trim());
  }

  const wantsEnvelope =
    hasCursor ||
    query.paginated === '1' ||
    query.paginated === 'true' ||
    query.cursor !== undefined;

  return { limit, offset, wantsEnvelope };
}

/**
 * Slice an ordered array into a cursor-paginated page and attach pagination metadata headers:
 * `X-Total-Count`, `X-Pagination-Limit`, and `X-Next-Cursor` (when another page exists).
 */
export function paginateItems<T>(
  allItems: readonly T[],
  query: Record<string, unknown>,
  res?: Response,
  opts?: { defaultLimit?: number; maxLimit?: number },
): { page: CursorPage<T>; wantsEnvelope: boolean } {
  const { limit, offset, wantsEnvelope } = parsePaginationQuery(query, opts);
  const total = allItems.length;
  const items = allItems.slice(offset, offset + limit);
  const nextOffset = offset + items.length;
  const nextCursor = nextOffset < total ? encodeCursor(nextOffset) : null;

  if (res) {
    res.setHeader('X-Total-Count', String(total));
    res.setHeader('X-Pagination-Limit', String(limit));
    if (nextCursor) {
      res.setHeader('X-Next-Cursor', nextCursor);
    }
  }

  return {
    page: { items, nextCursor, limit, total },
    wantsEnvelope,
  };
}
