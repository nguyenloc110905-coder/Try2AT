import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { build } from 'esbuild';
import { expect, test } from '@playwright/test';

let server: Server;
let origin: string;
type TestWindow = Window & { finishOld?: () => void };

test.beforeAll(async () => {
  const contents = `
    import React from 'react';
    import { createRoot } from 'react-dom/client';
    import { useApi } from './apps/web/lib/use-api';
    import { clearApiCache } from './apps/web/lib/api-cache';
    let count = 0;
    window.fetch = (url) => {
      if (location.search.includes('empty=1')) return Promise.resolve(new Response(null, { status: 204 }));
      if (location.search.includes('malformed=1')) return Promise.resolve(new Response('<html>Unavailable</html>', { status: 200, headers: { 'content-type': 'text/html' } }));
      if (location.search.includes('path=1')) {
        if (String(url).endsWith('/a')) return Promise.resolve(new Response('{"name":"A data"}', { status: 200, headers: { 'content-type': 'application/json' } }));
        return Promise.resolve(new Response('{"error":"unavailable"}', { status: 503, headers: { 'content-type': 'application/json' } }));
      }
      if (++count === 1) return new Promise(resolve => { window.finishOld = () => resolve(new Response('{"name":"Old data"}', { status: 200, headers: { 'content-type': 'application/json' } })); });
      return Promise.resolve(new Response('{"name":"New data"}', { status: 200, headers: { 'content-type': 'application/json' } }));
    };
    function App() {
      const [path, setPath] = React.useState('/a');
      const result = useApi(path);
      return <><button onClick={() => setPath('/b')}>Switch</button><button onClick={() => setPath('/a')}>Back</button><button onClick={() => setPath(null)}>Disable</button><button onClick={() => { clearApiCache(); void result.reload(); }}>Reload</button><p data-testid="data">{result.data?.name ?? ''}</p><p data-testid="error">{result.error?.message ?? ''}</p><p data-testid="loading">{String(result.loading)}</p></>;
    }
    createRoot(document.getElementById('root')).render(<App />);
  `;
  const result = await build({
    stdin: { contents, resolveDir: process.cwd(), loader: 'tsx' },
    alias: { '@': path.resolve('apps/web') },
    plugins: [
      {
        name: 'router-stub',
        setup(build) {
          build.onResolve({ filter: /^next\/navigation$/ }, () => ({
            path: 'router',
            namespace: 'test',
          }));
          build.onLoad({ filter: /.*/, namespace: 'test' }, () => ({
            contents: 'const router = { replace() {} }; export const useRouter = () => router;',
            loader: 'js',
          }));
        },
      },
    ],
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
test.afterAll(() => server.close());

test('switching to another path does not show the previous data if loading fails', async ({
  page,
}) => {
  await page.goto(`${origin}?path=1`);
  await expect(page.getByTestId('data')).toHaveText('A data');
  await page.getByRole('button', { name: 'Switch' }).click();
  await expect(page.getByTestId('error')).not.toBeEmpty();
  await expect(page.getByTestId('data')).toBeEmpty();
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByTestId('data')).toHaveText('A data');
  await expect(page.getByTestId('error')).toBeEmpty();
  await page.getByRole('button', { name: 'Disable' }).click();
  await expect(page.getByTestId('data')).toBeEmpty();
  await expect(page.getByTestId('loading')).toHaveText('false');
});

test('a late older response cannot replace newer data for the same path', async ({ page }) => {
  await page.goto(origin);
  await page.waitForFunction(() => typeof (window as TestWindow).finishOld === 'function');
  await page.getByRole('button', { name: 'Reload' }).click();
  await expect(page.getByTestId('data')).toHaveText('New data');
  await page.evaluate(() => (window as TestWindow).finishOld!());
  await page.waitForTimeout(200);
  await expect(page.getByTestId('data')).toHaveText('New data');
});

test('a valid 204 response is accepted while malformed success is reported', async ({ page }) => {
  await page.goto(`${origin}?empty=1`);
  await expect(page.getByTestId('loading')).toHaveText('false');
  await expect(page.getByTestId('error')).toBeEmpty();
  await page.goto(`${origin}?malformed=1`);
  await expect(page.getByTestId('error')).toContainText('response could not be verified');
});
