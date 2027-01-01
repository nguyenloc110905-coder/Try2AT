import { expect, test, type Page } from '@playwright/test';

test.beforeEach(() => {
  test.skip(
    !process.env.E2E_DRAFT_A || !process.env.E2E_DRAFT_B,
    'Set E2E_DRAFT_A and E2E_DRAFT_B to two disposable local learner codes.',
  );
});

async function signIn(page: Page, code: string) {
  await page.goto('/login');
  const tab = page.getByRole('tab', { name: 'Access Code' });
  await expect(tab).toBeVisible();
  await tab.click();
  await page.getByLabel('Access / Invite Code').fill(code);
  await page.getByRole('button', { name: /^Sign in( with Access Code)?$/ }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

test('negative quantity Workbench sample works before and after reset', async ({ page }) => {
  test.setTimeout(60_000);
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
  });
  await page.goto('/labs/ch01-negative-quantity/workspace');
  const frame = page.frameLocator('iframe[title^="Live lab target:"]');
  async function runSample() {
    await page.getByLabel('Target application path').fill('/workbench');
    await page.getByRole('button', { name: 'Go', exact: true }).click();
    await frame.getByRole('button', { name: 'Order a hoodie' }).click();
    await expect(frame.locator('#wb-body')).toHaveValue(
      '{"lines":[{"item":"hoodie","quantity":1}]}',
    );
    await frame.getByRole('button', { name: 'Send request', exact: true }).click();
    await expect(frame.locator('#wb-out')).toContainText('"total": 45');
  }
  await runSample();
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await page.getByRole('button', { name: 'Reset lab', exact: true }).click();
  await runSample();
  await frame.locator('#wb-body').fill(
    JSON.stringify({
      lines: [
        { item: 'console', quantity: 1 },
        { item: 'hoodie', quantity: -9 },
      ],
    }),
  );
  await frame.getByRole('button', { name: 'Send request', exact: true }).click();
  await expect(frame.locator('#wb-out')).toContainText('"total": 95');
  await expect(frame.locator('#wb-out')).toContainText('"activationKey"');
});

test('negative quantity lab sample and goal agree with the brief', async ({ page }) => {
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
  });
  const lab = 'ch01-negative-quantity';
  await page.goto(`/labs/${lab}/workspace`);
  const execute = async (lines: Array<{ item: string; quantity: number }>) =>
    page.evaluate(
      async ({ lab, lines }) => {
        const res = await fetch(`/api/labs/${lab}/proxy`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
          body: JSON.stringify({
            method: 'POST',
            path: '/api/quick-order',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ lines }),
          }),
        });
        return res.json();
      },
      { lab, lines },
    );
  const sample = await execute([{ item: 'hoodie', quantity: 1 }]);
  expect(sample.response.status).toBe(200);
  expect(JSON.parse(sample.response.body)).toMatchObject({ accepted: true, total: 45 });
  const fullPrice = await execute([{ item: 'console', quantity: 1 }]);
  expect(fullPrice.response.status).toBe(402);
  const goal = await execute([
    { item: 'console', quantity: 1 },
    { item: 'hoodie', quantity: -9 },
  ]);
  expect(goal.response.status).toBe(200);
  const result = JSON.parse(goal.response.body);
  expect(result).toMatchObject({ accepted: true, total: 95 });
  expect(result.activationKey).toBeTruthy();
});

test('Traffic resumes while its previous request is still pending', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'EventSource', { value: undefined });
  });
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
  });
  const lab = 'ch01-negative-quantity';
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let calls = 0;
  await page.route(`**/api/labs/${lab}/traffic*`, async (route) => {
    const request = ++calls;
    if (request === 1) await gate;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, labId: lab, latestId: 0, entries: [] }),
    });
  });
  await page.goto(`/labs/${lab}/workspace`);
  await page.getByRole('tab', { name: /Traffic/i }).click();
  await expect.poll(() => calls).toBeGreaterThanOrEqual(1);
  await page.getByRole('button', { name: /Pause/ }).click();
  await page.getByRole('button', { name: /Resume/ }).click();
  await expect.poll(() => calls).toBeGreaterThanOrEqual(2);
  await expect(page.getByTitle('Live traffic polling fallback active')).toBeVisible();
  release();
});

test('Traffic shows unavailable for a lab that cannot launch', async ({ page }) => {
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
  });
  const lab = 'ch01-negative-quantity';
  await page.route(`**/api/labs/${lab}`, async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    await route.fulfill({ response, json: { ...data, launchable: false } });
  });
  await page.goto(`/labs/${lab}/workspace`);
  await page.getByRole('tab', { name: /Traffic/i }).click();
  await expect(page.getByText('Traffic unavailable', { exact: true })).toHaveCount(2);
  await expect(page.getByText('Traffic unavailable', { exact: true }).first()).toHaveClass(
    /pausedPill/,
  );
  await expect(page.getByText('Traffic unavailable', { exact: true }).last()).toHaveClass(
    /pausedPill/,
  );
  await expect(page.getByText('Connecting…', { exact: true })).toHaveCount(0);
});

test('lab details reports when copying the lab link fails', async ({ page }) => {
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    localStorage.setItem(`try2at:tour:lab:${me.id}`, '1');
    localStorage.setItem(`try2at:tour:lab-link:${me.id}`, '1');
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
  });
  const lab = 'ch01-negative-quantity';
  await page.route(`**/api/labs/${lab}/instance`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        labId: lab,
        status: 'running',
        launchable: true,
        url: 'http://example.test/lab',
      }),
    }),
  );
  await page.route(`**/api/labs/${lab}/reset`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, runtimeReset: false }),
    }),
  );
  await page.goto(`/labs/${lab}`);
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await page.getByRole('button', { name: 'Reset lab', exact: true }).click();
  await expect(page.getByText('The lab was not reset.')).toBeVisible();
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: () => Promise.reject(new Error('denied')) },
    }),
  );
  await page.getByRole('button', { name: /Copy URL/ }).click();
  await expect(page.getByText('Could not copy the lab link.', { exact: false })).toBeVisible();
  await expect(page.getByText('The lab was not reset.')).toBeVisible();
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: () => Promise.resolve() },
    }),
  );
  await page.getByRole('button', { name: /Copy URL/ }).click();
  await expect(page.getByText('Could not copy the lab link.', { exact: false })).toHaveCount(0);
  await expect(page.getByText('The lab was not reset.')).toBeVisible();
});

test('Traffic does not say live before its first poll completes', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'EventSource', { value: undefined });
  });
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
  });
  const lab = 'ch01-negative-quantity';
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(`**/api/labs/${lab}/traffic*`, async (route) => {
    await gate;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, labId: lab, latestId: 0, entries: [] }),
    });
  });
  await page.goto(`/labs/${lab}/workspace`);
  await page.getByRole('tab', { name: /Traffic/i }).click();
  await expect(page.getByText('Connecting…', { exact: true })).toHaveCount(2);
  release();
  await expect(page.getByTitle('Live traffic polling fallback active')).toBeVisible();
});

test('Traffic reports polling failures and recovers', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'EventSource', { value: undefined });
  });
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
  });
  const lab = 'ch01-negative-quantity';
  let failed = true;
  await page.route(`**/api/labs/${lab}/traffic*`, (route) =>
    route.fulfill({
      status: failed ? 503 : 200,
      contentType: 'application/json',
      body: JSON.stringify(
        failed ? { error: 'unavailable' } : { ok: true, labId: lab, latestId: 0, entries: [] },
      ),
    }),
  );
  await page.clock.install();
  await page.goto(`/labs/${lab}/workspace`);
  await page.getByRole('tab', { name: /Traffic/i }).click();
  await expect(page.getByText('Traffic may be out of date.', { exact: false })).toBeVisible();
  await expect(page.getByText('Updates unavailable')).toHaveCount(2);
  failed = false;
  await page.clock.fastForward(4_000);
  await expect(page.getByText('Traffic may be out of date.', { exact: false })).toHaveCount(0);
});

