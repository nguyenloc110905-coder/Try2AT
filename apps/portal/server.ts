import { firebaseVerifier } from '../../core/identity.ts';
import { openStore } from '../../core/store.ts';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';

const cfg = loadConfig();
const verifier = cfg.socialLogin ? await firebaseVerifier() : undefined;
const app = createApp(cfg, await openStore(), verifier);
const server = app.listen(cfg.port, () => console.log(`portal :${cfg.port} store=${process.env.STORE ?? 'memory'} social=${!!verifier} code=${cfg.codeLogin}`));

// Tắt êm: ngừng nhận kết nối mới, đợi yêu cầu đang chạy, tối đa 10 giây.
for (const sig of ['SIGTERM', 'SIGINT'] as const)
  process.on(sig, () => { console.log(`${sig}: đang tắt…`); server.close(() => process.exit(0)); setTimeout(() => process.exit(1), 10_000).unref(); });
