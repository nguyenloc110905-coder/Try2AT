import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { clearApiCache, fetchShared, readApiCache } from './api-cache.ts';

describe('api-cache', () => {
  beforeEach(clearApiCache);

  it('shares one request between callers and keeps the answer', async () => {
    let calls = 0;
    const load = async () => ({ n: ++calls });
    const [a, b] = await Promise.all([fetchShared('/me', load), fetchShared('/me', load)]);
    assert.equal(calls, 1);
    assert.equal(a, b);
    assert.deepEqual(readApiCache('/me'), { n: 1 });
    await fetchShared('/me', load);
    assert.equal(calls, 2, 'a later call refreshes instead of reusing the saved answer');
  });

  it('forgets answers after a write, including one still on its way', async () => {
    let finish: (v: string) => void = () => {};
    const slow = fetchShared('/me', () => new Promise<string>((r) => (finish = r)));
    clearApiCache();
    finish('old');
    assert.equal(await slow, 'old');
    assert.equal(readApiCache('/me'), null);
  });

  it('does not keep failures or old answers', async () => {
    await assert.rejects(fetchShared('/x', () => Promise.reject(new Error('down'))));
    assert.equal(readApiCache('/x'), null);
    await fetchShared('/y', async () => 1);
    assert.equal(readApiCache('/y', Date.now() + 6 * 60_000), null);
    assert.equal(readApiCache(null), null);
  });
});
