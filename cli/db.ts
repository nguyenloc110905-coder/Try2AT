// npm run db -- <init|stats|migrate|prune|export-user|purge-test> [--dry-run] [--yes] [--days N] [--out path]
// Cần STORE=firestore hoặc emulator (xem .env). Mô hình dữ liệu: docs/DATA-MODEL.md
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { firestoreDb } from '../core/firebase.ts';
import { pruneRetentionData, runStoreMigrations } from '../core/migrations.ts';
import {
  C,
  ROOT_COLLECTIONS,
  SCHEMA_VERSION,
  docPath,
  nowMs,
  type AppliedMigration,
} from '../core/schema.ts';
import { openStore } from '../core/store.ts';

if (process.argv.includes('--env')) process.loadEnvFile('.env');
else {
  try {
    process.loadEnvFile('.env');
  } catch {
    /* không có .env thì dùng biến môi trường hiện tại */
  }
}

const [cmd = 'stats', ...flags] = process.argv.slice(2);

function flagValue(name: string): string | undefined {
  const idx = flags.indexOf(name);
  if (idx >= 0 && flags[idx + 1] && !flags[idx + 1].startsWith('--')) return flags[idx + 1];
  const prefixed = flags.find((f) => f.startsWith(`${name}=`));
  return prefixed ? prefixed.slice(name.length + 1) : undefined;
}

if (cmd === 'export-user') {
  const uid = flags.find((f) => !f.startsWith('--'));
  if (!uid) {
    console.error('dùng: npm run db -- export-user <uid> [--out path.json]');
    process.exit(2);
  }
  const store = await openStore();
  const data = await store.exportUserData(uid);
  const json = JSON.stringify(data, null, 2);
  const outPath = flagValue('--out');
  if (outPath) {
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, `${json}\n`, 'utf8');
    console.log(`Đã xuất dữ liệu của ${uid} -> ${outPath}`);
  } else {
    console.log(json);
  }
  process.exit(0);
}

const db = await firestoreDb();
const target = process.env.FIRESTORE_EMULATOR_HOST
  ? `emulator ${process.env.FIRESTORE_EMULATOR_HOST}`
  : `${process.env.FIREBASE_PROJECT_ID} / ${process.env.FIRESTORE_DATABASE_ID ?? '(default)'}`;
console.log(`Firestore: ${target}`);

async function counts() {
  const out: Record<string, number> = {};
  for (const c of ROOT_COLLECTIONS) out[c] = (await db.collection(c).count().get()).data().count;
  return out;
}

