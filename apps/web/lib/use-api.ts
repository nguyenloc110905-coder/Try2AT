'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, api } from './api';
import { fetchShared, forgetKeptPages, readApiCache, readKeptPage } from './api-cache';

/** Tải dữ liệu; 401 thì về trang đăng nhập. Trang đã xem hiện ngay bản cũ rồi tự làm mới. */
export function useApi<T>(path: string | null) {
  const router = useRouter();
  const [data, setData] = useState<T | null>(() => readApiCache<T>(path));
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(() => readApiCache<T>(path) === null);
  const latestPath = useRef(path);

  const load = useCallback(async () => {
    if (!path) return;
    try {
      const fresh = await fetchShared<T>(path, api);
      // A slow answer for a path the page has already left must not replace the current one.
      if (latestPath.current !== path) return;
      setData(fresh);
      setError(null);
    } catch (e) {
      if (latestPath.current !== path) return;
      const err = e as ApiError;
      if (err.status === 401) {
        forgetKeptPages();
        router.replace('/login');
      } else setError(err);
    } finally {
      if (latestPath.current === path) setLoading(false);
    }
  }, [path, router]);

  useEffect(() => {
    latestPath.current = path;
    const cached = readApiCache<T>(path) ?? readKeptPage<T>(path);
    if (cached !== null) setData(cached);
    setLoading(cached === null);
    void load();
  }, [load, path]);
  return { data, error, loading, reload: load };
}
