import { openStore } from '../../core/store.ts';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';

const cfg = loadConfig();
const app = createApp(cfg, await openStore());
app.listen(cfg.port, () => console.log(`portal :${cfg.port} store=${process.env.STORE ?? 'memory'}`));
