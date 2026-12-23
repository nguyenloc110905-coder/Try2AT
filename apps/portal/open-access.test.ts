import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { afterEach, describe, it } from 'node:test';
import { Client } from '../../cli/harness.ts';
import { linkedProvidersFromClaim, type IdentityVerifier } from '../../core/identity.ts';
import { SharedReads } from '../../core/shared-reads.ts';
import { listLabIds, loadLab } from '../../core/spec.ts';
import { MemoryStore, type PortalStore } from '../../core/store.ts';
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
    const list = (await c.get('/api/labs')).json() as {
      id: string;
      locked: boolean;
      proLocked: boolean;
    }[];
    assert.equal(list.length, practice.length);
    assert.deepEqual(
      list.filter((l) => l.locked || l.proLocked).map((l) => l.id),
      [],
    );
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
