/**
 * Shared Firebase Admin initializer for Firestore and Auth.
 * Dynamically loaded so local dev works without Firebase credentials when STORE=memory.
 */
export async function adminApp() {
  const modName = 'firebase-admin/app';
  const { initializeApp, applicationDefault, cert, getApps, getApp } = await import(modName);
  if (getApps().length) return getApp();

  const emulator = !!(
    process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST
  );
  const projectId = process.env.FIREBASE_PROJECT_ID ?? (emulator ? 'demo-try2at' : undefined);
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
