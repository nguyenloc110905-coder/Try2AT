import { firebaseVerifier } from '../../core/identity.ts';
import { openStore } from '../../core/store.ts';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';

const cfg = loadConfig();
const verifier = cfg.socialLogin ? await firebaseVerifier() : undefined;
const app = createApp(cfg, await openStore(), verifier);
app.listen(cfg.port, () =>
  console.log(
    `portal :${cfg.port} store=${process.env.STORE ?? 'memory'} social=${!!verifier} code=${cfg.codeLogin}`,
  ),
);
