import express from 'express';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseCookies } from '@try2at/shared';
import { flagFor, sign, verify } from '../../core/crypto.ts';
import { loadLab } from '../../core/spec.ts';
import { loadModules, renderLabNav } from './modules/registry.ts';
import { Tenants, type SeedFn } from './tenant.ts';

// App lab chỉ nhận labSecret của chính nó. Không có MASTER_SECRET ở đây.
const LAB_ID = process.env.LAB_ID!;
const SECRET = process.env.LAB_SECRET!;
if (!LAB_ID || !SECRET) throw new Error('cần LAB_ID và LAB_SECRET');

const spec = loadLab(LAB_ID);
const enabledModules = loadModules(spec.modules ?? []);
const seed: SeedFn = (await import(pathToFileURL(join(spec.dir, spec.seed)).href)).default;
const theme = JSON.parse(
  readFileSync(join(import.meta.dirname, 'themes', `${spec.theme}.json`), 'utf8'),
);
const tenants = new Tenants(
  process.env.DATA_DIR ?? `data/lab-${LAB_ID}`,
  SECRET,
  seed,
  enabledModules.map((m) => m.migrate),
);

const app = express();
app.disable('x-powered-by');
app.use(express.json());

type Sess = { tenant: string; actor?: number };
const getSess = (req: express.Request) =>
  verify<Sess>(SECRET, parseCookies(req.headers.cookie).sess);
const setSess = (res: express.Response, s: Sess) =>
  res.setHeader('Set-Cookie', `sess=${sign(SECRET, s, 3600)}; HttpOnly; Path=/; SameSite=Lax`);

app.get('/healthz', (_q, r) => void r.send('ok'));

// Portal cấp launch token ký bằng labSecret; lab đổi nó lấy session.
app.get('/enter', (req, res) => {
  const t = verify<{ uid: string; lab: string }>(SECRET, String(req.query.token ?? ''));
  if (!t || t.lab !== LAB_ID) return void res.status(401).send('token không hợp lệ');
  setSess(res, { tenant: t.uid });
  res.redirect('/');
});

app.get('/theme.css', (_q, res) => {
  res
    .type('css')
    .send(
      `:root{--bg:${theme.bg};--fg:${theme.fg};--accent:${theme.accent}}body{background:var(--bg);color:var(--fg);font-family:${theme.font};max-width:720px;margin:2rem auto;padding:0 1rem}h1,button{color:var(--accent)}pre{background:#0001;padding:.8rem;overflow:auto}input{margin:.2rem}`,
    );
});

const modNames = enabledModules.map((m) => m.name);

app.get('/', (_q, res) => {
  res.type('html').send(`<!doctype html><meta charset=utf-8><title>${theme.brand}</title>
<link rel=stylesheet href=/theme.css>${renderLabNav(modNames)}<h1>${theme.brand}</h1><p>${theme.tagline}</p>
<div id=app>
<form id=f>Tài khoản <input name=u value=alice> Mật khẩu <input name=p type=password value=alice123> <button>Đăng nhập</button></form>
<button id=o>Đơn hàng của tôi</button> <button id=r>Làm lại từ đầu</button>
<pre id=out></pre></div>
<script>
const out=document.getElementById('out'),show=async r=>out.textContent=r.status+'\\n'+await r.text();
f.onsubmit=async e=>{e.preventDefault();show(await fetch('/api/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:f.u.value,password:f.p.value})}))};
o.onclick=async()=>show(await fetch('/api/orders'));
r.onclick=async()=>show(await fetch('/api/reset',{method:'POST'}));
</script>`);
});

const needTenant: express.RequestHandler = (req, res, next) => {
  const s = getSess(req);
  if (!s) return void res.status(401).json({ error: 'chưa vào lab từ portal' });
  (req as any).s = s;
  (req as any).db = tenants.open(s.tenant);
  next();
};
const needActor: express.RequestHandler = (req, res, next) =>
  (req as any).s.actor ? next() : void res.status(401).json({ error: 'chưa đăng nhập' });

app.post('/api/login', needTenant, (req, res) => {
  const { username, password } = req.body ?? {};
  const u = (req as any).db
    .prepare('SELECT id, username, role FROM users WHERE username=? AND password=?')
    .get(username, password);
  if (!u) return void res.status(401).json({ error: 'sai thông tin' });
  setSess(res, { tenant: (req as any).s.tenant, actor: u.id });
  res.json(u);
});

app.get('/api/orders', needTenant, needActor, (req, res) => {
  const { db, s } = req as any;
  res.json(
    db.prepare('SELECT id, total, status FROM orders WHERE user_id=? ORDER BY id').all(s.actor),
  );
});

// LỖ HỔNG CÓ CHỦ Ý (đúng một cơ chế bị tắt): chỉ kiểm đơn tồn tại, bỏ kiểm chủ sở hữu.
// Ranh giới tenant vẫn cứng vì db là file của tenant trong session.
app.get('/api/orders/:id', needTenant, needActor, (req, res) => {
  const { db, s } = req as any;
  const o = db
    .prepare(
      'SELECT o.id, o.total, o.status, o.note_kind, o.note, u.display AS customer FROM orders o JOIN users u ON u.id=o.user_id WHERE o.id=?',
    )
    .get(Number(req.params.id));
  if (!o) return void res.status(404).json({ error: 'không có đơn' });
  // Flag tính tại chỗ tiết lộ, từ tenant đã xác thực. Không lưu ở đâu cả.
  const note = o.note_kind === 'flag' ? flagFor(SECRET, s.tenant) : o.note;
  res.json({ id: o.id, customer: o.customer, total: o.total, status: o.status, note });
});

app.post('/api/reset', needTenant, (req, res) => {
  const { s } = req as any;
  tenants.reset(s.tenant);
  setSess(res, { tenant: s.tenant });
  res.json({ ok: true });
});

for (const mod of enabledModules) mod.registerRoutes(app, { needTenant, needActor });

// SHP-006: Xử lý lỗi tập trung cho app lab — không lộ vết ngăn xếp.
app.use(
  (err: unknown, req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[lab-shop] unhandled error:', err instanceof Error ? err.message : err);
    if (req.path.startsWith('/api/')) {
      return void res.status(500).json({ error: 'Đã xảy ra lỗi nội bộ.' });
    }
    res
      .status(500)
      .type('html')
      .send(
        '<!doctype html><meta charset=utf-8><title>Lỗi</title><h1>Đã xảy ra lỗi</h1><p>Vui lòng thử lại sau.</p>',
      );
  },
);

const port = Number(process.env.PORT ?? 4100);
app.listen(port, () => console.log(`lab ${LAB_ID} (${theme.brand}) :${port}`));
