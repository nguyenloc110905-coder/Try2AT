/**
 * shared: hằng số, kiểu và hàm tiện ích thuần dùng chung giữa các app.
 *
 * Không phụ thuộc runtime cụ thể (không Node fs/http, không express, không DOM),
 * để portal, lab-shop và công cụ đều import được.
 */

/**
 * Parse chuỗi header `Cookie` thành map tên→giá trị.
 * Thuần, không phụ thuộc runtime. Dùng chung giữa portal và lab-shop.
 */
export function parseCookies(header = ''): Record<string, string> {
  return Object.fromEntries(
    header
      .split(';')
      .map((c) => c.trim().split('='))
      .filter((p) => p[0]),
  );
}

export function inviteStatus(
  invite: { revoked?: boolean; singleUse?: boolean; usedAt?: number; expiresAt?: number },
  now = Date.now(),
): 'active' | 'used' | 'expired' | 'revoked' {
  if (invite.revoked) return 'revoked';
  if (invite.singleUse && invite.usedAt !== undefined) return 'used';
  if (invite.expiresAt !== undefined && invite.expiresAt <= now) return 'expired';
  return 'active';
}
