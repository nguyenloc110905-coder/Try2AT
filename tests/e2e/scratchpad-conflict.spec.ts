import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { build } from 'esbuild';
import { expect, test } from '@playwright/test';

let server: Server;
let origin: string;

test.beforeAll(async () => {
  const contents = `
    import React from 'react';
    import { createRoot } from 'react-dom/client';
    import { useLabDraft } from './apps/web/lib/use-lab-draft.ts';
    function App() {
      const params = new URLSearchParams(location.search);
      const requestedKind = params.get('kind');
      const kind = ['tasks', 'writeup-title', 'writeup-content'].includes(requestedKind) ? requestedKind : 'note';
      const [user, setUser] = React.useState(params.get('user') || 'learner');
      const [value, change, ready, error, conflict, resolve, resolving, coordinationError] = useLabDraft(kind, user, params.get('lab') || 'lab');
      return <>
        <textarea aria-label="draft" value={value} disabled={!ready || resolving} onChange={e => change(e.target.value)} />
        <button onClick={() => setUser('bob')}>Switch to Bob</button>
        <button onClick={() => setUser('alice')}>Switch to Alice</button>
        {error && <p role="alert">Storage unavailable</p>}
        {coordinationError && <p role="alert">Coordination unavailable</p>}
        {conflict && <div role="alert">
          <p>Conflicting drafts</p><pre data-testid="mine">{conflict.mine}</pre><pre data-testid="other">{conflict.other}</pre>
          <button onClick={() => void resolve('combine')}>Keep both drafts</button>
          <button onClick={() => void resolve('mine')}>Use my draft</button>
          <button onClick={() => void resolve('other')}>Use other draft</button>
        </div>}
      </>;
    }
    createRoot(document.getElementById('root')).render(<App />);
  `;
  const result = await build({
    stdin: { contents, resolveDir: process.cwd(), loader: 'tsx' },
    bundle: true,
    write: false,
    format: 'iife',
    platform: 'browser',
  });
  server = createServer((_req, res) => {
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.end(`<div id="root"></div><script>${result.outputFiles[0].text}</script>`);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

test('a delayed conflict from an old account never appears in the new account', async ({
  context,
  page,
}) => {
  await page.goto(`${origin}?user=alice`);
  const draft = page.getByLabel('draft');
  await draft.fill('Alice baseline');
  const aliceKey = `try2at:lab-draft:${JSON.stringify(['alice', 'lab', 'note'])}`;
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), aliceKey))
    .toBe('Alice baseline');

  const other = await context.newPage();
  await other.goto(`${origin}?user=alice`);
  await other.evaluate((lockName) => {
    const state = window as typeof window & { held: boolean; releaseTestLock: () => void };
    state.held = false;
    const held = new Promise<void>((resolve) => {
      state.releaseTestLock = resolve;
    });
    void navigator.locks.request(lockName, async () => {
      state.held = true;
      await held;
    });
  }, `try2at:lab-draft:${aliceKey}`);
  await other.waitForFunction(() => (window as typeof window & { held: boolean }).held);
  await draft.fill('Alice private edit');
  await page.waitForTimeout(400);
  await other.evaluate((key) => localStorage.setItem(key, 'Alice other private edit'), aliceKey);
  await page.getByRole('button', { name: 'Switch to Bob' }).click();
  await expect(draft).toHaveValue('');
  await other.evaluate(() =>
    (window as typeof window & { releaseTestLock: () => void }).releaseTestLock(),
  );
  await page.waitForTimeout(200);
  await draft.fill('Bob own draft');
  await page.waitForTimeout(500);
  await expect(page.getByText('Conflicting drafts')).toHaveCount(0);
  await expect(page.getByText('Alice other private edit')).toHaveCount(0);
  const bobKey = `try2at:lab-draft:${JSON.stringify(['bob', 'lab', 'note'])}`;
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), bobKey))
    .toBe('Bob own draft');
  await page.getByRole('button', { name: 'Switch to Alice' }).click();
  await expect(draft).toHaveValue('Alice private edit');
  await expect(page.getByText('Conflicting drafts')).toBeVisible();
  await expect(page.getByTestId('other')).toHaveText('Alice other private edit');
  await page.getByRole('button', { name: 'Use my draft' }).click();
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), aliceKey))
    .toBe('Alice private edit');
});