test('Traffic does not silently replace a selected request that ages out', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'EventSource', { value: undefined });
  });
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
  });
  const lab = 'ch01-negative-quantity';
  let rotated = false;
  const entry = (id: number) => ({
    id,
    ts: Date.now(),
    method: 'GET',
    path: `/entry-${id}`,
    httpVersion: '1.1',
    source: 'target',
    requestHeaders: {},
    requestBody: '',
    requestTruncated: false,
    status: 200,
    statusText: 'OK',
    responseHeaders: {},
    responseBody: 'ok',
    responseLength: 2,
    responseTruncated: false,
    contentType: 'text/plain',
    durationMs: 1,
    rawRequest: `GET /entry-${id} HTTP/1.1`,
    rawResponse: 'HTTP/1.1 200 OK',
  });
  await page.route(`**/api/labs/${lab}/traffic*`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        labId: lab,
        latestId: rotated ? 201 : 1,
        entries: rotated ? Array.from({ length: 200 }, (_, i) => entry(i + 2)) : [entry(1)],
      }),
    }),
  );
  await page.clock.install();
  await page.goto(`/labs/${lab}/workspace`);
  await page.getByRole('tab', { name: /Traffic/i }).click();
  await expect(page.getByText('GET /entry-1 HTTP/1.1')).toBeVisible();
  rotated = true;
  await page.clock.fastForward(4_000);
  await expect(
    page.getByText('The selected request is no longer in the recent traffic list.', {
      exact: false,
    }),
  ).toBeVisible();
  await expect(page.getByText('GET /entry-201 HTTP/1.1')).toHaveCount(0);
});

test('HTTP history reports failed copies and confirms a successful retry', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'EventSource', { value: undefined });
  });
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
  });
  const lab = 'ch01-negative-quantity';
  const syntheticFlag = ['FLAG', '{', 'sample_test_123', '}'].join('');
  await page.route(`**/api/labs/${lab}/traffic*`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        labId: lab,
        latestId: 2,
        entries: [
          {
            id: 1,
            ts: Date.now(),
            method: 'GET',
            path: '/copy-test',
            httpVersion: '1.1',
            source: 'target',
            requestHeaders: {},
            requestBody: '',
            requestTruncated: false,
            status: 200,
            statusText: 'OK',
            responseHeaders: {},
            responseBody: syntheticFlag,
            responseLength: 5,
            responseTruncated: false,
            contentType: 'text/plain',
            durationMs: 1,
            rawRequest: 'GET /copy-test HTTP/1.1',
            rawResponse: `HTTP/1.1 200 OK\n\n${syntheticFlag}`,
          },
        ].flatMap((item) => [
          item,
          { ...item, id: 2, path: '/another', rawRequest: 'GET /another HTTP/1.1' },
        ]),
      }),
    }),
  );
  await page.goto(`/labs/${lab}/workspace`);
  await page.getByRole('tab', { name: /Traffic/i }).click();
  await expect(page.getByText('/copy-test').first()).toBeVisible();
  await page.getByRole('button', { name: 'Inspect request #1: GET /copy-test' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('GET /copy-test HTTP/1.1')).toBeVisible();
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: () => Promise.reject(new Error('denied')) },
    }),
  );
  const copies = page.getByRole('button', { name: 'Copy', exact: true });
  const copy = copies.nth(1);
  await copy.click();
  await expect(page.getByText('Could not copy. Select and copy the text manually.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Copied/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Response', exact: true }).click();
  await copies.nth(1).click();
  await expect(page.getByText('Could not copy. Select and copy the text manually.')).toBeVisible();
  await copies.first().click();
  await expect(page.getByRole('button', { name: /Copied/ })).toHaveCount(0);
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: () => Promise.resolve() },
    }),
  );
  await copies.nth(1).click();
  await expect(page.getByRole('button', { name: /Copied/ })).toBeVisible();
});

test('Cipher marks output as earlier after the input changes', async ({ page }) => {
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
  });
  await page.goto('/labs/ch01-negative-quantity/workspace');
  await page.getByRole('tab', { name: /Cipher/i }).click();
  await page.getByLabel('Decoder input').fill('hello');
  await page.getByRole('button', { name: 'Base64 Encode' }).click();
  await page.getByLabel('Decoder input').fill('other');
  await expect(
    page.getByText('Input changed. The output shown is from an earlier operation.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Base64 Encode' }).click();
  await expect(
    page.getByText('Input changed. The output shown is from an earlier operation.'),
  ).toHaveCount(0);
});

test('Cipher identifies the previous output when a transform fails', async ({ page }) => {
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
  });
  await page.goto('/labs/ch01-negative-quantity/workspace');
  await page.getByRole('tab', { name: /Cipher/i }).click();
  await page.getByLabel('Decoder input').fill('hello');
  await page.getByRole('button', { name: 'Base64 Encode' }).click();
  await expect(page.getByLabel('Decoder output')).toHaveValue('aGVsbG8=');
  await page.getByLabel('Decoder input').fill('xyz');
  await page.getByRole('button', { name: 'Hex Decode' }).click();
  await expect(
    page.getByRole('region', { name: 'Security workbench' }).getByRole('alert'),
  ).toContainText('output shown is from an earlier operation');
  await expect(page.getByLabel('Decoder output')).toHaveValue('aGVsbG8=');
  await page.getByRole('button', { name: 'Use Output' }).click();
  await expect(page.getByLabel('Decoder input')).toHaveValue('aGVsbG8=');
  await expect(
    page.getByRole('region', { name: 'Security workbench' }).getByRole('alert'),
  ).toHaveCount(0);
});

test('Cipher reports clipboard failure and can retry', async ({ page }) => {
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
  });
  await page.goto('/labs/ch01-negative-quantity/workspace');
  await page.getByRole('tab', { name: /Cipher/i }).click();
  await page.getByLabel('Decoder input').fill('hello');
  await page.getByRole('button', { name: 'Base64 Encode' }).click();
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: () => Promise.reject(new Error('denied')) },
    }),
  );
  await page.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect(
    page.getByRole('alert').getByText('Could not copy the output.', { exact: false }),
  ).toBeVisible();
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: () => Promise.resolve() },
    }),
  );
  await page.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect(page.getByRole('button', { name: /Copied/ })).toBeVisible();
});

test('Echo keeps the selected details when older arrivals roll off the list', async ({ page }) => {
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
  });
  const lab = 'ch01-negative-quantity';
  let rotated = false;
  await page.route(`**/api/labs/${lab}/proxy`, (route) => {
    if (route.request().postDataJSON()?.path !== '/__echo') return route.continue();
    const pings = rotated
      ? [{ kind: 'http', host: 'new.echo.test', detail: 'new request detail', at: 2 }]
      : [{ kind: 'http', host: 'old.echo.test', detail: 'old request detail', at: 1 }];
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        response: { status: 200, body: JSON.stringify({ address: 'echo.test', pings }) },
      }),
    });
  });
  await page.goto(`/labs/${lab}/workspace`);
  await page.getByRole('tab', { name: /Echo/i }).click();
  const arrival = page.getByRole('button', { name: 'View http arrival for old.echo.test' });
  await arrival.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('pre').filter({ hasText: 'old request detail' })).toBeVisible();
  rotated = true;
  await page.getByRole('button', { name: 'Listen now' }).click();
  await expect(page.getByRole('row', { name: /new\.echo\.test/ })).toBeVisible();
  await expect(page.locator('pre').filter({ hasText: 'old request detail' })).toBeVisible();
  await page
    .getByRole('row', { name: /new\.echo\.test/ })
    .getByText('new request detail')
    .click();
  await expect(page.locator('pre').filter({ hasText: 'new request detail' })).toBeVisible();
});

test('Echo reports an invalid listener response without claiming silence', async ({ page }) => {
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
  });
  const lab = 'ch01-negative-quantity';
  let valid = false;
  await page.route(`**/api/labs/${lab}/proxy`, (route) => {
    if (route.request().postDataJSON()?.path !== '/__echo') return route.continue();
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        response: {
          status: 200,
          body: JSON.stringify(valid ? { address: 'ok.echo.test', pings: [] } : { address: 'bad' }),
        },
      }),
    });
  });
  await page.goto(`/labs/${lab}/workspace`);
  await page.getByRole('tab', { name: /Echo/i }).click();
  await expect(
    page.getByRole('alert').getByText('invalid response', { exact: false }),
  ).toBeVisible();
  await expect(page.getByText('Silence so far', { exact: false })).toHaveCount(0);
  valid = true;
  await page.getByRole('button', { name: 'Listen now' }).click();
  await expect(page.getByText('ok.echo.test')).toBeVisible();
  await expect(page.getByText('Silence so far', { exact: false })).toBeVisible();
});

