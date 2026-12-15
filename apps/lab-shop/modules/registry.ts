import type express from 'express';
import type { Db } from '../tenant.ts';
import { approvalsModule, marketplaceModule } from './marketplace.ts';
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
  marketplace: marketplaceModule,
  approvals: approvalsModule,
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

/** MOD-007 / SHP-007: Thanh điều hướng & bố cục chung, tự ẩn mục của module đang tắt. */
export function renderLabNav(enabledModules: readonly string[]): string {
  const set = new Set(enabledModules);
  const links = ['<a href="/">Trang chủ</a>'];
  if (set.has('shop')) {
    links.push(
      '<a href="/shop">Cửa hàng</a>',
      '<a href="/shop/orders">Đơn hàng</a>',
      '<a href="/shop/checkout">Thanh toán</a>',
    );
  }
  if (set.has('wallet')) {
    links.push('<a href="/api/wallet">Ví</a>');
  }
  return `<nav aria-label="Điều hướng lab">${links.join(' · ')}</nav>`;
}

export function renderLabLayout(
  title: string,
  body: string,
  enabledModules: readonly string[],
): string {
  return `<!doctype html><meta charset="utf-8"><title>${title}</title><link rel="stylesheet" href="/theme.css"><header>${renderLabNav(enabledModules)}</header><main>${body}</main>`;
}
