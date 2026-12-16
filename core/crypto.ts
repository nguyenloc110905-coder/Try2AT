import { createHmac, timingSafeEqual } from 'node:crypto';

const hmac = (key: string, msg: string) => createHmac('sha256', key).update(msg).digest('hex');

/** Secret riêng từng lab. App lab chỉ nhận cái này, không bao giờ nhận master. */
export const labSecret = (master: string, labId: string) => hmac(master, `lab:${labId}`);

/** Flag suy ra, không lưu. Tính ngay tại chỗ tiết lộ. */
export const flagFor = (secret: string, userId: string) =>
  `FLAG{${hmac(secret, `flag:${userId}`).slice(0, 20)}}`;

/** Giá trị riêng từng người dùng để payload dán nguyên từ bạn không chạy. */
export const derive = (secret: string, ...parts: string[]) => hmac(secret, parts.join(':'));

export function safeEqual(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Token ký HMAC: base64url(json).sig. Dùng cho cả launch token và cookie. */
export function sign(secret: string, payload: Record<string, unknown>, ttlSec: number) {
  const body = Buffer.from(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSec })).toString('base64url');
  return `${body}.${hmac(secret, `tok:${body}`)}`;
}

export function verify<T extends Record<string, unknown>>(secret: string, token: string | undefined): (T & { exp: number }) | null {
  if (!token) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig || !safeEqual(sig, hmac(secret, `tok:${body}`))) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    return typeof p.exp === 'number' && p.exp > Date.now() / 1000 ? p : null;
  } catch { return null; }
}

/** Chữ ký không hết hạn và ổn định (cùng nội dung ra cùng chuỗi). Dùng cho mã xác thực chứng chỉ. */
export function signStable(secret: string, payload: Record<string, unknown>) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${hmac(secret, `stable:${body}`).slice(0, 24)}`;
}
export function verifyStable<T extends Record<string, unknown>>(secret: string, token: string): T | null {
  const [body, sig] = token.split('.');
  if (!body || !sig || !safeEqual(sig, hmac(secret, `stable:${body}`).slice(0, 24))) return null;
  try { return JSON.parse(Buffer.from(body, 'base64url').toString()); } catch { return null; }
}