if (cmd === 'init') {
  // Firestore tạo collection khi ghi document đầu tiên. Ở đây chỉ đánh dấu phiên bản mô hình, idempotent.
  const ref = db.doc(docPath.meta('schema'));
  const cur = await ref.get();
  const now = nowMs();
  await ref.set(
    {
      version: SCHEMA_VERSION,
      collections: [...ROOT_COLLECTIONS],
      updatedAt: now,
      ...(cur.exists ? {} : { createdAt: now, appliedMigrations: [] }),
    },
    { merge: true },
  );
  console.log(
    cur.exists
      ? `meta/schema đã có (v${cur.data()!.version}), cập nhật lên v${SCHEMA_VERSION}`
      : `đã tạo meta/schema v${SCHEMA_VERSION}`,
  );
  console.table(await counts());
} else if (cmd === 'stats') {
  const meta = (await db.doc(docPath.meta('schema')).get()).data();
  console.log('phiên bản mô hình:', meta?.version ?? '(chưa init)');
  const applied = Array.isArray(meta?.appliedMigrations)
    ? (meta.appliedMigrations as AppliedMigration[])
    : [];
  console.log(
    'migrations đã chạy:',
    applied.length ? applied.map((m) => m.id).join(', ') : '(chưa có)',
  );
  console.table(await counts());
} else if (cmd === 'migrate') {
  const dryRun = flags.includes('--dry-run');
  const metaRef = db.doc(docPath.meta('schema'));
  const metaSnap = await metaRef.get();
  const applied = Array.isArray(metaSnap.data()?.appliedMigrations)
    ? (metaSnap.data()!.appliedMigrations as AppliedMigration[])
    : [];
  const store = await openStore();
  const report = await runStoreMigrations(store, { dryRun, applied });
  console.log(dryRun ? '[DRY-RUN] Không ghi dữ liệu thật.' : 'Đã chạy migration:');
  console.table(report.steps);
  if (!dryRun) {
    const now = nowMs();
    await metaRef.set(
      {
        version: SCHEMA_VERSION,
        collections: [...ROOT_COLLECTIONS],
        updatedAt: now,
        appliedMigrations: report.appliedMigrations,
        ...(metaSnap.exists ? {} : { createdAt: now }),
      },
      { merge: true },
    );
    console.log(
      `Đã cập nhật meta/schema (v${SCHEMA_VERSION}, ${report.appliedMigrations.length} migrations).`,
    );
  }
} else if (cmd === 'prune') {
  const dryRun = flags.includes('--dry-run');
  const daysRaw = Number(flagValue('--days') ?? 90);
  const submissionMaxAgeDays = Number.isFinite(daysRaw) && daysRaw >= 1 ? Math.trunc(daysRaw) : 90;

  // Dọn bộ đếm giới hạn tốc độ đã hết hạn (TTL tự động của Firestore cần gói Blaze nên làm thủ công).
  const oldRate = await db.collection(C.rate).where('expireAt', '<', new Date()).get();
  if (!dryRun) {
    for (const d of oldRate.docs) await d.ref.delete();
  }
  const store = await openStore();
  const retention = await pruneRetentionData(store, { submissionMaxAgeDays, dryRun });
  const prefix = dryRun ? '[DRY-RUN] Sẽ xoá' : 'Đã xoá';
  console.log(`${prefix} ${oldRate.size} bộ đếm hết hạn trong ${C.rate}.`);
  console.log(
    `${prefix} ${retention.submissionsPruned} bản ghi nộp flag cũ hơn ${retention.submissionMaxAgeDays} ngày trong ${C.submissions}.`,
  );
} else if (cmd === 'purge-test') {
  // Chỉ xoá dữ liệu do bài test/e2e tạo: id dạng r<13 chữ số>_, u_t<10 chữ số>, u_sc<số>. Mặc định chỉ liệt kê.
  const yes = flags.includes('--yes');
  const isTest = (s: string) => /^(r\d{13}_|u_t\d{10}|u_sc\d)/.test(s);
  const victims: { path: string; label: string }[] = [];
  for (const col of [C.users, C.progress, C.rate, C.identities] as const)
    for (const d of await db.collection(col).listDocuments())
      if (isTest(d.id)) victims.push({ path: d.path, label: d.path });
  for (const col of [C.submissions, C.reviewQueue, C.events] as const)
    for (const d of (await db.collection(col).get()).docs)
      if (isTest(String(d.data().uid ?? '')))
        victims.push({ path: d.ref.path, label: `${col}/${d.id} (uid ${d.data().uid})` });
  console.log(`${victims.length} document khớp mẫu dữ liệu test:`);
  victims.slice(0, 40).forEach((v) => console.log('  ', v.label));
  if (victims.length > 40) console.log(`   … và ${victims.length - 40} mục nữa`);
  if (!yes) console.log('\nChỉ liệt kê. Thêm --yes để xoá đúng các mục trên.');
  else {
    for (const v of victims) await db.recursiveDelete(db.doc(v.path));
    console.log(`đã xoá ${victims.length} mục.`);
  }
} else {
  console.log(
    'dùng: npm run db -- init | stats | migrate [--dry-run] | prune [--days N] [--dry-run] | export-user <uid> [--out path.json] | purge-test [--yes]',
  );
  process.exit(2);
}
