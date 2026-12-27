import assert from 'node:assert/strict';
import { request, createServer, type Server } from 'node:http';
import { afterEach, describe, it } from 'node:test';
import { Client } from '../../cli/harness.ts';
import { linkedProvidersFromClaim, type IdentityVerifier } from '../../core/identity.ts';
import { flagFor, labSecret, sign } from '../../core/crypto.ts';
import { SharedReads } from '../../core/shared-reads.ts';
import { listLabIds, loadLab } from '../../core/spec.ts';
import { MemoryStore, type PortalStore } from '../../core/store.ts';
import { createServerlessLabHandler } from '../lab-shop/serverless.ts';
import { SECURITY_TOPICS } from '../web/lib/topics.ts';
import { SKILL_DOMAINS } from './analytics.ts';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { wakeLabHub } from './lab-wake.ts';
import { topicForLab } from './ranking.ts';

const env = {
  MASTER_SECRET: 'open-access-test-master-secret-0123456789',
  ALLOW_UNVERIFIED: '1',
  HEALTH_FILE: '/nonexistent',
  LAB_URL_TEMPLATE: 'http://lab.test/lab/{lab}',
  INVITES: 'free-c:u_free:Free Learner',
  FIREBASE_PROJECT_ID: 'test',
} as NodeJS.ProcessEnv;

const servers: Server[] = [];
afterEach(() => {
  for (const s of servers.splice(0)) s.close();
});