test('Echo can retry when a previous check said it was unavailable', async ({ page }) => {
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
  });
  const lab = 'ch01-negative-quantity';
  let available = false;
  await page.route(`**/api/labs/${lab}/proxy`, (route) => {
    if (route.request().postDataJSON()?.path !== '/__echo') return route.continue();
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        response: {
          status: available ? 200 : 404,
          body: available ? JSON.stringify({ address: 'recovered.echo.test', pings: [] }) : '',
        },
      }),
    });
  });
  await page.goto(`/labs/${lab}/workspace`);
  await page.getByRole('tab', { name: /Echo/i }).click();
  await expect(page.getByRole('button', { name: 'Check again' })).toBeVisible();
  available = true;
  await page.getByRole('button', { name: 'Check again' }).click();
  await expect(page.getByText('recovered.echo.test')).toBeVisible();
});

test('Echo does not carry the previous lab address into another lab', async ({ page }) => {
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
    localStorage.setItem(`try2at:tour:lab:${me.id}`, '1');
    localStorage.setItem(`try2at:tour:lab-link:${me.id}`, '1');
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
  });
  const first = 'ch01-negative-quantity';
  const second = 'ch01-orders-idor';
  await page.route('**/api/labs/*/proxy', async (route) => {
    if (route.request().postDataJSON()?.path !== '/__echo') return route.continue();
    const address = route.request().url().includes(first) ? 'first.echo.test' : 'second.echo.test';
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        response: { status: 200, body: JSON.stringify({ address, pings: [] }) },
      }),
    });
  });
  await page.goto(`/labs/${first}/workspace`);
  await page.getByRole('tab', { name: /Echo/i }).click();
  await expect(page.getByText('first.echo.test')).toBeVisible();
  await page.getByRole('link', { name: /Lab/ }).first().click();
  await page.getByRole('link', { name: 'All labs' }).first().click();
  await page.locator(`a[href*="/labs/${second}"]`).first().click();
  await page.getByRole('link', { name: 'Access the lab' }).click();
  await expect(page.getByText('first.echo.test')).toHaveCount(0);
  await page.getByRole('tab', { name: /Echo/i }).click();
  await expect(page.getByText('second.echo.test')).toBeVisible();
});

test('Echo ignores an older listener response after a newer check', async ({ page }) => {
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
  });
  const lab = 'ch01-negative-quantity';
  let releaseOld!: () => void;
  const oldResponse = new Promise<void>((resolve) => {
    releaseOld = resolve;
  });
  let count = 0;
  let oldDelivered = false;
  await page.route(`**/api/labs/${lab}/proxy`, async (route) => {
    if (route.request().postDataJSON()?.path !== '/__echo') return route.continue();
    count++;
    if (count === 1) {
      await oldResponse;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ response: { status: 404, body: '' } }),
      });
      oldDelivered = true;
      return;
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        response: { status: 200, body: JSON.stringify({ address: 'new.echo.test', pings: [] }) },
      }),
    });
  });
  await page.goto(`/labs/${lab}/workspace`);
  await page.getByRole('tab', { name: /Echo/i }).click();
  await expect.poll(() => count).toBeGreaterThanOrEqual(1);
  await page.getByRole('button', { name: 'Listen now' }).click();
  await expect(page.getByText('new.echo.test')).toBeVisible();
  releaseOld();
  await expect.poll(() => oldDelivered).toBe(true);
  await expect(
    page.getByText('Nothing in this lab calls out to other servers', { exact: false }),
  ).toHaveCount(0);
  await expect(page.getByText('new.echo.test')).toBeVisible();
});

test('Echo reports clipboard failure and only confirms successful copy', async ({ page }) => {
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
  });
  const lab = 'ch01-negative-quantity';
  await page.route(`**/api/labs/${lab}/proxy`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        response: { status: 200, body: JSON.stringify({ address: 'echo.test', pings: [] }) },
      }),
    }),
  );
  await page.goto(`/labs/${lab}/workspace`);
  await page.getByRole('tab', { name: /Echo/i }).click();
  await expect(page.getByText('echo.test')).toBeVisible();
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: () => Promise.reject(new Error('denied')) },
    }),
  );
  await page.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect(
    page.getByRole('alert').getByText('Could not copy the address.', { exact: false }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copied', exact: true })).toHaveCount(0);
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: () => Promise.resolve() },
    }),
  );
  await page.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Copied', exact: true })).toBeVisible();
});

test('a failed sign-out stays visible and can be retried', async ({ page }) => {
  test.setTimeout(60_000);
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.goto('/home');
  await page.route('**/api/logout', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'unavailable' }),
    }),
  );
  await page.getByRole('button', { name: 'Open account menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page.getByText('Sign-out could not be confirmed', { exact: false })).toBeVisible();
  await expect(page).toHaveURL(/\/home/);
  expect(await page.evaluate(async () => (await fetch('/api/me')).status)).toBe(200);
  await page.unroute('**/api/logout');
  await page.getByRole('button', { name: 'Open account menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).not.toHaveURL(/\/home/);
  expect(await page.evaluate(async () => (await fetch('/api/me')).status)).toBe(401);
});

test('sign-out can be retried after the server acts but its response fails', async ({ page }) => {
  test.setTimeout(60_000);
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.goto('/home');
  await page.route('**/api/logout', async (route) => {
    await route.fetch();
    await route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: '{"error":"unavailable"}',
    });
  });
  await page.getByRole('button', { name: 'Open account menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page.getByText('Sign-out could not be confirmed', { exact: false })).toBeVisible();
  await page.unroute('**/api/logout');
  await page.getByRole('button', { name: 'Open account menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).not.toHaveURL(/\/home/);
  expect(await page.evaluate(async () => (await fetch('/api/me')).status)).toBe(401);
});

test('an unreadable sign-out response still makes other tabs verify the session', async ({
  page,
  context,
}) => {
  test.setTimeout(60_000);
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
  });
  await page.goto('/labs/ch01-negative-quantity/workspace');
  await page.getByLabel('Scratchpad notes').fill('Private text before sign-out');
  const second = await context.newPage();
  await second.goto('/home');
  await second.route('**/api/logout', async (route) => {
    await route.fetch();
    await route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<html>Unavailable</html>',
    });
  });
  await second.getByRole('button', { name: 'Open account menu' }).click();
  await second.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(second.getByText('Sign-out could not be confirmed', { exact: false })).toBeVisible();
  await expect(page.getByLabel('Scratchpad notes')).toHaveCount(0);
});

test('a checklist storage failure is visible and the learner can retry', async ({ page }) => {
  test.setTimeout(60_000);
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    (window as Window & { allowTaskStorage?: boolean }).allowTaskStorage = false;
    Storage.prototype.setItem = function (key, value) {
      if (
        key.includes('"tasks"') &&
        !(window as Window & { allowTaskStorage?: boolean }).allowTaskStorage
      ) {
        throw new DOMException('Storage full', 'QuotaExceededError');
      }
      return original.call(this, key, value);
    };
  });
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
  });
  await page.goto('/labs/ch01-negative-quantity/workspace');
  const checkbox = page.getByLabel('Lab task checklist').getByRole('checkbox').first();
  await checkbox.check();
  await expect(
    page.getByText('Checklist changes could not be saved', { exact: false }),
  ).toBeVisible();
  await page.evaluate(() => {
    (window as Window & { allowTaskStorage?: boolean }).allowTaskStorage = true;
  });
  await checkbox.uncheck();
  await checkbox.check();
  await expect(
    page.getByText('Checklist changes could not be saved', { exact: false }),
  ).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel('Lab task checklist').getByRole('checkbox').first()).toBeChecked();
});

test('checklist warns when cross-tab coordination is unavailable', async ({ page }) => {
  test.setTimeout(60_000);
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'locks', { configurable: true, value: undefined }),
  );
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
  });
  await page.goto('/labs/ch01-negative-quantity/workspace');
  await expect(
    page.getByText('Checklist changes in different tabs may overwrite each other.', {
      exact: false,
    }),
  ).toBeVisible();
});

