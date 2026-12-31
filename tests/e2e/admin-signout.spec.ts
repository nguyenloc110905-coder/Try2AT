import { expect, test } from '@playwright/test';

test.skip(
  process.env.E2E_LOCAL_ADMIN_UI !== '1',
  'Use the isolated local admin UI test configuration.',
);

test('local admin is told when sign-out cannot be confirmed and can retry', async ({
  page,
  context,
}) => {
  await context.addCookies([
    { name: 'try2at_admin', value: 'ui-test-only', url: 'http://localhost:3011' },
  ]);
  await page.route('**/api/admin-session', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        operator: { id: 'test', name: 'Test operator' },
        mfaRequired: false,
        mfaEnrolled: false,
        unlockedUntil: null,
        store: 'demo',
        projectId: null,
      }),
    }),
  );
  await page.route('**/api/logout', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: '{"error":"unavailable"}',
    }),
  );
  await page.goto('/admin');
  await page.getByRole('button', { name: 'Đăng xuất' }).click();
  await expect(page.getByText('Chưa xác nhận được việc đăng xuất', { exact: false })).toBeVisible();
  await expect(page).toHaveURL(/\/admin/);
  await page.unroute('**/api/logout');
  await page.route('**/api/logout', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: '{"ok":true}',
    }),
  );
  await page.getByRole('button', { name: 'Đăng xuất' }).click();
  await expect(page).toHaveURL(/\/login/);
});

test('local admin is told when locking cannot be confirmed', async ({ page, context }) => {
  await context.addCookies([
    { name: 'try2at_admin', value: 'ui-test-only', url: 'http://localhost:3011' },
  ]);
  await page.route('**/api/me', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: '{"id":"test","name":"Test operator","role":"staff"}',
    }),
  );
  await page.route('**/api/admin/overview', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: '{"error":"unavailable"}',
    }),
  );
  let unlocked = true;
  await page.route('**/api/admin-session', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        operator: { id: 'test', name: 'Test operator' },
        mfaRequired: false,
        mfaEnrolled: true,
        unlockedUntil: unlocked ? Date.now() + 600_000 : null,
        store: 'demo',
        projectId: null,
      }),
    }),
  );
  await page.route('**/api/admin-session/lock', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: '{"error":"unavailable"}',
    }),
  );
  await page.goto('/admin');
  await page.getByRole('button', { name: 'Khóa màn hình' }).click();
  await expect(
    page.getByText('Chưa xác nhận được việc khóa màn hình', { exact: false }),
  ).toBeVisible();
  await page.unroute('**/api/admin-session/lock');
  await page.route('**/api/admin-session/lock', (route) => {
    unlocked = false;
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
  });
  await page.getByRole('button', { name: 'Khóa màn hình' }).click();
  await expect(page.getByText('Mở khóa trang quản trị')).toBeVisible();
  await expect(
    page.getByText('Chưa xác nhận được việc khóa màn hình', { exact: false }),
  ).toHaveCount(0);
});

test('an older session refresh cannot reopen the console after it is locked', async ({
  page,
  context,
}) => {
  await context.addCookies([
    { name: 'try2at_admin', value: 'ui-test-only', url: 'http://localhost:3011' },
  ]);
  await page.addInitScript(() => {
    const realInterval = window.setInterval.bind(window);
    window.setInterval = ((handler: TimerHandler, timeout?: number, ...args: unknown[]) => {
      if (timeout === 60_000 && typeof handler === 'function') {
        (window as Window & { triggerRefresh?: () => void }).triggerRefresh = () =>
          handler(...args);
        return 0;
      }
      return realInterval(handler, timeout, ...args);
    }) as typeof window.setInterval;
  });
  await page.route('**/api/me', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: '{"id":"test","name":"Test operator","role":"staff"}',
    }),
  );
  await page.route('**/api/admin/overview', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: '{"error":"unavailable"}',
    }),
  );
  let calls = 0;
  let releaseOld!: () => void;
  const oldPending = new Promise<void>((resolve) => {
    releaseOld = resolve;
  });
  await page.route('**/api/admin-session', async (route) => {
    const call = ++calls;
    if (call === 2) await oldPending;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        operator: { id: 'test', name: 'Test operator' },
        mfaRequired: false,
        mfaEnrolled: true,
        unlockedUntil: call <= 2 ? Date.now() + 600_000 : null,
        store: 'demo',
        projectId: null,
      }),
    });
  });
  await page.route('**/api/admin-session/lock', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: '{"ok":true}',
    }),
  );
  await page.goto('/admin');
  await expect(page.getByRole('button', { name: 'Khóa màn hình' })).toBeVisible();
  await page.evaluate(() => (window as Window & { triggerRefresh?: () => void }).triggerRefresh!());
  await expect.poll(() => calls).toBe(2);
  await page.getByRole('button', { name: 'Khóa màn hình' }).click();
  await expect(page.getByText('Mở khóa trang quản trị')).toBeVisible();
  await expect.poll(() => calls).toBe(3);
  releaseOld();
  await page.waitForTimeout(300);
  await expect(page.getByText('Mở khóa trang quản trị')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Khóa màn hình' })).toHaveCount(0);
});
