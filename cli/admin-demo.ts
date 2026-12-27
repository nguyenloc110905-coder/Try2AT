import { rmSync } from 'node:fs';
import { emptyProgress } from '../core/hints.ts';
import { MemoryStore } from '../core/store.ts';
import { LEARNING_PATHS, certCode } from '../apps/portal/routes/academy.ts';

export const DEMO_UID = 'u_demo_admin';
export const DEMO_CODE = 'demo-admin';
const DAY = 86_400_000;

/** A small made-up academy, written fresh each time so the demo always starts the same way. */
export async function seedAdminDemo(file: string, now = Date.now()): Promise<void> {
  rmSync(file, { force: true });
  const store = new MemoryStore(file);
  const path = LEARNING_PATHS[0]!;
  await store.putUser({ id: DEMO_UID, name: 'Demo Admin', role: 'staff', createdAt: now });
  const learners = [
    { id: 'u_demo_an', name: 'An Tran', email: 'an@example.com', handle: 'an-tran' },
    { id: 'u_demo_binh', name: 'Binh Le', email: 'binh@example.com', handle: 'binh-le' },
    { id: 'u_demo_chi', name: 'Chi Pham', email: 'chi@example.com', disabled: true },
  ];
  for (const [i, l] of learners.entries())
    await store.putUser({
      ...l,
      role: 'student',
      createdAt: now - (30 - i) * DAY,
      lastLoginAt: now - i * DAY,
    });
  await store.linkIdentity('google.com_demo-an', 'u_demo_an');
  await store.linkIdentity('password_demo-an', 'u_demo_an');
  await store.linkIdentity('github.com_demo-binh', 'u_demo_binh');
  for (const [i, labId] of path.labIds.entries())
    await store.putProgress('u_demo_an', labId, {
      ...emptyProgress(),
      firstOpenAt: now - (5 - i) * DAY,
      solvedAt: now - (4 - i) * DAY,
    });
  await store.putProgress('u_demo_binh', path.labIds[0]!, {
    ...emptyProgress(),
    firstOpenAt: now - DAY,
    wrongSubmits: 2,
  });
  await store.putCertificate({
    id: certCode('u_demo_an', path.id),
    uid: 'u_demo_an',
    pathId: path.id,
    pathTitle: path.title,
    issuedAt: now - 2 * DAY,
    solvedLabIds: path.labIds,
  });
  await store.recordSession({
    id: 'demo_session_an',
    uid: 'u_demo_an',
    userAgent: 'Mozilla/5.0 (demo)',
    createdAt: now - DAY,
    lastSeenAt: now - 3_600_000,
    expiresAt: now + 7 * DAY,
    revoked: false,
  });
  await store.saveEntitlement({
    uid: 'u_demo_an',
    plan: 'pro',
    status: 'active',
    provider: 'manual',
    currentPeriodEnd: now + 5 * DAY,
    vouchers: { tcwa: 1, tcwp: 0, tcae: 0 },
    receipts: [],
    updatedAt: now,
  });
  await store.saveEntitlement({
    uid: 'u_demo_binh',
    plan: 'pro',
    status: 'active',
    provider: 'manual',
    currentPeriodEnd: now - DAY,
    vouchers: { tcwa: 0, tcwp: 0, tcae: 0 },
    receipts: [],
    updatedAt: now - DAY,
  });
}
