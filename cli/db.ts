// npm run db -- <init|stats|prune|purge-test> [--yes]
// Cần STORE=firestore hoặc emulator (xem .env). Mô hình dữ liệu: docs/DATA-MODEL.md
import { firestoreDb } from '../core/firebase.ts';
import { C, ROOT_COLLECTIONS, SCHEMA_VERSION } from '../core/schema.ts';

if (process.argv.includes('--env')) process.loadEnvFile('.env');
else {
  try {
    process.loadEnvFile('.env');
  } catch {
    /* không có .env thì dùng biến môi trường hiện tại */
  }
}

const [cmd = 'stats', ...flags] = process.argv.slice(2);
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
  const ref = db.doc(`${C.meta}/schema`);
  const cur = await ref.get();
  await ref.set(
    {
      version: SCHEMA_VERSION,
      collections: [...ROOT_COLLECTIONS],
      updatedAt: Date.now(),
      ...(cur.exists ? {} : { createdAt: Date.now() }),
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
  const ver = (await db.doc(`${C.meta}/schema`).get()).data()?.version;
  console.log('phiên bản mô hình:', ver ?? '(chưa init)');
  console.table(await counts());
} else if (cmd === 'prune') {
  // Dọn bộ đếm giới hạn tốc độ đã hết hạn (TTL tự động của Firestore cần gói Blaze nên làm thủ công).
  const old = await db.collection(C.rate).where('expireAt', '<', new Date()).get();
  for (const d of old.docs) await d.ref.delete();
  console.log(`đã xoá ${old.size} bộ đếm hết hạn trong rate.`);
} else if (cmd === 'purge-test') {
  // Chỉ xoá dữ liệu do bài test/e2e tạo: id dạng r<13 chữ số>_, u_t<10 chữ số>, u_sc<số>. Mặc định chỉ liệt kê.
  const yes = flags.includes('--yes');
  const isTest = (s: string) => /^(r\d{13}_|u_t\d{10}|u_sc\d)/.test(s);
  const victims: { path: string; label: string }[] = [];
  for (const col of ['users', 'progress', 'rate', 'identities'] as const)
    for (const d of await db.collection(col).listDocuments())
      if (isTest(d.id)) victims.push({ path: d.path, label: d.path });
  for (const col of ['submissions', 'reviewQueue', 'events'] as const)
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
  console.log('dùng: npm run db -- init | stats | prune | purge-test [--yes]');
  process.exit(2);
}
