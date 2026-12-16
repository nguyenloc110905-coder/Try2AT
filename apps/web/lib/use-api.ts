'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, api } from './api';
import { formatUserError } from './error-messages';

/** Tải dữ liệu; 401 thì về trang đăng nhập. */
export function useApi<T>(path: string | null) {
  const router = useRouter();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!path) return;
    try {
      setData(await api<T>(path));
      setError(null);
    } catch (e) {
      const err =
        e instanceof ApiError
          ? new ApiError(e.status, formatUserError(e), e.code)
          : new ApiError(0, formatUserError(e));
      if (err.status === 401) router.replace('/login');
      else setError(err);
    } finally {
      setLoading(false);
    }
  }, [path, router]);

  useEffect(() => {
    setLoading(true);
    void load();
  }, [load]);
  return { data, error, loading, reload: load };
}
