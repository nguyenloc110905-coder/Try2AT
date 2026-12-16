/** Xác minh danh tính từ nhà cung cấp bên ngoài. Tách thành interface để test không cần Firebase. */
export interface Identity {
  key: string;
  provider: 'google.com' | 'facebook.com';
  email?: string;
}
export interface IdentityVerifier {
  verify(idToken: string): Promise<Identity | null>;
}

const ALLOWED = new Set(['google.com', 'facebook.com']);

export async function firebaseVerifier(): Promise<IdentityVerifier> {
  const { adminApp } = await import('./firebase.ts');
  const { getAuth } = await import('firebase-admin/auth');
  const auth = getAuth(await adminApp());
  return {
    async verify(idToken) {
      try {
        const t = await auth.verifyIdToken(idToken);
        const provider = t.firebase?.sign_in_provider;
        // Chỉ nhận Google/Facebook: project có thể lỡ bật ẩn danh hay email-mật khẩu.
        if (!provider || !ALLOWED.has(provider)) return null;
        return {
          key: `${provider}_${t.uid}`,
          provider: provider as Identity['provider'],
          email: t.email,
        };
      } catch {
        return null;
      }
    },
  };
}
