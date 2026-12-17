import type express from 'express';
import type { Db } from '../tenant.ts';
import { approvalsModule } from './approvals.ts';
import {
  couponsModule,
  loyaltyModule,
  notificationsModule,
  reviewsModule,
  ticketsModule,
  webhooksModule,
} from './commercial.ts';
import { dealersModule } from './dealers.ts';
import { shopModule } from './shop.ts';
import { vendorsModule } from './vendors.ts';
import { walletModule, type ModuleRouteDeps } from './wallet.ts';

export interface ModuleNavItem {
  href: string;
  label: string;
  key: string;
}

export interface LabModule {
  name: string;
  dependencies?: readonly string[];
  tables?: readonly string[];
  graphqlFields?: readonly string[];
  navItem?: ModuleNavItem;
  migrate(db: Db): void;
  registerRoutes(app: express.Express, deps: ModuleRouteDeps): void;
}

const enrichedShopModule: LabModule = {
  ...shopModule,
  dependencies: [],
  tables: [
    'categories',
    'products',
    'cart_items',
    'order_items',
    'order_status_history',
    'product_reviews',
    'coupons',
    'coupon_redemptions',
  ],
  graphqlFields: ['catalog', 'product', 'myCart', 'myOrders'],
  navItem: { href: '/shop', label: 'Catalog API', key: 'shop-mod' },
};

export const MODULE_REGISTRY: Record<string, LabModule> = {
  wallet: walletModule,
  shop: enrichedShopModule,
  approvals: approvalsModule,
  vendors: vendorsModule,
  dealers: dealersModule,
  coupons: couponsModule,
  reviews: reviewsModule,
  tickets: ticketsModule,
  loyalty: loyaltyModule,
  webhooks: webhooksModule,
  notifications: notificationsModule,
};

export function listAvailableModules(): string[] {
  return Object.keys(MODULE_REGISTRY);
}

/**
 * MOD-003 / MOD-008: Load modules declared in `lab.yaml`, deduplicating entries,
 * rejecting unknown modules, and strictly enforcing inter-module dependencies at startup.
 */
export function loadModules(names: readonly string[]): LabModule[] {
  const out: LabModule[] = [];
  const seen = new Set<string>();
  for (const name of names) {
    if (seen.has(name)) continue;
    const mod = MODULE_REGISTRY[name];
    if (!mod) throw new Error(`Module không tồn tại: ${name}`);
    seen.add(name);
    out.push(mod);
  }

  // MOD-008: Enforce declared dependencies (e.g. `vendors` requires `shop`, `loyalty` requires `wallet`)
  for (const mod of out) {
    for (const dep of mod.dependencies ?? []) {
      if (!seen.has(dep)) {
        throw new Error(
          `Module "${mod.name}" yêu cầu bật kèm module phụ thuộc "${dep}" trong lab.yaml.`,
        );
      }
    }
  }

  return out;
}

/**
 * MOD-005: Build GraphQL Query SDL strictly exposing ONLY core fields plus fields
 * contributed by enabled modules. Disabled modules never appear in the schema.
 */
export function buildGraphqlSchema(enabledModules: readonly string[]): {
  sdl: string;
  fields: string[];
} {
  const mods = loadModules(enabledModules);
  const fields = ['health', 'me'];
  for (const mod of mods) {
    for (const f of mod.graphqlFields ?? []) {
      if (!fields.includes(f)) fields.push(f);
    }
  }
  const sdl = `type Query {\n${fields.map((f) => `  ${f}: String`).join('\n')}\n}`;
  return { sdl, fields };
}

/**
 * MOD-005: Validate a GraphQL field selection against the active module schema.
 * Querying any field belonging to a disabled module returns a structured schema error.
 */
export function validateGraphqlQuery(
  enabledModules: readonly string[],
  requestedFields: readonly string[],
): { ok: true } | { ok: false; errors: string[] } {
  const { fields } = buildGraphqlSchema(enabledModules);
  const allowed = new Set(fields);
  const errors: string[] = [];
  for (const field of requestedFields) {
    if (!allowed.has(field)) {
      errors.push(`Cannot query field "${field}" on type "Query" (module disabled or unknown).`);
    }
  }
  return errors.length === 0 ? { ok: true } : { ok: false, errors };
}

/** MOD-007: Return navigation items ONLY for currently enabled modules (zero dead links). */
export function getModuleNavItems(
  enabledModules: readonly LabModule[],
  basePath = '',
): ModuleNavItem[] {
  const items: ModuleNavItem[] = [];
  for (const mod of enabledModules) {
    if (mod.navItem) {
      items.push({
        ...mod.navItem,
        href: `${basePath}${mod.navItem.href}`,
      });
    }
  }
  return items;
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
  if (set.has('wallet')) links.push('<a href="/api/wallet">Ví</a>');
  if (set.has('approvals')) links.push('<a href="/api/approvals/queue">Duyệt đơn</a>');
  if (set.has('vendors')) links.push('<a href="/api/vendors/me">Gian hàng</a>');
  if (set.has('dealers')) links.push('<a href="/api/dealers/me/receivables">Đại lý B2B</a>');
  if (set.has('coupons')) links.push('<a href="/api/coupons">Voucher</a>');
  if (set.has('reviews')) links.push('<a href="/api/reviews">Đánh giá</a>');
  if (set.has('tickets')) links.push('<a href="/api/tickets">Hỗ trợ</a>');
  if (set.has('loyalty')) links.push('<a href="/api/loyalty">Điểm thưởng</a>');
  if (set.has('webhooks')) links.push('<a href="/api/merchant/webhooks">Webhooks</a>');
  if (set.has('notifications')) links.push('<a href="/api/notifications">Thông báo</a>');
  return `<nav aria-label="Điều hướng lab">${links.join(' · ')}</nav>`;
}

export function renderLabLayout(
  title: string,
  body: string,
  enabledModules: readonly string[],
): string {
  return `<!doctype html><meta charset="utf-8"><title>${title}</title><link rel="stylesheet" href="/theme.css"><header>${renderLabNav(enabledModules)}</header><main>${body}</main>`;
}

export {
  approvalsModule,
  couponsModule,
  dealersModule,
  loyaltyModule,
  notificationsModule,
  reviewsModule,
  shopModule,
  ticketsModule,
  vendorsModule,
  walletModule,
  webhooksModule,
};
