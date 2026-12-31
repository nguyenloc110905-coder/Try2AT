import { expect, request, test, type APIRequestContext, type Page } from '@playwright/test';

const DEMO_CODE = process.env.E2E_INVITE_CODE ?? 'DEMO-HOCVIEN';

interface ErrorTracker {
  consoleErrors: string[];
  pageErrors: string[];
  cspViolations: string[];
}

function attachErrorTracker(page: Page): ErrorTracker {
  const tracker: ErrorTracker = {
    consoleErrors: [],
    pageErrors: [],
    cspViolations: [],
  };
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      tracker.consoleErrors.push(text);
      if (/content security policy|csp|base-uri/i.test(text)) {
        tracker.cspViolations.push(text);
      }
    }
  });
  page.on('pageerror', (err) => {
    tracker.pageErrors.push(err.message);
  });
  return tracker;
}

async function signInWithAccessCode(page: Page, code = DEMO_CODE): Promise<void> {
  await page.goto('/login');
  await submitAccessCode(page, code);
}

async function submitAccessCode(page: Page, code = DEMO_CODE): Promise<void> {
  const accessCodeTab = page.getByRole('tab', { name: 'Access Code' });
  await expect(accessCodeTab).toBeVisible();
  await accessCodeTab.click();
  await page.getByLabel('Access / Invite Code').fill(code);
  await page.getByRole('button', { name: /^Sign in( with Access Code)?$/ }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 15_000 });
}

