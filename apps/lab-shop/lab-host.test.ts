import assert from 'node:assert/strict';
import { request } from 'node:http';
import { after, before, describe, it } from 'node:test';
import express from 'express';
import {
  fillLabHost,
  labHostGate,
  labSessionCode,
  readLabSessionCode,
} from '../../core/lab-host.ts';

describe('mỗi lab một origin', () => {
  const app = express();
  app.use(labHostGate('labs.example'));
  app.use((_req, res) => void res.send('ok'));
  const srv = app.listen(0);
  before(() => new Promise<void>((r) => (srv.listening ? r() : srv.once('listening', () => r()))));
  after(() => void srv.close());

  const status = (host: string, path: string, method = 'GET', origin?: string) =>
    new Promise<number>((resolve, reject) => {
      const { port } = srv.address() as { port: number };
      const headers = { host, ...(origin ? { origin } : {}) };
      request({ port, path, method, headers }, (res) => {
        res.resume();
        resolve(res.statusCode ?? 0);
      })
        .on('error', reject)
        .end();
    });

  it('chỉ phục vụ lab trên đúng host của nó', async () => {
    assert.equal(await status('ch01-a.labs.example', '/lab/ch01-a/'), 200);
    assert.equal(await status('ch01-a.labs.example:443', '/LAB/CH01-A/x'), 200);
    assert.equal(await status('ch01-a.labs.example', '/lab/ch02-b/'), 421);
    assert.equal(await status('ch01-a.labs.example', '/LAB/ch02-b/'), 421);
    assert.equal(await status('hub.onrender.com', '/lab/ch01-a/'), 421);
    assert.equal(await status('s-0123abc.labs.example', '/stage/s_0123abc/'), 200);
    assert.equal(await status('hub.onrender.com', '/healthz'), 200);
  });

  it('nhận địa chỉ riêng của người học, nhưng không cho bài thi', async () => {
    const code = labSessionCode('secret', 'u_an');
    assert.notEqual(code, labSessionCode('secret', 'u_binh'));
    assert.equal(readLabSessionCode(`ch01-a--${code}.labs.example`), code);
    assert.equal(readLabSessionCode('ch01-a.labs.example'), null);
    assert.equal(await status(`ch01-a--${code}.labs.example`, '/lab/ch01-a/'), 200);
    assert.equal(await status(`ch01-a--${code}.labs.example`, '/lab/ch02-b/'), 421);
    assert.equal(await status(`s-0123abc--${code}.labs.example`, '/stage/s_0123abc/'), 421);
    const tpl = 'https://{lab}.labs.example/lab/{lab}';
    assert.equal(
      fillLabHost(tpl, 'ch01-a', code),
      `https://ch01-a--${code}.labs.example/lab/{lab}`,
    );
  });

  it('chặn request ghi đến từ lab khác', async () => {
    const path = '/lab/ch01-a/api/x';
    const host = 'ch01-a.labs.example';
    assert.equal(await status(host, path, 'POST', `https://${host}`), 200);
    assert.equal(await status(host, path, 'POST', 'https://ch02-b.labs.example'), 403);
  });

  it('điền nhãn vào host của LAB_URL_TEMPLATE', () => {
    const tpl = 'https://{lab}.labs.example/lab/{lab}';
    assert.equal(fillLabHost(tpl, 'ch01-a'), 'https://ch01-a.labs.example/lab/{lab}');
    assert.equal(fillLabHost(tpl, 's_ab'), 'https://s-ab.labs.example/lab/{lab}');
    assert.equal(fillLabHost('https://hub/lab/{lab}', 'ch01-a'), 'https://hub/lab/{lab}');
  });
});
