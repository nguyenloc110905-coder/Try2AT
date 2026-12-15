import type { Ctx } from '../../cli/harness.ts';
import { verifyShopNegative } from '../verify-common.ts';
export default async function negative(ctx: Ctx) { return verifyShopNegative(ctx); }

