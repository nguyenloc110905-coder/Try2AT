import type { Db, SeedFn } from '../../apps/lab-shop/tenant.ts';

// This lab keeps its own per-tenant state in routes.ts; the storefront tables stay empty.
const seed: SeedFn = (_db: Db) => {};
export default seed;
