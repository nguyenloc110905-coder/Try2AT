import { expect, test } from '@playwright/test';

test('keyboard retry reloads the lab catalog and exact ID opens the workspace', async ({
  page,
}) => {
  await page.goto('/login');
  const login = await page.evaluate(
    async (code) =>
      fetch('/api/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
        body: JSON.stringify({ code }),
      }).then((response) => response.status),
    process.env.E2E_INVITE_CODE ?? 'hocvien',
  );
  expect(login).toBe(200);
  await page.goto('/home');

  // A dialog already owns focus; the global shortcut must not open a second modal on top.
  await page.evaluate(() => {
    const modal = document.createElement('div');
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.id = 'test-existing-dialog';
    document.body.append(modal);
  });
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('dialog', { name: 'Global Command Palette' })).toHaveCount(0);
  await page.evaluate(() => document.getElementById('test-existing-dialog')?.remove());

  let requests = 0;
  await page.route('**/api/labs', (route) => {
    requests++;
    return requests === 1
      ? route.fulfill({ status: 503, json: { error: 'Temporary test failure' } })
      : route.continue();
  });
  const opener = page.getByRole('link', { name: 'Launch Workspace' }).first();
  await opener.focus();
  await page.keyboard.press('Control+k');
  const palette = page.getByRole('dialog', { name: 'Global Command Palette' });
  await expect(palette.getByText('Could not load live labs.')).toBeVisible();
  const search = palette.getByRole('textbox', { name: 'Search commands, labs, and topics' });
  await search.focus();
  await page.keyboard.press('Shift+Tab');
  await expect(palette.getByRole('button', { name: 'Retry loading labs' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(search).toBeFocused();
  await palette.getByRole('button', { name: 'Retry loading labs' }).focus();
  await page.keyboard.press('Enter');
  await expect(palette.getByText(/\d+ live labs ·/)).toBeVisible();
  expect(requests).toBe(2);

  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
  await page.keyboard.press('Control+k');

  await expect(search).toBeVisible();
  await search.fill('ch01-negative-quantity');
  await search.focus();
  const result = palette.getByRole('option').filter({ hasText: 'ch01-negative-quantity' });
  await expect(result).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Shift+Enter');
  await expect(page).toHaveURL(/\/labs\/ch01-negative-quantity\/workspace$/);

  await page.goto('/home');
  await page.keyboard.press('Control+k');
  await search.fill('ch01-negative-quantity');
  const workspaceButton = palette
    .getByRole('option')
    .filter({ hasText: 'ch01-negative-quantity' })
    .getByRole('button', { name: /Workspace/ });
  await workspaceButton.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/labs\/ch01-negative-quantity\/workspace$/);
});

test('closing and reopening the palette during a slow catalog request still shows its results', async ({
  page,
}) => {
  await page.goto('/login');
  const login = await page.evaluate(
    async (code) =>
      fetch('/api/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
        body: JSON.stringify({ code }),
      }).then((response) => response.status),
    process.env.E2E_INVITE_CODE ?? 'hocvien',
  );
  expect(login).toBe(200);
  await page.goto('/home');
  let release: () => void = () => {};
  let requestStarted: () => void = () => {};
  const started = new Promise<void>((resolve) => {
    requestStarted = resolve;
  });
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  let count = 0;
  await page.route('**/api/labs', async (route) => {
    count++;
    requestStarted();
    await hold;
    await route.continue();
  });
  await page.keyboard.press('Control+k');
  const palette = page.getByRole('dialog', { name: 'Global Command Palette' });
  await started;
  await expect(palette.getByText('Loading live labs…')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+k');
  await expect(palette.getByText('Loading live labs…')).toBeVisible();
  release();
  const search = palette.getByRole('textbox', { name: 'Search commands, labs, and topics' });
  await search.fill('ch01-negative-quantity');
  await expect(
    palette.getByRole('option').filter({ hasText: 'ch01-negative-quantity' }),
  ).toBeVisible();
  expect(count).toBe(1);
});
