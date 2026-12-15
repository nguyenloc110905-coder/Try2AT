import type express from 'express';
import type { Db } from '../tenant.ts';
import { shopModule } from './shop.ts';
import { walletModule, type ModuleRouteDeps } from './wallet.ts';

export interface LabModule {
  name: string;
  migrate(db: Db): void;
  registerRoutes(app: express.Express, deps: ModuleRouteDeps): void;
}

const REGISTRY: Record<string, LabModule> = {
  wallet: walletModule,
  shop: shopModule,
};

/** MOD-003: Nạp danh sách module đã khai báo trong lab.yaml lúc khởi động app lab. */
export function loadModules(names: readonly string[]): LabModule[] {
  const out: LabModule[] = [];
  const seen = new Set<string>();
  for (const name of names) {
    if (seen.has(name)) continue;
    const mod = REGISTRY[name];
    if (!mod) throw new Error(`Module không tồn tại: ${name}`);
    seen.add(name);
    out.push(mod);
  }
  return out;
}
