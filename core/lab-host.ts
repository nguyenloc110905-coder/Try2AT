/**
 * Một origin cho mỗi lab: `<lab>.<LAB_BASE_DOMAIN>`, để script chạy trong lab này không
 * đọc hay gọi được lab khác. Không đặt LAB_BASE_DOMAIN thì mọi thứ giữ nguyên như cũ.
 */
import type { RequestHandler } from 'express';
import { derive } from './crypto.ts';

/** Hostname không được chứa `_` (alias của exam stage có dạng `s_<hex>`). */
export const labHostLabel = (segment: string): string => segment.toLowerCase().replace(/_/g, '-');

/**
 * Mỗi người học có địa chỉ riêng cho từng lab: `<lab>--<mã>.<BASE>`. Ai mở đúng địa chỉ đó đều vào
 * thẳng lab, nên dán sang trình duyệt khác hay Burp là chạy, không cần đăng nhập lại.
 */
export const labSessionCode = (secret: string, uid: string): string =>
  derive(secret, 'host', uid).slice(0, 20);

export const readLabSessionCode = (host: string | undefined): string | null =>
  /^[a-z0-9-]+--([0-9a-f]{20})\./.exec(String(host ?? '').toLowerCase())?.[1] ?? null;

/** Điền nhãn lab vào phần host của `https://{lab}.example/...`; phần đường dẫn để nguyên. */
export const fillLabHost = (template: string, segment: string, code?: string): string =>
  template.replace(
    /^(https?:\/\/)\{lab\}\./,
    `$1${labHostLabel(segment)}${code ? `--${code}` : ''}.`,
  );

export function labHostGate(baseDomain: string | undefined): RequestHandler {
  const base = baseDomain
    ?.trim()
    .toLowerCase()
    .replace(/^\*?\./, '');
  return (req, res, next) => {
    // Express khớp mount path không phân biệt hoa thường nên regex cũng vậy.
    const [, kind, segment] = /^\/(lab|stage)\/([^/]+)/i.exec(req.path) ?? [];
    if (!base || !kind || !segment) return next();
    const host = String(req.headers.host ?? '')
      .toLowerCase()
      .replace(/:\d+$/, '');
    // Địa chỉ riêng chỉ có ở lab thường; bài thi luôn cần phiên do phòng thi cấp.
    const code = kind.toLowerCase() === 'lab' ? readLabSessionCode(host) : null;
    if (host !== `${labHostLabel(segment)}${code ? `--${code}` : ''}.${base}`) {
      return void res.status(421).type('text').send('This lab is served from its own address.');
    }
    // Các lab là "same-site" với nhau, nên chặn thêm request ghi đến từ lab khác.
    const origin = req.headers.origin;
    if (origin && req.method !== 'GET' && req.method !== 'HEAD') {
      const from = URL.canParse(origin) ? new URL(origin).hostname : '';
      if (from !== host && from.endsWith(`.${base}`)) {
        return void res.status(403).type('text').send('Cross-lab request blocked.');
      }
    }
    next();
  };
}
