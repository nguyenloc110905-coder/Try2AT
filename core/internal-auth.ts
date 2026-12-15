import { derive, labSecret, safeEqual } from './crypto.ts';

/**
 * Xác thực lời gọi nội bộ vào portal (EP-24, EP-25, EP-26). QĐ PLN-002.
 *
 * Mỗi lab có khoá riêng suy từ labSecret của nó, nên khoá của lab A không hợp lệ cho
 * lab B kể cả khi kẻ tấn công tự điền labId khác vào body. Orchestrator có khoá riêng,
 * chỉ dùng cho EP-26.
 */
export type InternalScope = 'activity' | 'steps' | 'instance-state';

/** Ba endpoint duy nhất lab và orchestrator được gọi vào portal. */
export const INTERNAL_SCOPES: readonly InternalScope[] = ['activity', 'steps', 'instance-state'];

export type InternalAuth =
  | { ok: true; caller: 'lab' | 'orchestrator' }
  | { ok: false; code: 'INTERNAL_AUTH_FAILED' | 'FORBIDDEN' };

/** Khoá nội bộ của một lab. App lab nhận giá trị này từ portal lúc cấp tenant. */
export const labInternalKey = (secretOfLab: string) => derive(secretOfLab, 'internal-key');

/** Khoá nội bộ của orchestrator. Không bao giờ vào container lab. */
export const orchestratorInternalKey = (master: string) => derive(master, 'internal-key', 'orchestrator');

export function authorizeInternal(opts: {
  master: string;
  scope: string;
  key: string | undefined;
  /** labId trong body request; bắt buộc với EP-24 và EP-25. */
  labId?: string;
}): InternalAuth {
  const { master, scope, key, labId } = opts;
  if (!(INTERNAL_SCOPES as readonly string[]).includes(scope)) return { ok: false, code: 'FORBIDDEN' };
  if (!key) return { ok: false, code: 'INTERNAL_AUTH_FAILED' };

  if (scope === 'instance-state') {
    return safeEqual(key, orchestratorInternalKey(master))
      ? { ok: true, caller: 'orchestrator' }
      : { ok: false, code: 'INTERNAL_AUTH_FAILED' };
  }

  // activity, steps: chỉ khoá lab, và khoá phải khớp labId được khai trong body.
  if (!labId) return { ok: false, code: 'INTERNAL_AUTH_FAILED' };
  return safeEqual(key, labInternalKey(labSecret(master, labId)))
    ? { ok: true, caller: 'lab' }
    : { ok: false, code: 'INTERNAL_AUTH_FAILED' };
}
