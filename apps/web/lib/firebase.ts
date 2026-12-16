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
  const code = (e as { code?: string })?.code ?? '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return null;
  if (code === 'auth/popup-blocked')
    return 'Trình duyệt chặn cửa sổ đăng nhập. Hãy cho phép popup rồi thử lại.';
  if (code === 'auth/account-exists-with-different-credential')
    return 'Email này đã dùng với nhà cung cấp khác. Hãy đăng nhập bằng nhà cung cấp trước đó.';
  if (code === 'auth/operation-not-allowed')
    return 'Nhà cung cấp này chưa được bật trên hệ thống. Hãy báo cho giảng viên hoặc dùng mã mời.';
  if (code === 'auth/unauthorized-domain')
    return 'Tên miền này chưa được cho phép đăng nhập. Hãy báo cho giảng viên để kiểm tra cấu hình.';
  return 'Đăng nhập không thành công do kết nối bị gián đoạn. Hãy thử lại sau vài giây.';
}
