// npm run admin:setup -- --email you@example.com --key C:\keys\service-account.json
// Chuẩn bị trang quản trị local: kiểm tra khóa, tìm tài khoản, cấp vai trò staff, ghi .env.admin.local.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs, parseEnv } from 'node:util';

const ENV_FILE = '.env.admin.local';

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const { values } = parseArgs({
  options: {
    email: { type: 'string' },
    uid: { type: 'string' },
    key: { type: 'string' },
    database: { type: 'string', default: 'default' },
  },
});
if ((!values.email && !values.uid) || !values.key)
  fail(
    'Dùng: npm run admin:setup -- --email <email đăng nhập> --key <file service account .json>\n' +
      'Tải khóa ở Firebase Console > Project settings > Service accounts, để ngoài thư mục dự án.',
  );

const keyFile = resolve(values.key);
if (!existsSync(keyFile)) fail(`Không tìm thấy file: ${keyFile}`);
let projectId = '';
try {
  const key = JSON.parse(readFileSync(keyFile, 'utf8')) as { type?: string; project_id?: string };
  if (key.type === 'service_account') projectId = key.project_id ?? '';
} catch {
  // Reported below: an unreadable file and a wrong file need the same fix.
}
if (!projectId) fail('File này không phải khóa service account của Firebase.');
if (keyFile.toLowerCase().startsWith(resolve('.').toLowerCase()))
  console.warn('Cảnh báo: khóa đang nằm trong thư mục dự án. Nên chuyển ra ngoài.');

Object.assign(process.env, {
  STORE: 'firestore',
  REQUIRE_FIRESTORE: '1',
  FIREBASE_PROJECT_ID: projectId,
  FIRESTORE_DATABASE_ID: values.database,
  GOOGLE_APPLICATION_CREDENTIALS: keyFile,
});
delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
delete process.env.FIRESTORE_EMULATOR_HOST;
delete process.env.FIREBASE_AUTH_EMULATOR_HOST;

const { openStore } = await import('../core/store.ts');
const { setUserRole } = await import('./role.ts');
const store = await openStore();

const email = values.email?.trim().toLowerCase();
const matches = values.uid
  ? [await store.getUser(values.uid)].filter((u) => u !== null)
  : (await store.listUsers()).filter((u) => u.email?.toLowerCase() === email);
if (!matches.length)
  fail(`Chưa có tài khoản nào khớp trong ${projectId}. Đăng nhập web thật một lần rồi chạy lại.`);
if (matches.length > 1)
  fail(
    `Có ${matches.length} tài khoản cùng email: ${matches.map((u) => u.id).join(', ')}. Chạy lại với --uid.`,
  );
const user = matches[0]!;
if (user.disabled) fail(`Tài khoản ${user.id} đang bị khóa.`);
if (user.role !== 'staff') {
  await setUserRole(store, user.id, 'admin');
  await store.addAuditLog?.({
    uid: user.id,
    action: 'admin_role_granted_by_setup',
    targetId: user.id,
    metadata: { via: 'admin:setup' },
    createdAt: Date.now(),
  });
}

const previous = existsSync(ENV_FILE) ? parseEnv(readFileSync(ENV_FILE, 'utf8')) : {};
const uids = new Set(
  previous.FIREBASE_PROJECT_ID === projectId
    ? (previous.ADMIN_UIDS ?? '').split(',').filter(Boolean)
    : [],
);
uids.add(user.id);
writeFileSync(
  ENV_FILE,
  [
    '# Tạo bởi npm run admin:setup. Không đưa lên git.',
    `MASTER_SECRET=${previous.MASTER_SECRET ?? randomBytes(32).toString('hex')}`,
    `FIREBASE_PROJECT_ID=${projectId}`,
    `FIRESTORE_DATABASE_ID=${values.database}`,
    `GOOGLE_APPLICATION_CREDENTIALS='${keyFile}'`,
    `ADMIN_UIDS=${[...uids].join(',')}`,
    `NEXT_PUBLIC_APP_URL=${previous.NEXT_PUBLIC_APP_URL ?? 'https://try2at.online'}`,
    '',
  ].join('\n'),
  { mode: 0o600 },
);
console.log(`Xong. ${user.name} (${user.id}) được dùng trang quản trị của ${projectId}.`);
console.log('Chạy tiếp: npm run admin');
process.exit(0);
