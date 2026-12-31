import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import express from 'express';
import { createGateHold } from './gate-hold.ts';

describe('Gate ở server lab', () => {
  const gate = createGateHold((req) => (req.headers.cookie?.includes('who=a') ? 't-a' : null));
  const app = express();
  app.use(express.json());
  app.post('/__gate', gate.control);
  app.use(gate.hold);
  app.use((req, res) => void res.json({ url: req.url, q: req.query, h: req.headers['x-role'] }));
  const srv = app.listen(0);
  let base = '';
  before(async () => {
    if (!srv.listening) await new Promise<void>((r) => srv.once('listening', () => r()));
    base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
  });
  after(() => void srv.close());

  const drive = async (body: object) => {
    const res = await fetch(`${base}/__gate`, {
      method: 'POST',
      headers: {
        cookie: 'who=a',
        'content-type': 'application/json',
        'x-try2at-source': 'repeater',
      },
      body: JSON.stringify(body),
    });
    return (await res.json()) as { held: { id: string; path: string; headers: object }[] };
  };
  const waiting = async () => {
    for (let i = 0; i < 100; i++) {
      const { held } = await drive({});
      if (held.length) return held[0]!;
      await new Promise((r) => setTimeout(r, 10));
    }
    throw new Error('nothing was held');
  };
  const visit = (path: string) => fetch(base + path, { headers: { cookie: 'who=a' } });

  it('giữ lần tải trang rồi chuyển đi bản đã sửa', async () => {
    await drive({});
    const page = visit('/orders?id=1');
    const held = await waiting();
    assert.equal(held.path, '/orders?id=1');
    await drive({
      id: held.id,
      edit: { path: '/orders?id=2', headers: { ...held.headers, 'x-role': 'admin' } },
    });
    assert.deepEqual(await (await page).json(), {
      url: '/orders?id=2',
      q: { id: '2' },
      h: 'admin',
    });
  });

  it('bỏ request, và mở cổng thì request đang chờ được đi', async () => {
    await drive({});
    const dropped = visit('/a');
    await drive({ id: (await waiting()).id, drop: true });
    assert.equal((await dropped).status, 403);
    const released = visit('/b');
    await waiting();
    await drive({ on: false });
    assert.equal((await released).status, 200);
    assert.equal((await visit('/c')).status, 200);
  });

  it('giữ câu trả lời và gửi bản đã sửa', async () => {
    await drive({ answers: true });
    const page = visit('/d');
    await drive({ id: (await waiting()).id });
    const answer = (await waiting()) as unknown as { id: string; response: string };
    assert.match(answer.response, /^HTTP\/1\.1 200\n/);
    await drive({
      id: answer.id,
      edit: { response: answer.response.replace('200', '201').replace('"/d"', '"/sua"') },
    });
    const res = await page;
    assert.equal(res.status, 201);
    assert.equal(((await res.json()) as { url: string }).url, '/sua');
    await drive({ on: false });
  });

  it('không cho trang khác điều khiển cổng', async () => {
    const res = await fetch(`${base}/__gate`, { method: 'POST', headers: { cookie: 'who=a' } });
    assert.equal(res.status, 403);
  });
});