async function ensureRulesAccepted(page: Page): Promise<void> {
  const me = page.waitForResponse((res) => res.url().endsWith('/api/me'));
  await page.goto('/rules');
  await me;
  const alreadyRecorded = page.getByText(/Agreement recorded:/i);
  const acceptBtn = page.getByRole('button', { name: 'Accept Rules of Engagement' });
  await expect(alreadyRecorded.or(acceptBtn)).toBeVisible();
  if (await alreadyRecorded.isVisible()) return;

  const checkbox = page.getByRole('checkbox', {
    name: /I have read and agree to follow the Academy Scope/i,
  });
  // The page may not be hydrated yet, so scroll again until React has seen it.
  await expect(async () => {
    await page.evaluate(() => {
      const box = document.querySelector('.rules-scrollbox');
      if (box) {
        box.scrollTop = 0;
        box.scrollTop = box.scrollHeight;
        box.dispatchEvent(new Event('scroll', { bubbles: true }));
      }
    });
    await expect(checkbox).toBeEnabled({ timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  await checkbox.check();
  await expect(acceptBtn).toBeEnabled();
  await acceptBtn.click();
  await expect(page.getByText(/Agreement recorded:|Rules accepted/i).first()).toBeVisible();
}

test.describe('Golden Browser E2E Journeys (Round 4)', () => {
  test('1. Landing / redesign, live lab count, theme toggle & interactive workbench', async ({
    page,
  }) => {
    const tracker = attachErrorTracker(page);
    await page.goto('/');

    await expect(page.getByText(/141 verified live labs/i).first()).toBeVisible();

    // Verify Dark/Light theme toggle updates html[data-theme] cleanly
    const initialTheme = await page.evaluate(
      () => document.documentElement.dataset.theme ?? 'dark',
    );
    const themeBtn = page.getByRole('button', { name: /Switch to (light|dark) theme/i });
    await expect(themeBtn).toBeVisible();
    await themeBtn.click();
    const toggledTheme = await page.evaluate(() => document.documentElement.dataset.theme);
    expect(toggledTheme).not.toBe(initialTheme);
    await themeBtn.click();
    const restoredTheme = await page.evaluate(() => document.documentElement.dataset.theme);
    expect(restoredTheme).toBe(initialTheme);

    // Interactive HTTP workbench: GraphQL schema + Apply server fix -> 403 Forbidden
    await page.getByRole('tab', { name: /GraphQL schema/i }).click();
    await page.getByRole('switch', { name: /Apply server fix/i }).click();
    await expect(page.getByText(/403 Forbidden/i).first()).toBeVisible();

    expect(tracker.consoleErrors).toEqual([]);
    expect(tracker.pageErrors).toEqual([]);
  });

  test('First lab visit asks for the rules in place, then starts the lab', async ({ page }) => {
    await signInWithAccessCode(page, process.env.E2E_STAFF_CODE ?? 'DEMO-STAFF');
    await page.goto('/labs/ch01-orders-idor/workspace');

    const dialog = page.getByRole('dialog', { name: 'Rules of Engagement' });
    await expect(dialog).toBeVisible({ timeout: 20_000 });
    await dialog.locator('.rules-scrollbox').evaluate((el) => (el.scrollTop = el.scrollHeight));
    await dialog.getByRole('checkbox').check();
    await dialog.getByRole('button', { name: 'Accept and continue' }).click();

    await expect(dialog).toBeHidden();
    await expect(page.locator('iframe[title*="Live lab target"]')).toBeVisible({ timeout: 20_000 });
    expect(page.url()).toContain('/labs/ch01-orders-idor/workspace');
  });

  test('2. Lab solve workspace, Target App login, Sync Cookies & Forge HTML Preview CSP', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await page.addInitScript(() => {
      const violations: string[] = [];
      (window as unknown as { __e2eCspViolations: string[] }).__e2eCspViolations = violations;
      document.addEventListener('securitypolicyviolation', (e) => {
        violations.push(`${e.violatedDirective}: ${e.blockedURI}`);
      });
    });

    const tracker = attachErrorTracker(page);
    await signInWithAccessCode(page);
    await ensureRulesAccepted(page);

    await page.goto('/labs/ch01-orders-idor/workspace');

    const targetFrameEl = page.locator('iframe[title*="Live lab target"]');
    await expect(targetFrameEl).toBeVisible({ timeout: 20_000 });
    await expect(targetFrameEl).toHaveAttribute('src', /http.+ch01-orders-idor/i, {
      timeout: 20_000,
    });

    // The first-visit guide blocks the workspace until the learner dismisses it.
    const skipTour = page.getByRole('button', { name: 'Skip all' });
    await expect(skipTour).toBeVisible({ timeout: 15_000 });
    await skipTour.click();

    // Verify Target App login inside the lab iframe
    const targetFrame = page.frameLocator('iframe[title*="Live lab target"]');
    const accountLink = targetFrame.getByRole('link', { name: /Account|Sign In/i }).first();
    await expect(accountLink).toBeVisible({ timeout: 15_000 });
    await accountLink.click();

    await expect(targetFrame.getByRole('main').getByText(/alice/i).first()).toBeVisible();
    await targetFrame.getByRole('button', { name: 'Sign In' }).click();
    await expect(targetFrame.getByRole('button', { name: /Sign Out/i })).toBeVisible({
      timeout: 15_000,
    });

    // Verify Sync Cookies control is present in Forge
    await page.getByRole('tab', { name: 'Forge' }).click();
    const syncCookiesBtn = page.getByRole('button', { name: 'Sync Cookies' });
    await expect(syncCookiesBtn).toBeVisible();
    await syncCookiesBtn.click();

    // Send a Forge request and inspect HTML Preview (CSP base-uri 'self' clean)
    await page.getByRole('button', { name: /Send \(Ctrl\+Enter\)/i }).click();
    const htmlTabBtn = page.getByRole('button', { name: 'HTML', exact: true });
    await expect(htmlTabBtn).toBeVisible({ timeout: 15_000 });
    await htmlTabBtn.click();

    const previewFrame = page.locator('iframe[title="Sandboxed HTML response preview"]');
    await expect(previewFrame).toBeVisible();
    const srcDoc = await previewFrame.getAttribute('srcdoc');
    expect(srcDoc).toBeTruthy();
    expect(srcDoc).not.toMatch(/<base\b/i);
    expect(srcDoc).toMatch(/href="https?:\/\/[^"]+\/theme\.css"/i);

    const domCspViolations = await page.evaluate(
      () => (window as unknown as { __e2eCspViolations?: string[] }).__e2eCspViolations ?? [],
    );
    expect(domCspViolations).toEqual([]);
    expect(tracker.cspViolations).toEqual([]);
    expect(tracker.pageErrors).toEqual([]);
  });

  test.describe('Purchases and exam access', () => {
    let staff: APIRequestContext;
    let billingWasPaused: boolean;

    test.beforeAll(async () => {
      staff = await request.newContext({
        baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3001',
      });
      const login = await staff.post('/api/login', {
        headers: { 'x-requested-with': 'fetch' },
        data: { code: process.env.E2E_STAFF_CODE ?? 'DEMO-STAFF' },
      });
      expect(login.ok()).toBeTruthy();
      const site = await staff.get('/api/admin/site');
      expect(site.ok()).toBeTruthy();
      billingWasPaused = ((await site.json()) as { paused: string[] }).paused.includes('billing');
      const update = await staff.patch('/api/admin/site/features', {
        headers: { 'x-requested-with': 'fetch' },
        data: { feature: 'billing', paused: false },
      });
      expect(update.ok()).toBeTruthy();
    });

    test.afterAll(async () => {
      if (!staff) return;
      if (billingWasPaused !== undefined) {
        const update = await staff.patch('/api/admin/site/features', {
          headers: { 'x-requested-with': 'fetch' },
          data: { feature: 'billing', paused: billingWasPaused },
        });
        expect(update.ok()).toBeTruthy();
      }
      await staff.dispose();
    });

    test('3. Billing PayOS VND, centered Enterprise Sandbox modal & Org pending invite consent', async ({
      page,
    }) => {
      test.setTimeout(60_000);
      await signInWithAccessCode(page);

      await page.goto('/billing');
      await page.getByRole('button', { name: /PayOS \(VN \/ VND\)/i }).click();
      await expect(page.getByText(/Vietnam Dong \(VND\)/i)).toBeVisible();
      await expect(page.getByText(/₫/).first()).toBeVisible();

      const enterpriseBtn = page.getByRole('button', {
        name: /Test Enterprise Sandbox|Enterprise Active/i,
      });
      await expect(enterpriseBtn).toBeVisible();
      if (/Test Enterprise Sandbox/i.test(await enterpriseBtn.innerText())) {
        await enterpriseBtn.click();

        const modalTitle = page.locator('#sandbox-checkout-title');
        await expect(modalTitle).toBeVisible();

        // Verify modal card is centered inside the viewport
        const cardBox = await page
          .locator('[role="dialog"][aria-labelledby="sandbox-checkout-title"] > div')
          .boundingBox();
        const viewport = page.viewportSize();
        expect(cardBox).not.toBeNull();
        expect(viewport).not.toBeNull();
        if (cardBox && viewport) {
          const cardCenterX = cardBox.x + cardBox.width / 2;
          const cardCenterY = cardBox.y + cardBox.height / 2;
          expect(Math.abs(cardCenterX - viewport.width / 2)).toBeLessThan(80);
          expect(Math.abs(cardCenterY - viewport.height / 2)).toBeLessThan(120);
        }

        await page.getByRole('button', { name: 'Confirm test payment' }).click();
        await expect(
          page.getByRole('button', { name: /Enterprise Active \(Sandbox\)/i }),
        ).toBeVisible({
          timeout: 15_000,
        });
      }

      // Create organization on /org and verify 202 pending invite excludes non-consented member
      await page.goto('/org');
      await page.getByRole('button', { name: '+ New Organization' }).click();
      const uniqueSuffix = Date.now().toString(36);
      const orgSection = page.locator('section[aria-label="Create organization"]');
      await orgSection.getByPlaceholder('Acme AppSec Team').fill(`E2E Sec Org ${uniqueSuffix}`);
      await orgSection.getByRole('button', { name: 'Create Organization' }).click();

      const membersSection = page.locator('section[aria-label="Organization members"]');
      await expect(membersSection).toBeVisible({ timeout: 15_000 });

      const invitedEmail = `pending-${uniqueSuffix}@example.com`;
      await membersSection.getByPlaceholder('engineer@acme.com').fill(invitedEmail);
      await membersSection.getByPlaceholder('Alex Rivera').fill('Pending Consent Engineer');

      const inviteResponsePromise = page.waitForResponse(
        (res) =>
          res.url().includes('/api/orgs/') &&
          res.url().endsWith('/members') &&
          res.request().method() === 'POST',
      );
      await membersSection.getByRole('button', { name: 'Send Invite' }).click();
      const inviteResponse = await inviteResponsePromise;
      expect(inviteResponse.status()).toBe(202);

      await expect(page.getByText(/Pending Invitations \(/i)).toBeVisible();
      await expect(page.getByText(invitedEmail)).toBeVisible();

      const memberTableBodyText = await membersSection.locator('tbody').first().innerText();
      expect(memberTableBodyText).not.toContain(invitedEmail);
    });

    test('4. Exam isolation (ch90-exam-* zero-leak) & /verify/[certId] Light Mode contrast', async ({
      page,
    }) => {
      test.setTimeout(60_000);
      await signInWithAccessCode(page);
      await ensureRulesAccepted(page);

      // /labs must hide all ch90-exam-* targets
      await page.goto('/labs');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      const labsBody = await page.content();
      expect(labsBody).not.toContain('ch90-exam-');

      // Ensure TCWA voucher via sandbox if needed, then start or resume TCWA exam
      await page.goto('/exam');
      const resumeLink = page
        .getByRole('link', { name: /Resume TCWA Exam|Resume Active Exam/i })
        .first();
      const startBtn = page.getByRole('button', { name: /(Start|Retake) TCWA Timed Exam/i });
      const voucherRequired = page.getByText(/A TCWA voucher is required to start/i);
      await expect(resumeLink.or(startBtn).or(voucherRequired)).toBeVisible({ timeout: 15_000 });

      if (await resumeLink.isVisible()) {
        await resumeLink.click();
      } else {
        await page.goto('/billing');
        const buyTcwaBtn = page.getByRole('button', { name: /Buy TCWA Voucher/i });
        await expect(buyTcwaBtn).toBeVisible();
        await buyTcwaBtn.click();
        await expect(page.locator('#sandbox-checkout-title')).toBeVisible();
        await page.getByRole('button', { name: 'Confirm test payment' }).click();
        await expect(page.getByText(/Test payment done/i)).toBeVisible({ timeout: 15_000 });

        await page.goto('/exam');
        await page.getByRole('button', { name: /(Start|Retake) TCWA Timed Exam/i }).click();
        await page.getByRole('button', { name: 'Start TCWA Now' }).click();
      }

      await page.waitForURL(/\/exam\/.+/, { timeout: 15_000 });

      // Launch stage 1 target and verify opaque /stage/s_... URL and zero ch90-exam- leak
      const firstStageCard = page.locator('#exam-stage-0');
      await expect(firstStageCard).toBeVisible();

      const popupPromise = page.waitForEvent('popup', { timeout: 10_000 }).catch(() => null);
      await firstStageCard.getByRole('button', { name: /Launch Target App/i }).click();
      const popup = await popupPromise;

      const openTargetLink = firstStageCard.getByRole('link', { name: /Open Target/i });
      await expect(openTargetLink).toBeVisible({ timeout: 15_000 });
      const stageUrl = await openTargetLink.getAttribute('href');
      if (popup) {
        await popup.close();
      }

      expect(stageUrl).toBeTruthy();
      expect(stageUrl).toMatch(/\/stage\/s_[a-zA-Z0-9_-]+/);
      expect(stageUrl).not.toContain('ch90-exam-');

      // Verify target /account page exposes candidate / candidate123 and zero ch90-exam- strings
      // The link signs in with a one-off token; follow it first, then read a page under the same stage.
      await page.request.get(String(stageUrl));
      const stageBase = String(stageUrl).match(/^.*?\/stage\/s_[a-zA-Z0-9_-]+/)?.[0];
      const accountUrl = `${stageBase}/account`;
      const accountRes = await page.request.get(accountUrl);
      expect(accountRes.ok()).toBe(true);
      const accountHtml = await accountRes.text();
      expect(accountHtml).not.toContain('ch90-exam-');
      expect(accountHtml).toContain('candidate');
      expect(accountHtml).toContain('candidate123');

      // Verify /verify/[certId] Light Mode .topbar contrast & ch90-exam-* domain label masking
      const mockCertId = 'cert-e2e-tcwa-verify';
      await page.route(`**/api/public/certificates/${mockCertId}`, async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            valid: true,
            revoked: false,
            revokedAt: null,
            revokedReason: null,
            certId: mockCertId,
            issuer: 'Try2AT Web Security Academy',
            recipientName: 'Demo Learner',
            recipientHandle: 'demo-learner',
            pathId: 'exam-tcwa',
            pathTitle: 'Try2AT Certified Web Associate (TCWA)',
            solvedCount: 2,
            solvedLabIds: ['ch90-exam-catalog', 'ch90-exam-graphql'],
            issuedAt: Date.now(),
            signatureDigest: 'e2e-hmac-digest-0123456789abcdef',
            verifyUrl: `/verify/${mockCertId}`,
            pdfUrl: null,
          }),
        });
      });

      await page.goto(`/verify/${mockCertId}`);
      await expect(page.getByText('API Discovery & Schema Audit')).toBeVisible();
      await expect(page.getByText('GraphQL Security')).toBeVisible();
      const verifyHtml = await page.content();
      expect(verifyHtml).not.toContain('ch90-exam-');

      // Switch to Light Mode and verify .topbar computed background is genuinely light
      await page.evaluate(() => {
        localStorage.setItem('try2at_theme', 'light');
        document.documentElement.dataset.theme = 'light';
      });
      const topbarBg = await page.evaluate(() => {
        const header = document.querySelector('header');
        return header ? getComputedStyle(header).backgroundColor : '';
      });
      // Browsers report color-mix() results as color(srgb 0-1 ...), plain colours as rgb(0-255 ...).
      const scale = topbarBg.startsWith('color(srgb') ? 255 : 1;
      const channels = (topbarBg.match(/[\d.]+/g) ?? []).slice(0, 3).map((n) => Number(n) * scale);
      expect(channels).toHaveLength(3);
      for (const channel of channels) expect(channel).toBeGreaterThan(200);
    });
  });

  test('5. A visitor reads a public guide, then signs in to open the full lesson', async ({
    page,
  }) => {
    await page.goto('/guides');
    await page.getByRole('link', { name: /^SQL injection/ }).click();
    await expect(page).toHaveURL(/\/guides\/sql-injection$/);
    await expect(page.getByRole('heading', { level: 1, name: 'SQL injection' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Knowledge Check Quiz' })).toHaveCount(0);

    await page.getByRole('link', { name: 'Continue with a free account' }).click();
    await page.waitForURL(/\/login\?next=/);
    await submitAccessCode(page);
    await expect(page).toHaveURL(/\/topics\/sql-injection$/);
    await expect(page.getByRole('heading', { name: 'Knowledge Check Quiz' })).toBeVisible();
  });
});
