'use client';
import type { Me } from './types';
import { useApi } from './use-api';

/** AUT-034: Hook client đọc vai trò hiện tại từ phiên xác thực. */
export function useRole(): { role: 'student' | 'staff' | null; loading: boolean } {
  const { data, loading } = useApi<Me>('/me');
  return { role: data?.role ?? null, loading };
}
