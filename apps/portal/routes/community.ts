import { randomUUID } from 'node:crypto';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { SharedReads } from '../../../core/shared-reads.ts';
import type { CommunityWriteup, PortalStore } from '../../../core/store.ts';
import { HttpError, type Authed, parse, wrap } from '../http.ts';
import type { LabsService } from '../labs-service.ts';
import { difficultyForLab, topicForLab, type Difficulty } from '../ranking.ts';

export const LOCK_REASON = 'Solve this lab first to unlock community writeups';

const CreateWriteupSchema = z.object({
  labId: z.string().trim().min(1).max(120),
  title: z.string().trim().min(8).max(120),
  summary: z.string().trim().max(300).optional(),
  body: z.string().trim().min(120).max(12_000),
});

export interface CommunityWriteupView {
  id: string;
  labId: string;
  labTitle: string;
  topicSlug: string;
  topicTitle: string;
  difficulty: Difficulty;
  title: string;
  summary?: string;
  body?: string;
  authorUid: string;
  authorName: string;
  authorHandle: string | null;
  createdAt: number;
  readingTimeMin: number;
  upvoteCount: number;
  upvoted: boolean;
  locked: boolean;
  lockReason: string | null;
}

const FLAG_TOKEN_PATTERN = /\b(?:FLAG|TRY2AT)\{[^}\r\n]{1,200}\}/gi;

export function scrubFlagTokens(input: string): { text: string; scrubbed: boolean } {
  let scrubbed = false;
  const text = input.replace(FLAG_TOKEN_PATTERN, () => {
    scrubbed = true;
    return '[REDACTED_FLAG]';
  });
  return { text, scrubbed };
}

function estimateReadingTimeMin(body: string): number {
  const words = body.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 180));
}

