export interface ActionableError {
  /** Clear, calm summary of what happened. */
  what: string;
  /** Plain explanation of why it occurred (never exposes stack traces or flag hints). */
  why: string;
  /** Concrete next step the learner can take right now. */
  nextStep: string;
  /** Optional retry countdown in seconds for HTTP 429 rate-limit responses. */
  retryAfterSec?: number;
  /** Optional server request trace ID for support/debugging. */
  traceId?: string;
}

export interface ErrorFormatInput {
  status?: number;
  code?: string;
  message?: string;
  retryAfterSec?: number;
  traceId?: string;
}

/**
 * Formats API/network errors into a consistent 3-part actionable message:
 * (1) What happened, (2) Why, (3) What to do next.
 * Never reveals internal stack traces or hints about how close a flag submission was.
 */
export function formatActionableError(input: ErrorFormatInput): ActionableError {
  const status = input.status ?? 0;
  const code = (input.code ?? '').toLowerCase();
  const traceId = input.traceId;
  const retryAfterSec =
    typeof input.retryAfterSec === 'number' && Number.isFinite(input.retryAfterSec)
      ? Math.max(1, Math.ceil(input.retryAfterSec))
      : undefined;

  if (status === 0) {
    return {
      what: 'Unable to reach the academy server.',
      why: 'Your network connection appears offline or the server is temporarily unreachable.',
      nextStep:
        'Check your internet connection and retry. Any unsent reflection notes stay saved locally in your browser.',
      traceId,
    };
  }

  if (status === 401) {
    return {
      what: 'Your session has expired.',
      why: 'Authentication tokens expire automatically for account security.',
      nextStep: 'Sign in again to resume right where you left off. Your lab progress is preserved.',
      traceId,
    };
  }

  if (status === 403 && code === 'lab_locked') {
    return {
      what: 'This lab is currently locked.',
      why: 'An earlier chapter capstone must be completed before accessing this module.',
      nextStep: 'Complete the required capstone lab first, then return here to unlock this lab.',
      traceId,
    };
  }

  if (status === 403 && code === 'pro_required') {
    return {
      what: 'Pro plan required.',
      why:
        input.message || 'Practitioner and Expert labs require an active Try2AT Pro subscription.',
      nextStep: 'Upgrade to Pro on the Billing page (/billing) to unlock this lab and Pro tools.',
      traceId,
    };
  }

  if (status === 403) {
    return {
      what: 'Access to this resource is not available yet.',
      why: input.message || 'The unlock condition or required permission has not been met.',
      nextStep: 'Check the lab unlock requirements or return to the lab detail page.',
      traceId,
    };
  }

  if (status === 404) {
    return {
      what: 'The requested lab or page could not be found.',
      why: 'The item may have moved, been unpublished, or the URL may contain a typo.',
      nextStep: 'Return to All labs to browse the active curriculum.',
      traceId,
    };
  }

  if (status === 429 || code === 'rate_limited') {
    const waitText = retryAfterSec
      ? `Wait ${retryAfterSec} second${retryAfterSec === 1 ? '' : 's'} before trying again.`
      : 'Wait a minute before trying again.';
    return {
      what: 'Too many requests in a short window.',
      why: 'Rate limits protect lab environments and flag verification from automated flooding.',
      nextStep: waitText,
      retryAfterSec,
      traceId,
    };
  }

  if (status === 503 || code === 'runtime_unavailable') {
    return {
      what: 'The lab target is temporarily unavailable.',
      why: 'The isolated lab runtime is not active or is undergoing maintenance.',
      nextStep:
        'Retry in a moment, check the Maintenance status page, or report the issue if it persists.',
      traceId,
    };
  }

  if (status >= 500) {
    return {
      what: 'The academy server encountered an unexpected error.',
      why: 'An internal issue interrupted this request. Your saved progress was not affected.',
      nextStep: traceId
        ? `Retry the action. If this continues, share trace ID ${traceId} with your instructor.`
        : 'Retry the action in a moment or refresh the page.',
      traceId,
    };
  }

  return {
    what: input.message || 'The request could not be completed.',
    why: 'The submitted input or current lab state did not satisfy the request requirements.',
    nextStep: 'Review the form details above and try again.',
    traceId,
  };
}

/**
 * Formats an incorrect flag response without ever hinting how close the submission was (PAG-029).
 */
export function formatWrongFlagMessage(): ActionableError {
  return {
    what: 'Incorrect flag.',
    why: 'The submitted value does not match your personal flag for this lab.',
    nextStep:
      'Double-check the exact FLAG{...} string captured from your isolated lab instance and try again.',
  };
}