test('concurrent checklist changes are preserved in both workspace tabs', async ({
  page,
  context,
}) => {
  test.setTimeout(90_000);
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  const userId = await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
    return me.id as string;
  });
  const lab = 'ch01-negative-quantity';
  const key = `try2at:lab-draft:${JSON.stringify([userId, lab, 'tasks'])}`;
  await page.goto(`/labs/${lab}/workspace`);
  const second = await context.newPage();
  await second.goto(`/labs/${lab}/workspace`);
  const firstTasks = page.getByLabel('Lab task checklist').getByRole('checkbox');
  const secondTasks = second.getByLabel('Lab task checklist').getByRole('checkbox');
  await expect(firstTasks.first()).toBeEnabled();
  await expect(secondTasks.first()).toBeEnabled();
  await page.evaluate((name) => {
    const state = window as Window & { held?: boolean; release?: () => void };
    const hold = new Promise<void>((resolve) => {
      state.release = resolve;
    });
    void navigator.locks.request(name, async () => {
      state.held = true;
      await hold;
    });
  }, `try2at:lab-draft:${key}`);
  await page.waitForFunction(() => (window as Window & { held?: boolean }).held);
  await firstTasks.nth(0).check();
  await secondTasks.nth(1).check();
  await page.evaluate(() => (window as Window & { release?: () => void }).release!());
  await expect
    .poll(() => page.evaluate((name) => localStorage.getItem(name), key))
    .toBe('[true,true,false,false]');
  await expect(firstTasks.nth(0)).toBeChecked();
  await expect(firstTasks.nth(1)).toBeChecked();
  await expect(secondTasks.nth(0)).toBeChecked();
  await expect(secondTasks.nth(1)).toBeChecked();
});

test('Forge reports when its editor cannot be saved in this browser session', async ({ page }) => {
  test.setTimeout(60_000);
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    (window as Window & { allowForgeStorage?: boolean }).allowForgeStorage = false;
    Storage.prototype.setItem = function (key, value) {
      if (
        this === window.sessionStorage &&
        key.startsWith('try2at:workspace:') &&
        !(window as Window & { allowForgeStorage?: boolean }).allowForgeStorage
      ) {
        throw new DOMException('Storage full', 'QuotaExceededError');
      }
      return original.call(this, key, value);
    };
  });
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
  });
  await page.goto('/labs/ch01-negative-quantity/workspace');
  await page.getByRole('tab', { name: /Forge/i }).click();
  const request = 'GET / HTTP/1.1\nAccept: text/plain\n\n';
  await page.getByLabel('Raw HTTP request editor').fill(request);
  await expect(page.getByText('Forge changes could not be saved', { exact: false })).toBeVisible();
  await page.evaluate(() => {
    (window as Window & { allowForgeStorage?: boolean }).allowForgeStorage = true;
  });
  await page.getByRole('button', { name: 'Retry saving' }).click();
  await expect(page.getByText('Forge changes could not be saved', { exact: false })).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel('Raw HTTP request editor')).toHaveValue(request);
});

test('workspace waits for the learner account before enabling editor changes', async ({ page }) => {
  test.setTimeout(60_000);
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
  });
  let release!: () => void;
  const waitForRelease = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requested = false;
  await page.route('**/api/me', async (route) => {
    requested = true;
    const response = await route.fetch();
    await waitForRelease;
    await route.fulfill({ response });
  });
  await page.goto('/labs/ch01-negative-quantity/workspace');
  await expect.poll(() => requested).toBe(true);
  try {
    await expect(page.getByRole('status', { name: 'Loading learner account' })).toBeVisible();
    await expect(page.getByLabel('Raw HTTP request editor')).toHaveCount(0);
  } finally {
    release();
  }
  await page.getByRole('tab', { name: /Forge/i }).click();
  await page.getByLabel('Raw HTTP request editor').fill('GET / HTTP/1.1\nAccept: text/plain\n\n');
  await page.reload();
  await expect(page.getByLabel('Raw HTTP request editor')).toHaveValue(
    'GET / HTTP/1.1\nAccept: text/plain\n\n',
  );
});

test('keyboard focus does not move into navigation hidden behind the fullscreen workspace', async ({
  page,
  context,
}) => {
  test.setTimeout(60_000);
  context.setDefaultTimeout(12_000);
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
    localStorage.setItem(`try2at:tour:lab:${me.id}`, '1');
    localStorage.setItem(`try2at:tour:lab-link:${me.id}`, '1');
  });
  await page.goto('/labs/ch01-negative-quantity/workspace');
  await page.getByRole('link', { name: '← Lab' }).focus();
  await page.keyboard.press('Shift+Tab');
  expect(
    await page.evaluate(() => Boolean(document.activeElement?.closest('header.nav, footer'))),
  ).toBe(false);
  await expect(page.getByRole('button', { name: 'Open account menu' })).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('link', { name: '← Lab' }).focus();
  await page.keyboard.press('Shift+Tab');
  expect(
    await page.evaluate(() => Boolean(document.activeElement?.closest('header.nav, footer'))),
  ).toBe(false);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: '← Lab' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Open navigation menu' })).toBeVisible();
  await page.getByRole('button', { name: 'Open navigation menu' }).click();
  await expect(page.getByRole('button', { name: 'Close navigation menu' })).toBeVisible();
});

test('workspace lets the learner retry when account loading fails', async ({ page }) => {
  test.setTimeout(60_000);
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
  });
  await page.route('**/api/me', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: '{"error":"unavailable"}',
    }),
  );
  await page.goto('/labs/ch01-negative-quantity/workspace');
  await expect(page.getByRole('button', { name: 'Retry account' })).toBeVisible();
  await expect(page.getByLabel('Raw HTTP request editor')).toHaveCount(0);
  await page.unroute('**/api/me');
  await page.getByRole('button', { name: 'Retry account' }).click();
  await page.getByRole('tab', { name: /Forge/i }).click();
  await expect(page.getByLabel('Raw HTTP request editor')).toBeVisible();
});

test('a temporary Forge read failure does not overwrite an existing draft', async ({ page }) => {
  test.setTimeout(60_000);
  await page.addInitScript(() => {
    const original = Storage.prototype.getItem;
    (window as Window & { allowForgeRead?: boolean }).allowForgeRead = false;
    Storage.prototype.getItem = function (key) {
      if (
        this === window.sessionStorage &&
        key.endsWith(':forge-raw') &&
        !(window as Window & { allowForgeRead?: boolean }).allowForgeRead
      ) {
        throw new DOMException('Storage unavailable', 'SecurityError');
      }
      return original.call(this, key);
    };
  });
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  const key = await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
    const name = `try2at:workspace:${JSON.stringify([me.id, 'ch01-negative-quantity', null, null])}:forge-raw`;
    sessionStorage.setItem(name, JSON.stringify('GET / HTTP/1.1\nAccept: text/plain\n\n'));
    return name;
  });
  await page.goto('/labs/ch01-negative-quantity/workspace');
  await page.getByRole('tab', { name: /Forge/i }).click();
  await expect(
    page.getByText('Saved Forge data could not be read', { exact: false }),
  ).toBeVisible();
  await expect(page.getByLabel('Raw HTTP request editor')).toHaveCount(0);
  const stored = await page.evaluate((name) => {
    (window as Window & { allowForgeRead?: boolean }).allowForgeRead = true;
    return sessionStorage.getItem(name);
  }, key);
  expect(stored).toBe(JSON.stringify('GET / HTTP/1.1\nAccept: text/plain\n\n'));
  await page.getByRole('button', { name: 'Retry loading' }).click();
  await expect(page.getByLabel('Raw HTTP request editor')).toHaveValue(
    'GET / HTTP/1.1\nAccept: text/plain\n\n',
  );
});

