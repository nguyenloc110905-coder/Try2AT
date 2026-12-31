import { createHash, randomBytes } from 'node:crypto';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { encryptSecret } from '@core/crypto.ts';
import { sendOrgInviteEmail } from '@core/mailer.ts';
import type {
  OrgInviteRecord,
  OrganizationMember,
  OrganizationRecord,
  PortalStore,
} from '@core/store.ts';
import { assertPlan, requirePlan } from '../entitlements.ts';
import { type Authed, HttpError, parse, wrap } from '../http.ts';
import type { LabsService } from '../labs-service.ts';
import {
  buildOrgAnalytics,
  computeSeatUsage,
  generateOrgCisoReportCsv,
  generateScimToken,
  orgSsoSecretContext,
  sanitizeOrganization,
  sanitizeSsoConfig,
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
  seatLimit: z.number().int().min(1).optional(),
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

const InviteMemberBody = z.object({
  email: z.string().trim().email('A valid email address is required to invite a member.').max(254),
  displayName: z.string().trim().min(1).max(120).optional(),
  role: z.enum(['manager', 'member']).default('member'),
  cohortId: z.string().trim().min(1).max(128).optional(),
});

const CreateAssignmentBody = z.object({
  title: z.string().trim().min(2, 'Assignment title is required.').max(200),
  labIds: z.array(z.string().trim().min(1).max(128)).min(1).max(100),
  dueAt: z.union([z.number().finite().positive(), z.string().min(4)]),
  cohortId: z.string().trim().min(1).max(128).optional(),
});
const CreateAssignmentRequest = CreateAssignmentBody.extend({
  requestId: z.string().uuid().optional(),
});

function assignmentFields(body: z.infer<typeof CreateAssignmentBody>, labs: LabsService) {
  const dueAt = typeof body.dueAt === 'number' ? Math.trunc(body.dueAt) : Date.parse(body.dueAt);
  if (!Number.isFinite(dueAt) || dueAt <= 0) {
    throw new HttpError(400, 'Invalid assignment dueAt timestamp.', 'bad_request');
  }
  const labIds = [...new Set(body.labIds)];
  const available = new Set(labs.assignmentCatalog().map((lab) => lab.id));
  const unavailable = labIds.filter((id) => !available.has(id));
  if (unavailable.length) {
    throw new HttpError(
      400,
      `Unavailable labs: ${unavailable.join(', ')}.`,
      'invalid_assignment_labs',
    );
  }
  return {
    title: body.title,
    labIds,
    dueAt,
    ...(body.cohortId ? { cohortId: body.cohortId } : {}),
  };
}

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
  oidcClientSecret: z.string().trim().max(1024).optional(),
  clearOidcClientSecret: z.boolean().optional(),
  certificateFingerprint: z.string().trim().max(256).optional(),
  secondaryCertificateFingerprint: z.string().trim().max(256).optional(),
  idpCertificatePem: z.string().trim().max(16_384).optional(),
  secondaryIdpCertificatePem: z.string().trim().max(16_384).optional(),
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

export function orgRoutes(
  store: PortalStore,
  labs: LabsService,
  auth: RequestHandler,
  webOrigin = 'http://localhost:3001',
  masterSecret = '',
) {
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

  /** Create a new B2B organization (requires Enterprise plan or staff; seatLimit derived server-side). */
  r.post(
    '/',
    wrap(async (req, res) => {
      const user = (req as Authed).user;
      const entitlement = await store.getEntitlement(user.id);
      assertPlan(entitlement, 'enterprise', {
        userRole: user.role,
        featureLabel: 'creating an organization',
      });

      const body = parse(CreateOrgBody, req.body);
      const entitledSeatLimit = Math.max(1, Math.min(500, entitlement?.seatLimit ?? 25));
      const effectiveSeatLimit =
        body.seatLimit !== undefined
          ? Math.max(1, Math.min(entitledSeatLimit, body.seatLimit))
          : entitledSeatLimit;

      const now = Date.now();
      const orgId = `org_${randomBytes(8).toString('hex')}`;
      const scim = generateScimToken();

      const org: OrganizationRecord = {
        id: orgId,
        name: body.name,
        slug: body.slug,
        ownerUid: user.id,
        seatLimit: effectiveSeatLimit,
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
            consentedAt: new Date(now).toISOString(),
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
      const { id: uid, role } = (req as Authed).user;
      const [orgs, entitlement] = await Promise.all([
        store.listOrganizationsForUser(uid),
        store.getEntitlement(uid),
      ]);
      res.json({
        canCreateOrganization: requirePlan(entitlement, 'enterprise', { userRole: role }).ok,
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
      const myRole = getMemberRole(org, uid);
      const analytics = await buildOrgAnalytics(org, store, labs);
      const now = Date.now();
      const pendingInvites =
        myRole === 'owner' || myRole === 'manager'
          ? (await store.listOrgInvitesForOrg(org.id)).filter(
              (inv) => inv.status === 'pending' && inv.expiresAt > now,
            )
          : [];
      res.json({
        organization: sanitizeOrganization(org),
        myRole,
        seatUsage: analytics.seatUsage,
        cohorts: org.cohorts,
        assignments: analytics.assignments,
        assignableLabs: myRole === 'owner' || myRole === 'manager' ? labs.assignmentCatalog() : [],
        leaderboard: analytics.leaderboard,
        owaspSkillMatrix: analytics.owaspSkillMatrix,
        totalLiveLabs: analytics.totalLiveLabs,
        pendingInvites,
      });
    }),
  );

  /** Private organization leaderboard (strictly accepted members only, never pending invitees). */
  r.post(
    '/:orgId/transfer-ownership',
    wrap(async (req, res) => {
      const actorUid = (req as Authed).user.id;
      const { memberUid } = parse(
        z.object({ memberUid: z.string().trim().min(1).max(128) }),
        req.body,
      );
      const updated = await store.updateOrganization(req.params.orgId, (current) => {
        const org = requireOrgAccess(current, actorUid, ['owner']);
        if (org.ownerUid !== actorUid)
          throw new HttpError(403, 'Only the current owner can transfer ownership.', 'forbidden');
        const nextOwner = org.members.find((member) => member.uid === memberUid);
        if (!nextOwner || nextOwner.uid === actorUid)
          throw new HttpError(400, 'Choose another existing organization member.', 'bad_request');
        org.members = org.members.map((member) => ({
          ...member,
          role:
            member.uid === memberUid ? 'owner' : member.uid === actorUid ? 'manager' : member.role,
        }));
        org.ownerUid = memberUid;
        org.updatedAt = Date.now();
        return { organization: org, result: org };
      });
      await store.addAuditLog?.({
        uid: actorUid,
        action: 'org_ownership_transferred',
        targetId: updated.id,
        metadata: { newOwnerUid: memberUid },
        createdAt: updated.updatedAt,
      });
      res.json({ ok: true, organization: sanitizeOrganization(updated) });
    }),
  );

  r.get(
    '/:orgId/leaderboard',
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const org = requireOrgAccess(await store.getOrganization(req.params.orgId), uid, [
        'owner',
        'manager',
        'member',
      ]);
      const analytics = await buildOrgAnalytics(org, store, labs);
      res.json({
        organizationId: org.id,
        leaderboard: analytics.leaderboard,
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

  /**
   * Invite a member by email with explicit consent (owner/manager only).
   * Never inserts the user into `org.members` before they accept, and never leaks account existence or progress.
   */
  r.post(
    '/:orgId/members',
    wrap(async (req, res) => {
      const actor = (req as Authed).user;
      const org = requireOrgAccess(await store.getOrganization(req.params.orgId), actor.id, [
        'owner',
        'manager',
      ]);
      const body = parse(InviteMemberBody, req.body);
      const targetEmail = body.email.trim().toLowerCase();

      if (org.members.some((m) => m.email?.toLowerCase() === targetEmail)) {
        throw new HttpError(
          409,
          'User is already a member of this organization.',
          'account_exists',
        );
      }

      if (org.members.length >= org.seatLimit) {
        throw new HttpError(
          409,
          `Organization seat limit (${org.seatLimit}) reached. Upgrade seats before inviting more members.`,
          'seat_limit_reached',
          { seatLimit: org.seatLimit, seatsUsed: org.members.length },
        );
      }

      const now = Date.now();
      const existingInvites = await store.listOrgInvitesForOrg(org.id);
      const existingPending = existingInvites.find(
        (inv) =>
          inv.status === 'pending' &&
          inv.expiresAt > now &&
          inv.email.toLowerCase() === targetEmail,
      );

      const invite: OrgInviteRecord = existingPending ?? {
        id: `oinv_${randomBytes(8).toString('hex')}`,
        orgId: org.id,
        orgName: org.name,
        email: targetEmail,
        ...(body.displayName ? { displayName: body.displayName } : {}),
        role: body.role,
        ...(body.cohortId ? { cohortId: body.cohortId } : {}),
        invitedBy: actor.id,
        status: 'pending',
        createdAt: now,
        expiresAt: now + 7 * 86_400_000,
      };

      if (!existingPending) {
        await store.createOrgInvite(invite);
      }

      await sendOrgInviteEmail({
        to: targetEmail,
        orgName: org.name,
        inviterName: actor.name || actor.email || 'Organization Admin',
        role: invite.role,
        acceptUrl: `${webOrigin.replace(/\/+$/, '')}/org`,
        expiresDays: 7,
      }).catch(() => {});

      await store.addAuditLog?.({
        uid: actor.id,
        action: 'org_member_invited',
        targetId: invite.id,
        metadata: { orgId: org.id, role: invite.role },
        createdAt: now,
      });

      res.status(202).json({
        ok: true,
        status: 'invited',
        resent: Boolean(existingPending),
        invite,
      });
    }),
  );

  /** Accept an explicit-consent organization invitation (recipient email must match authenticated user). */
  r.post(
    '/:orgId/invites/:inviteId/accept',
    wrap(async (req, res) => {
      const user = (req as Authed).user;
      const orgId = String(req.params.orgId ?? '').trim();
      const inviteId = String(req.params.inviteId ?? '').trim();

      const invite = await store.getOrgInvite(inviteId);
      if (!invite || invite.orgId !== orgId) {
        throw new HttpError(404, 'Organization invitation not found.', 'not_found');
      }

      const userEmail = user.email?.trim().toLowerCase() ?? '';
      if (!userEmail || userEmail !== invite.email.trim().toLowerCase()) {
        throw new HttpError(
          403,
          'This invitation is addressed to a different email address.',
          'forbidden',
        );
      }

      const now = Date.now();
      if (invite.status !== 'pending') {
        throw new HttpError(409, 'This invitation has already been processed.', 'invite_processed');
      }
      if (invite.expiresAt <= now) {
        throw new HttpError(410, 'This invitation has expired.', 'invite_expired');
      }

      const org = await store.getOrganization(orgId);
      if (!org) {
        throw new HttpError(404, 'Organization not found.', 'not_found');
      }

      const alreadyMember = org.members.some((m) => m.uid === user.id);
      if (!alreadyMember) {
        if (org.members.length >= org.seatLimit) {
          throw new HttpError(
            409,
            `Organization seat limit (${org.seatLimit}) reached. Ask an organization admin to free or upgrade a seat.`,
            'seat_limit_reached',
            { seatLimit: org.seatLimit, seatsUsed: org.members.length },
          );
        }

        const newMember: OrganizationMember = {
          uid: user.id,
          email: userEmail,
          displayName: user.name || invite.displayName || userEmail,
          role: invite.role,
          ...(invite.cohortId ? { cohortId: invite.cohortId } : {}),
          joinedAt: now,
          consentedAt: new Date(now).toISOString(),
          provisionedBy: 'invite',
        };
        org.members.push(newMember);
        org.updatedAt = now;
        await store.saveOrganization(org);
      }

      const updatedInvite = (await store.updateOrgInvite(invite.id, {
        status: 'accepted',
        respondedAt: now,
      })) ?? {
        ...invite,
        status: 'accepted' as const,
        respondedAt: now,
      };

      await store.addAuditLog?.({
        uid: user.id,
        action: 'org_invite_accepted',
        targetId: invite.id,
        metadata: { orgId: org.id, role: invite.role },
        createdAt: now,
      });

      res.status(200).json({
        ok: true,
        status: 'accepted',
        invite: updatedInvite,
        organization: sanitizeOrganization(org),
        seatUsage: computeSeatUsage(org),
      });
    }),
  );

  /** Decline an organization invitation (recipient email must match authenticated user). */
  r.post(
    '/:orgId/invites/:inviteId/decline',
    wrap(async (req, res) => {
      const user = (req as Authed).user;
      const orgId = String(req.params.orgId ?? '').trim();
      const inviteId = String(req.params.inviteId ?? '').trim();

      const invite = await store.getOrgInvite(inviteId);
      if (!invite || invite.orgId !== orgId) {
        throw new HttpError(404, 'Organization invitation not found.', 'not_found');
      }

      const userEmail = user.email?.trim().toLowerCase() ?? '';
      if (!userEmail || userEmail !== invite.email.trim().toLowerCase()) {
        throw new HttpError(
          403,
          'This invitation is addressed to a different email address.',
          'forbidden',
        );
      }

      if (invite.status !== 'pending') {
        throw new HttpError(409, 'This invitation has already been processed.', 'invite_processed');
      }

      const now = Date.now();
      const updatedInvite = (await store.updateOrgInvite(invite.id, {
        status: 'declined',
        respondedAt: now,
      })) ?? {
        ...invite,
        status: 'declined' as const,
        respondedAt: now,
      };

      await store.addAuditLog?.({
        uid: user.id,
        action: 'org_invite_declined',
        targetId: invite.id,
        metadata: { orgId },
        createdAt: now,
      });

      res.status(200).json({
        ok: true,
        status: 'declined',
        invite: updatedInvite,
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
      const now = Date.now();
      const body = parse(CreateAssignmentRequest, req.body);
      const id = `asgn_${body.requestId ?? randomBytes(6).toString('hex')}`;
      const { org, assignment, created } = await store.updateOrganization(
        req.params.orgId,
        (current) => {
          const org = requireOrgAccess(current, actorUid, ['owner', 'manager']);
          const previous = org.assignments.find((entry) => entry.id === id);
          if (previous) {
            if (previous.createdBy !== actorUid)
              throw new HttpError(409, 'Assignment request ID was already used.');
            return { result: { org, assignment: previous, created: false } };
          }
          const assignment = {
            id,
            ...assignmentFields(body, labs),
            createdBy: actorUid,
            createdAt: now,
          };
          org.assignments.push(assignment);
          org.updatedAt = now;
          return { organization: org, result: { org, assignment, created: true } };
        },
      );
      if (created) {
        await store.addAuditLog?.({
          uid: actorUid,
          action: 'org_assignment_created',
          targetId: assignment.id,
          metadata: { orgId: org.id, labCount: assignment.labIds.length },
          createdAt: now,
        });
      }

      const analytics = await buildOrgAnalytics(org, store, labs);
      const view = analytics.assignments.find((a) => a.id === assignment.id);
      res.status(created ? 201 : 200).json({ assignment: view ?? assignment });
    }),
  );

  r.patch(
    '/:orgId/assignments/:assignmentId',
    wrap(async (req, res) => {
      const actorUid = (req as Authed).user.id;
      const org = requireOrgAccess(await store.getOrganization(req.params.orgId), actorUid, [
        'owner',
        'manager',
      ]);
      const index = org.assignments.findIndex(
        (assignment) => assignment.id === req.params.assignmentId,
      );
      if (index < 0) throw new HttpError(404, 'Assignment not found.', 'not_found');
      const fields = assignmentFields(parse(CreateAssignmentBody, req.body), labs);
      const assignment = { ...org.assignments[index]!, ...fields };
      org.assignments[index] = assignment;
      org.updatedAt = Date.now();
      await store.saveOrganization(org);
      await store.addAuditLog?.({
        uid: actorUid,
        action: 'org_assignment_updated',
        targetId: assignment.id,
        metadata: { orgId: org.id, labCount: fields.labIds.length },
        createdAt: org.updatedAt,
      });
      res.json({ assignment });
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
      let nextOidcClientSecretEnc: string | undefined = org.ssoConfig?.oidcClientSecretEnc;
      if (body.clearOidcClientSecret) {
        nextOidcClientSecretEnc = undefined;
      } else if (body.oidcClientSecret && body.oidcClientSecret.length > 0) {
        if (!masterSecret) {
          throw new HttpError(
            500,
            'Server encryption key is not configured for OIDC client secret storage.',
            'server_misconfigured',
          );
        }
        nextOidcClientSecretEnc = encryptSecret(
          masterSecret,
          orgSsoSecretContext(org.id),
          body.oidcClientSecret,
          org.id,
        );
      }

      org.ssoDomain = body.allowedDomain;
      org.ssoConfig = {
        protocol: body.protocol,
        enabled: body.enabled,
        allowedDomain: body.allowedDomain,
        ...(body.idpEntityId ? { idpEntityId: body.idpEntityId } : {}),
        ...(body.ssoUrl ? { ssoUrl: body.ssoUrl } : {}),
        ...(body.issuerUrl ? { issuerUrl: body.issuerUrl } : {}),
        ...(body.clientId ? { clientId: body.clientId } : {}),
        ...(nextOidcClientSecretEnc ? { oidcClientSecretEnc: nextOidcClientSecretEnc } : {}),
        ...(body.certificateFingerprint
          ? { certificateFingerprint: body.certificateFingerprint }
          : {}),
        ...(body.secondaryCertificateFingerprint
          ? { secondaryCertificateFingerprint: body.secondaryCertificateFingerprint }
          : {}),
        ...(body.idpCertificatePem ? { idpCertificatePem: body.idpCertificatePem } : {}),
        ...(body.secondaryIdpCertificatePem
          ? { secondaryIdpCertificatePem: body.secondaryIdpCertificatePem }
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
          hasOidcClientSecret: Boolean(nextOidcClientSecretEnc),
          hasSecondaryCert: Boolean(body.secondaryCertificateFingerprint),
        },
        createdAt: now,
      });

      res.json({
        ok: true,
        ssoConfig: sanitizeSsoConfig(org.ssoConfig),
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
