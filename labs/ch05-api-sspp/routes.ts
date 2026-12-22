import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  k.get('/api/lookup', (c) => {
    const users: Record<string, Record<string, string>> = {
      alice: { display: 'Alice', team: 'web', recoveryCode: 'none' },
      administrator: { display: 'Admin', team: 'ops', recoveryCode: c.flag },
    };
    // VULN(ch05-api-sspp): the name is concatenated into the internal query string.
    const internal = new URL(
      'http://users.internal/v1?name=' + str(c.query.name, 200) + '&fields=display,team',
    );
    const user = users[internal.searchParams.get('name') ?? ''];
    if (!user)
      return c.res
        .status(404)
        .json({ error: 'No such user.', upstream: 'GET /v1' + internal.search });
    const fields = (internal.searchParams.get('fields') ?? '').split(',');
    const unknown = fields.find((f) => !Object.hasOwn(user, f));
    if (unknown !== undefined)
      return c.res
        .status(400)
        .json({ error: 'Unknown field: ' + unknown, fields: Object.keys(user) });
    c.res.json(Object.fromEntries(fields.map((f) => [f, user[f]])));
  });
  return k.page({
    title: 'Directory lookup',
    intro: 'GET /api/lookup?name=alice',
    topic: 'API Testing',
    examples: [
      { label: 'Look up', method: 'GET', path: '/api/lookup?name=alice' },
      { label: 'Missing user', method: 'GET', path: '/api/lookup?name=nobody' },
    ],
  });
}
