import { createHash, randomBytes } from 'node:crypto';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import type { OrganizationMember, OrganizationRecord, PortalStore } from '@core/store.ts';
import { type Authed, HttpError, parse, wrap } from '../http.ts';
import type { LabsService } from '../labs-service.ts';
import {
  buildOrgAnalytics,
  computeSeatUsage,
  generateOrgCisoReportCsv,
  generateScimToken,
  sanitizeOrganization,
  verifyScimBearerToken,
} from '../orgs.ts';

const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/;
const DOMAIN_RE = /^[a-z0-9.-]+\.[a-z]{2,}$/i;

const CreateOrgBody = z.object({
  name: z.string().trim().min(2, 'Organization name must be at least 2 characters.').max(140),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(SLUG_RE, 'Slug must be 3-64 lowercase letters, numbers, or hyphens.'),
  seatLimit: z.number().int().min(1).max(100_000).default(10),
  ssoDomain: z
    .string()
    .trim()
    .toLowerCase()
    .refine((v) => v === '' || DOMAIN_RE.test(v), 'SSO domain must be a valid domain name.')
    .optional(),
});

const AddCohortBody = z.object({
  name: z.string().trim().min(2, 'Cohort name must be at least 2 characters.').max(120),
});

const AddMemberBody = z
  .object({
    uid: z.string().trim().min(1).max(128).optional(),
    email: z.string().trim().email().max(254).optional(),
    displayName: z.string().trim().min(1).max(120).optional(),
    role: z.enum(['manager', 'member']).default('member'),
    cohortId: z.string().trim().min(1).max(128).optional(),
  })
  .refine((v) => Boolean(v.uid) || Boolean(v.email), {
    message: 'Either uid or email is required to add a member.',
  });

const CreateAssignmentBody = z.object({
  title: z.string().trim().min(2, 'Assignment title is required.').max(200),
  labIds: z.array(z.string().trim().min(1).max(128)).min(1).max(100),
  dueAt: z.union([z.number().finite().positive(), z.string().min(4)]),
  cohortId: z.string().trim().min(1).max(128).optional(),
});