function deriveSummary(body: string): string {
  const plain = body
    .replace(/[#>*`_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return plain.length > 220 ? `${plain.slice(0, 217)}...` : plain;
}

function buildSeededWriteups(): CommunityWriteup[] {
  const baseTs = Date.parse('2026-11-15T10:00:00.000Z');
  return [
    {
      id: 'cw-seed-orders-idor',
      uid: 'seed-researcher-1',
      labId: 'ch01-orders-idor',
      title: 'Tracing Object-Level Authorization Gaps in Order Endpoints',
      summary:
        'A structured methodology for mapping object identifiers in REST routes and verifying server-side ownership checks.',
      content: [
        '## 1. Recon & Request Mapping',
        'Start by browsing the storefront order history while inspecting network requests in the workspace repeater. Note how each order resource is referenced by a predictable identifier in the URL path.',
        '',
        '## 2. Authorization Boundary Analysis',
        'A secure multi-tenant API must confirm both authentication (who is calling) and resource ownership (does the authenticated account own the requested record). When a handler only verifies that the record exists in storage, horizontal access control breaks down.',
        '',
        '## 3. Remediation Checklist',
        '- Scope database lookups with an explicit ownership predicate tied to the authenticated session subject.',
        '- Return uniform 404 or 403 responses without leaking whether another tenant identifier exists.',
        '- Add automated negative authorization tests covering cross-account object requests.',
      ].join('\n'),
      status: 'approved',
      authorName: 'Minh Nguyen',
      authorHandle: 'minhsec',
      createdAt: baseTs,
      updatedAt: baseTs,
      upvoterUids: ['seed-u1', 'seed-u2', 'seed-u3', 'seed-u4', 'seed-u5'],
    },
    {
      id: 'cw-seed-admin-access',
      uid: 'seed-researcher-2',
      labId: 'ch01-admin-access',
      title: 'Auditing Vertical Role Enforcement Beyond Hidden Navigation',
      summary:
        'Why hiding administrative links in client templates never replaces server-side role middleware.',
      content: [
        '## 1. Discovering Administrative Surface Area',
        'Review client-side routes, navigation bundles, and HTTP responses to understand how administrative workflows are structured. Applications frequently hide links from standard users without guarding the underlying server endpoints.',
        '',
        '## 2. Verifying Server-Side Role Middleware',
        'Every privileged route should enforce an explicit role check inside backend middleware before executing business logic. Relying on UI state leaves the API exposed to direct requests from any authenticated session.',
        '',
        '## 3. Defense-in-Depth Hardening',
        '- Apply a default-deny authorization middleware to the entire administrative router.',
        '- Audit both GET and state-changing verbs (POST, PUT, DELETE) for consistent role validation.',
        '- Emit structured audit logs whenever privileged endpoints reject unauthorized callers.',
      ].join('\n'),
      status: 'approved',
      authorName: 'Elena Rostova',
      authorHandle: 'elena_appsec',
      createdAt: baseTs + 86_400_000,
      updatedAt: baseTs + 86_400_000,
      upvoterUids: ['seed-u1', 'seed-u2', 'seed-u3'],
    },
    {
      id: 'cw-seed-checkout-workflow',
      uid: 'seed-researcher-3',
      labId: 'ch01-checkout-workflow',
      title: 'Validating Server-Side Checkout State Machine Transitions',
      summary:
        'How multi-step e-commerce workflows break when step completion is tracked only in client navigation rather than persisted server state.',
      content: [
        '## 1. Mapping the Checkout State Machine',
        'Walk through cart review, payment confirmation, and order fulfillment while watching every POST request in HTTP History. Note which server state transitions are enforced before final order creation.',
        '',
        '## 2. Root Cause in Business Logic',
        'Multi-step workflows must verify prerequisite server-side states before executing downstream actions. If confirmation or fulfillment accepts a request without validating that payment succeeded on the server, callers can jump straight to the final step.',
        '',
        '## 3. Remediation Checklist',
        '- Persist explicit order state transitions (draft -> paid -> fulfilled) in the database inside a transaction.',
        '- Reject out-of-order requests with 409 Conflict whenever prerequisite states are missing.',
        '- Cover skipped-step workflow calls in automated negative security tests.',
      ].join('\n'),
      status: 'approved',
      authorName: 'David Park',
      authorHandle: 'dpark_sec',
      createdAt: baseTs + 2 * 86_400_000,
      updatedAt: baseTs + 2 * 86_400_000,
      upvoterUids: ['seed-u1', 'seed-u2', 'seed-u3', 'seed-u4'],
    },
    {
      id: 'cw-seed-mfa-step',
      uid: 'seed-researcher-4',
      labId: 'ch02-mfa-step',
      title: 'Enforcing Two-Step Verification State Across Protected Vault Routes',
      summary:
        'Why authenticating factor one must never grant access to sensitive account endpoints until factor two is verified in the session.',
      content: [
        '## 1. Inspecting Authentication Milestones',
        'Trace the login flow from password submission through the two-step verification prompt. Check which session flags are set immediately after factor one versus after completing the secondary verification step.',
        '',
        '## 2. Identifying Incomplete Auth Middleware',
        'Applications often issue a partially authenticated session after password verification so the user can submit an OTP code. If sensitive routes only check that a session exists instead of verifying full MFA completion, the second factor can be bypassed.',
        '',
        '## 3. Production Hardening',
        '- Track an explicit mfaVerified boolean or separate pre-MFA token scope on server-side sessions.',
        '- Gate all sensitive account and vault routes behind middleware requiring full authentication.',
        '- Rotate session identifiers immediately after completing the second verification factor.',
      ].join('\n'),
      status: 'approved',
      authorName: 'Linh Tran',
      authorHandle: 'linhtran',
      createdAt: baseTs + 3 * 86_400_000,
      updatedAt: baseTs + 3 * 86_400_000,
      upvoterUids: ['seed-u1', 'seed-u2', 'seed-u3'],
    },
    {
      id: 'cw-seed-file-viewer',
      uid: 'seed-researcher-5',
      labId: 'ch03-file-viewer',
      title: 'Containment Patterns for Virtual File Storage & Brochure Downloads',
      summary:
        'Canonicalizing user-supplied document paths and verifying strict root-directory prefix containment before reading files.',
      content: [
        '## 1. Observing Document Lookup Parameters',
        'Inspect how the storefront serves downloadable brochures and static guides. Note how file path parameters are passed to the backend file lookup handler.',
        '',
        '## 2. Why Naive Prefix Checks Fail',
        'Concatenating untrusted paths onto a base directory without canonical normalization allows relative traversal segments to escape the intended public directory.',
        '',
        '## 3. Secure Engineering Pattern',
        '- Canonicalize both the base root and resolved target path, then assert the target stays strictly within the root boundary.',
        '- Prefer opaque document IDs mapped server-side to fixed filenames instead of accepting raw paths.',
        '- Strip directory separators and reject encoded traversal patterns early in input validation.',
      ].join('\n'),
      status: 'approved',
      authorName: 'Kenji Sato',
      authorHandle: 'ksato_appsec',
      createdAt: baseTs + 4 * 86_400_000,
      updatedAt: baseTs + 4 * 86_400_000,
      upvoterUids: ['seed-u1', 'seed-u2'],
    },
    {
      id: 'cw-seed-cors-config',
      uid: 'seed-researcher-6',
      labId: 'ch04-cors-config',
      title: 'Auditing Credentialed CORS Policies & Origin Allowlists',
      summary:
        'Why reflecting arbitrary Origin headers alongside Access-Control-Allow-Credentials exposes authenticated API data cross-origin.',
      content: [
        '## 1. Testing Cross-Origin Preflight & Response Headers',
        'Send requests with a custom Origin header in the Workspace Repeater and examine Access-Control-Allow-Origin and Access-Control-Allow-Credentials in the response.',
        '',
        '## 2. Impact of Dynamic Origin Reflection',
        'Combining dynamic Origin reflection with Access-Control-Allow-Credentials: true allows untrusted origins to read authenticated responses from a victim browser session.',
        '',
        '## 3. Hardening Recommendations',
        '- Match Origin headers strictly against an exact-match allowlist of trusted production origins.',
        '- Never reflect arbitrary origins or allow null origins on credentialed endpoints.',
        '- Always include Vary: Origin whenever CORS headers depend on the incoming request origin.',
      ].join('\n'),
      status: 'approved',
      authorName: 'Sofia Alvarez',
      authorHandle: 'salvarez_sec',
      createdAt: baseTs + 5 * 86_400_000,
      updatedAt: baseTs + 5 * 86_400_000,
      upvoterUids: ['seed-u1', 'seed-u2'],
    },
    {
      id: 'cw-seed-api-docs',
      uid: 'seed-researcher-7',
      labId: 'ch05-api-docs',
      title: 'Securing Exposed OpenAPI Specifications & Undocumented Admin Routes',
      summary:
        'Reviewing API discovery endpoints and ensuring every documented or internal route enforces consistent authorization middleware.',
      content: [
        '## 1. Enumerating API Metadata Endpoints',
        'Inspect public API documentation paths and schema endpoints to inventory all exposed routes, HTTP verbs, and expected parameters.',
        '',
        '## 2. Eliminating Security-by-Obscurity Gaps',
        'Internal or administrative endpoints discovered through API schemas must enforce identical authentication and role checks as primary storefront routes.',
        '',
        '## 3. Remediation Checklist',
        '- Restrict OpenAPI/Swagger documentation endpoints to authorized environments or authenticated developers.',
        '- Apply centralized role-based authorization middleware across every API router.',
        '- Continuously verify API specs against live route tables in CI security tests.',
      ].join('\n'),
      status: 'approved',
      authorName: 'Hana Kim',
      authorHandle: 'hanakim_sec',
      createdAt: baseTs + 6 * 86_400_000,
      updatedAt: baseTs + 6 * 86_400_000,
      upvoterUids: ['seed-u1', 'seed-u2', 'seed-u3'],
    },
  ];
}

const SEEDED_STATE_KEY = 'community_writeups_seeded_v1';

export function communityRoutes(
  store: PortalStore,
  labs: LabsService,
  auth: RequestHandler,
  shared: SharedReads = new SharedReads(store, 0),
) {
  const r = Router();
  let seedPromise: Promise<void> | null = null;

  r.use(auth);

  async function ensureCuratedSeeded(): Promise<void> {
    if (!seedPromise) {
      seedPromise = (async () => {
        const already = await store.getPlatformState<boolean>(SEEDED_STATE_KEY);
        if (already) return;
        const existing = await store.listAllCommunityWriteups();
        const existingIds = new Set(existing.map((w) => w.id));
        for (const seed of buildSeededWriteups()) {
          if (!existingIds.has(seed.id)) {
            await store.saveCommunityWriteup(seed);
          }
        }
        await store.setPlatformState(SEEDED_STATE_KEY, true);
      })().catch((err) => {
        seedPromise = null;
        throw err;
      });
    }
    return seedPromise;
  }

  function toView(
    item: CommunityWriteup,
    uid: string,
    solvedSet: Set<string>,
    labLookup: Map<string, ReturnType<LabsService['visible']>[number]>,
    userMap?: Map<string, { name: string; handle?: string }>,
  ): CommunityWriteupView | null {
    const spec = labLookup.get(item.labId);
    if (!spec) return null;
    const topic = topicForLab(spec);
    const difficulty = difficultyForLab(spec);
    const unlocked = solvedSet.has(item.labId);

    const cleanTitle = scrubFlagTokens(item.title).text;
    const cleanBody = scrubFlagTokens(item.content).text;
    const cleanSummary =
      item.summary && item.summary.trim().length > 0
        ? scrubFlagTokens(item.summary).text
        : deriveSummary(cleanBody);
    const author = userMap?.get(item.uid);
    const voters = new Set<string>(item.upvoterUids ?? [item.uid]);

    const base: CommunityWriteupView = {
      id: item.id,
      labId: item.labId,
      labTitle: spec.title,
      topicSlug: topic.slug,
      topicTitle: topic.title,
      difficulty,
      title: cleanTitle,
      authorUid: item.uid,
      authorName: item.authorName ?? author?.name ?? 'Try2AT Researcher',
      authorHandle: item.authorHandle !== undefined ? item.authorHandle : (author?.handle ?? null),
      createdAt: item.createdAt,
      readingTimeMin: estimateReadingTimeMin(cleanBody),
      upvoteCount: voters.size,
      upvoted: voters.has(uid),
      locked: !unlocked,
      lockReason: unlocked ? null : LOCK_REASON,
    };

    if (unlocked) {
      base.summary = cleanSummary;
      base.body = cleanBody;
    }

    return base;
  }

  /** GET /api/community/writeups?labId=&topic=&sort=top|newest&q= */
  r.get(
    '/writeups',
    wrap(async (req, res) => {
      await ensureCuratedSeeded();
      const uid = (req as Authed).user.id;
      const labFilter = typeof req.query.labId === 'string' ? req.query.labId.trim() : '';
      const topicFilter =
        typeof req.query.topic === 'string' ? req.query.topic.trim().toLowerCase() : '';
      const sort = req.query.sort === 'newest' ? 'newest' : 'top';
      const searchQ = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

      const visible = labs.visible();
      const labLookup = new Map(visible.map((l) => [l.id, l]));
      const [userProgress, approvedWriteups, allUsers] = await Promise.all([
        store.listUserProgress(uid),
        store.listAllCommunityWriteups({
          status: 'approved',
          ...(labFilter ? { labId: labFilter } : {}),
        }),
        shared.users((req as Authed).user),
      ]);
      const solvedSet = new Set<string>();
      for (const entry of userProgress) {
        if (entry.progress.solvedAt && labLookup.has(entry.labId)) {
          solvedSet.add(entry.labId);
        }
      }

      const userMap = new Map(allUsers.map((u) => [u.id, u]));
      let views = approvedWriteups
        .map((w) => toView(w, uid, solvedSet, labLookup, userMap))
        .filter((v): v is CommunityWriteupView => v !== null);

      if (labFilter) {
        views = views.filter((v) => v.labId === labFilter);
      }
      if (topicFilter) {
        views = views.filter((v) => v.topicSlug === topicFilter);
      }
      if (searchQ) {
        // Security: never search inside locked body/summary to prevent spoiler side-channel oracle.
        views = views.filter((v) => {
          const hay = [
            v.title,
            v.labTitle,
            v.topicTitle,
            v.authorName,
            v.authorHandle ?? '',
            ...(v.locked ? [] : [v.summary ?? '', v.body ?? '']),
          ]
            .join(' ')
            .toLowerCase();
          return hay.includes(searchQ);
        });
      }

      if (sort === 'newest') {
        views.sort((a, b) => b.createdAt - a.createdAt || b.upvoteCount - a.upvoteCount);
      } else {
        views.sort((a, b) => b.upvoteCount - a.upvoteCount || b.createdAt - a.createdAt);
      }

      res.json({
        items: views,
        total: views.length,
        solvedLabIds: [...solvedSet],
      });
    }),
  );

  /** POST /api/community/writeups */
  r.post(
    '/writeups',
    wrap(async (req, res) => {
      await ensureCuratedSeeded();
      const authedUser = (req as Authed).user;
      const input = parse(CreateWriteupSchema, req.body);
      const spec = labs.get(input.labId);

      const progress = await store.getProgress(authedUser.id, spec.id);
      if (!progress.solvedAt) {
        throw new HttpError(
          403,
          'You must solve this lab before publishing a community writeup.',
          'solve_required',
        );
      }

      const titleClean = scrubFlagTokens(input.title);
      const bodyClean = scrubFlagTokens(input.body);
      const summaryRaw =
        input.summary && input.summary.length > 0 ? input.summary : deriveSummary(bodyClean.text);
      const summaryClean = scrubFlagTokens(summaryRaw);

      const storedUser = await store.getUser(authedUser.id);
      const now = Date.now();
      const created: CommunityWriteup = {
        id: `cw-${randomUUID()}`,
        uid: authedUser.id,
        labId: spec.id,
        title: titleClean.text,
        summary: summaryClean.text,
        content: bodyClean.text,
        status: 'approved',
        authorName: storedUser?.name ?? authedUser.name,
        authorHandle: storedUser?.handle ?? authedUser.handle ?? null,
        upvoterUids: [authedUser.id],
        createdAt: now,
        updatedAt: now,
      };

      const saved = await store.saveCommunityWriteup(created);

      const visible = labs.visible();
      const labLookup = new Map(visible.map((l) => [l.id, l]));
      const solvedSet = new Set([spec.id]);
      const view = toView(saved, authedUser.id, solvedSet, labLookup);

      res.status(201).json({
        ...view,
        flagsScrubbed: titleClean.scrubbed || summaryClean.scrubbed || bodyClean.scrubbed,
      });
    }),
  );

  /** POST /api/community/writeups/:id/upvote */
  r.post(
    '/writeups/:id/upvote',
    wrap(async (req, res) => {
      await ensureCuratedSeeded();
      const uid = (req as Authed).user.id;
      const writeupId = String(req.params.id ?? '').trim();
      const toggled = await store.toggleWriteupUpvote(writeupId, uid);
      if (!toggled) {
        throw new HttpError(404, 'Community writeup not found.', 'not_found');
      }
      res.json(toggled);
    }),
  );

  return r;
}
