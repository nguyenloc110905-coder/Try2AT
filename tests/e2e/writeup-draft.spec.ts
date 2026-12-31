import { expect, test } from '@playwright/test';

for (const changedField of ['title', 'content'] as const) {
  test(`keeps the complete draft when ${changedField} is still being edited as submission finishes`, async ({
    page,
    context,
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
    const uid = await page.evaluate(
      async () => (await (await fetch('/api/me')).json()).id as string,
    );
    const labId = 'ch01-orders-idor';
    const url = `/labs/${labId}/writeup`;
    await context.route(`**/api/labs/${labId}/writeup`, (route) =>
      route.fulfill({
        json: { labId, title: 'Sample lab', writeup: '# Sample\n\nOfficial content.' },
      }),
    );
    let releaseResponse: () => void = () => {};
    let requestReceived: () => void = () => {};
    const responseHeld = new Promise<void>((resolve) => {
      releaseResponse = resolve;
    });
    const requestStarted = new Promise<void>((resolve) => {
      requestReceived = resolve;
    });
    await context.route(`**/api/labs/${labId}/community-writeups`, async (route) => {
      if (route.request().method() !== 'POST') return route.continue();
      requestReceived();
      await responseHeld;
      await route.fulfill({
        status: 201,
        json: {
          id: 'submitted',
          title: 'Original title',
          content: 'Sample writeup',
          status: 'pending',
        },
      });
    });
    await page.goto(url);
    await page.getByRole('button', { name: 'Write your own writeup' }).click();
    const title = page.getByLabel('Writeup title (min 3 characters)');
    const content = page.getByLabel('Analysis & remediation (min 40 characters)');
    const originalContent =
      'Original analysis with enough detail to satisfy the minimum length for submission.';
    await title.fill('Original title');
    await content.fill(originalContent);
    const titleKey = `try2at:lab-draft:${JSON.stringify([uid, labId, 'writeup-title'])}`;
    const contentKey = `try2at:lab-draft:${JSON.stringify([uid, labId, 'writeup-content'])}`;
    await expect
      .poll(() =>
        page.evaluate(
          (keys) => keys.map((key) => localStorage.getItem(key)),
          [titleKey, contentKey],
        ),
      )
      .toEqual(['Original title', originalContent]);

    const other = await context.newPage();
    await other.goto(url);
    await other.getByRole('button', { name: 'Write your own writeup' }).click();
    await expect(other.getByLabel('Writeup title (min 3 characters)')).toHaveValue(
      'Original title',
    );
    const changedKey = changedField === 'title' ? titleKey : contentKey;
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
    }, `try2at:lab-draft:${changedKey}`);
    await other.waitForFunction(() => (window as typeof window & { held: boolean }).held);

    await page.getByRole('button', { name: 'Submit writeup' }).click();
    await requestStarted;
    const changed =
      changedField === 'title'
        ? 'New title from other tab'
        : 'New content from other tab while submission is pending.';
    const otherField = other.getByLabel(
      changedField === 'title'
        ? 'Writeup title (min 3 characters)'
        : 'Analysis & remediation (min 40 characters)',
    );
    await otherField.fill(changed);
    await expect
      .poll(() => other.evaluate((key) => sessionStorage.getItem(`${key}:pending`), changedKey))
      .not.toBeNull();
    releaseResponse();
    await expect(
      page.getByText('Your draft is still in the editor', { exact: false }),
    ).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(
          (keys) => keys.map((key) => localStorage.getItem(key)),
          [titleKey, contentKey],
        ),
      )
      .toEqual(['Original title', originalContent]);
    await other.evaluate(() =>
      (window as typeof window & { releaseTestLock: () => void }).releaseTestLock(),
    );
    const expected =
      changedField === 'title' ? [changed, originalContent] : ['Original title', changed];
    await expect
      .poll(() =>
        page.evaluate(
          (keys) => keys.map((key) => localStorage.getItem(key)),
          [titleKey, contentKey],
        ),
      )
      .toEqual(expected);
    await page.getByRole('button', { name: 'Write your own writeup' }).click();
    await expect(title).toHaveValue(expected[0]!);
    await expect(content).toHaveValue(expected[1]!);
  });
}