test('a delayed recovery conflict remains with its original account', async ({ context, page }) => {
  await page.goto(`${origin}?user=alice&kind=writeup-content`);
  const aliceKey = `try2at:lab-draft:${JSON.stringify(['alice', 'lab', 'writeup-content'])}`;
  const other = await context.newPage();
  await other.goto(`${origin}?user=alice&kind=writeup-content`);
  await other.evaluate((lockName) => {
    const state = window as typeof window & { held: boolean; releaseTestLock: () => void };
    state.held = false;
    const held = new Promise<void>((resolve) => {
      state.releaseTestLock = resolve;
    });
    void navigator.locks.request(lockName, async () => {
      state.held = true;
      await held;
    });
  }, `try2at:lab-draft:${aliceKey}`);
  await other.waitForFunction(() => (window as typeof window & { held: boolean }).held);
  await page.evaluate((key) => {
    localStorage.setItem(key, 'Alice other saved version');
    sessionStorage.setItem(
      `${key}:pending`,
      JSON.stringify({ value: 'Alice recovered private text', base: 'Alice baseline' }),
    );
  }, aliceKey);
  await page.reload();
  const draft = page.getByLabel('draft');
  await expect(draft).toHaveValue('Alice recovered private text');
  await page.getByRole('button', { name: 'Switch to Bob' }).click();
  await expect(draft).toHaveValue('');
  await other.evaluate(() =>
    (window as typeof window & { releaseTestLock: () => void }).releaseTestLock(),
  );
  await page.waitForTimeout(200);
  await draft.fill('Bob private text');
  await page.waitForTimeout(500);
  await expect(page.getByText('Conflicting drafts')).toHaveCount(0);
  await expect(page.getByText('Alice other saved version')).toHaveCount(0);
  const bobKey = `try2at:lab-draft:${JSON.stringify(['bob', 'lab', 'writeup-content'])}`;
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), bobKey))
    .toBe('Bob private text');
  await page.getByRole('button', { name: 'Switch to Alice' }).click();
  await expect(draft).toHaveValue('Alice recovered private text');
  await expect(page.getByText('Conflicting drafts')).toBeVisible();
  await expect(page.getByTestId('other')).toHaveText('Alice other saved version');
});

test('resolving an old account conflict cannot lock or reset a new account draft', async ({
  context,
  page,
}) => {
  await page.goto(`${origin}?user=alice`);
  const draft = page.getByLabel('draft');
  const aliceKey = `try2at:lab-draft:${JSON.stringify(['alice', 'lab', 'note'])}`;
  const bobKey = `try2at:lab-draft:${JSON.stringify(['bob', 'lab', 'note'])}`;
  await draft.fill('Alice base');
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), aliceKey))
    .toBe('Alice base');
  const other = await context.newPage();
  await other.goto(`${origin}?user=alice`);
  await draft.fill('Alice mine');
  await other.evaluate((key) => localStorage.setItem(key, 'Alice other'), aliceKey);
  await expect(page.getByText('Conflicting drafts')).toBeVisible();
  await other.evaluate((lockName) => {
    const state = window as typeof window & { held: boolean; releaseTestLock: () => void };
    state.held = false;
    const held = new Promise<void>((resolve) => {
      state.releaseTestLock = resolve;
    });
    void navigator.locks.request(lockName, async () => {
      state.held = true;
      await held;
    });
  }, `try2at:lab-draft:${aliceKey}`);
  await other.waitForFunction(() => (window as typeof window & { held: boolean }).held);
  await page.getByRole('button', { name: 'Use my draft' }).click();
  await expect(draft).toBeDisabled();
  await page.getByRole('button', { name: 'Switch to Bob' }).click();
  await expect(draft).toBeEnabled();
  await draft.fill('Bob mine');
  await other.evaluate((key) => localStorage.setItem(key, 'Bob other'), bobKey);
  await expect(page.getByText('Conflicting drafts')).toBeVisible();
  await expect(page.getByTestId('other')).toHaveText('Bob other');
  await other.evaluate(() =>
    (window as typeof window & { releaseTestLock: () => void }).releaseTestLock(),
  );
  await page.waitForTimeout(200);
  await page.getByRole('button', { name: 'Use my draft' }).click();
  await expect(page.getByText('Conflicting drafts')).toHaveCount(0);
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), bobKey))
    .toBe('Bob mine');
});

test('a storage error from one account does not mislabel another account draft', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (this === localStorage && key.includes('"alice"'))
        throw new DOMException('Blocked', 'SecurityError');
      return original.call(this, key, value);
    };
  });
  await page.goto(`${origin}?user=alice`);
  const draft = page.getByLabel('draft');
  await draft.fill('Alice unsaved draft');
  await expect(page.getByText('Storage unavailable')).toBeVisible();
  await page.getByRole('button', { name: 'Switch to Bob' }).click();
  await expect(draft).toHaveValue('');
  await expect(page.getByText('Storage unavailable')).toHaveCount(0);
  await draft.fill('Bob saved draft');
  const bobKey = `try2at:lab-draft:${JSON.stringify(['bob', 'lab', 'note'])}`;
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), bobKey))
    .toBe('Bob saved draft');
  await page.getByRole('button', { name: 'Switch to Alice' }).click();
  await expect(draft).toHaveValue('Alice unsaved draft');
  await expect(page.getByText('Storage unavailable')).toBeVisible();
});