const UpdateSsoBody = z.object({
  protocol: z.enum(['saml2', 'oidc']),
  enabled: z.boolean().default(true),
  allowedDomain: z
    .string()
    .trim()
    .toLowerCase()
    .refine((v) => DOMAIN_RE.test(v), 'Allowed email domain must be a valid domain.'),
  idpEntityId: z.string().trim().max(512).optional(),
  ssoUrl: z
    .string()
    .trim()
    .max(512)
    .refine((v) => !v || /^https:\/\//i.test(v), 'SSO URL must use https://')
    .optional(),
  issuerUrl: z
    .string()
    .trim()
    .max(512)
    .refine((v) => !v || /^https:\/\//i.test(v), 'Issuer URL must use https://')
    .optional(),
  clientId: z.string().trim().max(256).optional(),
  certificateFingerprint: z.string().trim().max(256).optional(),
});

const ScimUserBody = z.object({
  schemas: z.array(z.string()).optional(),
  externalId: z.string().trim().max(200).optional(),
  userName: z.string().trim().min(1).max(254),
  displayName: z.string().trim().max(120).optional(),
  name: z
    .object({
      formatted: z.string().max(120).optional(),
      givenName: z.string().max(60).optional(),
      familyName: z.string().max(60).optional(),
    })
    .optional(),
  emails: z
    .array(
      z.object({
        value: z.string().trim().email().max(254),
        primary: z.boolean().optional(),
      }),
    )
    .optional(),
  active: z.boolean().optional(),
});

function deriveUidFromEmail(email: string): string {
  const digest = createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
  return `u_${digest.slice(0, 12)}`;
}

function getMemberRole(org: OrganizationRecord, uid: string): OrganizationMember['role'] | null {
  const m = org.members.find((member) => member.uid === uid);
  return m?.role ?? null;
}

function requireOrgAccess(
  org: OrganizationRecord | null,
  uid: string,
  allowedRoles: readonly OrganizationMember['role'][],
): OrganizationRecord {
  if (!org) {
    throw new HttpError(404, 'Organization not found.', 'not_found');
  }
  const role = getMemberRole(org, uid);
  if (!role || !allowedRoles.includes(role)) {
    throw new HttpError(
      403,
      'You do not have sufficient organization permissions for this action.',
      'forbidden',
    );
  }
  return org;
}

export function orgRoutes(store: PortalStore, labs: LabsService, auth: RequestHandler) {
  const r = Router();

  /**
   * Enterprise SCIM 2.0 User Provisioning / Deprovisioning endpoint.
   * Authenticated strictly via per-organization Bearer SCIM token (not user cookies).
   */
  r.post(
    '/:orgId/scim/v2/Users',
    wrap(async (req, res) => {
      const orgId = String(req.params.orgId ?? '').trim();
      const org = await store.getOrganization(orgId);
      if (!org) throw new HttpError(404, 'Organization not found.', 'not_found');

      const authHeader = req.headers.authorization;
      if (!verifyScimBearerToken(authHeader, org.scimTokenHash)) {
        throw new HttpError(401, 'Invalid or missing SCIM bearer token.', 'invalid_scim_token');
      }

      const body = parse(ScimUserBody, req.body);
      const email = (
        body.emails?.find((e) => e.primary)?.value ??
        body.emails?.[0]?.value ??
        (body.userName.includes('@') ? body.userName : '')
      )
        .trim()
        .toLowerCase();
      const displayName =
        body.displayName?.trim() ||
        body.name?.formatted?.trim() ||
        [body.name?.givenName, body.name?.familyName].filter(Boolean).join(' ').trim() ||
        body.userName;
      const now = Date.now();

      // Match existing member by externalId, email, or derived uid
      const derivedUid = email ? deriveUidFromEmail(email) : deriveUidFromEmail(body.userName);
      const existingIdx = org.members.findIndex(
        (m) =>
          (body.externalId && m.externalId === body.externalId) ||
          (email && m.email?.toLowerCase() === email) ||
          m.uid === derivedUid,
      );

      // Deprovision if active === false
      if (body.active === false) {
        if (existingIdx >= 0) {
          const removed = org.members[existingIdx];
          if (removed.role === 'owner') {
            throw new HttpError(
              400,
              'Cannot SCIM-deprovision the organization owner.',
              'bad_request',
            );
          }
          org.members.splice(existingIdx, 1);
          org.updatedAt = now;
          await store.saveOrganization(org);
          await store.addAuditLog?.({
            uid: org.ownerUid,
            action: 'org_scim_user_deprovisioned',
            targetId: removed.uid,
            metadata: { orgId: org.id, externalId: body.externalId ?? null },
            createdAt: now,
          });
          return void res.status(200).json({
            schemas: ['urn:ietf:params:scim:schemas:core:2.0:User'],
            id: removed.uid,
            externalId: removed.externalId ?? body.externalId,
            userName: body.userName,
            displayName: removed.displayName ?? displayName,
            active: false,
          });
        }
        return void res.status(200).json({
          schemas: ['urn:ietf:params:scim:schemas:core:2.0:User'],
          id: derivedUid,
          externalId: body.externalId,
          userName: body.userName,
          displayName,
          active: false,
        });
      }

      // Idempotent update if member already exists
      if (existingIdx >= 0) {
        const cur = org.members[existingIdx];
        const updated: OrganizationMember = {
          ...cur,
          displayName,
          ...(email ? { email } : {}),
          ...(body.externalId ? { externalId: body.externalId } : {}),
          provisionedBy: 'scim',
        };
        org.members[existingIdx] = updated;
        org.updatedAt = now;
        await store.saveOrganization(org);
        return void res.status(200).json({
          schemas: ['urn:ietf:params:scim:schemas:core:2.0:User'],
          id: updated.uid,
          externalId: updated.externalId,
          userName: body.userName,
          displayName: updated.displayName,
          emails: updated.email ? [{ value: updated.email, primary: true }] : [],
          active: true,
        });
      }

      // Enforce seatLimit strictly on new SCIM user provisioning!
      if (org.members.length >= org.seatLimit) {
        throw new HttpError(
          409,
          `Organization seat limit (${org.seatLimit}) reached. Upgrade seats before provisioning more SCIM users.`,
          'seat_limit_reached',
          { seatLimit: org.seatLimit, seatsUsed: org.members.length },
        );
      }

      // Ensure user exists in portal store so private leaderboard & assignments resolve cleanly
      const existingUser = await store.getUser(derivedUid);
      if (!existingUser) {
        await store.putUser({
          id: derivedUid,
          name: displayName,
          role: 'student',
          ...(email ? { email } : {}),
          organization: org.name,
          createdAt: now,
        });
      }

      const createdMember: OrganizationMember = {
        uid: derivedUid,
        ...(email ? { email } : {}),
        displayName,
        role: 'member',
        joinedAt: now,
        provisionedBy: 'scim',
        ...(body.externalId ? { externalId: body.externalId } : {}),
      };
      org.members.push(createdMember);
      org.updatedAt = now;
      await store.saveOrganization(org);
      await store.addAuditLog?.({
        uid: org.ownerUid,
        action: 'org_scim_user_provisioned',
        targetId: createdMember.uid,
        metadata: { orgId: org.id, externalId: body.externalId ?? null },
        createdAt: now,
      });

      res.status(201).json({
        schemas: ['urn:ietf:params:scim:schemas:core:2.0:User'],
        id: createdMember.uid,
        externalId: createdMember.externalId,
        userName: body.userName,
        displayName: createdMember.displayName,
        emails: createdMember.email ? [{ value: createdMember.email, primary: true }] : [],
        active: true,
      });
    }),
  );

  /** Enterprise SCIM 2.0 direct DELETE deprovisioning endpoint. */
  r.delete(
    '/:orgId/scim/v2/Users/:memberUid',
    wrap(async (req, res) => {
      const orgId = String(req.params.orgId ?? '').trim();
      const memberUid = String(req.params.memberUid ?? '').trim();
      const org = await store.getOrganization(orgId);
      if (!org) throw new HttpError(404, 'Organization not found.', 'not_found');
      if (!verifyScimBearerToken(req.headers.authorization, org.scimTokenHash)) {
        throw new HttpError(401, 'Invalid or missing SCIM bearer token.', 'invalid_scim_token');
      }
      const idx = org.members.findIndex((m) => m.uid === memberUid);
      if (idx < 0) throw new HttpError(404, 'SCIM user not found in organization.', 'not_found');
      if (org.members[idx].role === 'owner') {
        throw new HttpError(400, 'Cannot deprovision the organization owner.', 'bad_request');
      }
      org.members.splice(idx, 1);
      org.updatedAt = Date.now();
      await store.saveOrganization(org);
      res.status(204).end();
    }),
  );

  // All remaining /api/orgs endpoints require standard authenticated Portal user session/token.
  r.use(auth);

  /** Create a new B2B organization (creator becomes `owner`; returns one-time SCIM bearer token). */
  r.post(
    '/',
    wrap(async (req, res) => {
      const user = (req as Authed).user;
      const body = parse(CreateOrgBody, req.body);
      const now = Date.now();
      const orgId = `org_${randomBytes(8).toString('hex')}`;
      const scim = generateScimToken();

      const org: OrganizationRecord = {
        id: orgId,
        name: body.name,
        slug: body.slug,
        ownerUid: user.id,
        seatLimit: body.seatLimit,
        ...(body.ssoDomain ? { ssoDomain: body.ssoDomain } : {}),
        scimTokenHash: scim.tokenHash,
        scimTokenPrefix: scim.tokenPrefix,
        members: [
          {
            uid: user.id,
            ...(user.email ? { email: user.email } : {}),
            displayName: user.name,
            role: 'owner',
            joinedAt: now,
            provisionedBy: 'manual',
          },
        ],
        cohorts: [
          {
            id: `coh_${randomBytes(6).toString('hex')}`,
            name: 'Default Cohort',
            createdAt: now,
          },
        ],
        assignments: [],
        createdAt: now,
        updatedAt: now,
      };

      await store.saveOrganization(org);
      await store.addAuditLog?.({
        uid: user.id,
        action: 'org_created',
        targetId: org.id,
        metadata: { slug: org.slug, seatLimit: org.seatLimit },
        createdAt: now,
      });

      res.status(201).json({
        organization: sanitizeOrganization(org),
        seatUsage: computeSeatUsage(org),
        scimToken: scim.rawToken,
      });
    }),
  );

  /** List organizations the authenticated user belongs to. */
  r.get(
    '/',
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const orgs = await store.listOrganizationsForUser(uid);
      res.json({
        organizations: orgs.map((org) => ({
          ...sanitizeOrganization(org),
          myRole: getMemberRole(org, uid) ?? 'member',
          seatUsage: computeSeatUsage(org),
        })),
      });
    }),
  );

  /** Full organization dashboard: seat usage, cohorts, assignments progress, private leaderboard, OWASP matrix. */
  r.get(
    '/:orgId',
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const org = requireOrgAccess(await store.getOrganization(req.params.orgId), uid, [
        'owner',
        'manager',
        'member',
      ]);
      const analytics = await buildOrgAnalytics(org, store, labs);
      res.json({
        organization: sanitizeOrganization(org),
        myRole: getMemberRole(org, uid),
        seatUsage: analytics.seatUsage,
        cohorts: org.cohorts,
        assignments: analytics.assignments,
        leaderboard: analytics.leaderboard,
        owaspSkillMatrix: analytics.owaspSkillMatrix,
        totalLiveLabs: analytics.totalLiveLabs,
      });
    }),
  );

  /** Create a cohort inside the organization (owner/manager only). */
  r.post(
    '/:orgId/cohorts',
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const org = requireOrgAccess(await store.getOrganization(req.params.orgId), uid, [
        'owner',
        'manager',
      ]);
      const body = parse(AddCohortBody, req.body);
      const now = Date.now();
      const cohort = {
        id: `coh_${randomBytes(6).toString('hex')}`,
        name: body.name,
        createdAt: now,
      };
      org.cohorts.push(cohort);
      org.updatedAt = now;
      await store.saveOrganization(org);
      res.status(201).json({ cohort, cohorts: org.cohorts });
    }),
  );

  /** Add a member to the organization (owner/manager only, strictly enforces seatLimit). */
  r.post(
    '/:orgId/members',
    wrap(async (req, res) => {
      const actorUid = (req as Authed).user.id;
      const org = requireOrgAccess(await store.getOrganization(req.params.orgId), actorUid, [
        'owner',
        'manager',
      ]);
      const body = parse(AddMemberBody, req.body);
      const targetEmail = body.email?.toLowerCase();
      let targetUid = body.uid?.trim() ?? '';

      if (!targetUid && targetEmail) {
        const allUsers = await store.listUsers();
        const found = allUsers.find((u) => u.email?.toLowerCase() === targetEmail);
        targetUid = found?.id ?? deriveUidFromEmail(targetEmail);
      }

      if (org.members.some((m) => m.uid === targetUid)) {
        throw new HttpError(
          409,
          'User is already a member of this organization.',
          'account_exists',
        );
      }

      if (org.members.length >= org.seatLimit) {
        throw new HttpError(
          409,
          `Organization seat limit (${org.seatLimit}) reached. Upgrade seats before adding more members.`,
          'seat_limit_reached',
          { seatLimit: org.seatLimit, seatsUsed: org.members.length },
        );
      }

      const now = Date.now();
      const existingUser = await store.getUser(targetUid);
      const displayName = body.displayName || existingUser?.name || targetEmail || targetUid;
      if (!existingUser) {
        await store.putUser({
          id: targetUid,
          name: displayName,
          role: 'student',
          ...(targetEmail ? { email: targetEmail } : {}),
          organization: org.name,
          createdAt: now,
        });
      }

      const newMember: OrganizationMember = {
        uid: targetUid,
        ...(targetEmail || existingUser?.email
          ? { email: targetEmail ?? existingUser?.email }
          : {}),
        displayName,
        role: body.role,
        ...(body.cohortId ? { cohortId: body.cohortId } : {}),
        joinedAt: now,
        provisionedBy: 'manual',
      };
      org.members.push(newMember);
      org.updatedAt = now;
      await store.saveOrganization(org);
      await store.addAuditLog?.({
        uid: actorUid,
        action: 'org_member_added',
        targetId: targetUid,
        metadata: { orgId: org.id, role: body.role },
        createdAt: now,
      });

      res.status(201).json({
        member: newMember,
        seatUsage: computeSeatUsage(org),
      });
    }),
  );

  /** Remove a member from the organization (owner/manager only). */
  r.delete(
    '/:orgId/members/:uid',
    wrap(async (req, res) => {
      const actorUid = (req as Authed).user.id;
      const targetUid = String(req.params.uid ?? '').trim();
      const org = requireOrgAccess(await store.getOrganization(req.params.orgId), actorUid, [
        'owner',
        'manager',
      ]);
      const idx = org.members.findIndex((m) => m.uid === targetUid);
      if (idx < 0) throw new HttpError(404, 'Member not found in organization.', 'not_found');
      const target = org.members[idx];
      if (target.role === 'owner') {
        const ownerCount = org.members.filter((m) => m.role === 'owner').length;
        if (ownerCount <= 1) {
          throw new HttpError(
            400,
            'Cannot remove the sole owner of the organization.',
            'bad_request',
          );
        }
      }
      org.members.splice(idx, 1);
      org.updatedAt = Date.now();
      await store.saveOrganization(org);
      await store.addAuditLog?.({
        uid: actorUid,
        action: 'org_member_removed',
        targetId: targetUid,
        metadata: { orgId: org.id },
        createdAt: org.updatedAt,
      });

      res.json({ ok: true, removedUid: targetUid, seatUsage: computeSeatUsage(org) });
    }),
  );

  /** Create a lab assignment tracking per-member completion percentage (owner/manager only). */
  r.post(
    '/:orgId/assignments',
    wrap(async (req, res) => {
      const actorUid = (req as Authed).user.id;
      const org = requireOrgAccess(await store.getOrganization(req.params.orgId), actorUid, [
        'owner',
        'manager',
      ]);
      const body = parse(CreateAssignmentBody, req.body);
      const dueAtMs =
        typeof body.dueAt === 'number' ? Math.trunc(body.dueAt) : Date.parse(body.dueAt);
      if (!Number.isFinite(dueAtMs) || dueAtMs <= 0) {
        throw new HttpError(400, 'Invalid assignment dueAt timestamp.', 'bad_request');
      }

      const uniqueLabIds = [...new Set(body.labIds)];
      const now = Date.now();
      const assignment = {
        id: `asgn_${randomBytes(6).toString('hex')}`,
        title: body.title,
        labIds: uniqueLabIds,
        dueAt: dueAtMs,
        ...(body.cohortId ? { cohortId: body.cohortId } : {}),
        createdBy: actorUid,
        createdAt: now,
      };
      org.assignments.push(assignment);
      org.updatedAt = now;
      await store.saveOrganization(org);
      await store.addAuditLog?.({
        uid: actorUid,
        action: 'org_assignment_created',
        targetId: assignment.id,
        metadata: { orgId: org.id, labCount: uniqueLabIds.length },
        createdAt: now,
      });

      const analytics = await buildOrgAnalytics(org, store, labs);
      const view = analytics.assignments.find((a) => a.id === assignment.id);
      res.status(201).json({ assignment: view ?? assignment });
    }),
  );

  /** Download RFC-4180 + formula-injection safe CISO / Instructor OWASP skill report CSV. */
  r.get(
    '/:orgId/report.csv',
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const org = requireOrgAccess(await store.getOrganization(req.params.orgId), uid, [
        'owner',
        'manager',
      ]);
      const csv = await generateOrgCisoReportCsv(org, store, labs);
      const safeSlug = org.slug.replace(/[^a-z0-9-]/gi, '-');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="try2at-${safeSlug}-owasp-report.csv"`,
      );
      res.status(200).send(csv);
    }),
  );

  /** Configure Enterprise SAML 2.0 / OIDC SSO metadata & allowed email domain (owner only). */
  r.put(
    '/:orgId/sso',
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const org = requireOrgAccess(await store.getOrganization(req.params.orgId), uid, ['owner']);
      const body = parse(UpdateSsoBody, req.body);
      const now = Date.now();
      org.ssoDomain = body.allowedDomain;
      org.ssoConfig = {
        protocol: body.protocol,
        enabled: body.enabled,
        allowedDomain: body.allowedDomain,
        ...(body.idpEntityId ? { idpEntityId: body.idpEntityId } : {}),
        ...(body.ssoUrl ? { ssoUrl: body.ssoUrl } : {}),
        ...(body.issuerUrl ? { issuerUrl: body.issuerUrl } : {}),
        ...(body.clientId ? { clientId: body.clientId } : {}),
        ...(body.certificateFingerprint
          ? { certificateFingerprint: body.certificateFingerprint }
          : {}),
        updatedAt: now,
      };
      org.updatedAt = now;
      await store.saveOrganization(org);
      await store.addAuditLog?.({
        uid,
        action: 'org_sso_configured',
        targetId: org.id,
        metadata: {
          protocol: body.protocol,
          allowedDomain: body.allowedDomain,
          enabled: body.enabled,
        },
        createdAt: now,
      });

      res.json({
        ok: true,
        ssoConfig: org.ssoConfig,
        organization: sanitizeOrganization(org),
      });
    }),
  );

  /** Rotate Enterprise SCIM 2.0 bearer token (owner only; plaintext returned once). */
  r.post(
    '/:orgId/sso/scim-token',
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const org = requireOrgAccess(await store.getOrganization(req.params.orgId), uid, ['owner']);
      const scim = generateScimToken();
      const now = Date.now();
      org.scimTokenHash = scim.tokenHash;
      org.scimTokenPrefix = scim.tokenPrefix;
      org.updatedAt = now;
      await store.saveOrganization(org);
      await store.addAuditLog?.({
        uid,
        action: 'org_scim_token_rotated',
        targetId: org.id,
        createdAt: now,
      });
      res.status(201).json({
        ok: true,
        scimToken: scim.rawToken,
        scimTokenPrefix: scim.tokenPrefix,
      });
    }),
  );

  return r;
}
