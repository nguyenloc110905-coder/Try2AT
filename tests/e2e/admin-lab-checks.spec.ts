import { expect, test } from '@playwright/test';

test('lab checks distinguish loading and failure and tolerate an invalid report link', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (...args) {
      if (this.id === 'ch02-failed')
        (window as typeof window & { targetScrolled?: boolean }).targetScrolled = true;
      return original.apply(this, args);
    };
  });
  await page.goto('/login');
  const login = await page.evaluate(
    async (code) =>
      fetch('/api/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
        body: JSON.stringify({ code }),
      }).then((response) => response.status),
    process.env.E2E_STAFF_CODE ?? 'DEMO-STAFF',
  );
  expect(login).toBe(200);

  let requests = 0;
  let failing = true;
  let release: () => void = () => {};
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/admin/health', async (route) => {
    requests++;
    if (failing) {
      await hold;
      return route.fulfill({ status: 503, json: { error: 'Temporary test failure' } });
    }
    return route.fulfill({
      json: {
        items: [
          {
            id: 'ch01-passed',
            title: 'Passed sample',
            status: 'passed',
            checkedAt: '2026-12-16T09:30:00Z',
          },
          {
            id: 'ch02-failed',
            title: 'Failed sample',
            status: 'failed',
            failedStep: 'negative',
            error: 'Sample failure',
          },
          { id: 'ch03-unchecked', title: 'Unchecked sample' },
        ],
      },
    });
  });

  await page.goto('/admin/lab-checks#%E0%A4%A');
  const section = page.getByRole('region', { name: 'Kết quả bộ kiểm lab' });
  await expect(section.getByText('Đang tải kết quả kiểm…')).toBeVisible();
  await expect(section.getByText('Chưa kiểm', { exact: true })).toHaveCount(0);
  release();
  await expect(section.getByText('Không tải được kết quả kiểm.')).toBeVisible();
  failing = false;
  await section.getByRole('button', { name: 'Tải lại' }).last().click();
  await expect(section.getByText('Passed sample')).toBeVisible();
  await expect(section.getByText('Failed sample')).toBeVisible();
  await expect(section.getByText('Unchecked sample')).toBeVisible();
  expect(requests).toBeGreaterThanOrEqual(2);
  await page.evaluate(() => history.replaceState(null, '', '#ch02-failed'));
  await section.getByRole('button', { name: 'Tải lại', exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(() =>
        Boolean((window as typeof window & { targetScrolled?: boolean }).targetScrolled),
      ),
    )
    .toBe(true);
  expect(errors).toEqual([]);
});
