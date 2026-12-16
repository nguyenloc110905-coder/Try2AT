/** Khởi tạo Firebase Admin một lần, dùng chung cho Firestore và Auth. Nạp động để dev không cần cài. */
export async function adminApp() {
  const modName = 'firebase-admin/app';
  const { initializeApp, applicationDefault, getApps, getApp } = await import(modName);
  if (getApps().length) return getApp();
  const emulator = !!(
    process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST
  );
  const projectId = process.env.FIREBASE_PROJECT_ID ?? (emulator ? 'demo-try2at' : undefined);
  if (!emulator && !projectId) throw new Error('Cần FIREBASE_PROJECT_ID (hoặc emulator khi dev)');
  return initializeApp(emulator ? { projectId } : { projectId, credential: applicationDefault() });
}

/** Firestore theo cấu hình môi trường (project, tên database). Dùng cho script quản trị. */
export async function firestoreDb() {
  const app = await adminApp();
  const { getFirestore } = await import('firebase-admin/firestore');
  const id = process.env.FIRESTORE_DATABASE_ID;
  return id && id !== '(default)' ? getFirestore(app, id) : getFirestore();
}
