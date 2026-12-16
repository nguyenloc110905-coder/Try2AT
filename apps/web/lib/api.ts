import { formatUserError } from './error-messages';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}

function readErrorPayload(data: unknown): { error?: string; code?: string } {
  if (typeof data !== 'object' || data === null) return {};
  const record = data as Record<string, unknown>;
  return {
    error: typeof record.error === 'string' ? record.error : undefined,
    code: typeof record.code === 'string' ? record.code : undefined,
  };
}

/** Mọi lời gọi đi qua đây: cùng origin (rewrite sang portal), kèm header chống CSRF. */
export async function api<T>(
  path: string,
  init: { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: unknown } = {},
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: init.method ?? 'GET',
      headers: {
        'x-requested-with': 'fetch',
        ...(init.body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: 'no-store',
    });
  } catch (err) {
    const isTimeout =
      err instanceof Error && (err.name === 'AbortError' || err.name === 'TimeoutError');
    const code = isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR';
    throw new ApiError(0, formatUserError({ status: 0, code }), code);
  }
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const { error, code } = readErrorPayload(data);
    throw new ApiError(res.status, formatUserError({ status: res.status, code, error }), code);
  }
  return data as T;
}
