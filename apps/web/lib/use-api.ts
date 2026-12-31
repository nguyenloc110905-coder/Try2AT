'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, api } from './api';
import { fetchShared, forgetKeptPages, readApiCache, readKeptPage } from './api-cache';
import { clearWorkspaceSessionState } from './use-workspace-session-state';

/** Tải dữ liệu; 401 thì về trang đăng nhập. Trang đã xem hiện ngay bản cũ rồi tự làm mới. */
export function useApi<T>(path: string | null, requireFresh = false) {
  const router = useRouter();
  const [data, setData] = useState<T | null>(() => (requireFresh ? null : readApiCache<T>(path)));
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(() => requireFresh || readApiCache<T>(path) === null);
  const [dataPath, setDataPath] = useState(path);
  const latestPath = useRef(path);
  const requestVersion = useRef(0);

  const load = useCallback(async () => {
    if (!path) return;
    const version = ++requestVersion.current;
    try {
      const fresh = await fetchShared<T>(path, api);
      // A slow answer for a path the page has already left must not replace the current one.
      if (latestPath.current !== path || requestVersion.current !== version) return;
      setData(fresh);
      setDataPath(path);
      setError(null);
    } catch (e) {
      if (latestPath.current !== path || requestVersion.current !== version) return;
      const err = e as ApiError;
      if (err.status === 401) {
        if (requireFresh) setData(null);
        if (path === '/me') clearWorkspaceSessionState();
        forgetKeptPages();
        router.replace('/login');
      } else setError(err);
    } finally {
      if (latestPath.current === path && requestVersion.current === version) setLoading(false);
    }
  }, [path, requireFresh, router]);

  useEffect(() => {
    const versionRef = requestVersion;
    latestPath.current = path;
    const cached = requireFresh ? null : (readApiCache<T>(path) ?? readKeptPage<T>(path));
    setData(cached);
    setDataPath(path);
    setError(null);
    setLoading(Boolean(path) && cached === null);
    void load();
    return () => {
      versionRef.current++;
    };
  }, [load, path, requireFresh]);
  const currentPath = dataPath === path;
  return {
    data: currentPath ? data : null,
    error: currentPath ? error : null,
    loading: currentPath ? loading : Boolean(path),
    reload: load,
  };
}
