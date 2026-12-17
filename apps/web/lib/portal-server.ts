import type { PublicCertificateResponse, PublicProfileResponse } from './types';

function portalBaseUrl(): string {
  return (process.env.PORTAL_API_URL || process.env.PORTAL_URL || 'http://127.0.0.1:3000').replace(
    /\/+$/,
    '',
  );
}

async function fetchPublicJson<T>(path: string, timeoutMs = 2000): Promise<T | null> {
  try {
    const res = await fetch(`${portalBaseUrl()}${path}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function fetchPublicCertificateServer(
  certId: string,
): Promise<PublicCertificateResponse | null> {
  const clean = certId.trim();
  if (!clean) return null;
  return fetchPublicJson<PublicCertificateResponse>(
    `/api/public/certificates/${encodeURIComponent(clean)}`,
  );
}

export async function fetchPublicProfileServer(
  handle: string,
): Promise<PublicProfileResponse | null> {
  const clean = handle.trim();
  if (!clean) return null;
  return fetchPublicJson<PublicProfileResponse>(`/api/public/users/${encodeURIComponent(clean)}`);
}