test('drafts and task checklists stay isolated by account and lab', async ({ page }) => {
  for (const kind of ['note', 'tasks']) {
    const query = `?kind=${kind}&user=alice&lab=first`;
    await page.goto(origin + query);
    const input = page.getByLabel('draft');
    await input.fill(`private ${kind}`);
    const key = `try2at:lab-draft:${JSON.stringify(['alice', 'first', kind])}`;
    await expect
      .poll(() => page.evaluate((k) => localStorage.getItem(k), key))
      .toBe(`private ${kind}`);
    await page.goto(`${origin}?kind=${kind}&user=bob&lab=first`);
    await expect(input).toHaveValue('');
    await page.goto(`${origin}?kind=${kind}&user=alice&lab=second`);
    await expect(input).toHaveValue('');
    await page.goto(origin + query);
    await expect(input).toHaveValue(`private ${kind}`);
  }
});

test('simultaneous checklist edits in different tabs preserve both changes', async ({
  page,
  context,
}) => {
  await context.addInitScript(() => {
    const state = window as Window & { deferTaskSave?: boolean; releaseTaskSave?: () => void };
    const original = window.setTimeout.bind(window);
    window.setTimeout = ((handler: TimerHandler, delay?: number, ...args: unknown[]) => {
      if (state.deferTaskSave && delay === 0 && typeof handler === 'function') {
        state.deferTaskSave = false;
        state.releaseTaskSave = () => handler(...args);
        return 0;
      }
      return original(handler, delay, ...args);
    }) as typeof window.setTimeout;
  });
  await page.goto(`${origin}?kind=tasks&user=alice&lab=concurrent`);
  const other = await context.newPage();
  await other.goto(`${origin}?kind=tasks&user=alice&lab=concurrent`);
  await expect(page.getByLabel('draft')).toBeEnabled();
  await expect(other.getByLabel('draft')).toBeEnabled();
  await page.evaluate(() => {
    (window as Window & { deferTaskSave?: boolean }).deferTaskSave = true;
  });
  await other.evaluate(() => {
    (window as Window & { deferTaskSave?: boolean }).deferTaskSave = true;
  });
  await page.getByLabel('draft').fill('[true,false,false,false]');
  await other.getByLabel('draft').fill('[false,true,false,false]');
  await page.waitForFunction(
    () =>
      typeof (window as Window & { releaseTaskSave?: () => void }).releaseTaskSave === 'function',
  );
  await other.waitForFunction(
    () =>
      typeof (window as Window & { releaseTaskSave?: () => void }).releaseTaskSave === 'function',
  );
  await page.evaluate(() =>
    (window as Window & { releaseTaskSave?: () => void }).releaseTaskSave!(),
  );
  await other.evaluate(() =>
    (window as Window & { releaseTaskSave?: () => void }).releaseTaskSave!(),
  );
  const key = `try2at:lab-draft:${JSON.stringify(['alice', 'concurrent', 'tasks'])}`;
  await expect
    .poll(() => page.evaluate((storageKey) => localStorage.getItem(storageKey), key))
    .toBe('[true,true,false,false]');
});

for (const kind of ['writeup-title', 'writeup-content']) {
  test(`${kind} keeps conflicting edits until the learner chooses a draft`, async ({
    context,
    page,
  }) => {
    await page.goto(`${origin}?kind=${kind}`);
    const first = page.getByLabel('draft');
    await first.fill('original');
    const key = `try2at:lab-draft:${JSON.stringify(['learner', 'lab', kind])}`;
    await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), key)).toBe('original');
    const secondPage = await context.newPage();
    await secondPage.goto(`${origin}?kind=${kind}`);
    const second = secondPage.getByLabel('draft');
    await expect(second).toHaveValue('original');
    await Promise.all([first.fill('first version'), second.fill('second version')]);
    const firstChoice = page.getByRole('button', { name: 'Use my draft' });
    const secondChoice = secondPage.getByRole('button', { name: 'Use my draft' });
    await expect
      .poll(async () => (await firstChoice.isVisible()) || (await secondChoice.isVisible()))
      .toBe(true);
    const conflictPage = (await firstChoice.isVisible()) ? page : secondPage;
    const ownDraft = await conflictPage.getByLabel('draft').inputValue();
    await expect(conflictPage.getByTestId('other')).not.toHaveText(ownDraft);
    await conflictPage.getByRole('button', { name: 'Use my draft' }).click();
    await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), key)).toBe(ownDraft);
    await conflictPage.reload();
    await expect(conflictPage.getByLabel('draft')).toHaveValue(ownDraft);
  });
}

test.afterAll(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
});

