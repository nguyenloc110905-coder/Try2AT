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
      id: 'cw-seed-sqli-filter',
      labId: 'ch03-sqli-filter',
      title: 'Identifying Dynamic Query Predicates & Parameterized Fixes',
      summary:
        'How to recognize string-concatenated catalog filters and refactor them to strict parameterized statements.',
      body: [
        '## 1. Observing Filter Behavior',
        'Inspect how category query parameters alter the catalog response size and status codes. Compare valid category names, empty inputs, and boundary characters to see whether user input influences query parsing.',
        '',
        '## 2. Root Cause in Data Access Layer',
        'When untrusted query parameters are interpolated directly into SQL text, the database engine cannot distinguish intended syntax from caller-supplied data.',
        '',
        '## 3. Secure Engineering Pattern',
        '- Replace string interpolation with prepared statements and positional or named bind parameters.',
        '- Validate category filters against a strict server-side allowlist before querying.',
        '- Enforce visibility flags (such as published status) in a separate non-overridable clause.',
      ].join('\n'),
      authorUid: 'seed-researcher-3',
      authorName: 'David Park',
      authorHandle: 'dpark_sec',
      createdAt: baseTs + 2 * 86_400_000,
      upvoters: new Set(['seed-u1', 'seed-u2', 'seed-u3', 'seed-u4']),
    },
    {
      id: 'cw-seed-jwt-unverified',
      labId: 'ch02-jwt-unverified',
      title: 'Reviewing JWT Verification Pipelines & Algorithm Pinning',
      summary:
        'Understanding the difference between decoding base64url token claims and cryptographically verifying signatures.',
      body: [
        '## 1. Inspecting Token Lifecycle',
        'Examine how session tokens are issued, stored, and presented on subsequent requests. Decode the JWT header and payload structure to inspect identity and privilege claims.',
        '',
        '## 2. Common Verification Pitfalls',
        'Using decode-only helpers instead of full signature verification allows arbitrary claim modification. Always confirm signature integrity, issuer, audience, expiration, and an explicit algorithm allowlist.',
        '',
        '## 3. Production Hardening',
        '- Use a vetted verification call that rejects unsigned tokens and pins allowed algorithms.',
        '- Keep signing keys rotated and never fall back to unverified claim parsing.',
        '- Pair token claims with server-side session revocation checks for privileged roles.',
      ].join('\n'),
      authorUid: 'seed-researcher-4',
      authorName: 'Linh Tran',
      authorHandle: 'linhtran',
      createdAt: baseTs + 3 * 86_400_000,
      upvoters: new Set(['seed-u1', 'seed-u2']),
    },
  ];
}

export function communityRoutes(store: PortalStore, labs: LabsService, auth: RequestHandler) {
  const r = Router();
  const writeups: StoredWriteup[] = buildSeededWriteups();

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
      const userProgress = await store.listUserProgress(uid);
      const solvedSet = new Set<string>();
      for (const entry of userProgress) {
        if (entry.progress.solvedAt && labLookup.has(entry.labId)) {
          solvedSet.add(entry.labId);
        }
      }

      let views = writeups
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
      if (!found) {
        throw new HttpError(404, 'Community writeup not found.', 'not_found');
      }

      let upvoted: boolean;
      if (found.upvoters.has(uid)) {
        found.upvoters.delete(uid);
        upvoted = false;
      } else {
        found.upvoters.add(uid);
        upvoted = true;
      }

      res.json({
        id: found.id,
        upvoted,
        upvoteCount: found.upvoters.size,
      });
    }),
  );

  return r;
}