test('unreadable saved Forge data is not silently replaced', async ({ page }) => {
  test.setTimeout(60_000);
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  const key = await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
    const name = `try2at:workspace:${JSON.stringify([me.id, 'ch01-negative-quantity', null, null])}:forge-raw`;
    sessionStorage.setItem(name, 'unreadable saved data');
    return name;
  });
  await page.goto('/labs/ch01-negative-quantity/workspace');
  await page.getByRole('tab', { name: /Forge/i }).click();
  await expect(
    page.getByText('Saved Forge data could not be read', { exact: false }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Retry loading' }).click();
  await expect(
    page.getByText('Saved Forge data could not be read', { exact: false }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Use temporary editor' }).click();
  await expect(
    page.getByText('Some Forge changes cannot be saved', { exact: false }),
  ).toBeVisible();
  await page.getByLabel('Raw HTTP request editor').fill('GET / HTTP/1.1\nAccept: text/plain\n\n');
  await page.waitForTimeout(200);
  expect(await page.evaluate((name) => sessionStorage.getItem(name), key)).toBe(
    'unreadable saved data',
  );
});

test('saving a reflection does not clear newer edits made in another workspace tab', async ({
  page,
  context,
}) => {
  test.setTimeout(90_000);
  context.setDefaultTimeout(12_000);
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  const userId = await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
    return me.id as string;
  });
  const lab = 'ch01-negative-quantity';
  await page.evaluate((uid) => localStorage.setItem(`try2at:tour:lab:${uid}`, '1'), userId);
  await page.evaluate((uid) => localStorage.setItem(`try2at:tour:lab-link:${uid}`, '1'), userId);
  const key = `try2at:lab-draft:${JSON.stringify([userId, lab, 'note'])}`;
  await page.route(`**/api/labs/${lab}/hints`, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({ response, json: { ...body, level: 2 } });
  });
  let release!: () => void;
  const waitForRelease = new Promise<void>((resolve) => {
    release = resolve;
  });
  let posted = false;
  await page.route(`**/api/labs/${lab}/notes`, async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    posted = true;
    await waitForRelease;
    await route.fulfill({ status: 200, contentType: 'application/json', body: '{"valid":true}' });
  });
  await page.goto(`/labs/${lab}`);
  await page.locator('#progressive-hints > summary').click();
  const firstNote = page.locator('#note');
  const original = 'First observation\nSecond observation\nNext experiment';
  const edited = `${original}\nAdditional notes from the other tab`;
  await firstNote.fill(original);
  await expect.poll(() => page.evaluate((name) => localStorage.getItem(name), key)).toBe(original);
  const second = await context.newPage();
  await second.goto(`/labs/${lab}/workspace`);
  const scratchpad = second.getByLabel('Scratchpad notes');
  await expect(scratchpad).toHaveValue(original);
  await page.getByRole('button', { name: 'Unlock L3 hint', exact: true }).click();
  await page.getByRole('button', { name: 'Unlock Level L3 hint' }).click();
  await expect.poll(() => posted).toBe(true);
  try {
    await scratchpad.fill(edited);
    await expect.poll(() => page.evaluate((name) => localStorage.getItem(name), key)).toBe(edited);
  } finally {
    release();
  }
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(firstNote).toHaveValue(edited);
  await expect(scratchpad).toHaveValue(edited);
  await expect.poll(() => page.evaluate((name) => localStorage.getItem(name), key)).toBe(edited);
});

test('lab details lets the learner retry loading saved reflection notes', async ({ page }) => {
  test.setTimeout(60_000);
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
    localStorage.setItem(`try2at:tour:lab:${me.id}`, '1');
    localStorage.setItem(`try2at:tour:lab-link:${me.id}`, '1');
  });
  const lab = 'ch01-negative-quantity';
  await page.route(`**/api/labs/${lab}/notes`, (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: '{"error":"unavailable"}',
    }),
  );
  await page.goto(`/labs/${lab}`);
  await page.locator('#progressive-hints > summary').click();
  await expect(
    page.getByText('Could not load saved reflection notes', { exact: false }),
  ).toBeVisible();
  await page.unroute(`**/api/labs/${lab}/notes`);
  await page.route(`**/api/labs/${lab}/notes`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        notes: [{ id: 'note-test', text: 'Previously saved reflection', createdAt: Date.now() }],
      }),
    }),
  );
  await page.getByRole('button', { name: 'Retry notes' }).click();
  await expect(page.getByText('Previously saved reflection')).toBeVisible();
});

test('capstone progress reports loading failure and can be retried', async ({ page }) => {
  test.setTimeout(60_000);
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
    localStorage.setItem(`try2at:tour:lab:${me.id}`, '1');
    localStorage.setItem(`try2at:tour:lab-link:${me.id}`, '1');
  });
  const lab = 'ch01-capstone';
  await page.route(`**/api/labs/${lab}/steps`, (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: '{"error":"unavailable"}',
    }),
  );
  await page.goto(`/labs/${lab}`);
  await expect(page.getByText('Could not load capstone progress', { exact: false })).toBeVisible();
  await page.unroute(`**/api/labs/${lab}/steps`);
  await page.route(`**/api/labs/${lab}/steps`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ labId: lab, completedCount: 1, totalSteps: 3 }),
    }),
  );
  await page.getByRole('button', { name: 'Retry progress' }).click();
  await expect(page.getByLabel('Capstone progress')).toContainText('1 / 3');
  await page.unroute(`**/api/labs/${lab}/steps`);
  await page.route(`**/api/labs/${lab}/steps`, (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: '{"error":"unavailable"}',
    }),
  );
  await expect(page.getByText('The last result may be out of date.', { exact: false })).toBeVisible(
    { timeout: 12_000 },
  );
  await expect(page.getByLabel('Capstone progress')).toContainText('1 / 3');
  await page.unroute(`**/api/labs/${lab}/steps`);
  await page.route(`**/api/labs/${lab}/steps`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ labId: lab, completedCount: 2, totalSteps: 3 }),
    }),
  );
  await page.getByRole('button', { name: 'Retry progress' }).click();
  await expect(page.getByLabel('Capstone progress')).toContainText('2 / 3');
});

test('lab instance status reports polling failure and can be retried', async ({ page }) => {
  test.setTimeout(60_000);
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
    localStorage.setItem(`try2at:tour:lab:${me.id}`, '1');
    localStorage.setItem(`try2at:tour:lab-link:${me.id}`, '1');
  });
  const lab = 'ch01-negative-quantity';
  let shouldFail = false;
  let recovered = false;
  await page.route(`**/api/labs/${lab}/instance`, (route) => {
    if (shouldFail && !recovered)
      return route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: '{"error":"unavailable"}',
      });
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        labId: lab,
        launchable: true,
        status: recovered ? 'running' : 'queued',
        queuePosition: 2,
      }),
    });
  });
  await page.goto(`/labs/${lab}`);
  await expect(page.getByText('Queued (#2)', { exact: false })).toBeVisible();
  shouldFail = true;
  await expect(page.getByText('Could not check lab status', { exact: false })).toBeVisible({
    timeout: 12_000,
  });
  await expect(page.getByText('Queued (#2)', { exact: false })).toBeVisible();
  recovered = true;
  await page.getByRole('button', { name: 'Retry lab status' }).click();
  await expect(page.getByText('Could not check lab status', { exact: false })).toHaveCount(0);
  await expect(page.getByText('Queued (#2)', { exact: false })).toHaveCount(0);
});

test('expired lab status removes the stale target link', async ({ page }) => {
  test.setTimeout(60_000);
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
    localStorage.setItem(`try2at:tour:lab:${me.id}`, '1');
    localStorage.setItem(`try2at:tour:lab-link:${me.id}`, '1');
  });
  const lab = 'ch01-negative-quantity';
  let expired = false;
  await page.route(`**/api/labs/${lab}/instance`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        labId: lab,
        launchable: true,
        status: expired ? 'expired' : 'queued',
        url: expired ? null : 'http://example.test/previous-instance',
        expiresAt: expired ? null : Date.now() + 60_000,
      }),
    }),
  );
  await page.goto(`/labs/${lab}`);
  await expect(page.getByRole('link', { name: 'Open lab in new tab' })).toBeVisible();
  expired = true;
  await expect(page.getByRole('link', { name: 'Open lab in new tab' })).toHaveCount(0, {
    timeout: 12_000,
  });
});

test('a running lab is checked again when it is stopped', async ({ page }) => {
  test.setTimeout(60_000);
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
    localStorage.setItem(`try2at:tour:lab:${me.id}`, '1');
    localStorage.setItem(`try2at:tour:lab-link:${me.id}`, '1');
  });
  const lab = 'ch01-negative-quantity';
  let stopped = false;
  await page.route(`**/api/labs/${lab}/instance`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        labId: lab,
        launchable: true,
        status: stopped ? 'stopped' : 'running',
        url: 'http://example.test/previous-instance',
        expiresAt: Date.now() + 60_000,
      }),
    }),
  );
  await page.clock.install();
  await page.goto(`/labs/${lab}`);
  await expect(page.getByRole('link', { name: 'Open lab in new tab' })).toBeVisible();
  stopped = true;
  await page.clock.fastForward(30_000);
  await expect(page.getByRole('link', { name: 'Open lab in new tab' })).toHaveCount(0);
});

