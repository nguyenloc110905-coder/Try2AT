import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert(
    (await c.post('/api/login', { username: 'alice', password: 'alice123' })).status === 200,
    'login',
  );

  const aliases = Array.from({ length: 10 }, (_, idx) => {
    const num = 10 + idx;
    return `c${num}: checkPromo(code: "VIP-${num}") { valid tier message rewardToken }`;
  }).join('\n  ');

  const res = await c.post('/api/graphql', {
    query: `{\n  ${aliases}\n}`,
  });

  assert(res.status === 200, 'single batched GraphQL request returns 200');
  const expectedFlag = ctx.flag('u_student1');
  assert(res.text.includes(expectedFlag), 'batched response contains tenant rewardToken flag');

  const data = res.json().data ?? {};
  const matched = Object.values(data).find(
    (entry: unknown) =>
      typeof entry === 'object' && entry !== null && (entry as { valid?: boolean }).valid === true,
  ) as { valid: boolean; tier: string; message: string; rewardToken?: string } | undefined;

  assert(
    matched?.tier === 'vip-platinum' && matched?.rewardToken === expectedFlag,
    'exactly matched VIP alias returns vip-platinum and tenant flag',
  );
}
