'use client';
import { getApp, getApps, initializeApp, type FirebaseError } from 'firebase/app';
import {
  FacebookAuthProvider,
  GithubAuthProvider,
  GoogleAuthProvider,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getAuth,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  linkWithCredential,
  signInWithPopup,
  signOut,
  updateProfile,
  type Auth,
  type AuthCredential,
  type User,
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

/**
 * GitHub or Facebook credential refused because its email already belongs to another sign-in
 * method. It is attached to that account as soon as the learner proves they own it.
 */
let credentialToLink: AuthCredential | null = null;

async function idTokenFor(user: User): Promise<string> {
  const pending = credentialToLink;
  credentialToLink = null;
  if (!pending) return user.getIdToken();
  // Linking is a bonus: a failure here must not block a valid sign-in.
  await linkWithCredential(user, pending).catch(() => {});
  return user.getIdToken(true);
}

/** Open OAuth popup and return Firebase ID token. Portal issues the real HttpOnly session cookie. */
export async function popupIdToken(p: Provider): Promise<string> {
  const a = getAuthClient();
  const provider =
    p === 'google'
      ? new GoogleAuthProvider()
      : p === 'github'
        ? new GithubAuthProvider().addScope('user:email')
        : new FacebookAuthProvider();
  try {
    const cred = await signInWithPopup(a, provider);
    return await idTokenFor(cred.user);
  } catch (e) {
    if ((e as { code?: string })?.code === 'auth/account-exists-with-different-credential') {
      credentialToLink =
        p === 'github'
          ? GithubAuthProvider.credentialFromError(e as FirebaseError)
          : FacebookAuthProvider.credentialFromError(e as FirebaseError);
    }
    throw e;
  }
}

/**
 * Ask Firebase whether an optional provider is switched on, so the sign-in page never offers a
 * button that can only fail. Unknown (offline, blocked request) counts as off.
 */
export async function isProviderEnabled(providerId: 'github.com' | 'facebook.com') {
  if (!firebaseConfigured) return false;
  if (process.env.NEXT_PUBLIC_AUTH_EMULATOR) return true;
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:createAuthUri?key=${cfg.apiKey}`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          providerId,
          continueUri: `https://${cfg.authDomain}/__/auth/handler`,
        }),
      },
    );
    await res.text(); // Unread responses keep the connection open.
    return res.ok;
  } catch {
    return false;
  }
}

export async function emailSignInIdToken(email: string, password: string): Promise<string> {
  const a = getAuthClient();
  const cred = await signInWithEmailAndPassword(a, email, password);
  return idTokenFor(cred.user);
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
    return 'You already have an account with this email. Sign in the way you did before, and this provider will be connected to it.';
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
    return 'This sign-in option is not available yet. Please use another one.';
  if (code === 'auth/unauthorized-domain')
    return 'Sign-in is not available on this address. Open the academy from its main address and try again.';
  return 'Sign-in failed. Please try again.';
}