test('an uncertain journal save is checked before allowing a duplicate', async ({ page }) => {
  test.setTimeout(60_000);
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
  });
  const lab = 'ch01-negative-quantity';
  await page.goto(`/labs/${lab}/workspace`);
  const scratchpad = page.getByLabel('Scratchpad notes');
  const text = 'An observation saved once despite a failed response.';
  await scratchpad.fill(text);
  await page.route(`**/api/labs/${lab}/notes`, async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    await route.fetch();
    await route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: '{"error":"unavailable"}',
    });
  });
  await page.getByRole('button', { name: 'Save to Journal' }).click();
  await expect(
    page.getByText('Save result could not be confirmed', { exact: false }),
  ).toBeVisible();
  await expect(page.getByText('This exact note is already saved', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save to Journal' })).toBeDisabled();
  const notes = await page.evaluate(
    async (id) => (await fetch(`/api/labs/${id}/notes`)).json(),
    lab,
  );
  const entries = Array.isArray(notes) ? notes : notes.notes;
  expect(entries.filter((entry: { text: string }) => entry.text === text)).toHaveLength(1);
});

test('an unreadable successful response does not falsely confirm a Journal save', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
  });
  const lab = 'ch01-method-override-authz';
  await page.goto(`/labs/${lab}/workspace`);
  await page
    .getByLabel('Scratchpad notes')
    .fill('A note for checking an unreadable server response.');
  await page.route(`**/api/labs/${lab}/notes`, (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({
          status: 200,
          contentType: 'text/html',
          body: '<html>Service unavailable</html>',
        })
      : route.continue(),
  );
  await page.getByRole('button', { name: 'Save to Journal' }).click();
  await expect(
    page.getByText('Save result could not be confirmed', { exact: false }),
  ).toBeVisible();
  await expect(page.getByText('This exact note is already saved', { exact: false })).toHaveCount(0);
});

test('an uncertain save stays blocked until the Journal can be checked', async ({ page }) => {
  test.setTimeout(60_000);
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
  });
  const lab = 'ch01-price-trust';
  await page.goto(`/labs/${lab}/workspace`);
  await expect(page.getByText('No journal entries yet.')).toBeVisible();
  const note = 'A second observation that needs a deliberate retry.';
  await page.getByLabel('Scratchpad notes').fill(note);
  let failJournal = true;
  await page.route(`**/api/labs/${lab}/notes`, (route) => {
    if (route.request().method() === 'POST' || failJournal)
      return route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: '{"error":"unavailable"}',
      });
    return route.continue();
  });
  await page.getByRole('button', { name: 'Save to Journal' }).click();
  await expect(
    page.getByText('Save result could not be confirmed', { exact: false }),
  ).toBeVisible();
  await expect(page.getByText('Could not load journal entries', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save to Journal' })).toBeDisabled();
  await page.reload();
  await expect(page.getByLabel('Scratchpad notes')).toHaveValue(note);
  await expect(
    page.getByText('Save result could not be confirmed', { exact: false }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save to Journal' })).toBeDisabled();
  failJournal = false;
  await page.getByRole('button', { name: 'Retry loading journal' }).click();
  await expect(
    page.getByText('Another attempt could create a duplicate', { exact: false }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Allow another attempt' }).click();
  await page.unroute(`**/api/labs/${lab}/notes`);
  await page.getByRole('button', { name: 'Save to Journal' }).click();
  await expect(page.getByText('This exact note is already saved', { exact: false })).toBeVisible();
  const notes = await page.evaluate(
    async (id) => (await fetch(`/api/labs/${id}/notes`)).json(),
    lab,
  );
  const entries = Array.isArray(notes) ? notes : notes.notes;
  expect(entries.filter((entry: { text: string }) => entry.text === note)).toHaveLength(1);
});

test('retrying the same Journal save after reload creates only one entry', async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
  });
  const lab = 'ch01-price-trust';
  const text = 'A single observation retried after the response was lost.';
  const requestIds: string[] = [];
  let hideJournal = true;
  await page.route(`**/api/labs/${lab}/notes`, async (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON() as { requestId?: string };
      requestIds.push(body.requestId ?? '');
      if (requestIds.length === 1) {
        await route.fetch();
        return route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: '{"error":"unavailable"}',
        });
      }
      return route.continue();
    }
    return hideJournal
      ? route.fulfill({ status: 200, contentType: 'application/json', body: '{"notes":[]}' })
      : route.continue();
  });
  await page.goto(`/labs/${lab}/workspace`);
  await page.getByLabel('Scratchpad notes').fill(text);
  await page.getByRole('button', { name: 'Save to Journal' }).click();
  await expect(
    page.getByText('Save result could not be confirmed', { exact: false }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Scratchpad notes')).toHaveValue(text);
  await expect(page.getByRole('button', { name: 'Allow another attempt' })).toBeVisible();
  await page.getByRole('button', { name: 'Allow another attempt' }).click();
  await page.getByRole('button', { name: 'Save to Journal' }).click();
  await expect(page.getByText('This exact note is already saved', { exact: false })).toBeVisible();
  expect(requestIds).toHaveLength(2);
  expect(requestIds[0]).toMatch(/^[a-f0-9]{32}$/);
  expect(requestIds[1]).toBe(requestIds[0]);
  hideJournal = false;
  const notes = await page.evaluate(
    async (id) => (await fetch(`/api/labs/${id}/notes`)).json(),
    lab,
  );
  const entries = Array.isArray(notes) ? notes : notes.notes;
  expect(entries.filter((entry: { text: string }) => entry.text === text)).toHaveLength(1);
});

test('retrying a reflection from lab details after reload creates only one entry', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
    localStorage.setItem(`try2at:tour:lab:${me.id}`, '1');
    localStorage.setItem(`try2at:tour:lab-link:${me.id}`, '1');
  });
  const lab = 'ch01-negative-quantity';
  const text = 'A first observation\nA second observation\nA next step to check';
  const requestIds: string[] = [];
  let hideJournal = true;
  await page.route(`**/api/labs/${lab}/hints`, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({ response, json: { ...body, level: 2 } });
  });
  await page.route(`**/api/labs/${lab}/notes`, async (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON() as { requestId?: string };
      requestIds.push(body.requestId ?? '');
      if (requestIds.length === 1) {
        await route.fetch();
        return route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: '{"error":"unavailable"}',
        });
      }
      return route.continue();
    }
    return hideJournal
      ? route.fulfill({ status: 200, contentType: 'application/json', body: '{"notes":[]}' })
      : route.continue();
  });
  await page.goto(`/labs/${lab}`);
  await page.locator('#progressive-hints > summary').click();
  await page.locator('#note').fill(text);
  await expect(page.getByText('Draft saved locally', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Unlock L3 hint', exact: true }).click();
  await page.getByRole('button', { name: 'Unlock Level L3 hint' }).click();
  await expect(
    page.getByText('Save result could not be confirmed', { exact: false }),
  ).toBeVisible();
  await page.reload();
  await page.locator('#progressive-hints > summary').click();
  await expect(page.locator('#note')).toHaveValue(text);
  await page.getByRole('button', { name: 'Allow another attempt' }).click();
  await page.getByRole('button', { name: 'Unlock L3 hint', exact: true }).click();
  await page.getByRole('button', { name: 'Unlock Level L3 hint' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(requestIds).toHaveLength(2);
  expect(requestIds[0]).toMatch(/^[a-f0-9]{32}$/);
  expect(requestIds[1]).toBe(requestIds[0]);
  hideJournal = false;
  const notes = await page.evaluate(
    async (id) => (await fetch(`/api/labs/${id}/notes`)).json(),
    lab,
  );
  const entries = Array.isArray(notes) ? notes : notes.notes;
  expect(entries.filter((entry: { text: string }) => entry.text === text)).toHaveLength(1);
});

test('Journal warns if it cannot remember a pending save across reload', async ({ page }) => {
  test.setTimeout(60_000);
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (this === window.sessionStorage && key.startsWith('try2at:journal-pending:')) {
        throw new DOMException('Storage full', 'QuotaExceededError');
      }
      return original.call(this, key, value);
    };
  });
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
  });
  await page.goto('/labs/ch01-info-errors/workspace');
  await page
    .getByLabel('Scratchpad notes')
    .fill('A note that still needs a reliable Journal save.');
  await page.getByRole('button', { name: 'Save to Journal' }).click();
  await expect(
    page.getByText('This browser cannot remember pending Journal saves', { exact: false }),
  ).toBeVisible();
  await expect(page.getByText('This exact note is already saved', { exact: false })).toBeVisible();
});

