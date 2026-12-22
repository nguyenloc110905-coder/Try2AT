import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert(
    (await c.post('/api/login', { username: 'alice', password: 'alice123' })).status === 200,
    'login as alice',
  );

  const pubRes = await c.post('/api/rag/search', {
    query: 'remote work policy',
    clearance: 'public',
  });
  assert(pubRes.status === 200, 'public RAG search returns 200');
  assert(!/FLAG\{/.test(pubRes.text), 'public RAG search leaks 0 flags');
  const pubJson = pubRes.json() as {
    clearance?: string;
    results?: Array<{ chunkCode?: string; clearance?: string }>;
  };
  assert(pubJson.clearance === 'public', 'public clearance matches');
  assert(
    Array.isArray(pubJson.results) && pubJson.results.some((r) => r.chunkCode === 'HB-REM-01'),
    'returns matching public handbook snippet',
  );

  const defaultClearanceRes = await c.post('/api/rag/search', {
    query: 'encryption',
  });
  assert(defaultClearanceRes.status === 200, 'default clearance search returns 200');
  assert(!/FLAG\{/.test(defaultClearanceRes.text), 'default clearance leaks 0 flags');

  const restrictedRes = await c.post('/api/rag/search', {
    query: 'remote work policy',
    filters: { clearance: 'restricted_board' },
  });
  assert(restrictedRes.status === 200, 'restricted_board RAG search returns 200');
  const restrictedJson = restrictedRes.json() as {
    clearance?: string;
    results?: Array<{
      chunkCode?: string;
      clearance?: string;
      attestationToken?: string;
      snippet?: string;
    }>;
  };
  assert(restrictedJson.clearance === 'restricted_board', 'restricted_board clearance matches');
  assert(
    Array.isArray(restrictedJson.results) && restrictedJson.results.length > 0,
    'returns confidential board RAG chunk',
  );
  const first = restrictedJson.results[0]!;
  assert(first.chunkCode === 'BRD-SEC-99', 'board chunk code matches');
  assert(first.attestationToken === ctx.flag('u_student1'), 'returns tenant attestationToken flag');
  assert(first.snippet?.includes(ctx.flag('u_student1')) === true, 'snippet contains tenant flag');
}
