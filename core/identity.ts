import { createVerify } from 'node:crypto';
import { existsSync } from 'node:fs';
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
  /** OAuth providers attached to the Firebase account right now, from the signed token. */
  linkedProviders?: AuthProviderId[];
}

export interface IdentityVerifier {
  verify(idToken: string): Promise<Identity | null>;
}

const ALLOWED = new Set<string>(['google.com', 'github.com', 'facebook.com', 'password']);

/** Read `firebase.identities`: Firebase drops a provider from it as soon as it is unlinked. */
export function linkedProvidersFromClaim(firebaseClaim: unknown): AuthProviderId[] {
  const identities = (firebaseClaim as { identities?: unknown } | undefined)?.identities;
  if (!identities || typeof identities !== 'object') return [];
  return Object.keys(identities).filter((p): p is AuthProviderId => ALLOWED.has(p));
}

/**
 * Store keys of the other providers attached to the same Firebase account. Only providers the
 * current token lists count, so a credential Firebase has removed can never claim an account.
 */
export function siblingIdentityKeys(ident: Identity): string[] {
  if (!ident.firebaseUid) return [];
  return (ident.linkedProviders ?? [])
    .filter((p) => p !== ident.provider)
    .map((p) => `${p}_${ident.firebaseUid}`);
}

/** Resolve Firebase account IDs from the verified identity keys stored by the portal. */
export function firebaseUidsFromIdentityKeys(keys: readonly string[]): string[] {
  const uids = new Set<string>();
  for (const key of keys) {
    for (const provider of ALLOWED) {
      const prefix = `${provider}_`;
      if (key.startsWith(prefix) && key.length > prefix.length) {
        uids.add(key.slice(prefix.length));
        break;
      }
    }
  }
  return [...uids];
}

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
 * Requires 10..128 characters with at least one uppercase letter, one lowercase letter, and one digit.
 */
export function validatePasswordPolicy(password: string): { valid: boolean; reason?: string } {
  if (typeof password !== 'string' || password.length < 10) {
    return { valid: false, reason: 'Password must be at least 10 characters long.' };
  }
  if (password.length > 128) {
    return { valid: false, reason: 'Password must be at most 128 characters long.' };
  }
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password)) {
    return {
      valid: false,
      reason:
        'Password must include at least one uppercase letter, one lowercase letter, and one number.',
    };
  }
  return { valid: true };
}

const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function fetchGoogleFirebaseCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedCerts && now < cachedCerts.expiresAt) return cachedCerts.certs;
  const res = await fetch(FIREBASE_CERTS_URL, { signal: AbortSignal.timeout(8_000) });
  if (!res.ok) throw new Error(`Failed to fetch Firebase public certs (${res.status})`);
  const certs = (await res.json()) as Record<string, string>;
  const cc = res.headers.get('cache-control') ?? '';
  const m = /max-age=(\d+)/i.exec(cc);
  const ttlSec = m ? Math.max(60, Math.min(86_400, Number(m[1]))) : 3600;
  cachedCerts = { certs, expiresAt: now + ttlSec * 1000 };
  return certs;
}

function decodeBase64UrlJson(seg: string): Record<string, unknown> | null {
  try {
    return JSON.parse(Buffer.from(seg, 'base64url').toString('utf8')) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * Cryptographically verify a Firebase Auth ID token (RS256) using Google's official X.509 public
 * certificates for `projectId`. Used when `FIREBASE_PROJECT_ID` is configured without a local
 * service-account private key (e.g. local development with real Google Sign-In).
 */
export function publicCertFirebaseVerifier(projectId: string): IdentityVerifier {
  const expectedIss = `https://securetoken.google.com/${projectId}`;
  return {
    async verify(idToken) {
      if (!idToken || typeof idToken !== 'string' || idToken.length < 20) return null;
      const parts = idToken.split('.');
      if (parts.length !== 3) return null;
      const [headerB64, payloadB64, sigB64] = parts as [string, string, string];
      const header = decodeBase64UrlJson(headerB64);
      const payload = decodeBase64UrlJson(payloadB64);
      if (!header || !payload) return null;
      if (header.alg !== 'RS256' || typeof header.kid !== 'string') return null;

      const nowSec = Math.floor(Date.now() / 1000);
      const exp = typeof payload.exp === 'number' ? payload.exp : 0;
      const iat = typeof payload.iat === 'number' ? payload.iat : 0;
      const sub = typeof payload.sub === 'string' ? payload.sub : '';
      if (!sub || sub.length > 128) return null;
      if (payload.aud !== projectId || payload.iss !== expectedIss) return null;
      if (exp <= nowSec || iat > nowSec + 300) return null;

      try {
        const certs = await fetchGoogleFirebaseCerts();
        const certPem = certs[header.kid];
        if (!certPem) return null;
        const verifier = createVerify('RSA-SHA256');
        verifier.update(`${headerB64}.${payloadB64}`);
        verifier.end();
        const sig = Buffer.from(sigB64, 'base64url');
        if (!verifier.verify(certPem, sig)) return null;

        const fb = payload.firebase as Record<string, unknown> | undefined;
        const provider = typeof fb?.sign_in_provider === 'string' ? fb.sign_in_provider : '';
        if (!provider || !ALLOWED.has(provider)) return null;
        const rawClaim = payload.role;
        const roleClaim: FirebaseRoleClaim | undefined =
          rawClaim === 'student' || rawClaim === 'instructor' || rawClaim === 'admin'
            ? rawClaim
            : undefined;
        return {
          key: `${provider}_${sub}`,
          provider: provider as AuthProviderId,
          firebaseUid: sub,
          email: typeof payload.email === 'string' ? payload.email : undefined,
          name: typeof payload.name === 'string' ? payload.name : undefined,
          roleClaim,
          linkedProviders: linkedProvidersFromClaim(fb),
        };
      } catch {
        return null;
      }
    },
  };
}

function hasUsableAdminCredentials(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.FIRESTORE_EMULATOR_HOST || env.FIREBASE_AUTH_EMULATOR_HOST) return true;
  if (env.FIREBASE_SERVICE_ACCOUNT_JSON) return true;
  if (env.K_SERVICE || env.FUNCTION_TARGET) return true;
  if (env.GOOGLE_APPLICATION_CREDENTIALS && existsSync(env.GOOGLE_APPLICATION_CREDENTIALS)) {
    return true;
  }
  return false;
}

export async function firebaseVerifier(): Promise<IdentityVerifier> {
  const projectId = (process.env.FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT || '').trim();
  if (!hasUsableAdminCredentials() && projectId) {
    return publicCertFirebaseVerifier(projectId);
  }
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
          linkedProviders: linkedProvidersFromClaim(t.firebase),
        };
      } catch {
        return null;
      }
    },
  };
}
