'use client';
import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  FacebookAuthProvider,
  GithubAuthProvider,
  GoogleAuthProvider,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getAuth,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type Auth,
} from 'firebase/auth';

const cfg = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId:
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? process.env.NEXT_PUBLIC_FIREBASE_PROJECT,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export const firebaseConfigured = !!(cfg.apiKey && cfg.projectId && cfg.appId);
export type Provider = 'google' | 'github' | 'facebook';

let auth: Auth | null = null;
function getAuthClient(): Auth {
  if (auth) return auth;
  auth = getAuth(getApps().length ? getApp() : initializeApp(cfg));
  const emu = process.env.NEXT_PUBLIC_AUTH_EMULATOR;
  if (emu) connectAuthEmulator(auth, emu, { disableWarnings: true });
  return auth;
}

/** Open OAuth popup and return Firebase ID token. Portal issues the real HttpOnly session cookie. */
export async function popupIdToken(p: Provider): Promise<string> {
  const a = getAuthClient();
  const provider =
    p === 'google'
      ? new GoogleAuthProvider()
      : p === 'github'
        ? new GithubAuthProvider()
        : new FacebookAuthProvider();
  const cred = await signInWithPopup(a, provider);
  return cred.user.getIdToken();
}

export async function emailSignInIdToken(email: string, password: string): Promise<string> {
  const a = getAuthClient();
  const cred = await signInWithEmailAndPassword(a, email, password);
  return cred.user.getIdToken();
}

export async function emailSignUpIdToken(
  name: string,
  email: string,
  password: string,
): Promise<string> {
  const a = getAuthClient();
  const cred = await createUserWithEmailAndPassword(a, email, password);
  if (name.trim()) {
    await updateProfile(cred.user, { displayName: name.trim() });
  }
  return cred.user.getIdToken(true);
}

export async function emailPasswordReset(email: string): Promise<void> {
  const a = getAuthClient();
  await sendPasswordResetEmail(a, email.trim());
}

export const clientSignOut = () => (auth ? signOut(auth).catch(() => {}) : Promise.resolve());

export function friendlyAuthError(e: unknown): string | null {
  const code = (e as { code?: string })?.code ?? '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return null;
  if (code === 'auth/popup-blocked')
    return 'Popup was blocked by your browser. Allow popups for this site and try again.';
  if (code === 'auth/account-exists-with-different-credential')
    return 'This email is already linked to another sign-in provider. Sign in with your original provider.';
  if (code === 'auth/email-already-in-use')
    return 'An account with this email already exists. Try signing in instead.';
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  )
    return 'Invalid email or password. Check your credentials and try again.';
  if (code === 'auth/invalid-email' || code === 'auth/missing-email')
    return 'Enter a valid email address.';
  if (code === 'auth/weak-password') return 'Password is too weak. Use at least 6 characters.';
  if (code === 'auth/too-many-requests')
    return 'Too many attempts. Please wait a few minutes and try again.';
  if (code === 'auth/operation-not-allowed')
    return 'This sign-in provider is not enabled in Firebase Authentication yet.';
  if (code === 'auth/unauthorized-domain')
    return 'This domain is not authorized in Firebase Authentication settings.';
  return 'Sign-in failed. Please try again.';
}
