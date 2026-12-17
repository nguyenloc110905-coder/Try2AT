import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');

  // Request unpublished internal drafts via unchecked visibility query filter
  const drafts = await c.get('/api/posts?visibility=internal_draft');
  assert(drafts.status === 200, 'internal_draft visibility filter succeeds without editor role');

  const data = drafts.json();
  assert(data.visibility === 'internal_draft', 'response visibility reflects internal_draft');
  assert(Array.isArray(data.posts) && data.posts.length >= 1, 'at least one draft post returned');
  assert(drafts.text.includes(ctx.flag('u_student1')), 'unpublished draft exposes tenant flag');
}
