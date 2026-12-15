import { createHmac, timingSafeEqual } from 'node:crypto';

const hmac = (key: string, msg: string) => createHmac('sha256', key).update(msg).digest('hex');

/**
 * Secret riêng từng lab. App lab chỉ nhận cái này, không bao giờ nhận master.
 *
 * `version` (PLN-003) cho phép xoay riêng một lab khi nghi lộ: tăng `secretVersion` trong
 * lab.yaml thì flag cũ của lab đó vô hiệu, các lab khác không đổi. Phiên bản 1 giữ đúng
 * công thức cũ để không làm đổi flag đã phát hành.
 */
export const labSecret = (master: string, labId: string, version = 1) => {
  if (!Number.isInteger(version) || version < 1) throw new Error('secretVersion phải là số nguyên >= 1');
  return hmac(master, version === 1 ? `lab:${labId}` : `lab:${labId}:v${version}`);
};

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
