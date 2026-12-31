// npm run admin: mở trang quản trị trên chính máy này (127.0.0.1), nối thẳng vào Firestore thật.
// npm run admin:demo: cùng giao diện nhưng dùng dữ liệu mẫu, không đụng tới dữ liệu thật.
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';
import { DEMO_CODE, DEMO_UID, seedAdminDemo } from './admin-demo.ts';
import { runTogether } from './run-together.ts';

const ADMIN_ENV_FILE = '.env.admin.local';
const PORTAL_PORT = '3900';
const WEB_PORT = '3901';
const demo = process.argv.includes('--demo');

/** Nothing from `.env` or the shell may leak in: a stray STORE or ADMIN_API would change the target. */
const inherited = Object.fromEntries(
  [
    'PATH',
    'Path',
    'SystemRoot',
    'ComSpec',
    'TEMP',
    'TMP',
    'HOME',
    'USERPROFILE',
    'APPDATA',
    'LOCALAPPDATA',
    'HTTPS_PROXY',
    'HTTP_PROXY',
    'NODE_EXTRA_CA_CERTS',
  ]
    .filter((k) => process.env[k])
    .map((k) => [k, process.env[k]]),
);

let target: Record<string, string | undefined>;
if (demo) {
  mkdirSync('data', { recursive: true });
  const file = resolve('data', 'admin-demo.json');
  await seedAdminDemo(file);
  target = {
    STORE: 'memory',
    STORE_FILE: file,
    MASTER_SECRET: randomBytes(32).toString('hex'),
    CODE_LOGIN: '1',
    SOCIAL_LOGIN: '0',
    INVITES: `${DEMO_CODE}:${DEMO_UID}:Demo Admin:staff`,
    ADMIN_UIDS: DEMO_UID,
    ADMIN_REQUIRE_MFA: '0',
    ADMIN_BACKUP_DIR: resolve('data', 'admin-demo-backups'),
  };
} else {
  if (!existsSync(ADMIN_ENV_FILE)) {
    console.error(
      `Chưa có ${ADMIN_ENV_FILE}. Chạy trước:\n  npm run admin:setup -- --email <email đăng nhập> --key <file service account .json>\nMuốn xem thử với dữ liệu mẫu: npm run admin:demo`,
    );
    process.exit(1);
  }
  const file = parseEnv(readFileSync(ADMIN_ENV_FILE, 'utf8'));
  for (const key of ['MASTER_SECRET', 'FIREBASE_PROJECT_ID', 'ADMIN_UIDS']) {
    if (!file[key]) {
      console.error(`${ADMIN_ENV_FILE} thiếu ${key}. Chạy lại npm run admin:setup.`);
      process.exit(1);
    }
  }
  if (!file.GOOGLE_APPLICATION_CREDENTIALS || !existsSync(file.GOOGLE_APPLICATION_CREDENTIALS)) {
    console.error(`Không tìm thấy file service account ghi trong ${ADMIN_ENV_FILE}.`);
    process.exit(1);
  }
  target = {
    GITHUB_LOGIN: '1',
    FACEBOOK_LOGIN: '0',
    ...file,
    STORE: 'firestore',
    REQUIRE_FIRESTORE: '1',
    ALLOW_DEV_TO_PROD: '1',
    CODE_LOGIN: '0',
    SOCIAL_LOGIN: '1',
    ADMIN_REQUIRE_MFA: '1',
  };
}

const common = { ...inherited, NODE_ENV: 'development', NEXT_TELEMETRY_DISABLED: '1' };
const learnerOrigin = new URL(
  demo ? 'http://localhost:3001' : (target.NEXT_PUBLIC_APP_URL ?? 'https://try2at.online'),
);
if (
  !['http:', 'https:'].includes(learnerOrigin.protocol) ||
  learnerOrigin.username ||
  learnerOrigin.password
) {
  throw new Error('NEXT_PUBLIC_APP_URL phải là địa chỉ HTTP hoặc HTTPS của web học viên.');
}
runTogether([
  {
    name: 'admin-api',
    command: process.execPath,
    args: [resolve('node_modules', 'tsx', 'dist', 'cli.mjs'), 'apps/portal/server.ts'],
    env: {
      ...common,
      ...target,
      ADMIN_API: 'local',
      OPEN_SIGNUP: '0',
      ALLOW_UNVERIFIED: '1',
      PORTAL_PORT,
      WEB_ORIGIN: `http://localhost:${WEB_PORT}`,
    },
  },
  {
    // The web process gets no credentials: it only forwards to the API above.
    name: 'admin-web',
    command: process.execPath,
    args: [
      resolve('node_modules', 'next', 'dist', 'bin', 'next'),
      'dev',
      'apps/web',
      '-p',
      WEB_PORT,
      '-H',
      '127.0.0.1',
    ],
    env: {
      ...common,
      NEXT_PUBLIC_ADMIN_SURFACE: 'local',
      NEXT_PUBLIC_APP_URL: learnerOrigin.origin,
      NEXT_PUBLIC_ADMIN_DEMO: demo ? '1' : '0',
      PORTAL_API_URL: `http://127.0.0.1:${PORTAL_PORT}`,
    },
  },
]);

setTimeout(() => {
  console.log(`\n  Trang quản trị: http://localhost:${WEB_PORT}/admin`);
  console.log(
    demo
      ? `  Dữ liệu mẫu, đăng nhập bằng mã: ${DEMO_CODE}`
      : `  DỮ LIỆU THẬT: ${target.FIREBASE_PROJECT_ID}. Mọi thay đổi có hiệu lực trên web thật.`,
  );
  console.log('  Ctrl-C để tắt.\n');
}, 5000);
