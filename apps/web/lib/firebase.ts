'use client';
import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  FacebookAuthProvider,
  GoogleAuthProvider,
  connectAuthEmulator,
  getAuth,
  signInWithPopup,
  signOut,
  type Auth,
} from 'firebase/auth';
import { formatUserError } from './error-messages';

const cfg = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export const firebaseConfigured = !!(cfg.apiKey && cfg.projectId && cfg.appId);
export type Provider = 'google' | 'facebook';

let auth: Auth | null = null;
function getAuthClient(): Auth {
  if (auth) return auth;
  auth = getAuth(getApps().length ? getApp() : initializeApp(cfg));
  const emu = process.env.NEXT_PUBLIC_AUTH_EMULATOR;
  if (emu) connectAuthEmulator(auth, emu, { disableWarnings: true });
  return auth;
}

/** Mở cửa sổ đăng nhập, trả ID token. Phiên thật do portal giữ, nên đăng xuất khỏi Firebase phía client ngay sau đó. */
export async function popupIdToken(p: Provider): Promise<string> {
  const a = getAuthClient();
  const provider = p === 'google' ? new GoogleAuthProvider() : new FacebookAuthProvider();
  const cred = await signInWithPopup(a, provider);
  return cred.user.getIdToken();
}
export const clientSignOut = () => (auth ? signOut(auth).catch(() => {}) : Promise.resolve());

export function friendlyAuthError(e: unknown): string | null {
  const code =
    typeof e === 'object' && e !== null && typeof (e as Record<string, unknown>).code === 'string'
      ? ((e as Record<string, unknown>).code as string)
      : '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return null;
  return formatUserError(e, { code: code || undefined, fallbackCode: 'AUTH_FAILED' });
}
