import { expect, test } from '@playwright/test';

test('bookmark errors are visible and a retry removes the saved lab', async ({ page }) => {
  const labId = 'ch01-negative-quantity';
  await page.goto('/login');
  const setup = await page.evaluate(
    async ({ code, lab }) => {
      const headers = { 'content-type': 'application/json', 'x-requested-with': 'fetch' };
      const login = await fetch('/api/login', {
        method: 'POST',
        headers,
        body: JSON.stringify({ code }),
      });
      const existing = (await (await fetch('/api/bookmarks')).json()) as {
        bookmarks: { labId: string }[];
      };
      const wasSaved = existing.bookmarks.some((item) => item.labId === lab);
      const saved = await fetch(`/api/labs/${lab}/bookmark`, {
        method: 'POST',
        headers,
        body: '{}',
      });
      return { login: login.status, saved: saved.status, wasSaved };
    },
    { code: process.env.E2E_INVITE_CODE ?? 'hocvien', lab: labId },
  );
  expect(setup.login).toBe(200);
  expect(setup.saved).toBe(201);

  try {
    let analyticsRequests = 0;
    let releaseAnalytics: () => void = () => {};
    const holdAnalytics = new Promise<void>((resolve) => {
      releaseAnalytics = resolve;
    });
    await page.route('**/api/me/analytics', async (route) => {
      analyticsRequests++;
      if (analyticsRequests === 1) await holdAnalytics;
      return analyticsRequests === 1 || analyticsRequests === 3
        ? route.fulfill({ status: 503, json: { error: 'Temporary test failure' } })
        : route.continue();
    });
    await page.goto('/profile');
    await page.getByRole('tab', { name: /^Bookmarks/ }).click();
    const panel = page.getByRole('tabpanel', { name: /^Bookmarks/ });
    await expect(panel.getByText('Loading bookmarks…')).toBeVisible();
    await expect(
      panel.getByText("You haven't bookmarked any labs yet.", { exact: false }),
    ).toHaveCount(0);
    releaseAnalytics();
    await expect(panel.getByText('Could not load bookmarks.')).toBeVisible();
    await expect(
      panel.getByText("You haven't bookmarked any labs yet.", { exact: false }),
    ).toHaveCount(0);
    await panel.getByRole('button', { name: 'Retry loading bookmarks' }).click();
    const link = panel.locator(`a[href="/labs/${labId}"]`);
    await expect(link).toBeVisible();
    const row = link.locator('..');
    const remove = row.getByRole('button', { name: /Remove bookmark for/ });
    let deleteRequests = 0;
    let release: () => void = () => {};
    let started: () => void = () => {};
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    const requestStarted = new Promise<void>((resolve) => {
      started = resolve;
    });
    await page.route(`**/api/labs/${labId}/bookmark`, async (route) => {
      if (route.request().method() !== 'DELETE') return route.continue();
      deleteRequests++;
      if (deleteRequests === 1)
        return route.fulfill({ status: 503, json: { error: 'Temporary test failure' } });
      started();
      await pending;
      return route.continue();
    });
    await remove.click();
    await expect(row.getByText('Could not remove this bookmark. Try again.')).toBeVisible();
    await expect(link).toBeVisible();
    await remove.click();
    await requestStarted;
    await expect(remove).toBeDisabled();
    await expect(remove).toHaveAttribute('aria-busy', 'true');
    release();
    await expect(link).toHaveCount(0);
    await expect(panel.getByText('Could not refresh bookmarks.', { exact: false })).toBeVisible();
    await panel.getByRole('button', { name: 'Retry loading bookmarks' }).click();
    await expect(panel.getByText('Could not refresh bookmarks.', { exact: false })).toHaveCount(0);
    await expect(link).toHaveCount(0);
    expect(deleteRequests).toBe(2);
  } finally {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.evaluate(
      async ({ lab, wasSaved }) => {
        await fetch(`/api/labs/${lab}/bookmark`, {
          method: wasSaved ? 'POST' : 'DELETE',
          headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
          ...(wasSaved ? { body: '{}' } : {}),
        });
      },
      { lab: labId, wasSaved: setup.wasSaved },
    );
  }
});
