import { randomUUID } from 'node:crypto';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import type { PortalStore } from '../../../core/store.ts';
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

interface StoredWriteup {
  id: string;
  labId: string;
  title: string;
  summary: string;
  body: string;
  authorUid: string;
  authorName: string;
  authorHandle: string | null;
  createdAt: number;
  upvoters: Set<string>;
}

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

function buildSeededWriteups(): StoredWriteup[] {
  const baseTs = Date.parse('2026-11-15T10:00:00.000Z');
  return [
    {
      id: 'cw-seed-orders-idor',
      labId: 'ch01-orders-idor',
      title: 'Tracing Object-Level Authorization Gaps in Order Endpoints',
      summary:
        'A structured methodology for mapping object identifiers in REST routes and verifying server-side ownership checks.',
      body: [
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
      authorUid: 'seed-researcher-1',
      authorName: 'Minh Nguyen',
      authorHandle: 'minhsec',
      createdAt: baseTs,
      upvoters: new Set(['seed-u1', 'seed-u2', 'seed-u3', 'seed-u4', 'seed-u5']),
    },
    {
      id: 'cw-seed-admin-access',
      labId: 'ch01-admin-access',
      title: 'Auditing Vertical Role Enforcement Beyond Hidden Navigation',
      summary:
        'Why hiding administrative links in client templates never replaces server-side role middleware.',
      body: [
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
      authorUid: 'seed-researcher-2',
      authorName: 'Elena Rostova',
      authorHandle: 'elena_appsec',
      createdAt: baseTs + 86_400_000,
      upvoters: new Set(['seed-u1', 'seed-u2', 'seed-u3']),
    },
    {
      id: 'cw-seed-checkout-workflow',
      labId: 'ch01-checkout-workflow',
      title: 'Validating Server-Side Checkout State Machine Transitions',
      summary:
        'How multi-step e-commerce workflows break when step completion is tracked only in client navigation rather than persisted server state.',
      body: [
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
      authorUid: 'seed-researcher-3',
      authorName: 'David Park',
      authorHandle: 'dpark_sec',
      createdAt: baseTs + 2 * 86_400_000,
      upvoters: new Set(['seed-u1', 'seed-u2', 'seed-u3', 'seed-u4']),
    },
    {
      id: 'cw-seed-mfa-step',
      labId: 'ch02-mfa-step',
      title: 'Enforcing Two-Step Verification State Across Protected Vault Routes',
      summary:
        'Why authenticating factor one must never grant access to sensitive account endpoints until factor two is verified in the session.',
      body: [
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
      authorUid: 'seed-researcher-4',
      authorName: 'Linh Tran',
      authorHandle: 'linhtran',
      createdAt: baseTs + 3 * 86_400_000,
      upvoters: new Set(['seed-u1', 'seed-u2', 'seed-u3']),
    },
    {
      id: 'cw-seed-file-viewer',
      labId: 'ch03-file-viewer',
      title: 'Containment Patterns for Virtual File Storage & Brochure Downloads',
      summary:
        'Canonicalizing user-supplied document paths and verifying strict root-directory prefix containment before reading files.',
      body: [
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
      authorUid: 'seed-researcher-5',
      authorName: 'Kenji Sato',
      authorHandle: 'ksato_appsec',
      createdAt: baseTs + 4 * 86_400_000,
      upvoters: new Set(['seed-u1', 'seed-u2']),
    },
    {
      id: 'cw-seed-cors-config',
      labId: 'ch04-cors-config',
      title: 'Auditing Credentialed CORS Policies & Origin Allowlists',
      summary:
        'Why reflecting arbitrary Origin headers alongside Access-Control-Allow-Credentials exposes authenticated API data cross-origin.',
      body: [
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
      authorUid: 'seed-researcher-6',
      authorName: 'Sofia Alvarez',
      authorHandle: 'salvarez_sec',
      createdAt: baseTs + 5 * 86_400_000,
      upvoters: new Set(['seed-u1', 'seed-u2']),
    },
    {
      id: 'cw-seed-api-docs',
      labId: 'ch05-api-docs',
      title: 'Securing Exposed OpenAPI Specifications & Undocumented Admin Routes',
      summary:
        'Reviewing API discovery endpoints and ensuring every documented or internal route enforces consistent authorization middleware.',
      body: [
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
      authorUid: 'seed-researcher-7',
      authorName: 'Hana Kim',
      authorHandle: 'hanakim_sec',
      createdAt: baseTs + 6 * 86_400_000,
      upvoters: new Set(['seed-u1', 'seed-u2', 'seed-u3']),
    },
  ];
}

export function communityRoutes(store: PortalStore, labs: LabsService, auth: RequestHandler) {
  const r = Router();
  const writeups: StoredWriteup[] = buildSeededWriteups();
  const storeWriteupUpvotes = new Map<string, Set<string>>();

  r.use(auth);

  function toView(
    item: StoredWriteup,
    uid: string,
    solvedSet: Set<string>,
    labLookup: Map<string, ReturnType<LabsService['visible']>[number]>,
  ): CommunityWriteupView | null {
    const spec = labLookup.get(item.labId);
    if (!spec) return null;
    const topic = topicForLab(spec);
    const difficulty = difficultyForLab(spec);
    const unlocked = solvedSet.has(item.labId);

    const base: CommunityWriteupView = {
      id: item.id,
      labId: item.labId,
      labTitle: spec.title,
      topicSlug: topic.slug,
      topicTitle: topic.title,
      difficulty,
      title: item.title,
      authorUid: item.authorUid,
      authorName: item.authorName,
      authorHandle: item.authorHandle,
      createdAt: item.createdAt,
      readingTimeMin: estimateReadingTimeMin(item.body),
      upvoteCount: item.upvoters.size,
      upvoted: item.upvoters.has(uid),
      locked: !unlocked,
      lockReason: unlocked ? null : LOCK_REASON,
    };

    if (unlocked) {
      base.summary = item.summary;
      base.body = item.body;
    }

    return base;
  }

  /** GET /api/community/writeups?labId=&topic=&sort=top|newest&q= */
  r.get(
    '/writeups',
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const labFilter = typeof req.query.labId === 'string' ? req.query.labId.trim() : '';
      const topicFilter =
        typeof req.query.topic === 'string' ? req.query.topic.trim().toLowerCase() : '';
      const sort = req.query.sort === 'newest' ? 'newest' : 'top';
      const searchQ = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

      const visible = labs.visible();
      const labLookup = new Map(visible.map((l) => [l.id, l]));
      const [userProgress, approvedStoreWriteups, allUsers] = await Promise.all([
        store.listUserProgress(uid),
        store.listCommunityWriteups
          ? store.listCommunityWriteups({ status: 'approved' })
          : Promise.resolve([]),
        store.listUsers(),
      ]);
      const solvedSet = new Set<string>();
      for (const entry of userProgress) {
        if (entry.progress.solvedAt && labLookup.has(entry.labId)) {
          solvedSet.add(entry.labId);
        }
      }

      const userMap = new Map(allUsers.map((u) => [u.id, u]));
      const seenIds = new Set(writeups.map((w) => w.id));
      const mergedWriteups: StoredWriteup[] = [...writeups];
      for (const sw of approvedStoreWriteups) {
        if (seenIds.has(sw.id)) continue;
        seenIds.add(sw.id);
        const author = userMap.get(sw.uid);
        const cleanTitle = scrubFlagTokens(sw.title).text;
        const cleanBody = scrubFlagTokens(sw.content).text;
        let upvoters = storeWriteupUpvotes.get(sw.id);
        if (!upvoters) {
          upvoters = new Set<string>([sw.uid]);
          storeWriteupUpvotes.set(sw.id, upvoters);
        }
        mergedWriteups.push({
          id: sw.id,
          labId: sw.labId,
          title: cleanTitle,
          summary: deriveSummary(cleanBody),
          body: cleanBody,
          authorUid: sw.uid,
          authorName: author?.name ?? 'Try2AT Researcher',
          authorHandle: author?.handle ?? null,
          createdAt: sw.createdAt,
          upvoters,
        });
      }

      let views = mergedWriteups
        .map((w) => toView(w, uid, solvedSet, labLookup))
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
      const created: StoredWriteup = {
        id: `cw-${randomUUID()}`,
        labId: spec.id,
        title: titleClean.text,
        summary: summaryClean.text,
        body: bodyClean.text,
        authorUid: authedUser.id,
        authorName: storedUser?.name ?? authedUser.name,
        authorHandle: storedUser?.handle ?? authedUser.handle ?? null,
        createdAt: Date.now(),
        upvoters: new Set([authedUser.id]),
      };

      writeups.unshift(created);

      const visible = labs.visible();
      const labLookup = new Map(visible.map((l) => [l.id, l]));
      const solvedSet = new Set([spec.id]);
      const view = toView(created, authedUser.id, solvedSet, labLookup);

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
      const uid = (req as Authed).user.id;
      const writeupId = String(req.params.id ?? '').trim();
      const found = writeups.find((w) => w.id === writeupId);
      if (found) {
        let upvoted: boolean;
        if (found.upvoters.has(uid)) {
          found.upvoters.delete(uid);
          upvoted = false;
        } else {
          found.upvoters.add(uid);
          upvoted = true;
        }

        return void res.json({
          id: found.id,
          upvoted,
          upvoteCount: found.upvoters.size,
        });
      }

      const approved = store.listCommunityWriteups
        ? await store.listCommunityWriteups({ status: 'approved' })
        : [];
      const storeFound = approved.find((w) => w.id === writeupId);
      if (!storeFound) {
        throw new HttpError(404, 'Community writeup not found.', 'not_found');
      }
      let upvoters = storeWriteupUpvotes.get(storeFound.id);
      if (!upvoters) {
        upvoters = new Set<string>([storeFound.uid]);
        storeWriteupUpvotes.set(storeFound.id, upvoters);
      }
      let upvoted: boolean;
      if (upvoters.has(uid)) {
        upvoters.delete(uid);
        upvoted = false;
      } else {
        upvoters.add(uid);
        upvoted = true;
      }
      res.json({
        id: storeFound.id,
        upvoted,
        upvoteCount: upvoters.size,
      });
    }),
  );

  return r;
}
