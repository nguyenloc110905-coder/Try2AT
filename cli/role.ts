import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { openStore, type PortalStore, type User } from '../core/store.ts';

/** Đặt hoặc gỡ vai trò (student | staff) cho tài khoản trong PortalStore. */
export async function setUserRole(
  store: PortalStore,
  uid: string,
  role: User['role'],
): Promise<User> {
  const existing = await store.getUser(uid);
  if (!existing) {
    throw new Error(`Không tìm thấy tài khoản: ${uid}`);
  }
  const updated: User = { ...existing, role };
  await store.putUser(updated);
  return updated;
}

const isMain =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isMain) {
  const [uid, role] = process.argv.slice(2);
  if (!uid || (role !== 'student' && role !== 'staff')) {
    console.error('dùng: npx tsx cli/role.ts <uid> <student|staff>');
    process.exit(2);
  }
  const store = await openStore();
  const u = await setUserRole(store, uid, role);
  console.log(`Đã cập nhật ${u.id} (${u.name}) -> role=${u.role}`);
}
