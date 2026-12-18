import assert from 'node:assert/strict';
import express from 'express';
import { mkdtempSync, rmSync } from 'node:fs';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { flagFor, labSecret, sign } from '../../../core/crypto.ts';
import { loadLab } from '../../../core/spec.ts';
import { createLabRouter } from '../lab-router.ts';
import type { Tenants } from '../tenant.ts';
import { sendTenantEmail, tenantEmailAddress } from './email-client.ts';

const MASTER = 'test-master-secret-for-lab-tools-000000';
const LAB_ID = 'ch01-orders-idor';
const SECRET = labSecret(MASTER, LAB_ID);

async function enterSession(baseUrl: string, tenantId: string, basePath = ''): Promise<string> {
  const token = sign(SECRET, { uid: tenantId, lab: LAB_ID }, 300);
  const res = await fetch(`${baseUrl}${basePath}/enter?token=${encodeURIComponent(token)}`, {
    redirect: 'manual',
  });
  assert.equal(res.status, 302);
  const setCookie = res.headers.get('set-cookie');
  assert.ok(setCookie, 'Expected Set-Cookie header from /enter');
  return setCookie.split(';')[0];
}

describe('lab-shop Academy tools & flag verification (single-lab mode)', () => {
  let tmpDir: string;
  let srv: Server;
  let baseUrl: string;
  let tenants: Tenants;
  let cookieA: string;
  let cookieB: string;

  before(async () => {
    tmpDir = mkdtempSync(join(tmpdir(), 'try2at-tools-single-'));
    const spec = loadLab(LAB_ID);
    const mounted = await createLabRouter({
      spec,
      secret: SECRET,
      basePath: '',
      dataDir: tmpDir,
      portalOrigin: 'http://localhost:3001',
    });
    tenants = mounted.tenants;

    const app = express();
    app.use('/', mounted.router);
    await new Promise<void>((resolve) => {
      srv = app.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = srv.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;

    cookieA = await enterSession(baseUrl, 'tenant_a');
    cookieB = await enterSession(baseUrl, 'tenant_b');
  });

  after(async () => {
    await new Promise<void>((resolve) => srv.close(() => resolve()));
    tenants.closeAll();
    rmSync(tmpDir, { recursive: true, force: true });
  });

  it('renders clean Academy chrome labels and routes on storefront home', async () => {
    const res = await fetch(`${baseUrl}/`, { headers: { Cookie: cookieA } });
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.ok(html.includes('NOT SOLVED'));
    assert.ok(html.includes('href="/mail"') && html.includes('Email Client'));
    assert.ok(html.includes('href="/sandbox"') && html.includes('Response Sandbox'));
    assert.ok(html.includes('href="/webhooks"') && html.includes('Webhook Inspector'));
    assert.ok(!html.includes('/exploit'));
    assert.ok(!html.includes('Go to exploit server'));
    assert.ok(!html.includes('/collaborator'));
    assert.ok(!html.includes('FLAG{'));
  });

  it('isolates Email Client messages strictly per tenant', async () => {
    sendTenantEmail(tenants.open('tenant_a'), 'tenant_a', {
      sender: 'billing@shop.local',
      subject: 'Receipt for Tenant A',
      bodyText: 'Secret verification code: ALPHA-111',
    });
    sendTenantEmail(tenants.open('tenant_b'), 'tenant_b', {
      sender: 'billing@shop.local',
      subject: 'Receipt for Tenant B',
      bodyText: 'Secret verification code: BRAVO-222',
    });

    const mailA = (await (
      await fetch(`${baseUrl}/api/mail`, { headers: { Cookie: cookieA } })
    ).json()) as {
      emails: { subject: string; body_text: string }[];
      unread: number;
    };
    const mailB = (await (
      await fetch(`${baseUrl}/api/mail`, { headers: { Cookie: cookieB } })
    ).json()) as {
      emails: { subject: string; body_text: string }[];
      unread: number;
    };

    assert.equal(mailA.emails.length, 1);
    assert.equal(mailA.emails[0].subject, 'Receipt for Tenant A');
    assert.ok(!JSON.stringify(mailA).includes('BRAVO-222'));

    assert.equal(mailB.emails.length, 1);
    assert.equal(mailB.emails[0].subject, 'Receipt for Tenant B');
    assert.ok(!JSON.stringify(mailB).includes('ALPHA-111'));

    const pageA = await (await fetch(`${baseUrl}/mail`, { headers: { Cookie: cookieA } })).text();
    assert.ok(pageA.includes('Receipt for Tenant A'));
    assert.ok(!pageA.includes('Receipt for Tenant B'));

    // Clearing Tenant A inbox must not affect Tenant B
    const clearRes = await fetch(`${baseUrl}/mail/clear`, {
      method: 'POST',
      headers: { Cookie: cookieA },
      redirect: 'manual',
    });
    assert.equal(clearRes.status, 302);

    const mailAAfter = (await (
      await fetch(`${baseUrl}/api/mail`, { headers: { Cookie: cookieA } })
    ).json()) as {
      emails: unknown[];
    };
    const mailBAfter = (await (
      await fetch(`${baseUrl}/api/mail`, { headers: { Cookie: cookieB } })
    ).json()) as {
      emails: unknown[];
    };
    assert.equal(mailAAfter.emails.length, 0);
    assert.equal(mailBAfter.emails.length, 1);
  });

  it('never exposes raw internal portal UIDs (u_admin, u_demo_sv) in sandbox mailbox addresses', async () => {
    assert.equal(tenantEmailAddress('u_admin'), 'learner@mail.try2at.local');
    assert.equal(tenantEmailAddress('u_demo_sv'), 'learner@mail.try2at.local');
    assert.equal(tenantEmailAddress('u_hocvien'), 'learner@mail.try2at.local');
    assert.equal(tenantEmailAddress('AbCdEf1234567890GhIjKlMnOpQr'), 'learner@mail.try2at.local');

    const internalCookie = await enterSession(baseUrl, 'u_demo_sv');
    sendTenantEmail(tenants.open('u_demo_sv'), 'u_demo_sv', {
      sender: 'security@shop.local',
      subject: 'MFA Verification Code',
      bodyText: 'Code: 482910',
    });

    const mailJson = (await (
      await fetch(`${baseUrl}/api/mail`, { headers: { Cookie: internalCookie } })
    ).json()) as {
      address: string;
      emails: { recipient: string; subject: string }[];
    };
    assert.equal(mailJson.address, 'learner@mail.try2at.local');
    assert.ok(!mailJson.address.includes('u_demo_sv'));
    assert.equal(mailJson.emails[0]?.recipient, 'learner@mail.try2at.local');

    const mailHtml = await (
      await fetch(`${baseUrl}/mail`, { headers: { Cookie: internalCookie } })
    ).text();
    assert.ok(mailHtml.includes('learner@mail.try2at.local'));
    assert.ok(!mailHtml.includes('u_demo_sv@mail.try2at.local'));
  });

  it('isolates Response Sandbox configs and logs per tenant and enforces safe Content-Type allowlist', async () => {
    const saveA = await fetch(`${baseUrl}/sandbox/save`, {
      method: 'POST',
      headers: {
        Cookie: cookieA,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        path: '/alpha-mock',
        statusCode: 201,
        contentType: 'application/json',
        body: '{"tenant":"alpha"}',
      }),
    });
    assert.equal(saveA.status, 200);

    const saveB = await fetch(`${baseUrl}/sandbox/save`, {
      method: 'POST',
      headers: {
        Cookie: cookieB,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        path: '/bravo-mock',
        statusCode: 200,
        contentType: 'application/javascript', // Disallowed -> must fall back to text/plain
        body: 'plain text fallback for bravo',
      }),
    });
    assert.equal(saveB.status, 200);

    const previewA = await fetch(`${baseUrl}/sandbox/preview?probe=a1`, {
      headers: { Cookie: cookieA, 'User-Agent': 'Agent-Alpha' },
    });
    assert.equal(previewA.status, 201);
    assert.match(previewA.headers.get('content-type') ?? '', /^application\/json/i);
    assert.equal(await previewA.text(), '{"tenant":"alpha"}');

    const previewB = await fetch(`${baseUrl}/sandbox/preview?probe=b1`, {
      headers: { Cookie: cookieB, 'User-Agent': 'Agent-Bravo' },
    });
    assert.equal(previewB.status, 200);
    assert.match(previewB.headers.get('content-type') ?? '', /^text\/plain/i);
    assert.equal(await previewB.text(), 'plain text fallback for bravo');

    const apiA = (await (
      await fetch(`${baseUrl}/api/sandbox`, { headers: { Cookie: cookieA } })
    ).json()) as {
      response: { body: string };
      logs: { query: string; user_agent: string }[];
    };
    const apiB = (await (
      await fetch(`${baseUrl}/api/sandbox`, { headers: { Cookie: cookieB } })
    ).json()) as {
      response: { body: string };
      logs: { query: string; user_agent: string }[];
    };

    assert.equal(apiA.logs.length, 1);
    assert.equal(apiA.logs[0].query, 'probe=a1');
    assert.ok(!JSON.stringify(apiA).includes('bravo'));

    assert.equal(apiB.logs.length, 1);
    assert.equal(apiB.logs[0].query, 'probe=b1');
    assert.ok(!JSON.stringify(apiB).includes('alpha'));

    // Clearing Tenant A logs must not clear Tenant B logs
    const clearA = await fetch(`${baseUrl}/sandbox/clear-log`, {
      method: 'POST',
      headers: { Cookie: cookieA, 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.equal(clearA.status, 200);

    const apiAAfter = (await (
      await fetch(`${baseUrl}/api/sandbox`, { headers: { Cookie: cookieA } })
    ).json()) as {
      logs: unknown[];
    };
    const apiBAfter = (await (
      await fetch(`${baseUrl}/api/sandbox`, { headers: { Cookie: cookieB } })
    ).json()) as {
      logs: unknown[];
    };
    assert.equal(apiAAfter.logs.length, 0);
    assert.equal(apiBAfter.logs.length, 1);
  });

  it('isolates Webhook Inspector callbacks strictly per tenant', async () => {
    const infoA = (await (
      await fetch(`${baseUrl}/api/webhooks`, { headers: { Cookie: cookieA } })
    ).json()) as {
      token: string;
      callbackPath: string;
      events: unknown[];
    };
    const infoB = (await (
      await fetch(`${baseUrl}/api/webhooks`, { headers: { Cookie: cookieB } })
    ).json()) as {
      token: string;
      callbackPath: string;
      events: unknown[];
    };

    assert.notEqual(infoA.token, infoB.token);
    assert.equal(infoA.callbackPath, `/hook/${infoA.token}/ping`);

    // Unauthenticated callback to Tenant A's unique URL succeeds and is recorded only for Tenant A
    const hookRes = await fetch(`${baseUrl}/hook/${infoA.token}/ping?src=testA`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Callback-Id': 'cb-alpha' },
      body: JSON.stringify({ event: 'order.paid', ref: 'A-42' }),
    });
    assert.equal(hookRes.status, 200);
    assert.deepEqual(await hookRes.json(), { ok: true });

    // Unknown token returns 404
    const badHook = await fetch(`${baseUrl}/hook/0000000000000000/ping`, { method: 'POST' });
    assert.equal(badHook.status, 404);

    const afterA = (await (
      await fetch(`${baseUrl}/api/webhooks`, { headers: { Cookie: cookieA } })
    ).json()) as {
      events: { method: string; path: string; query: string; body: string; headers_json: string }[];
    };
    const afterB = (await (
      await fetch(`${baseUrl}/api/webhooks`, { headers: { Cookie: cookieB } })
    ).json()) as {
      events: unknown[];
    };

    assert.equal(afterA.events.length, 1);
    assert.equal(afterA.events[0].method, 'POST');
    assert.equal(afterA.events[0].path, '/ping');
    assert.equal(afterA.events[0].query, 'src=testA');
    assert.ok(afterA.events[0].body.includes('A-42'));
    assert.ok(afterA.events[0].headers_json.includes('cb-alpha'));
    assert.equal(afterB.events.length, 0);

    // Send a webhook to Tenant B, then clear Tenant A -> Tenant B keeps its event
    await fetch(`${baseUrl}/hook/${infoB.token}/notify`, {
      method: 'GET',
    });
    await fetch(`${baseUrl}/webhooks/clear`, {
      method: 'POST',
      headers: { Cookie: cookieA, 'Content-Type': 'application/json' },
      body: '{}',
    });

    const finalA = (await (
      await fetch(`${baseUrl}/api/webhooks`, { headers: { Cookie: cookieA } })
    ).json()) as {
      events: unknown[];
    };
    const finalB = (await (
      await fetch(`${baseUrl}/api/webhooks`, { headers: { Cookie: cookieB } })
    ).json()) as {
      events: unknown[];
    };
    assert.equal(finalA.events.length, 0);
    assert.equal(finalB.events.length, 1);
  });

  it('verifies tenant-scoped flags via POST /api/submit-flag and rejects wrong or cross-tenant tokens', async () => {
    const flagA = flagFor(SECRET, 'tenant_a');
    const flagB = flagFor(SECRET, 'tenant_b');

    // Wrong token -> 400 + correct: false
    const wrongRes = await fetch(`${baseUrl}/api/submit-flag`, {
      method: 'POST',
      headers: { Cookie: cookieA, 'Content-Type': 'application/json' },
      body: JSON.stringify({ flag: 'FLAG{wrong_token_value}' }),
    });
    assert.equal(wrongRes.status, 400);
    assert.equal((await wrongRes.json()).correct, false);

    // Other tenant's valid flag -> 400 + correct: false
    const crossRes = await fetch(`${baseUrl}/api/submit-flag`, {
      method: 'POST',
      headers: { Cookie: cookieA, 'Content-Type': 'application/json' },
      body: JSON.stringify({ flag: flagB }),
    });
    assert.equal(crossRes.status, 400);
    assert.equal((await crossRes.json()).correct, false);

    // Valid token for Tenant A -> 200 + solved: true
    const okRes = await fetch(`${baseUrl}/api/submit-flag`, {
      method: 'POST',
      headers: { Cookie: cookieA, 'Content-Type': 'application/json' },
      body: JSON.stringify({ flag: flagA }),
    });
    assert.equal(okRes.status, 200);
    const okJson = (await okRes.json()) as { correct: boolean; solved: boolean };
    assert.equal(okJson.correct, true);
    assert.equal(okJson.solved, true);

    // Tenant A status is solved, Tenant B remains unsolved
    const statusA = (await (
      await fetch(`${baseUrl}/api/status`, { headers: { Cookie: cookieA } })
    ).json()) as {
      solved: boolean;
    };
    const statusB = (await (
      await fetch(`${baseUrl}/api/status`, { headers: { Cookie: cookieB } })
    ).json()) as {
      solved: boolean;
    };
    assert.equal(statusA.solved, true);
    assert.equal(statusB.solved, false);

    const htmlA = await (await fetch(`${baseUrl}/`, { headers: { Cookie: cookieA } })).text();
    assert.ok(htmlA.includes('SOLVED ✓'));
    assert.ok(htmlA.includes('solved-banner visible'));
  });
});

describe('lab-shop Academy tools (multi-lab hub basePath mode)', () => {
  let tmpDir: string;
  let srv: Server;
  let baseUrl: string;
  let tenants: Tenants;
  const basePath = `/lab/${LAB_ID}`;

  before(async () => {
    tmpDir = mkdtempSync(join(tmpdir(), 'try2at-tools-multi-'));
    const spec = loadLab(LAB_ID);
    const mounted = await createLabRouter({
      spec,
      secret: SECRET,
      basePath,
      dataDir: tmpDir,
      portalOrigin: 'http://localhost:3001',
    });
    tenants = mounted.tenants;

    const app = express();
    app.use(basePath, mounted.router);
    await new Promise<void>((resolve) => {
      srv = app.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = srv.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve) => srv.close(() => resolve()));
    tenants.closeAll();
    rmSync(tmpDir, { recursive: true, force: true });
  });

  it('serves /mail, /sandbox, /webhooks, /hook/:token/*, and /api/submit-flag under /lab/:id', async () => {
    const cookie = await enterSession(baseUrl, 'multi_tenant', basePath);

    const mailPage = await fetch(`${baseUrl}${basePath}/mail`, { headers: { Cookie: cookie } });
    assert.equal(mailPage.status, 200);
    assert.ok((await mailPage.text()).includes('Sandbox Email Client'));

    const sandboxPage = await fetch(`${baseUrl}${basePath}/sandbox`, {
      headers: { Cookie: cookie },
    });
    assert.equal(sandboxPage.status, 200);
    assert.ok((await sandboxPage.text()).includes('Response Sandbox'));

    const hooksApi = (await (
      await fetch(`${baseUrl}${basePath}/api/webhooks`, { headers: { Cookie: cookie } })
    ).json()) as { token: string; callbackPath: string };
    assert.equal(hooksApi.callbackPath, `${basePath}/hook/${hooksApi.token}/ping`);

    const ping = await fetch(`${baseUrl}${hooksApi.callbackPath}`, { method: 'POST' });
    assert.equal(ping.status, 200);
    assert.deepEqual(await ping.json(), { ok: true });

    const submit = await fetch(`${baseUrl}${basePath}/api/submit-flag`, {
      method: 'POST',
      headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ flag: flagFor(SECRET, 'multi_tenant') }),
    });
    assert.equal(submit.status, 200);
    assert.equal((await submit.json()).solved, true);
  });
});
