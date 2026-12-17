/**
 * Shared Firebase Admin initializer, custom claims helpers, and health diagnostics.
 * Dynamically loaded so local dev works without Firebase credentials when STORE=memory.
 */

export type FirebaseRoleClaim = 'student' | 'instructor' | 'admin';

export interface FirebaseHealth {
  initialized: boolean;
  mode: 'emulator' | 'production' | 'memory';
  projectId: string | null;
  hasAuth: boolean;
  hasFirestore: boolean;
}

/**
 * Returns true when either Firebase Emulators or production Firebase credentials
 * (service account, ADC file, or GCP/Firebase runtime environment) are configured.
 */
export function hasFirebaseConfig(env: NodeJS.ProcessEnv = process.env): boolean {
  const emulator = Boolean(env.FIRESTORE_EMULATOR_HOST || env.FIREBASE_AUTH_EMULATOR_HOST);
  if (emulator) return true;

  const projectId = env.FIREBASE_PROJECT_ID || env.GCLOUD_PROJECT;
  if (!projectId) return false;

  return Boolean(
    env.FIREBASE_SERVICE_ACCOUNT_JSON ||
    env.GOOGLE_APPLICATION_CREDENTIALS ||
    env.K_SERVICE ||
    env.FUNCTION_TARGET ||
    env.FIREBASE_CONFIG,
  );
}

export async function adminApp() {
  const modName = 'firebase-admin/app';
  const { initializeApp, applicationDefault, cert, getApps, getApp } = await import(modName);
  if (getApps().length) return getApp();

  const emulator = !!(
    process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST
  );
  const projectId =
    process.env.FIREBASE_PROJECT_ID ??
    process.env.GCLOUD_PROJECT ??
    (emulator ? 'demo-try2at' : undefined);
  if (!emulator && !projectId) {
    throw new Error('FIREBASE_PROJECT_ID is required (or run with Firebase Emulators in dev)');
  }

  if (emulator) {
    return initializeApp({ projectId });
  }

  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (rawJson) {
    const parsed = JSON.parse(
      rawJson.trim().startsWith('{') ? rawJson : Buffer.from(rawJson, 'base64').toString('utf8'),
    );
    return initializeApp({ projectId, credential: cert(parsed) });
  }

  return initializeApp({ projectId, credential: applicationDefault() });
}

/** Firestore client configured by environment (project + optional named database). */
export async function firestoreDb() {
  const app = await adminApp();
  const { getFirestore } = await import('firebase-admin/firestore');
  const id = process.env.FIRESTORE_DATABASE_ID;
  return id && id !== '(default)' ? getFirestore(app, id) : getFirestore();
}

/**
 * Synchronize a user's RBAC role into Firebase Auth custom claims (`{ role }`).
 * Gracefully no-ops and returns `false` when Admin Auth is not configured (e.g. local memory mode).
 */
export async function syncUserRoleClaim(uid: string, role: FirebaseRoleClaim): Promise<boolean> {
  if (!uid || !hasFirebaseConfig()) return false;
  try {
    const app = await adminApp();
    const { getAuth } = await import('firebase-admin/auth');
    await getAuth(app).setCustomUserClaims(uid, { role });
    return true;
  } catch (err) {
    console.warn(
      `[firebase] syncUserRoleClaim skipped for ${uid}:`,
      err instanceof Error ? err.message : err,
    );
    return false;
  }
}

/**
 * Revoke all Firebase Auth refresh tokens for a user (forces re-authentication).
 * Gracefully no-ops and returns `false` when Admin Auth is not configured (e.g. local memory mode).
 */
export async function revokeUserTokens(uid: string): Promise<boolean> {
  if (!uid || !hasFirebaseConfig()) return false;
  try {
    const app = await adminApp();
    const { getAuth } = await import('firebase-admin/auth');
    await getAuth(app).revokeRefreshTokens(uid);
    return true;
  } catch (err) {
    console.warn(
      `[firebase] revokeUserTokens skipped for ${uid}:`,
      err instanceof Error ? err.message : err,
    );
    return false;
  }
}

/**
 * Permanently delete a Firebase Auth user account (GDPR / Decree 13 cascade erasure).
 * Gracefully no-ops and returns `false` when Admin Auth is not configured (e.g. local memory mode).
 */
export async function deleteFirebaseAuthUser(uid: string): Promise<boolean> {
  if (!uid || !hasFirebaseConfig()) return false;
  try {
    const app = await adminApp();
    const { getAuth } = await import('firebase-admin/auth');
    await getAuth(app).deleteUser(uid);
    return true;
  } catch (err) {
    const code = (err as { code?: unknown } | null)?.code;
    if (code === 'auth/user-not-found') return true;
    console.warn(
      `[firebase] deleteFirebaseAuthUser skipped for ${uid}:`,
      err instanceof Error ? err.message : err,
    );
    return false;
  }
}

/**
 * Return structured diagnostics about Firebase Admin initialization and active runtime mode.
 */
export async function getFirebaseHealth(
  env: NodeJS.ProcessEnv = process.env,
): Promise<FirebaseHealth> {
  let initialized = false;
  try {
    const modName = 'firebase-admin/app';
    const { getApps } = await import(modName);
    initialized = getApps().length > 0;
  } catch {
    initialized = false;
  }

  const emulatorFirestore = Boolean(env.FIRESTORE_EMULATOR_HOST);
  const emulatorAuth = Boolean(env.FIREBASE_AUTH_EMULATOR_HOST);
  const emulator = emulatorFirestore || emulatorAuth;

  let mode: FirebaseHealth['mode'] = 'memory';
  if (emulator) {
    mode = 'emulator';
  } else if (hasFirebaseConfig(env)) {
    mode = 'production';
  }

  const projectId =
    env.FIREBASE_PROJECT_ID || env.GCLOUD_PROJECT || (emulator ? 'demo-try2at' : null);

  const hasAuth =
    emulatorAuth ||
    (mode === 'production' && Boolean(projectId)) ||
    (initialized && Boolean(projectId));
  const hasFirestore =
    emulatorFirestore ||
    (mode === 'production' && Boolean(projectId)) ||
    (initialized && Boolean(projectId));

  return {
    initialized,
    mode,
    projectId,
    hasAuth,
    hasFirestore,
  };
}
