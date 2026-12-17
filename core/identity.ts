import type { FirebaseRoleClaim } from './firebase.ts';

/** Identity verification interface for Firebase Auth (abstracted for unit testing). */
export type AuthProviderId = 'google.com' | 'github.com' | 'facebook.com' | 'password';
export type PortalRole = 'student' | 'staff';
export type AnyRole = PortalRole | FirebaseRoleClaim;

export interface Identity {
  key: string;
  provider: AuthProviderId;
  firebaseUid?: string;
  email?: string;
  name?: string;
  roleClaim?: FirebaseRoleClaim;
}

export interface IdentityVerifier {
  verify(idToken: string): Promise<Identity | null>;
}

const ALLOWED = new Set<string>(['google.com', 'github.com', 'facebook.com', 'password']);

/** Map Firebase Auth custom claim role (`student`|`instructor`|`admin`) to PortalStore role. */
export function mapFirebaseRoleToPortalRole(claim?: unknown): PortalRole {
  if (claim === 'admin' || claim === 'instructor' || claim === 'staff') return 'staff';
  return 'student';
}

/** Normalize any role input (`student`|`staff`|`instructor`|`admin`) into a canonical PortalRole. */
export function normalizePortalRole(role: AnyRole): PortalRole {
  return role === 'student' ? 'student' : 'staff';
}

/** Map a Portal or Admin role input to the canonical Firebase Auth custom claim value. */
export function mapPortalRoleToFirebaseClaim(role: AnyRole): FirebaseRoleClaim {
  if (role === 'admin') return 'admin';
  if (role === 'instructor' || role === 'staff') return 'instructor';
  return 'student';
}

/**
 * AUT-015 / AUT-016: Validate post-login redirect target.
 * Only relative internal paths starting with a single `/` are permitted.
 * Rejects protocol-relative URLs (`//evil.com`), backslashes (`/\evil.com`),
 * external schemes (`https://`, `javascript:`), and control characters.
 */
export function validateRedirectPath(raw: string | null | undefined, fallback = '/labs'): string {
  if (!raw || typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/')) return fallback;
  if (trimmed.startsWith('//') || trimmed.includes('\\')) return fallback;
  for (let i = 0; i < trimmed.length; i++) {
    const code = trimmed.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return fallback;
  }
  try {
    const parsed = new URL(trimmed, 'https://try2at.local');
    if (parsed.origin !== 'https://try2at.local') return fallback;
    const path = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    if (path === '/login' || path.startsWith('/login?')) return fallback;
    return path;
  } catch {
    return fallback;
  }
}

/**
 * AUT-005: Minimum password policy enforcement.
 * Requires 8..128 characters with at least one letter and one digit.
 */
export function validatePasswordPolicy(password: string): { valid: boolean; reason?: string } {
  if (typeof password !== 'string' || password.length < 8) {
    return { valid: false, reason: 'Mật khẩu phải có ít nhất 8 ký tự.' };
  }
  if (password.length > 128) {
    return { valid: false, reason: 'Mật khẩu tối đa 128 ký tự.' };
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return { valid: false, reason: 'Mật khẩu phải chứa ít nhất một chữ cái và một chữ số.' };
  }
  return { valid: true };
}

export async function firebaseVerifier(): Promise<IdentityVerifier> {
  const { adminApp } = await import('./firebase.ts');
  const { getAuth } = await import('firebase-admin/auth');
  const auth = getAuth(await adminApp());
  return {
    async verify(idToken) {
      if (!idToken || typeof idToken !== 'string' || idToken.length < 20) return null;
      try {
        // checkRevoked = true ensures revoked refresh tokens / disabled accounts fail immediately (AUT-019/024/049).
        const t = await auth.verifyIdToken(idToken, true);
        const provider = t.firebase?.sign_in_provider;
        if (!provider || !ALLOWED.has(provider)) return null;
        const rawClaim = (t as Record<string, unknown>).role;
        const roleClaim: FirebaseRoleClaim | undefined =
          rawClaim === 'student' || rawClaim === 'instructor' || rawClaim === 'admin'
            ? rawClaim
            : undefined;
        return {
          key: `${provider}_${t.uid}`,
          provider: provider as AuthProviderId,
          firebaseUid: t.uid,
          email: t.email,
          name: typeof t.name === 'string' ? t.name : undefined,
          roleClaim,
        };
      } catch {
        return null;
      }
    },
  };
}
