export const EXPIRED_DEFAULT_RETURN_PATH = '/labs';
export const EXPIRED_HOME_PATH = '/home';
export const EXPIRED_PAGE_PATH = '/instance-expired';

const LAB_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;
const LAB_DETAIL_PATH_PATTERN = /^\/labs\/[a-z0-9][a-z0-9-]{0,63}(?:\/|$|\?|#)/;
const INTERNAL_ORIGIN = 'https://try2at.local';
const MAX_RETURN_URL_LENGTH = 512;

export type QueryParamValue = string | string[] | undefined;

export interface ExpiredAction {
  label: string;
  href: string;
}

export interface ExpiredPageModel {
  labId: string | null;
  eyebrow: string;
  title: string;
  whatHappened: string;
  whyItHappened: string;
  whatToDoNext: string;
  primaryAction: ExpiredAction;
  secondaryAction: ExpiredAction;
}

/** Normalizes a single or multi-value query parameter into a trimmed string. */
export function normalizeQueryParam(value: QueryParamValue): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** Accepts only lowercase slug lab IDs to construct safe internal routes. */
export function sanitizeLabId(value: QueryParamValue): string | null {
  const normalized = normalizeQueryParam(value);
  if (!normalized || !LAB_ID_PATTERN.test(normalized)) return null;
  return normalized;
}

/**
 * Validates returnUrl so only relative internal paths starting with `/` are allowed.
 * Blocks absolute URLs, protocol-relative (`//`), backslashes, control chars, and self-redirect loops.
 */
export function sanitizeReturnUrl(value: QueryParamValue): string | null {
  const normalized = normalizeQueryParam(value);
  if (!normalized || normalized.length > MAX_RETURN_URL_LENGTH) return null;
  if (!normalized.startsWith('/') || normalized.startsWith('//')) return null;
  if (normalized.includes('\\')) return null;

  for (let i = 0; i < normalized.length; i += 1) {
    const code = normalized.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(normalized, INTERNAL_ORIGIN);
  } catch {
    return null;
  }

  if (parsed.origin !== INTERNAL_ORIGIN || parsed.protocol !== 'https:') return null;
  if (parsed.username !== '' || parsed.password !== '') return null;
  if (!parsed.pathname.startsWith('/') || parsed.pathname.startsWith('//')) return null;
  if (parsed.pathname === EXPIRED_PAGE_PATH) return null;

  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}

/** Builds a safe 3-part expired session view model and action links. */
export function resolveExpiredPageModel(params: {
  lab?: QueryParamValue;
  returnUrl?: QueryParamValue;
}): ExpiredPageModel {
  const labId = sanitizeLabId(params.lab);
  const safeReturnUrl = sanitizeReturnUrl(params.returnUrl);

  const whatHappened = labId
    ? `Your isolated environment for lab ${labId} has expired and stopped. The previous link is no longer active.`
    : 'Your isolated lab environment has expired and stopped. The previous link is no longer active.';

  const whyItHappened =
    'Lab instances automatically close after their session window to protect server resources and keep learner environments strictly isolated.';

  const whatToDoNext =
    'Your progress and submitted flags on the portal remain safely saved. You can reopen the lab for a fresh environment or return to all labs.';

  let primaryAction: ExpiredAction;
  if (safeReturnUrl) {
    if (labId !== null || LAB_DETAIL_PATH_PATTERN.test(safeReturnUrl)) {
      primaryAction = { label: 'Reopen lab', href: safeReturnUrl };
    } else if (safeReturnUrl === EXPIRED_DEFAULT_RETURN_PATH) {
      primaryAction = { label: 'Back to all labs', href: EXPIRED_DEFAULT_RETURN_PATH };
    } else {
      primaryAction = { label: 'Go back', href: safeReturnUrl };
    }
  } else if (labId) {
    primaryAction = { label: 'Reopen lab', href: `/labs/${labId}` };
  } else {
    primaryAction = { label: 'Back to all labs', href: EXPIRED_DEFAULT_RETURN_PATH };
  }

  const secondaryAction: ExpiredAction =
    primaryAction.href !== EXPIRED_DEFAULT_RETURN_PATH
      ? { label: 'Back to all labs', href: EXPIRED_DEFAULT_RETURN_PATH }
      : { label: 'Back to home', href: EXPIRED_HOME_PATH };

  return {
    labId,
    eyebrow: 'Lab Environment · Session Closed',
    title: 'Lab session expired',
    whatHappened,
    whyItHappened,
    whatToDoNext,
    primaryAction,
    secondaryAction,
  };
}
