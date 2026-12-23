import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';
import type * as ApiCache from './api-cache.ts';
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

describe('pages kept between visits', () => {
  const kept = new Map<string, string>();
  const storage = {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  };
  /** A fresh copy of the module stands for a newly opened tab. */
  const openTab = () => import(`./api-cache.ts?tab=${Math.random()}`) as Promise<typeof ApiCache>;
  beforeEach(() => {
    kept.clear();
    Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
  });
  after(() => Reflect.deleteProperty(globalThis, 'localStorage'));

  it('shows Home from the last visit in a new tab, for a week', async () => {
    await (await openTab()).fetchShared('/home', async () => ({ solved: 3 }));
    const tab = await openTab();
    assert.equal(tab.readApiCache('/home'), null);
    assert.deepEqual(tab.readKeptPage('/home'), { solved: 3 });
    assert.equal(tab.readKeptPage('/home', Date.now() + 8 * 86_400_000), null);
  });

  it('keeps nothing but the Home data', async () => {
    await (await openTab()).fetchShared('/me/sessions', async () => ['device']);
    assert.equal(kept.size, 0);
  });

  it('is not used after a write in the same tab, and is gone once forgotten', async () => {
    const tab = await openTab();
    await tab.fetchShared('/me', async () => ({ id: 'u1' }));
    tab.clearApiCache();
    assert.equal(tab.readKeptPage('/me'), null);
    tab.forgetKeptPages();
    assert.equal((await openTab()).readKeptPage('/me'), null);
  });

  it('ignores damaged or blocked storage', async () => {
    kept.set('try2at.page./me', '{oops');
    assert.equal((await openTab()).readKeptPage('/me'), null);
    Object.defineProperty(globalThis, 'localStorage', {
      get: () => {
        throw new Error('blocked');
      },
      configurable: true,
    });
    const tab = await openTab();
    assert.equal(await tab.fetchShared('/me', async () => 1), 1);
    assert.equal(tab.readKeptPage('/me'), null);
    tab.forgetKeptPages();
  });
});
