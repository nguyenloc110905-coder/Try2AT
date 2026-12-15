import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BOT_ENGINE, BotService, createBotApp } from './index.ts';

describe('BOT-001/002/006/018/026: dịch vụ Admin Bot', () => {
  it('chọn engine playwright, ghi log lượt chạy thành công và ngắt đúng timeout', async () => {
    assert.equal(BOT_ENGINE, 'playwright');
    const svc = new BotService(async (url) => {
      if (url.includes('slow')) {
        await new Promise((r) => setTimeout(r, 150));
      }
    }, 40);

    const ok = await svc.run('http://127.0.0.1:4100/shop');
    assert.equal(ok.ok, true);

    const timedOut = await svc.run('http://127.0.0.1:4100/slow');
    assert.equal(timedOut.ok, false);
    assert.match(timedOut.error ?? '', /timeout/i);

    assert.equal(svc.listLogs().length, 2);
    const app = createBotApp(svc);
    assert.ok(app);
  });
});