test('slow simultaneous edits keep distinct drafts and survive reload before combining', async ({
  context,
  page,
}) => {
  await page.goto(origin);
  const first = page.getByLabel('draft');
  await first.fill('baseline|');
  await expect
    .poll(() => page.evaluate(() => Object.values(localStorage).includes('baseline|')))
    .toBe(true);
  const secondPage = await context.newPage();
  await secondPage.goto(origin);
  const second = secondPage.getByLabel('draft');
  await expect(second).toHaveValue('baseline|');
  await Promise.all([first.press('End'), second.press('End')]);
  await Promise.all([
    first.pressSequentially('ALPHA', { delay: 350 }),
    second.pressSequentially('BETA', { delay: 350 }),
  ]);
  const firstConflict = page.getByRole('button', { name: 'Keep both drafts' });
  const secondConflict = secondPage.getByRole('button', { name: 'Keep both drafts' });
  await expect
    .poll(async () => (await firstConflict.isVisible()) || (await secondConflict.isVisible()))
    .toBe(true);
  const conflictPage = (await firstConflict.isVisible()) ? page : secondPage;
  const mine = await conflictPage.getByLabel('draft').inputValue();
  conflictPage.on('dialog', (dialog) => void dialog.accept());
  await conflictPage.reload();
  await expect(conflictPage.getByLabel('draft')).toHaveValue(mine);
  await expect(conflictPage.getByRole('button', { name: 'Keep both drafts' })).toBeVisible();
  await conflictPage.getByRole('button', { name: 'Keep both drafts' }).click();
  await expect(first).toHaveValue(/ALPHA/);
  await expect(first).toHaveValue(/BETA/);
  await expect(second).toHaveValue(await first.inputValue());
});

test('recovers a pending draft after reload while another tab holds the storage lock', async ({
  context,
  page,
}) => {
  await page.goto(origin);
  const draft = page.getByLabel('draft');
  await draft.fill('baseline');
  const other = await context.newPage();
  await other.goto(origin);
  await expect(other.getByLabel('draft')).toHaveValue('baseline');
  const key = `try2at:lab-draft:${JSON.stringify(['learner', 'lab', 'note'])}`;
  await other.evaluate((lockName) => {
    const state = window as typeof window & { testHeld: boolean; testRelease: () => void };
    state.testHeld = false;
    const hold = new Promise<void>((resolve) => {
      state.testRelease = resolve;
    });
    void navigator.locks.request(lockName, async () => {
      state.testHeld = true;
      await hold;
    });
  }, `try2at:lab-draft:${key}`);
  await other.waitForFunction(() => (window as typeof window & { testHeld: boolean }).testHeld);
  await draft.fill('baseline plus unsaved');
  page.on('dialog', (dialog) => void dialog.accept());
  await page.reload();
  await expect(draft).toHaveValue('baseline plus unsaved');
  await other.evaluate(() => (window as typeof window & { testRelease: () => void }).testRelease());
  await expect(other.getByLabel('draft')).toHaveValue('baseline plus unsaved');
  await page.reload();
  await expect(draft).toHaveValue('baseline plus unsaved');
});

test('warns when the browser rejects storage and saves after a successful retry', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    (window as typeof window & { blockDraft: boolean }).blockDraft = true;
    Storage.prototype.setItem = function (key, value) {
      if (
        this === localStorage &&
        (window as typeof window & { blockDraft: boolean }).blockDraft &&
        key.startsWith('try2at:lab-draft:')
      ) {
        throw new DOMException('Storage is full', 'QuotaExceededError');
      }
      return original.call(this, key, value);
    };
  });
  await page.goto(origin);
  const draft = page.getByLabel('draft');
  await draft.fill('kept in memory');
  await expect(page.getByText('Storage unavailable')).toBeVisible();
  await expect(draft).toHaveValue('kept in memory');
  await page.evaluate(() => {
    (window as typeof window & { blockDraft: boolean }).blockDraft = false;
  });
  await draft.fill('saved after retry');
  await expect(page.getByText('Storage unavailable')).toBeHidden();
  await page.reload();
  await expect(draft).toHaveValue('saved after retry');
});

test('warns if the browser exposes Web Locks but refuses the lock request', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: { request: () => Promise.reject(new Error('Lock unavailable')) },
    });
  });
  await page.goto(origin);
  await page.getByLabel('draft').fill('single tab draft');
  await expect(page.getByText('Coordination unavailable')).toBeVisible();
  await expect(page.getByLabel('draft')).toHaveValue('single tab draft');
});

test('warns when Web Locks are unavailable for a writeup draft', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'locks', { configurable: true, value: undefined });
  });
  await page.goto(`${origin}?kind=writeup-content`);
  await expect(page.getByText('Coordination unavailable')).toBeVisible();
  await page.getByLabel('draft').fill('Draft for a single tab');
  await expect(page.getByLabel('draft')).toHaveValue('Draft for a single tab');
});
