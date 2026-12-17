import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_vfs_student');

  // Read /home/demo/secret.txt via uncontained relative path lookup in tenant VFS
  const res = await c.get('/api/brochure?name=../home/demo/secret.txt');
  assert(res.status === 200, 'relative path lookup inside tenant VFS succeeds');
  assert(
    res.text.includes(ctx.flag('u_vfs_student')),
    'tenant secret file contains the tenant verification flag',
  );
}
