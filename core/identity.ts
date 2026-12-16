/** Identity verification interface for Firebase Auth (abstracted for unit testing). */
export type AuthProviderId = 'google.com' | 'github.com' | 'facebook.com' | 'password';

export interface Identity {
  key: string;
  provider: AuthProviderId;
  email?: string;
  name?: string;
}

export interface IdentityVerifier {
  verify(idToken: string): Promise<Identity | null>;
}

const ALLOWED = new Set<string>(['google.com', 'github.com', 'facebook.com', 'password']);

export async function firebaseVerifier(): Promise<IdentityVerifier> {
  const { adminApp } = await import('./firebase.ts');
  const { getAuth } = await import('firebase-admin/auth');
  const auth = getAuth(await adminApp());
  return {
    async verify(idToken) {
      try {
        const t = await auth.verifyIdToken(idToken);
        const provider = t.firebase?.sign_in_provider;
        if (!provider || !ALLOWED.has(provider)) return null;
        return {
          key: `${provider}_${t.uid}`,
          provider: provider as AuthProviderId,
          email: t.email,
          name: typeof t.name === 'string' ? t.name : undefined,
        };
      } catch {
        return null;
      }
    },
  };
}