function start(store: PortalStore, verifier?: IdentityVerifier) {
  const srv = createApp(loadConfig(env), store, verifier, { logSink: () => {} }).listen(0);
  servers.push(srv);
  return `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
}

/** Count every store call, the way each one would cost a round trip on Firestore. */
function countingStore(inner: MemoryStore) {
  const calls: string[] = [];
  const store = new Proxy(inner, {
    get(target, key) {
      const value = Reflect.get(target, key, target);
      if (typeof value !== 'function') return value;
      return (...args: unknown[]) => {
        calls.push(String(key));
        return value.apply(target, args);
      };
    },
  });
  return { store, calls };
}

describe('Free accounts can use the whole practice catalog', () => {
  it('lists and launches every practice lab for a brand-new free learner', async () => {
    const c = new Client(start(new MemoryStore()));
    assert.equal((await c.post('/api/login', { code: 'free-c' })).status, 200);

    const practice = listLabIds()
      .map(loadLab)
      .filter((l) => !l.examOnly);
    const list = (await c.get('/api/labs')).json() as { id: string }[];
    assert.equal(list.length, practice.length);
    for (const lab of list) {
      const res = await c.get(`/api/labs/${lab.id}`);
      assert.equal(res.status, 200, `${lab.id} must open for a free learner`);
    }
    for (const id of ['ch01-capstone', 'ch03-log-forging', 'ch06-mcp-deputy']) {
      assert.equal((await c.post(`/api/labs/${id}/launch`, {})).status, 200, `${id} must launch`);
    }
  });

  it('keeps exam-only targets hidden outside an exam', async () => {
    const c = new Client(start(new MemoryStore()));
    await c.post('/api/login', { code: 'free-c' });
    const res = await c.get('/api/labs/ch90-exam-catalog');
    assert.equal(res.status, 404);
  });
});

describe('Lab topics', () => {
  it('come from the manifest and match the study guides', () => {
    const guides = new Map(SECURITY_TOPICS.map((t) => [t.slug, t.title]));
    for (const lab of listLabIds().map(loadLab)) {
      const topic = topicForLab(lab);
      assert.equal(guides.get(topic.slug), topic.title, `${lab.id} has an unknown topic`);
      if (lab.topic)
        assert.ok(topic.slug.startsWith(lab.topic) || lab.topic.startsWith(topic.slug));
    }
    assert.equal(topicForLab(loadLab('ch04-clickjack-basic')).slug, 'clickjacking');
  });

  it('every study topic counts towards exactly one skill', () => {
    const slugs = SKILL_DOMAINS.flatMap((d) => d.topicSlugs).sort();
    assert.deepEqual(slugs, SECURITY_TOPICS.map((t) => t.slug).sort());
  });
});

describe('Page data does not cost one read per lab', () => {
  for (const path of ['/api/home', '/api/me/analytics', '/api/labs', '/api/me/missions']) {
    it(`${path} stays under 20 store calls`, async () => {
      const { store, calls } = countingStore(new MemoryStore());
      const c = new Client(start(store));
      await c.post('/api/login', { code: 'free-c' });
      calls.length = 0;
      assert.equal((await c.get(path)).status, 200);
      assert.ok(calls.length < 20, `${path} made ${calls.length} store calls: ${calls.join(', ')}`);
    });
  }
});

describe('wakeLabHub', () => {
  const hit = (mw: ReturnType<typeof wakeLabHub>) => {
    let passed = false;
    mw({} as never, {} as never, () => (passed = true));
    assert.equal(passed, true, 'the learner request always continues');
  };

  it('pings a hosted hub at most once every five minutes and ignores failures', () => {
    const urls: string[] = [];
    let now = 0;
    const mw = wakeLabHub('https://hub.example/lab/{lab}', {
      now: () => now,
      fetchImpl: async (url) => {
        urls.push(String(url));
        throw new Error('asleep');
      },
    });
    hit(mw);
    hit(mw);
    assert.deepEqual(urls, ['https://hub.example/healthz']);
    now = 5 * 60_000;
    hit(mw);
    assert.equal(urls.length, 2);
  });

  it('does nothing for a local hub', () => {
    let calls = 0;
    const fetchImpl = (async () => {
      calls += 1;
      return new Response();
    }) as typeof fetch;
    hit(wakeLabHub('http://127.0.0.1:4100/lab/{lab}', { fetchImpl }));
    hit(wakeLabHub('not a url', { fetchImpl }));
    assert.equal(calls, 0);
  });
});

describe('SharedReads', () => {
  it('shares one scan between concurrent and repeated reads until the TTL ends', async () => {
    let now = 0;
    let scans = 0;
    const store = new MemoryStore();
    store.listUsers = async () => {
      scans += 1;
      return [{ id: 'a', name: 'A', role: 'student' as const }];
    };
    const shared = new SharedReads(store, 1_000, () => now);
    await Promise.all([shared.users(), shared.users()]);
    await shared.users();
    assert.equal(scans, 1);
    now = 1_001;
    await shared.users();
    assert.equal(scans, 2);
  });

  it("always returns the caller's own rows fresh", async () => {
    const store = new MemoryStore();
    const shared = new SharedReads(store, 60_000);
    assert.equal((await shared.allProgress('me')).length, 0);
    await store.putProgress('me', 'lab-1', { activeMinutes: 1, wrongSubmits: 0, solvedAt: 5 });
    const mine = await shared.allProgress('me');
    assert.deepEqual(
      mine.map((e) => [e.uid, e.labId, e.progress.solvedAt]),
      [['me', 'lab-1', 5]],
    );
    const renamed = await shared.users({ id: 'me', name: 'New name', role: 'student' });
    assert.equal(renamed.find((u) => u.id === 'me')?.name, 'New name');
  });

  it('does not keep a failed scan', async () => {
    const store = new MemoryStore();
    let fail = true;
    store.listUsers = async () => {
      if (fail) throw new Error('down');
      return [];
    };
    const shared = new SharedReads(store, 60_000);
    await assert.rejects(shared.users());
    fail = false;
    assert.deepEqual(await shared.users(), []);
  });
});

describe('Several sign-in providers on one Firebase account open one learner', () => {
  // Token format: provider|uid|linked,providers|padding
  const verifier: IdentityVerifier = {
    async verify(token) {
      const [provider, uid, linked] = token.split('|') as ['github.com', string, string];
      return {
        key: `${provider}_${uid}`,
        provider,
        firebaseUid: uid,
        name: 'Ada',
        linkedProviders: linkedProvidersFromClaim({
          identities: Object.fromEntries(linked.split(',').map((p) => [p, ['x']])),
        }),
      };
    },
  };
  const signIn = async (base: string, provider: string, uid: string, linked: string) => {
    const idToken = `${provider}|${uid}|${linked}|${'p'.repeat(24)}`;
    const res = await new Client(base).post('/api/auth/social', { idToken });
    assert.equal(res.status, 200);
    return res.json().id as string;
  };

  it('GitHub reuses the learner created with Google', async () => {
    const base = start(new MemoryStore(), verifier);
    const google = await signIn(base, 'google.com', 'f1', 'google.com,email');
    const github = await signIn(base, 'github.com', 'f1', 'google.com,github.com,email');
    assert.equal(github, google);
    assert.equal(await signIn(base, 'github.com', 'f1', 'github.com'), google);
  });

  it('GitHub reuses an email account once it has been connected to it', async () => {
    const base = start(new MemoryStore(), verifier);
    const email = await signIn(base, 'password', 'f2', 'email,github.com');
    assert.equal(await signIn(base, 'github.com', 'f2', 'github.com,email'), email);
  });

  it('a provider that Firebase has removed cannot claim the account', async () => {
    const base = start(new MemoryStore(), verifier);
    const stale = await signIn(base, 'github.com', 'f3', 'github.com');
    const owner = await signIn(base, 'google.com', 'f3', 'google.com');
    assert.notEqual(owner, stale);
  });

  it('different Firebase accounts stay separate', async () => {
    const base = start(new MemoryStore(), verifier);
    const a = await signIn(base, 'github.com', 'f4', 'github.com');
    const b = await signIn(base, 'github.com', 'f5', 'github.com');
    assert.notEqual(a, b);
  });
});

describe('a lab opened in another browser', () => {
  const labId = 'ch01-orders-idor';

  /** One request the way a proxy browser sends it: only the address, plus its own cookies. */
  const browser = (port: number) => {
    let cookie = '';
    return (host: string, path: string, body?: object) =>
      new Promise<{ status: number; text: string; location: string; cookie: string }>(
        (resolve, reject) => {
          const req = request(
            {
              port,
              path,
              method: body ? 'POST' : 'GET',
              headers: {
                host,
                ...(cookie ? { cookie } : {}),
                ...(body ? { 'content-type': 'application/json' } : {}),
              },
            },
            (res) => {
              const set = res.headers['set-cookie']?.[0];
              if (set) cookie = set.split(';')[0]!;
              let text = '';
              res.on('data', (d) => (text += d));
              res.on('end', () =>
                resolve({
                  status: res.statusCode ?? 0,
                  text,
                  location: res.headers.location ?? '',
                  cookie,
                }),
              );
            },
          );
          req.on('error', reject);
          req.end(body ? JSON.stringify(body) : undefined);
        },
      );
  };

  it('opens by its address alone, and a solve there counts on the site', async () => {
    const store = new MemoryStore();
    const hubEnv = { ...env, LAB_URL_TEMPLATE: 'http://{lab}.labs.example/lab/{lab}' };
    const site = createApp(loadConfig(hubEnv), store, undefined, { logSink: () => {} }).listen(0);
    servers.push(site);
    const siteUrl = `http://127.0.0.1:${(site.address() as { port: number }).port}`;

    const secret = labSecret(env.MASTER_SECRET!, labId);
    const handler = createServerlessLabHandler({
      secrets: { [labId]: secret },
      labIds: [labId],
      dataDir: ':memory:',
      solveReportUrl: siteUrl,
    });
    const hub = createServer((req, res) => void handler(req, res)).listen(0);
    servers.push(hub);
    const port = (hub.address() as { port: number }).port;

    const learner = new Client(siteUrl);
    await learner.post('/api/login', { code: 'free-c' });
    const link = new URL((await learner.post(`/api/labs/${labId}/launch`, {})).json().url);
    assert.match(link.hostname, /^ch01-orders-idor--[0-9a-f]{20}\.labs\.example$/);
    const home = `/lab/${labId}/api/status`;

    // Nobody has opened the lab yet, so the address leads nowhere.
    assert.equal((await browser(port)(link.host, home)).status, 401);
    const first = browser(port);
    assert.equal((await first(link.host, link.pathname + link.search)).status, 302);
    assert.equal((await first(link.host, home)).status, 200);

    // The copied link and the copied address both work elsewhere; a guessed address does not.
    assert.equal((await browser(port)(link.host, link.pathname + link.search)).status, 302);
    const proxy = browser(port);
    assert.equal((await proxy(link.host, home)).status, 200);
    const guessed = link.host.replace(/--[0-9a-f]{20}/, `--${'0'.repeat(20)}`);
    assert.equal((await browser(port)(guessed, home)).status, 401);
    assert.equal((await browser(port)('ch01-orders-idor.labs.example', home)).status, 401);

    // Solve it there without ever touching the site.
    const api = `/lab/${labId}/api`;
    const solved = async () => (await learner.get(`/api/labs/${labId}/solved`)).json().solved;
    await proxy(link.host, `${api}/login`, { username: 'alice', password: 'alice123' });
    const mine = JSON.parse((await proxy(link.host, `${api}/orders`)).text) as { id: number }[];
    assert.equal(await solved(), false);
    const flag = flagFor(secret, 'u_free');
    const ids = mine.map((o) => o.id);
    let leaked = false;
    for (let id = Math.min(...ids) - 3; id <= Math.max(...ids) + 3 && !leaked; id++)
      leaked = (await proxy(link.host, `${api}/orders/${id}`)).text.includes(flag);
    assert.ok(leaked);
    for (let i = 0; i < 50 && !(await solved()); i++) await new Promise((r) => setTimeout(r, 50));
    assert.equal(await solved(), true);
    assert.equal(JSON.parse((await first(link.host, `${api}/status`)).text).solved, true);
    assert.equal((await store.listSubmissions({ labId, limit: 10 })).length, 1);
    await handler.close();
  });

  it('extends lab tabs that are already open and keeps the chosen length after signing in', async () => {
    const store = new MemoryStore();
    const site = createApp(
      loadConfig({ ...env, LAB_URL_TEMPLATE: 'http://{lab}.labs.example/lab/{lab}' }),
      store,
      undefined,
      { logSink: () => {} },
    ).listen(0);
    servers.push(site);
    const handler = createServerlessLabHandler({
      secrets: { [labId]: labSecret(env.MASTER_SECRET!, labId) },
      labIds: [labId],
      dataDir: ':memory:',
    });
    const hub = createServer((req, res) => void handler(req, res)).listen(0);
    servers.push(hub);
    const port = (hub.address() as { port: number }).port;
    const learner = new Client(`http://127.0.0.1:${(site.address() as { port: number }).port}`);
    await learner.post('/api/login', { code: 'free-c' });

    const realFetch = globalThis.fetch;
    // The portal reaches the lab by its public name; here that name leads to the test hub.
    globalThis.fetch = ((input, init) => {
      const url = new URL(String(input));
      if (!url.hostname.endsWith('labs.example')) return realFetch(input, init);
      return browser(port)(url.host, url.pathname + url.search).then(
        (r) => new Response(null, { status: r.status }),
      );
    }) as typeof fetch;
    const minutesLeft = (cookie: string) =>
      Math.round(
        (JSON.parse(Buffer.from(cookie.split('=')[1]!.split('.')[0]!, 'base64url').toString()).exp -
          Date.now() / 1000) /
          60,
      );
    try {
      const launch = async (minutes: number, body = {}) => {
        await learner.patch('/api/me', { preferences: { defaultLabTtlMinutes: minutes } });
        return (await learner.post(`/api/labs/${labId}/launch`, body)).json();
      };
      const opened = await launch(20);
      const link = new URL(opened.url);
      const tab = browser(port);
      const seen = async (path: string, body?: object) =>
        minutesLeft((await tab(link.host, path, body)).cookie);
      assert.equal(await seen(link.pathname + link.search), 20);
      const api = `/lab/${labId}/api`;
      assert.equal(await seen(`${api}/login`, { username: 'alice', password: 'alice123' }), 20);

      assert.equal((await launch(120, { extend: true })).extended, true);
      assert.equal(await seen(`${api}/orders`), 120);
      assert.equal((await tab(link.host, `${api}/orders`)).status, 200);
    } finally {
      globalThis.fetch = realFetch;
      await handler.close();
    }
  });

  it('hides what a mystery lab is about', async () => {
    const c = new Client(start(new MemoryStore()));
    await c.post('/api/login', { code: 'free-c' });
    await c.patch('/api/me', { preferences: { mysteryMode: true } });
    const lab = (await c.get(`/api/labs/${labId}`)).json();
    assert.equal(lab.title, 'Mystery lab');
    assert.doesNotMatch(JSON.stringify({ ...lab, id: '' }), /idor|access control/i);
  });

  it('refuses a solve report that the lab did not sign', async () => {
    const c = new Client(start(new MemoryStore()));
    await c.post('/api/login', { code: 'free-c' });
    const send = (token: string) => c.post('/api/lab-events/solved', { labId, token });
    assert.equal((await send('nonsense')).status, 401);
    const other = labSecret(env.MASTER_SECRET!, 'ch01-admin-access');
    const claim = { uid: 'u_free', lab: labId, scope: 'solved', flag: flagFor(other, 'u_free') };
    assert.equal((await send(sign(other, claim, 60))).status, 401);
    const right = sign(labSecret(env.MASTER_SECRET!, labId), claim, 60);
    assert.equal((await send(right)).json().solved, false);
    assert.equal((await c.get(`/api/labs/${labId}/solved`)).json().solved, false);
  });
});
