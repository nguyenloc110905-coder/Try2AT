import { revokeUserTokens, syncUserRoleClaim } from '../core/firebase.ts';
import {
  mapPortalRoleToFirebaseClaim,
  normalizePortalRole,
  type AnyRole,
} from '../core/identity.ts';
import { openStore, type PortalStore, type User } from '../core/store.ts';

/**
 * AUT-030 / AUT-031 / AUT-032: Đặt hoặc gỡ vai trò (student | staff | instructor | admin)
 * trong PortalStore và đồng bộ Firebase Auth Custom Claims.
 */
export async function setUserRole(store: PortalStore, uid: string, role: AnyRole): Promise<User> {
  const existing = await store.getUser(uid);
  if (!existing) {
    throw new Error(`Không tìm thấy tài khoản: ${uid}`);
  }
  const normalizedRole = normalizePortalRole(role);
  const claim = mapPortalRoleToFirebaseClaim(role);
  const updated: User = { ...existing, role: normalizedRole };
  await store.putUser(updated);
  await syncUserRoleClaim(uid, claim);
  if (existing.role !== normalizedRole) {
    await revokeUserTokens(uid);
  }
  return updated;
}

const VALID_ROLES = new Set<string>(['student', 'staff', 'instructor', 'admin']);

const isMain =
  process.argv[1] !== undefined &&
  import.meta.url === new URL(`file:///${process.argv[1].replace(/\\/g, '/')}`).href;

if (isMain) {
  const [uid, role] = process.argv.slice(2);
  if (!uid || !role || !VALID_ROLES.has(role)) {
    console.error('dùng: npx tsx cli/role.ts <uid> <student|staff|instructor|admin>');
    process.exit(2);
  }
  const store = await openStore();
  const u = await setUserRole(store, uid, role as AnyRole);
  console.log(
    `Đã cập nhật ${u.id} (${u.name}) -> role=${u.role} (claim=${mapPortalRoleToFirebaseClaim(role as AnyRole)})`,
  );
}