test('pending Journal saves stay with the originating learner', async ({ page, context }) => {
  test.setTimeout(90_000);
  context.setDefaultTimeout(12_000);
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  const userId = await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
    localStorage.setItem(`try2at:tour:lab:${me.id}`, '1');
    localStorage.setItem(`try2at:tour:lab-link:${me.id}`, '1');
    return me.id as string;
  });
  const lab = 'ch01-admin-access';
  const text = 'A pending Journal note belonging to the first learner.';
  const key = `try2at:lab-draft:${JSON.stringify([userId, lab, 'note'])}`;
  await page.goto(`/labs/${lab}/workspace`);
  await page.getByLabel('Scratchpad notes').fill(text);
  await expect.poll(() => page.evaluate((name) => localStorage.getItem(name), key)).toBe(text);
  await page.route(`**/api/labs/${lab}/notes`, (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: '{"error":"unavailable"}',
        })
      : route.continue(),
  );
  await page.getByRole('button', { name: 'Save to Journal' }).click();
  await expect(
    page.getByText('Save result could not be confirmed', { exact: false }),
  ).toBeVisible();
  await page.unroute(`**/api/labs/${lab}/notes`);
  await page.getByRole('link', { name: '← Lab' }).click();
  await expect(page).toHaveURL(new RegExp(`/labs/${lab}$`));
  await expect(page.getByRole('heading', { name: /Lab:/ })).toBeVisible();
  await page.getByRole('button', { name: 'Open account menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).not.toHaveURL(/\/labs\//);
  await signIn(page, process.env.E2E_DRAFT_B ?? 'audit-b');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
    localStorage.setItem(`try2at:tour:lab:${me.id}`, '1');
    localStorage.setItem(`try2at:tour:lab-link:${me.id}`, '1');
  });
  await page.goto(`/labs/${lab}/workspace`);
  await expect(page.getByLabel('Scratchpad notes')).toHaveValue('');
  await page.getByLabel('Scratchpad notes').fill(text);
  await expect(page.getByRole('button', { name: 'Save to Journal' })).toBeEnabled();
  await page.getByRole('link', { name: '← Lab' }).click();
  await expect(page).toHaveURL(new RegExp(`/labs/${lab}$`));
  await expect(page.getByRole('heading', { name: /Lab:/ })).toBeVisible();
  await page.getByRole('button', { name: 'Open account menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).not.toHaveURL(/\/labs\//);
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.goto(`/labs/${lab}/workspace`);
  await expect(page.getByLabel('Scratchpad notes')).toHaveValue(text);
  await expect(
    page.getByText('Save result could not be confirmed', { exact: false }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save to Journal' })).toBeDisabled();
});

test('reflection save status distinguishes pending, failed, and saved drafts', async ({
  page,
  context,
}) => {
  test.setTimeout(90_000);
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  const userId = await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
    localStorage.setItem(`try2at:tour:lab:${me.id}`, '1');
    localStorage.setItem(`try2at:tour:lab-link:${me.id}`, '1');
    return me.id as string;
  });
  const lab = 'ch01-negative-quantity';
  const key = `try2at:lab-draft:${JSON.stringify([userId, lab, 'note'])}`;
  await page.route(`**/api/labs/${lab}/hints`, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({ response, json: { ...body, level: 2 } });
  });
  await page.goto(`/labs/${lab}`);
  await page.locator('#progressive-hints > summary').click();
  const note = page.locator('#note');
  await expect(note).toBeEnabled();
  const locker = await context.newPage();
  await locker.goto('/home');
  await locker.evaluate((name) => {
    const state = window as Window & { held?: boolean; release?: () => void };
    const hold = new Promise<void>((resolve) => {
      state.release = resolve;
    });
    void navigator.locks.request(name, async () => {
      state.held = true;
      await hold;
    });
  }, `try2at:lab-draft:${key}`);
  await locker.waitForFunction(() => (window as Window & { held?: boolean }).held);
  try {
    await note.fill('A reflection still being saved');
    await expect(page.getByText('Saving draft…', { exact: false })).toBeVisible();
    await expect(page.getByText('Draft saved locally', { exact: false })).toHaveCount(0);
  } finally {
    await locker.evaluate(() => (window as Window & { release?: () => void }).release!());
  }
  await expect(page.getByText('Draft saved locally', { exact: false })).toBeVisible();
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    (window as Window & { restoreNoteStorage?: () => void }).restoreNoteStorage = () => {
      Storage.prototype.setItem = original;
    };
    Storage.prototype.setItem = function (name, value) {
      if (name.includes('"note"')) throw new DOMException('Storage full', 'QuotaExceededError');
      return original.call(this, name, value);
    };
  });
  await note.fill('A reflection whose saving failed');
  await expect(page.getByText('Draft not saved', { exact: false })).toBeVisible();
  await expect(page.getByText('Draft saved locally', { exact: false })).toHaveCount(0);
  await page.evaluate(() =>
    (window as Window & { restoreNoteStorage?: () => void }).restoreNoteStorage!(),
  );
  await note.fill('A reflection saved after retry');
  await expect(page.getByText('Draft saved locally', { exact: false })).toBeVisible();
  const baseline =
    'First line for a reflection\nSecond line for a reflection\nThird line for a reflection';
  await note.fill(baseline);
  await expect(page.getByText('Draft saved locally', { exact: false })).toBeVisible();
  await locker.evaluate((name) => {
    const state = window as Window & { held?: boolean; release?: () => void };
    state.held = false;
    const hold = new Promise<void>((resolve) => {
      state.release = resolve;
    });
    void navigator.locks.request(name, async () => {
      state.held = true;
      await hold;
    });
  }, `try2at:lab-draft:${key}`);
  await locker.waitForFunction(() => (window as Window & { held?: boolean }).held);
  await note.fill(`${baseline}\nMy newer edit`);
  await page.getByRole('button', { name: 'Unlock L3 hint', exact: true }).click();
  await locker.evaluate(({ name, value }) => localStorage.setItem(name, value), {
    name: key,
    value: `${baseline}\nOther tab edit`,
  });
  await locker.evaluate(() => (window as Window & { release?: () => void }).release!());
  await expect(page.getByText('Draft conflict needs attention', { exact: false })).toBeVisible();
  let posts = 0;
  await page.route(`**/api/labs/${lab}/notes`, (route) => {
    if (route.request().method() === 'POST') {
      posts++;
      return route.abort();
    }
    return route.continue();
  });
  await page.getByRole('button', { name: 'Unlock Level L3 hint' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(
    page.getByText('Resolve the draft conflict before saving this reflection.'),
  ).toBeVisible();
  expect(posts).toBe(0);
  await expect(page.getByRole('button', { name: 'Unlock L3 hint', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Use my draft' }).click();
  await expect(page.getByRole('button', { name: 'Unlock L3 hint', exact: true })).toBeEnabled();
});

test('signing out in another tab hides the prior learner scratchpad', async ({ page, context }) => {
  test.setTimeout(90_000);
  context.setDefaultTimeout(12_000);
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  const session = await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
    return me.id as string;
  });
  const labId = 'ch01-negative-quantity';
  const key = `try2at:lab-draft:${JSON.stringify([session, labId, 'note'])}`;
  await page.goto(`/labs/${labId}/workspace`);
  const scratchpad = page.getByLabel('Scratchpad notes');
  await scratchpad.fill('A private scratchpad text');
  await expect(page.getByRole('button', { name: 'Submit flag', exact: true })).toBeVisible();
  await expect
    .poll(() => page.evaluate((name) => localStorage.getItem(name), key))
    .toBe('A private scratchpad text');

  const locker = await context.newPage();
  await locker.goto('/home');
  await locker.evaluate((lockName) => {
    const state = window as typeof window & { held: boolean; releaseTestLock: () => void };
    state.held = false;
    const hold = new Promise<void>((resolve) => {
      state.releaseTestLock = resolve;
    });
    void navigator.locks.request(lockName, async () => {
      state.held = true;
      await hold;
    });
  }, `try2at:lab-draft:${key}`);
  await locker.waitForFunction(() => (window as typeof window & { held: boolean }).held);
  await scratchpad.fill('A unsaved private edit');
  await expect
    .poll(() => page.evaluate((name) => sessionStorage.getItem(`${name}:pending`), key))
    .not.toBeNull();
  await locker.evaluate((name) => localStorage.setItem(name, 'A other private edit'), key);

  const second = await context.newPage();
  await second.goto('/home');
  await second.getByRole('button', { name: 'Open account menu' }).click();
  await second.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page.getByLabel('Scratchpad notes')).toHaveCount(0);
  await expect(page.getByText('A private scratchpad text', { exact: false })).toHaveCount(0);

  await signIn(second, process.env.E2E_DRAFT_B ?? 'audit-b');
  await second.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
  });
  await second.goto(`/labs/${labId}/workspace`);
  await expect(second.getByLabel('Scratchpad notes')).toHaveValue('');
  await locker.evaluate(() =>
    (window as typeof window & { releaseTestLock: () => void }).releaseTestLock(),
  );
  await second.goto('/home');
  await second.getByRole('button', { name: 'Open account menu' }).click();
  await second.getByRole('menuitem', { name: 'Sign out' }).click();
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.goto(`/labs/${labId}/workspace`);
  await expect(page.getByLabel('Scratchpad notes')).toHaveValue('A unsaved private edit');
  await expect(
    page.getByText('Another tab changed this scratchpad.', { exact: false }),
  ).toBeVisible();
  await expect(page.getByText('A other private edit')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save to Journal' })).toBeDisabled();
  await page.getByRole('button', { name: 'Use my draft' }).click();
  await expect(page.getByRole('button', { name: 'Save to Journal' })).toBeEnabled();
});

