import { firebaseVerifier } from '../../core/identity.ts';
import { openStore } from '../../core/store.ts';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';

const cfg = loadConfig();
const verifier = cfg.socialLogin ? await firebaseVerifier() : undefined;
const app = createApp(cfg, await openStore(), verifier);
const onListen = () =>
  console.log(
    `portal :${cfg.port} store=${process.env.STORE ?? 'memory'} social=${!!verifier} code=${cfg.codeLogin} admin=${cfg.adminSurface}`,
  );
// The local admin console never listens on the network, whatever PORTAL_HOST or a firewall says.
if (cfg.adminSurface === 'local') app.listen(cfg.port, '127.0.0.1', onListen);
else app.listen(cfg.port, onListen);
