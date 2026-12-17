import type {
  FirstBloodsResponse,
  LeaderboardResponse,
  LeaderboardWindow,
  LeagueName,
  SeasonsResponse,
} from './types';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message);
  }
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
  } catch {
    throw new ApiError(0, 'Không kết nối được tới máy chủ.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? 'Có lỗi xảy ra.', data.code);
  return data as T;
}

export interface LeaderboardQuery {
  window?: LeaderboardWindow;
  topic?: string;
  league?: LeagueName | '';
  q?: string;
  page?: number;
  limit?: number;
}

export function buildLeaderboardPath(params: LeaderboardQuery = {}): string {
  const qs = new URLSearchParams();
  if (params.window) qs.set('window', params.window);
  if (params.topic) qs.set('topic', params.topic);
  if (params.league) qs.set('league', params.league);
  if (params.q && params.q.trim()) qs.set('q', params.q.trim());
  if (params.page && params.page > 1) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));
  const encoded = qs.toString();
  return encoded ? `/leaderboard?${encoded}` : '/leaderboard';
}

export function fetchLeaderboard(params: LeaderboardQuery = {}): Promise<LeaderboardResponse> {
  return api<LeaderboardResponse>(buildLeaderboardPath(params));
}

export function buildFirstBloodsPath(params: { limit?: number; topic?: string } = {}): string {
  const qs = new URLSearchParams();
  if (params.limit) qs.set('limit', String(params.limit));
  if (params.topic) qs.set('topic', params.topic);
  const encoded = qs.toString();
  return encoded ? `/leaderboard/first-bloods?${encoded}` : '/leaderboard/first-bloods';
}

export function fetchFirstBloods(
  params: { limit?: number; topic?: string } = {},
): Promise<FirstBloodsResponse> {
  return api<FirstBloodsResponse>(buildFirstBloodsPath(params));
}

export function fetchLeaderboardSeasons(): Promise<SeasonsResponse> {
  return api<SeasonsResponse>('/leaderboard/seasons');
}
