/**
 * BOT-001 / BOT-002 / BOT-006 / BOT-018 / BOT-026:
 * Dịch vụ Admin Bot chạy trình duyệt headless (Playwright), giới hạn timeout mỗi lượt, ghi log có cấu trúc.
 */
import express from 'express';

export const BOT_ENGINE = 'playwright';

export interface BotRunLog {
  id: string;
  url: string;
  ok: boolean;
  durationMs: number;
  error?: string;
  ts: number;
}

export class BotService {
  private logs: BotRunLog[] = [];
  private seq = 0;

  constructor(
    private visitFn: (url: string, signal: AbortSignal) => Promise<void>,
    private timeoutMs = 10_000,
  ) {}

  async run(rawUrl: string): Promise<BotRunLog> {
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      throw new Error('URL không hợp lệ.');
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('Chỉ hỗ trợ http/https.');
    }

    const id = `bot_${++this.seq}`;
    const start = performance.now();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(new Error('Bot timeout')), this.timeoutMs);

    try {
      await Promise.race([
        this.visitFn(parsed.toString(), ctrl.signal),
        new Promise<never>((_, reject) => {
          ctrl.signal.addEventListener('abort', () => reject(new Error('Bot timeout')), {
            once: true,
          });
        }),
      ]);
      const entry: BotRunLog = {
        id,
        url: parsed.toString(),
        ok: true,
        durationMs: Math.round(performance.now() - start),
        ts: Date.now(),
      };
      this.logs.push(entry);
      return entry;
    } catch (err) {
      const entry: BotRunLog = {
        id,
        url: parsed.toString(),
        ok: false,
        durationMs: Math.round(performance.now() - start),
        error: err instanceof Error ? err.message : 'Lỗi bot',
        ts: Date.now(),
      };
      this.logs.push(entry);
      return entry;
    } finally {
      clearTimeout(timer);
    }
  }

  listLogs(): BotRunLog[] {
    return [...this.logs].reverse();
  }

  /** BOT-021 / BOT-035: Hàng đợi xử lý tuần tự/song song có kiểm soát cho nhiều yêu cầu cùng lúc. */
  async runBatch(urls: readonly string[], concurrency = 3): Promise<BotRunLog[]> {
    const results: BotRunLog[] = [];
    const queue = [...urls];
    const workers = Array.from(
      { length: Math.min(concurrency, Math.max(1, queue.length)) },
      async () => {
        while (queue.length > 0) {
          const next = queue.shift();
          if (next) results.push(await this.run(next));
        }
      },
    );
    await Promise.all(workers);
    return results;
  }
}

/** BOT-019 / BOT-023 / BOT-024: Giao diện gửi liên kết cho Admin Bot và nhận kết quả lượt chạy. */
export function renderBotSubmitWidget(endpoint = '/visit'): string {
  return `<section aria-label="Admin Bot"><form id="bot-f"><input name="url" placeholder="http://..." required><button>Gửi cho Admin Bot</button></form><pre id="bot-res"></pre><script>document.getElementById('bot-f').onsubmit=async e=>{e.preventDefault();const r=await fetch('${endpoint}',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({url:e.target.url.value})});document.getElementById('bot-res').textContent=await r.text();};</script></section>`;
}

export function createBotApp(svc: BotService) {
  const app = express();
  app.use(express.json());
  app.get('/healthz', (_q, r) => void r.json({ ok: true, engine: BOT_ENGINE }));
  app.get('/logs', (_q, r) => void r.json({ logs: svc.listLogs() }));
  app.post('/visit', async (req, res) => {
    const { url } = (req.body ?? {}) as { url?: string };
    if (!url) return void res.status(400).json({ error: 'Thiếu url.' });
    try {
      const result = await svc.run(url);
      res.status(result.ok ? 200 : 504).json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'URL không hợp lệ.' });
    }
  });
  return app;
}