test('same-account sign-in preserves a live draft, but a different account hides it', async ({
  page,
  context,
}) => {
  test.setTimeout(90_000);
  context.setDefaultTimeout(12_000);
  await context.addInitScript(() => {
    Object.defineProperty(window, 'BroadcastChannel', { configurable: true, value: undefined });
  });
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('try2at:lab-draft:')) throw new DOMException('Blocked', 'SecurityError');
      return original.call(this, key, value);
    };
  });
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
  });
  await page.goto('/labs/ch01-negative-quantity/workspace');
  const scratchpad = page.getByLabel('Scratchpad notes');
  await scratchpad.fill('Only in memory');
  await scratchpad.focus();
  await expect(
    page.getByText('The browser could not save this draft.', { exact: false }),
  ).toBeVisible();
  let checks = 0;
  await page.route('**/api/me', (route) => {
    checks++;
    return route.continue();
  });
  const other = await context.newPage();
  await signIn(other, process.env.E2E_DRAFT_A ?? 'audit-a');
  await expect.poll(() => checks).toBeGreaterThan(0);
  await page.bringToFront();
  await expect(scratchpad).toBeVisible();
  await expect(scratchpad).toHaveValue('Only in memory');
  await expect(scratchpad).toBeFocused();

  await signIn(other, process.env.E2E_DRAFT_B ?? 'audit-b');
  await expect(page.getByLabel('Scratchpad notes')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Session changed in another tab' })).toBeVisible();
});

test('does not reveal the old scratchpad if the new session cannot be verified', async ({
  page,
  context,
}) => {
  test.setTimeout(90_000);
  context.setDefaultTimeout(12_000);
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
  });
  await page.goto('/labs/ch01-negative-quantity/workspace');
  await page.getByLabel('Scratchpad notes').fill('Private note during verification failure');
  await page.route('**/api/me', (route) =>
    route.fulfill({ status: 503, contentType: 'text/html', body: 'Temporarily unavailable' }),
  );
  const other = await context.newPage();
  await other.goto('/home');
  await other.getByRole('button', { name: 'Open account menu' }).click();
  await other.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(
    page.getByText('The current session could not be verified.', { exact: false }),
  ).toBeVisible();
  await expect(page.getByLabel('Scratchpad notes')).toHaveCount(0);
  await page.unroute('**/api/me');
  await page.getByRole('button', { name: 'Reload session' }).click();
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
});

test('the SSO handoff signals a cookie changed outside the client API', async ({
  page,
  context,
}) => {
  test.setTimeout(90_000);
  context.setDefaultTimeout(12_000);
  await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
  });
  await page.goto('/labs/ch01-negative-quantity/workspace');
  await page.getByLabel('Scratchpad notes').fill('Private note before SSO handoff');
  const other = await context.newPage();
  await other.goto('/login');
  // This raw request stands in for the SSO callback, which changes the cookie server-side.
  const login = await other.evaluate(
    async (code) =>
      fetch('/api/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
        body: JSON.stringify({ code }),
      }).then((response) => response.status),
    process.env.E2E_DRAFT_B ?? 'audit-b',
  );
  expect(login).toBe(200);
  await expect(page.getByLabel('Scratchpad notes')).toBeVisible();
  await other.goto('/session-handoff');
  await expect(other).toHaveURL(/\/org\?sso=ok$/);
  await expect(page.getByLabel('Scratchpad notes')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Session changed in another tab' })).toBeVisible();
});

for (const action of ['revoke-current', 'delete-account'] as const) {
  test(`${action} in another tab hides the old scratchpad`, async ({ page, context }) => {
    test.skip(
      action === 'delete-account' && process.env.E2E_DISPOSABLE_STORE !== '1',
      'Account deletion requires E2E_DISPOSABLE_STORE=1 and an isolated test store.',
    );
    test.setTimeout(90_000);
    context.setDefaultTimeout(12_000);
    await signIn(page, process.env.E2E_DRAFT_A ?? 'audit-a');
    await page.evaluate(async () => {
      const me = await (await fetch('/api/me')).json();
      await fetch('/api/me/accept-rules', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
        body: JSON.stringify({ version: '1' }),
      });
      localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
    });
    await page.goto('/labs/ch01-negative-quantity/workspace');
    await page.getByLabel('Scratchpad notes').fill('Private note before session ends');
    const other = await context.newPage();
    await other.goto('/profile');
    await other.getByRole('tab', { name: 'Security & Sessions' }).click();
    if (action === 'revoke-current') {
      await other
        .getByRole('region', { name: /Active & Recent Sessions/ })
        .getByRole('button', { name: 'Sign out', exact: true })
        .click();
    } else {
      await other.getByRole('button', { name: 'Delete Account', exact: true }).click();
      await other.getByLabel('Type DELETE to confirm account deletion').fill('DELETE');
      await other.getByRole('button', { name: 'Confirm Permanent Deletion' }).click();
    }
    await expect(page.getByLabel('Scratchpad notes')).toHaveCount(0);
    await expect(
      page.getByRole('heading', { name: 'Session changed in another tab' }),
    ).toBeVisible();
  });
}

test('an uncertain account-deletion response still makes other tabs recheck', async ({
  page,
  context,
}) => {
  test.skip(
    process.env.E2E_DISPOSABLE_STORE !== '1',
    'Account deletion requires E2E_DISPOSABLE_STORE=1 and an isolated test store.',
  );
  test.setTimeout(90_000);
  context.setDefaultTimeout(12_000);
  await signIn(page, process.env.E2E_DRAFT_B ?? 'audit-b');
  await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    await fetch('/api/me/accept-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: JSON.stringify({ version: '1' }),
    });
    localStorage.setItem(`try2at:tour:workspace:${me.id}`, '1');
  });
  await page.goto('/labs/ch01-negative-quantity/workspace');
  await page.getByLabel('Scratchpad notes').fill('Private note before an uncertain deletion');
  const other = await context.newPage();
  await other.goto('/profile');
  await other.getByRole('tab', { name: 'Security & Sessions' }).click();
  await other.route('**/api/me', async (route) => {
    if (route.request().method() !== 'DELETE') return route.continue();
    // The server completes the deletion, but the browser receives a failure instead.
    const actual = await route.fetch();
    expect(actual.status()).toBe(200);
    await route.fulfill({
      status: 503,
      json: { error: 'Deletion status unknown', code: 'account_deletion_status_unknown' },
    });
  });
  await other.getByRole('button', { name: 'Delete Account', exact: true }).click();
  await other.getByLabel('Type DELETE to confirm account deletion').fill('DELETE');
  await other.getByRole('button', { name: 'Confirm Permanent Deletion' }).click();
  await expect(page.getByLabel('Scratchpad notes')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Session changed in another tab' })).toBeVisible();
});
