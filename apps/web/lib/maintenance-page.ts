export type MaintenanceEnv = {
  readonly NEXT_PUBLIC_MAINTENANCE_UNTIL?: string;
  readonly NEXT_PUBLIC_MAINTENANCE_REASON?: string;
  readonly NEXT_PUBLIC_MAINTENANCE_CONTACT?: string;
};

export type MaintenanceSearchParams = {
  readonly until?: string | readonly string[];
  readonly reason?: string | readonly string[];
};

export type MaintenanceSchedule =
  | {
      readonly kind: 'scheduled';
      readonly untilIso: string;
      readonly untilMs: number;
      readonly isPast: boolean;
      readonly remainingMinutes: number;
    }
  | {
      readonly kind: 'estimated';
      readonly checkAgainMinutes: number;
    };

export type MaintenanceContact = {
  readonly label: string;
  readonly href: string | null;
};

export type MaintenanceInfo = {
  readonly title: string;
  readonly reason: string;
  readonly schedule: MaintenanceSchedule;
  readonly formattedReturnTime: string | null;
  readonly returnSummary: string;
  readonly returnGuidance: string;
  readonly commitments: readonly string[];
  readonly contact: MaintenanceContact;
};

export type FormatReturnTimeOptions = {
  readonly timeZone?: string;
};

export const DEFAULT_MAINTENANCE_TITLE = 'Platform under maintenance';
export const DEFAULT_MAINTENANCE_REASON =
  'The platform is undergoing scheduled maintenance to improve reliability and security.';
export const DEFAULT_FALLBACK_WINDOW_MINUTES = 15;
export const DEFAULT_MAINTENANCE_CONTACT =
  'Reach out to your course instructor through your class channel if you need assistance.';

const MAX_REASON_LENGTH = 240;
const MAX_CONTACT_LENGTH = 200;
const MAX_UNTIL_LENGTH = 64;

const ISO_TIMESTAMP_RE =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(Z|([+-])(\d{2}):(\d{2}))$/;
const SAFE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const MAINTENANCE_COMMITMENTS: readonly string[] = [
  'Your currently running lab sessions are not interrupted during maintenance.',
  'Your solved progress, submitted flags, and saved reflection notes remain intact.',
  'Once maintenance completes, you can resume right where you left off.',
];

function pickFirstParam(value: string | readonly string[] | undefined): string | undefined {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    const first = value[0];
    return typeof first === 'string' ? first : undefined;
  }
  return undefined;
}

function stripControlChars(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    out += code < 0x20 || code === 0x7f ? ' ' : input.charAt(i);
  }
  return out;
}

function sanitizeText(raw: string | undefined, maxLength: number): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = stripControlChars(raw).replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;
  return cleaned.length > maxLength ? cleaned.slice(0, maxLength).trimEnd() : cleaned;
}

/** Parses an ISO 8601 timestamp with explicit timezone offset; returns null if invalid. */
export function parseMaintenanceUntil(raw: string | undefined): { iso: string; ms: number } | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_UNTIL_LENGTH) return null;

  const match = ISO_TIMESTAMP_RE.exec(trimmed);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] !== undefined ? Number(match[6]) : 0;

  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  if (hour > 23 || minute > 59 || second > 59) return null;

  const utcCalendar = new Date(Date.UTC(year, month - 1, day));
  if (
    utcCalendar.getUTCFullYear() !== year ||
    utcCalendar.getUTCMonth() !== month - 1 ||
    utcCalendar.getUTCDate() !== day
  ) {
    return null;
  }

  if (match[7] !== 'Z') {
    const tzHour = Number(match[9]);
    const tzMinute = Number(match[10]);
    if (tzHour > 23 || tzMinute > 59) return null;
  }

  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms)) return null;
  return { iso: new Date(ms).toISOString(), ms };
}

/** Formats the estimated return time in the local (or specified) timezone as "HH:MM on YYYY-MM-DD". */
export function formatLocalReturnTime(untilMs: number, options?: FormatReturnTimeOptions): string {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hourCycle: 'h23',
    ...(options?.timeZone ? { timeZone: options.timeZone } : {}),
  });
  const parts = formatter.formatToParts(new Date(untilMs));
  const partValue = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? '';
  const rawHour = partValue('hour');
  const hour = rawHour === '24' ? '00' : rawHour;
  return `${hour}:${partValue('minute')} on ${partValue('year')}-${partValue('month')}-${partValue('day')}`;
}

/** Formats duration in full English units (minutes, hours) without terse abbreviations. */
export function formatDurationVi(totalMinutes: number): string {
  const normalized = Math.max(1, Math.round(totalMinutes));
  if (normalized < 60) return `${normalized} ${normalized === 1 ? 'minute' : 'minutes'}`;
  const hours = Math.floor(normalized / 60);
  const minutes = normalized % 60;
  const hourLabel = `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  if (minutes === 0) return hourLabel;
  return `${hourLabel} ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
}

