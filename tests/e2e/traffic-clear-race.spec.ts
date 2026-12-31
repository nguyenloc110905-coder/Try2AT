import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { build } from 'esbuild';
import { expect, test } from '@playwright/test';

let server: Server;
let origin: string;
type TestWindow = Window & {
  finishOldPoll?: () => void;
  finishOldClear?: () => void;
  finishedClear?: boolean;
  testStreams?: Array<{
    emit: (
      type: string,
      entry: { id: number; ts: number; method: string; path: string; status: number },
    ) => void;
    emitInit: (runId: string, path: string) => void;
  }>;
};

test.beforeAll(async () => {
  const contents = `
    import React from 'react';
    import { createRoot } from 'react-dom/client';
    import { useTrafficStream } from './apps/web/components/workspace/useTrafficStream';
    if (location.search.includes('sse=1')) {
      window.testStreams = [];
      window.EventSource = class {
        constructor() { this.listeners = {}; window.testStreams.push(this); }
        addEventListener(type, callback) { this.listeners[type] = callback; }
        close() {}
        emit(type, entry) { this.listeners[type]?.({ data: JSON.stringify({ entry, latestId: entry.id }) }); }
        emitInit(runId, path) { this.listeners.init?.({ data: JSON.stringify({ runId, latestId: 1, entries: [{ id: 1, ts: 1, method: 'GET', path, status: 200, durationMs: 1 }] }) }); }
      };
    } else window.EventSource = undefined;
    let polls = 0;
    window.fetch = (url) => {
      if (String(url).includes('/traffic/clear')) {
        const response = () => new Response(JSON.stringify({ ok: true, latestId: 1, ...(location.search.includes('changedclear=1') ? { runId: '22222222-2222-2222-2222-222222222222' } : {}) }), { status: location.search.includes('fail=1') ? 503 : 200, headers: { 'content-type': 'application/json' } });
        if (location.search.includes('slowclear=1')) return new Promise(resolve => { window.finishOldClear = () => resolve(response()); });
        return Promise.resolve(response());
      }
      if (location.search.includes('sameid=1')) {
        const old = ++polls === 1;
        return Promise.resolve(new Response(JSON.stringify({ entries: [{ id: 1, ts: old ? 1 : 2, method: 'GET', path: old ? '/before-restart' : '/after-restart', status: 200, durationMs: 1 }], latestId: 1, runId: old ? '11111111-1111-1111-1111-111111111111' : '22222222-2222-2222-2222-222222222222' }), { status: 200, headers: { 'content-type': 'application/json' } }));
      }
      if (location.search.includes('restart=1')) {
        const old = ++polls === 1;
        const e = (id, path) => ({ id, ts: old ? 1 : 2, method: 'GET', path, status: 200, durationMs: 1 });
        return Promise.resolve(new Response(JSON.stringify({ entries: old ? [e(1, '/before-restart'), e(2, '/before-restart-two')] : [e(1, '/after-restart')], latestId: old ? 2 : 1 }), { status: 200, headers: { 'content-type': 'application/json' } }));
      }
      if (++polls > 1) return Promise.resolve(new Response(JSON.stringify({ entries: [{ id: 2, ts: 2, method: 'GET', path: '/new-entry', status: 200, durationMs: 1 }], latestId: 2 }), { status: 200, headers: { 'content-type': 'application/json' } }));
      return new Promise(resolve => { window.finishOldPoll = () => resolve(new Response(JSON.stringify({ entries: [{ id: 1, ts: 1, method: 'GET', path: '/old-entry', status: 200, durationMs: 1 }], latestId: 1 }), { status: 200, headers: { 'content-type': 'application/json' } })); });
    };
    function App() {
      const [labId, setLabId] = React.useState('test');
      const traffic = useTrafficStream({ labId, launchable: true, isExamMode: false, onIframePathChange: () => {} });
      return <><button onClick={() => setLabId(id => id === 'test' ? 'other' : 'test')}>Switch lab</button><button onClick={() => void traffic.clearHistory().then(() => { window.finishedClear = true; })}>Clear</button><button onClick={() => traffic.resetLocalHistory()}>Reset</button><button onClick={() => traffic.toggleCapturePaused()}>Pause or resume</button><button onClick={() => void traffic.pollTraffic()}>Refresh</button><div data-testid="history">{traffic.history.map(e => e.path).join(',')}</div>{traffic.clearError && <div role="alert">{traffic.clearError}</div>}</>;
    }
    createRoot(document.getElementById('root')).render(<App />);
  `;
  const result = await build({
    stdin: { contents, resolveDir: process.cwd(), loader: 'tsx' },
    alias: { '@': path.resolve('apps/web') },
    bundle: true,
    write: false,
    format: 'iife',
    platform: 'browser',
    define: { 'process.env': '{}' },
  });
  server = createServer((req, res) => {
    if (req.url === '/bundle.js') {
      res.setHeader('content-type', 'application/javascript');
      res.end(result.outputFiles[0].text);
      return;
    }
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.end('<div id="root"></div><script src="/bundle.js"></script>');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

test('an old stream cannot restore history after clear but a new stream can add entries', async ({
  page,
}) => {
  await page.goto(`${origin}?sse=1`);
  await page.waitForFunction(() => ((window as TestWindow).testStreams?.length ?? 0) === 1);
  await page.getByRole('button', { name: 'Clear' }).click();
  await page.waitForFunction(() => ((window as TestWindow).testStreams?.length ?? 0) === 2);
  await page.evaluate(() => {
    const streams = (window as TestWindow).testStreams!;
    streams[0].emit('traffic', { id: 1, ts: 1, method: 'GET', path: '/old-entry', status: 200 });
    streams[1].emit('traffic', { id: 2, ts: 2, method: 'GET', path: '/new-entry', status: 200 });
  });
  await expect(page.getByTestId('history')).toHaveText('/new-entry');
});
test.afterAll(() => server.close());

test('a pending poll cannot override the first identified server run', async ({ page }) => {
  await page.goto(`${origin}?sse=1`);
  await page.waitForFunction(() => ((window as TestWindow).testStreams?.length ?? 0) === 1);
  await page.getByRole('button', { name: 'Refresh' }).click();
  await page.waitForFunction(() => typeof (window as TestWindow).finishOldPoll === 'function');
  await page.evaluate(() => (window as TestWindow).testStreams![0].emitInit('run-b', '/run-b'));
  await expect(page.getByTestId('history')).toHaveText('/run-b');
  await page.evaluate(() => (window as TestWindow).finishOldPoll!());
  await page.waitForTimeout(200);
  await expect(page.getByTestId('history')).toHaveText('/run-b');
});

test('an old poll cannot replace traffic after the server run changes', async ({ page }) => {
  await page.goto(`${origin}?sse=1`);
  await page.waitForFunction(() => ((window as TestWindow).testStreams?.length ?? 0) === 1);
  await page.evaluate(() => (window as TestWindow).testStreams![0].emitInit('run-a', '/run-a'));
  await expect(page.getByTestId('history')).toHaveText('/run-a');
  await page.getByRole('button', { name: 'Refresh' }).click();
  await page.waitForFunction(() => typeof (window as TestWindow).finishOldPoll === 'function');
  await page.evaluate(() => (window as TestWindow).testStreams![0].emitInit('run-b', '/run-b'));
  await expect(page.getByTestId('history')).toHaveText('/run-a,/run-b');
  await page.evaluate(() => (window as TestWindow).finishOldPoll!());
  await page.waitForTimeout(200);
  await expect(page.getByTestId('history')).toHaveText('/run-a,/run-b');
});

test('clear from another server run does not silently erase history', async ({ page }) => {
  await page.goto(`${origin}?sameid=1&changedclear=1`);
  await expect(page.getByTestId('history')).toHaveText('/before-restart');
  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(page.getByRole('alert')).toContainText('lab restarted during the clear');
  await expect(page.getByTestId('history')).toContainText('/before-restart');
});

test('a new server run with the same latest ID retains both requests', async ({ page }) => {
  await page.goto(`${origin}?sameid=1`);
  await expect(page.getByTestId('history')).toHaveText('/before-restart');
  await page.getByRole('button', { name: 'Refresh' }).click();
  await expect(page.getByTestId('history')).toHaveText('/before-restart,/after-restart');
});

test('a server restart with reused traffic IDs does not hide new requests', async ({ page }) => {
  await page.goto(`${origin}?restart=1`);
  await expect(page.getByTestId('history')).toContainText('/before-restart');
  await page.getByRole('button', { name: 'Refresh' }).click();
  await expect(page.getByTestId('history')).toContainText('/after-restart');
});

test('clear handles a lower sequence after the lab server restarts', async ({ page }) => {
  await page.goto(`${origin}?sse=1&slowclear=1`);
  await page.waitForFunction(() => ((window as TestWindow).testStreams?.length ?? 0) === 1);
  await page.evaluate(() =>
    (window as TestWindow).testStreams![0].emit('traffic', {
      id: 100,
      ts: 1,
      method: 'GET',
      path: '/before-restart',
      status: 200,
    }),
  );
  await expect(page.getByTestId('history')).toHaveText('/before-restart');
  await page.getByRole('button', { name: 'Clear' }).click();
  await page.waitForFunction(() => typeof (window as TestWindow).finishOldClear === 'function');
  await page.evaluate(() => (window as TestWindow).finishOldClear!());
  await page.waitForFunction(() => ((window as TestWindow).testStreams?.length ?? 0) === 2);
  await expect(page.getByTestId('history')).toBeEmpty();
  await page.evaluate(() =>
    (window as TestWindow).testStreams![1].emit('traffic', {
      id: 2,
      ts: 2,
      method: 'GET',
      path: '/after-restart',
      status: 200,
    }),
  );
  await expect(page.getByTestId('history')).toHaveText('/after-restart');
});

test('clear preserves newer events received before the clear response', async ({ page }) => {
  await page.goto(`${origin}?sse=1&slowclear=1`);
  await page.waitForFunction(() => ((window as TestWindow).testStreams?.length ?? 0) === 1);
  await page.getByRole('button', { name: 'Clear' }).click();
  await page.waitForFunction(() => typeof (window as TestWindow).finishOldClear === 'function');
  await page.evaluate(() => {
    const stream = (window as TestWindow).testStreams![0];
    stream.emit('traffic', { id: 1, ts: 1, method: 'GET', path: '/old-entry', status: 200 });
    stream.emit('traffic', { id: 2, ts: 2, method: 'GET', path: '/new-entry', status: 200 });
  });
  await expect(page.getByTestId('history')).toHaveText('/old-entry,/new-entry');
  await page.evaluate(() => (window as TestWindow).finishOldClear!());
  await page.waitForFunction(() => (window as TestWindow).finishedClear);
  await expect(page.getByTestId('history')).toHaveText('/new-entry');
});

test('late clear cannot overwrite traffic after reset', async ({ page }) => {
  await page.goto(`${origin}?slowclear=1`);
  await page.waitForFunction(() => typeof (window as TestWindow).finishOldPoll === 'function');
  await page.getByRole('button', { name: 'Clear' }).click();
  await page.waitForFunction(() => typeof (window as TestWindow).finishOldClear === 'function');
  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(page.getByTestId('history')).toHaveText('/new-entry');
  await page.evaluate(() => (window as TestWindow).finishOldClear!());
  await page.waitForFunction(() => (window as TestWindow).finishedClear);
  await expect(page.getByTestId('history')).toHaveText('/new-entry');
});

test('late clear from an earlier visit does not clear the reopened lab', async ({ page }) => {
  await page.goto(`${origin}?slowclear=1`);
  await page.waitForFunction(() => typeof (window as TestWindow).finishOldPoll === 'function');
  await page.getByRole('button', { name: 'Clear' }).click();
  await page.waitForFunction(() => typeof (window as TestWindow).finishOldClear === 'function');
  await page.getByRole('button', { name: 'Switch lab' }).click();
  await expect(page.getByTestId('history')).toHaveText('/new-entry');
  await page.getByRole('button', { name: 'Switch lab' }).click();
  await expect(page.getByTestId('history')).toHaveText('/new-entry');
  await page.evaluate(() => (window as TestWindow).finishOldClear!());
  await page.waitForFunction(() => (window as TestWindow).finishedClear);
  await expect(page.getByTestId('history')).toHaveText('/new-entry');
});

test('switching labs ignores an earlier lab response', async ({ page }) => {
  await page.goto(origin);
  await page.waitForFunction(() => typeof (window as TestWindow).finishOldPoll === 'function');
  await page.getByRole('button', { name: 'Switch lab' }).click();
  await expect(page.getByTestId('history')).toHaveText('/new-entry');
  await page.evaluate(() => (window as TestWindow).finishOldPoll!());
  await page.waitForTimeout(200);
  await expect(page.getByTestId('history')).toHaveText('/new-entry');
});

test('a poll started before pause cannot change the paused list', async ({ page }) => {
  await page.goto(origin);
  await page.waitForFunction(() => typeof (window as TestWindow).finishOldPoll === 'function');
  await page.getByRole('button', { name: 'Pause or resume' }).click();
  await page.evaluate(() => (window as TestWindow).finishOldPoll!());
  await page.waitForTimeout(200);
  await expect(page.getByTestId('history')).toBeEmpty();
  await page.getByRole('button', { name: 'Refresh' }).click();
  await page.waitForTimeout(200);
  await expect(page.getByTestId('history')).toBeEmpty();
  await page.getByRole('button', { name: 'Pause or resume' }).click();
  await expect(page.getByTestId('history')).toHaveText('/new-entry');
});

test('resume starts a fresh poll even if the old one is still waiting', async ({ page }) => {
  await page.goto(origin);
  await page.waitForFunction(() => typeof (window as TestWindow).finishOldPoll === 'function');
  await page.getByRole('button', { name: 'Pause or resume' }).click();
  await page.getByRole('button', { name: 'Pause or resume' }).click();
  await expect(page.getByTestId('history')).toHaveText('/new-entry');
  await page.evaluate(() => (window as TestWindow).finishOldPoll!());
  await page.waitForTimeout(200);
  await expect(page.getByTestId('history')).toHaveText('/new-entry');
});

test('a response started before clearing cannot restore old history', async ({ page }) => {
  page.on('pageerror', (error) => console.error('Test page error:', error.message));
  await page.goto(origin);
  await page.waitForFunction(
    () => typeof (window as TestWindow).finishOldPoll === 'function',
    null,
    { timeout: 5000 },
  );
  await page.getByRole('button', { name: 'Clear' }).click();
  await page.waitForFunction(() => (window as TestWindow).finishedClear);
  await page.evaluate(() => (window as TestWindow).finishOldPoll!());
  await page.waitForTimeout(200);
  await expect(page.getByTestId('history')).toHaveText('/new-entry');
});

test('a failed clear leaves existing history visible', async ({ page }) => {
  await page.goto(`${origin}?fail=1`);
  await page.waitForFunction(() => typeof (window as TestWindow).finishOldPoll === 'function');
  await page.evaluate(() => (window as TestWindow).finishOldPoll!());
  await expect(page.getByTestId('history')).toHaveText('/old-entry');
  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(page.getByRole('alert')).toContainText('Could not clear traffic');
  await expect(page.getByTestId('history')).toHaveText('/old-entry');
});

test('a delayed response from before reset is ignored', async ({ page }) => {
  await page.goto(origin);
  await page.waitForFunction(() => typeof (window as TestWindow).finishOldPoll === 'function');
  await page.getByRole('button', { name: 'Reset' }).click();
  await page.evaluate(() => (window as TestWindow).finishOldPoll!());
  await page.waitForTimeout(200);
  await expect(page.getByTestId('history')).toHaveText('/new-entry');
});
