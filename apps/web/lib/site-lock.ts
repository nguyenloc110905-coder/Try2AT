/**
 * The maintenance lock for pages. The API refuses learners by itself; this keeps them from seeing a
 * site that looks open. Used by the middleware, so nothing here may need Node.
 */
const FRESH_MS = 20_000;
const STALE_MS = 5 * 60_000;
const WAIT_MS = 1_200;

const SIGNED_IN =
  /^\/(account|admin|billing|community|exam|home|lab|labs|leaderboard|org|paths|profile|progress|staff|topics)(\/|$)/;

/** Pages that need a session. Every other page is public. */
export const needsSignIn = (pathname: string): boolean => SIGNED_IN.test(pathname);

/** Pages that stay up: the notice itself, staff sign-in, certificate checks and legal pages. */
export function staysOpen(pathname: string, search: URLSearchParams): boolean {
  if (pathname === '/login') return search.get('staff') === '1';
  if (pathname === '/session-handoff') return true;
  return /^\/(maintenance|verify|about|contact|privacy|terms|rules|admin|staff)(\/|$)/.test(
    pathname,
  );
}

export class SiteLock {
  private locked = false;
  private readAt = Number.NEGATIVE_INFINITY;
  private loading: Promise<void> | null = null;

  constructor(
    private readonly portal: string,
    private readonly fetchImpl: typeof fetch = (...args) => fetch(...args),
    private readonly now: () => number = () => Date.now(),
  ) {}

  private refresh(): Promise<void> {
    this.loading ??= (async () => {
      try {
        const res = await this.fetchImpl(`${this.portal}/api/maintenance`, {
          cache: 'no-store',
          signal: AbortSignal.timeout(WAIT_MS),
        });
        if (res.ok) {
          const state = (await res.json()) as { enabled?: boolean; mode?: string };
          this.locked = state.enabled === true && state.mode === 'lock';
        }
      } catch {
        // The portal is asleep or down: keep the last answer.
      } finally {
        this.readAt = this.now();
        this.loading = null;
      }
    })();
    return this.loading;
  }

  /** Answers from memory when it can and refreshes behind the page, so pages stay fast. */
  async isLocked(later: (work: Promise<void>) => void): Promise<boolean> {
    const age = this.now() - this.readAt;
    if (age > STALE_MS) await this.refresh();
    else if (age > FRESH_MS) later(this.refresh());
    return this.locked;
  }

  /** Asked only while the site is locked. */
  async isStaff(cookie: string | null): Promise<boolean> {
    if (!cookie) return false;
    try {
      const res = await this.fetchImpl(`${this.portal}/api/me`, {
        headers: { cookie },
        cache: 'no-store',
        signal: AbortSignal.timeout(5_000),
      });
      return res.ok && ((await res.json()) as { role?: string }).role === 'staff';
    } catch {
      return false;
    }
  }
}