/** Normalizes instructor contact info from env, allowing only safe mailto/http/https links. */
export function resolveMaintenanceContact(raw: string | undefined): MaintenanceContact {
  const cleaned = sanitizeText(raw, MAX_CONTACT_LENGTH);
  if (!cleaned) {
    return { label: DEFAULT_MAINTENANCE_CONTACT, href: null };
  }

  if (cleaned.toLowerCase().startsWith('mailto:')) {
    const email = cleaned.slice('mailto:'.length).trim();
    if (SAFE_EMAIL_RE.test(email)) {
      return { label: email, href: `mailto:${email}` };
    }
    return { label: DEFAULT_MAINTENANCE_CONTACT, href: null };
  }

  if (SAFE_EMAIL_RE.test(cleaned)) {
    return { label: cleaned, href: `mailto:${cleaned}` };
  }

  try {
    const parsedUrl = new URL(cleaned);
    if (parsedUrl.protocol === 'https:' || parsedUrl.protocol === 'http:') {
      return { label: cleaned, href: parsedUrl.toString() };
    }
    return { label: DEFAULT_MAINTENANCE_CONTACT, href: null };
  } catch {
    return { label: cleaned, href: null };
  }
}

export type ScheduledDisplay = {
  readonly isPast: boolean;
  readonly remainingMinutes: number;
  readonly formattedReturnTime: string;
  readonly returnSummary: string;
  readonly returnGuidance: string;
};

/** Generates clear display copy for a scheduled maintenance end timestamp. */
export function describeScheduledReturn(
  untilMs: number,
  nowMs: number,
  options?: FormatReturnTimeOptions,
): ScheduledDisplay {
  const diffMs = untilMs - nowMs;
  const isPast = diffMs <= 0;
  const remainingMinutes = isPast ? 0 : Math.max(1, Math.ceil(diffMs / 60_000));
  const formattedReturnTime = formatLocalReturnTime(untilMs, options);

  const returnSummary = isPast
    ? `The initial estimate was ${formattedReturnTime}, which has now passed.`
    : `Estimated return at ${formattedReturnTime} (about ${formatDurationVi(remainingMinutes)} remaining).`;

  const returnGuidance = isPast
    ? 'Upgrades can occasionally take a few extra minutes. Select Check status again or return in 10 minutes.'
    : 'Times are shown in your local timezone. Select Check status again once the estimated window ends.';

  return {
    isPast,
    remainingMinutes,
    formattedReturnTime,
    returnSummary,
    returnGuidance,
  };
}

/** Resolves complete maintenance page data from safe query parameters and environment defaults. */
export function resolveMaintenanceInfo(options?: {
  readonly env?: MaintenanceEnv;
  readonly searchParams?: MaintenanceSearchParams;
  readonly nowMs?: number;
  readonly timeZone?: string;
}): MaintenanceInfo {
  const env = options?.env ?? {};
  const searchParams = options?.searchParams ?? {};
  const nowMs = options?.nowMs ?? Date.now();

  const queryReason = sanitizeText(pickFirstParam(searchParams.reason), MAX_REASON_LENGTH);
  const envReason = sanitizeText(env.NEXT_PUBLIC_MAINTENANCE_REASON, MAX_REASON_LENGTH);
  const reason = queryReason ?? envReason ?? DEFAULT_MAINTENANCE_REASON;

  const queryUntil = parseMaintenanceUntil(pickFirstParam(searchParams.until));
  const envUntil = parseMaintenanceUntil(env.NEXT_PUBLIC_MAINTENANCE_UNTIL);
  const resolvedUntil = queryUntil ?? envUntil;

  const contact = resolveMaintenanceContact(env.NEXT_PUBLIC_MAINTENANCE_CONTACT);

  if (resolvedUntil) {
    const described = describeScheduledReturn(resolvedUntil.ms, nowMs, {
      timeZone: options?.timeZone,
    });

    const schedule: MaintenanceSchedule = {
      kind: 'scheduled',
      untilIso: resolvedUntil.iso,
      untilMs: resolvedUntil.ms,
      isPast: described.isPast,
      remainingMinutes: described.remainingMinutes,
    };

    return {
      title: DEFAULT_MAINTENANCE_TITLE,
      reason,
      schedule,
      formattedReturnTime: described.formattedReturnTime,
      returnSummary: described.returnSummary,
      returnGuidance: described.returnGuidance,
      commitments: MAINTENANCE_COMMITMENTS,
      contact,
    };
  }

  const schedule: MaintenanceSchedule = {
    kind: 'estimated',
    checkAgainMinutes: DEFAULT_FALLBACK_WINDOW_MINUTES,
  };

  return {
    title: DEFAULT_MAINTENANCE_TITLE,
    reason,
    schedule,
    formattedReturnTime: null,
    returnSummary: `No fixed end time has been set yet; the platform is expected back in about ${DEFAULT_FALLBACK_WINDOW_MINUTES} minutes.`,
    returnGuidance: `Wait about ${DEFAULT_FALLBACK_WINDOW_MINUTES} minutes and select Check status again, or return to Home later.`,
    commitments: MAINTENANCE_COMMITMENTS,
    contact,
  };
}
