import type { Ctx } from '../../cli/harness.ts';
import { verifyShopIntended } from '../verify-common.ts';
export default async function intended(ctx: Ctx) { return verifyShopIntended(ctx); }

