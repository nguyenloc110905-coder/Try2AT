import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';

/**
 * Custom route metadata for ch01-orders-idor.
 * // VULN(ch01-orders-idor): GET /api/orders/:id in lab-shop omits owner_id === s.actor enforcement
 * so an authenticated tenant user can enumerate adjacent tenant-local order IDs to read another
 * customer's receipt note containing the dynamically derived tenant flag.
 */
export default function registerRoutes(_router: Router, _ctx: LabContext) {
  return { topicLabel: 'Access Control' };
}
