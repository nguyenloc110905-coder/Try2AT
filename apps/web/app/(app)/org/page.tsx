'use client';

import PageTitle from '@/components/PageTitle';
import Link from 'next/link';
import ConfirmDialog from '@/components/ConfirmDialog';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ApiError,
  acceptOrgInvite,
  addOrganizationMember,
  createOrganization,
  createOrganizationAssignment,
  declineOrgInvite,
  fetchMyOrganizations,
  fetchOrganizationDetail,
  removeOrganizationMember,
  rotateOrganizationScimToken,
  updateOrganizationAssignment,
  transferOrganizationOwnership,
  updateOrganizationSso,
} from '../../../lib/api';
import { SITE_URL } from '../../../lib';
import type {
  OrgAssignmentItem,
  OrgDetailResponse,
  OrgInviteItem,
  OrgSummaryItem,
} from '../../../lib/types';
import { useApi } from '@/lib/use-api';
import styles from './org.module.css';

function slugifyOrgName(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export default function OrganizationsPage() {
  const [orgs, setOrgs] = useState<OrgSummaryItem[]>([]);
  const invites = useApi<{ invites: OrgInviteItem[] }>('/me/org-invites');
  const myInvites = invites.data?.invites ?? [];
  const [inviteBusyId, setInviteBusyId] = useState<string | null>(null);
  const [transferTarget, setTransferTarget] = useState<{ uid: string; name: string } | null>(null);
  const [transferBusy, setTransferBusy] = useState(false);
  const [selectedOrgId, setSelectedOrgId] = useState<string>('');
  const selectedOrg = useRef('');
  const detailRequest = useRef(0);
  const [detail, setDetail] = useState<OrgDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [issuedScimToken, setIssuedScimToken] = useState<string | null>(null);

  // Create org form
  const [showCreate, setShowCreate] = useState(false);
  const [canCreateOrganization, setCanCreateOrganization] = useState<boolean | null>(null);
  const [orgName, setOrgName] = useState('');
  const [orgSlug, setOrgSlug] = useState('');
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [seatLimit, setSeatLimit] = useState('25');
  const [ssoDomainInput, setSsoDomainInput] = useState('');

  // Add member form
  const [memberEmail, setMemberEmail] = useState('');
  const [memberName, setMemberName] = useState('');
  const [memberRole, setMemberRole] = useState<'member' | 'manager'>('member');

  // Create assignment form
  const [assignTitle, setAssignTitle] = useState('');
  const [assignLabIds, setAssignLabIds] = useState<string[]>([]);
  const [editingAssignment, setEditingAssignment] = useState<{ orgId: string; id: string } | null>(
    null,
  );
  const [assignmentBusy, setAssignmentBusy] = useState(false);
  const assignmentInFlight = useRef(false);
  const lastAssignmentRequest = useRef<{ fingerprint: string; id: string } | null>(null);
  const [assignmentError, setAssignmentError] = useState<string | null>(null);
  const [assignDueAt, setAssignDueAt] = useState(() => {
    const d = new Date(Date.now() + 14 * 86_400_000);
    return d.toISOString().slice(0, 10);
  });

  // SSO configuration form
  const [ssoProtocol, setSsoProtocol] = useState<'saml2' | 'oidc'>('saml2');
  const [ssoAllowedDomain, setSsoAllowedDomain] = useState('');
  const [ssoUrl, setSsoUrl] = useState('');
  const [ssoEntityId, setSsoEntityId] = useState('');
  const [ssoOidcClientSecret, setSsoOidcClientSecret] = useState('');
  const [ssoCertFingerprint, setSsoCertFingerprint] = useState('');
  const [ssoSecondaryCertFingerprint, setSsoSecondaryCertFingerprint] = useState('');
  const [ssoEnabled, setSsoEnabled] = useState(true);
  const [copiedSsoKey, setCopiedSsoKey] = useState<string | null>(null);

  const loadDetail = useCallback(async (orgId: string) => {
    if (!orgId || orgId !== selectedOrg.current) return;
    const request = ++detailRequest.current;
    setDetailLoading(true);
    let res: OrgDetailResponse;
    try {
      res = await fetchOrganizationDetail(orgId);
    } catch (err) {
      if (request === detailRequest.current && orgId === selectedOrg.current) {
        setError(err instanceof ApiError ? err.message : 'Unable to load organization details.');
      }
      return;
    } finally {
      if (request === detailRequest.current && orgId === selectedOrg.current) {
        setDetailLoading(false);
      }
    }
    if (request !== detailRequest.current || orgId !== selectedOrg.current) return;
    setDetail(res);
    setSsoProtocol(res.organization.ssoConfig?.protocol ?? 'saml2');
    setSsoAllowedDomain(
      res.organization.ssoConfig?.allowedDomain ?? res.organization.ssoDomain ?? '',
    );
    setSsoUrl(res.organization.ssoConfig?.ssoUrl ?? res.organization.ssoConfig?.issuerUrl ?? '');
    setSsoEntityId(
      res.organization.ssoConfig?.idpEntityId ?? res.organization.ssoConfig?.clientId ?? '',
    );
    setSsoOidcClientSecret('');
    setSsoCertFingerprint(res.organization.ssoConfig?.certificateFingerprint ?? '');
    setSsoSecondaryCertFingerprint(
      res.organization.ssoConfig?.secondaryCertificateFingerprint ?? '',
    );
    setSsoEnabled(res.organization.ssoConfig?.enabled ?? true);
  }, []);

  const selectOrganization = useCallback((id: string) => {
    if (selectedOrg.current === id) return;
    selectedOrg.current = id;
    detailRequest.current++;
    setSelectedOrgId(id);
    setDetail(null);
    setDetailLoading(Boolean(id));
  }, []);

  const loadOrgs = useCallback(
    async (preferOrgId?: string) => {
      setLoading(true);
      setError(null);
      try {
        const listRes = await fetchMyOrganizations();
        setOrgs(listRes.organizations);
        setCanCreateOrganization(listRes.canCreateOrganization);
        const nextId =
          preferOrgId ||
          (listRes.organizations.some((o) => o.id === selectedOrg.current)
            ? selectedOrg.current
            : (listRes.organizations[0]?.id ?? ''));
        selectOrganization(nextId);
        if (nextId) {
          await loadDetail(nextId);
        } else {
          setDetail(null);
        }
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Unable to load organizations.');
      } finally {
        setLoading(false);
      }
    },
    [loadDetail, selectOrganization],
  );

  useEffect(() => {
    void loadOrgs();
  }, [loadOrgs]);

  async function handleSelectOrg(nextId: string) {
    setTransferTarget(null);
    clearAssignment();
    selectOrganization(nextId);
    setNotice(null);
    setIssuedScimToken(null);
    setError(null);
    await loadDetail(nextId);
  }

  async function handleCreateOrg(e: FormEvent) {
    e.preventDefault();
    if (!canCreateOrganization) return;
    setError(null);
    setNotice(null);
    try {
      const res = await createOrganization({
        name: orgName.trim(),
        slug: orgSlug.trim().toLowerCase(),
        seatLimit: Math.max(1, Number.parseInt(seatLimit, 10) || 10),
        ...(ssoDomainInput.trim() ? { ssoDomain: ssoDomainInput.trim().toLowerCase() } : {}),
      });
      setIssuedScimToken(res.scimToken);
      setNotice(
        `Created organization "${res.organization.name}". Save the SCIM bearer token below.`,
      );
      setShowCreate(false);
      setOrgName('');
      setOrgSlug('');
      setSlugManuallyEdited(false);
      setSsoDomainInput('');
      await loadOrgs(res.organization.id);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'enterprise_required') {
        setCanCreateOrganization(false);
        setShowCreate(false);
      }
      setError(err instanceof ApiError ? err.message : 'Unable to create organization.');
    }
  }

  async function handleAcceptInvite(inv: OrgInviteItem) {
    setInviteBusyId(inv.id);
    setError(null);
    setNotice(null);
    try {
      await acceptOrgInvite(inv.orgId, inv.id);
      setNotice(`Joined organization "${inv.orgName}".`);
      await Promise.all([loadOrgs(inv.orgId), invites.reload()]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to accept invitation.');
    } finally {
      setInviteBusyId(null);
    }
  }

  async function handleDeclineInvite(inv: OrgInviteItem) {
    setInviteBusyId(inv.id);
    setError(null);
    setNotice(null);
    try {
      await declineOrgInvite(inv.orgId, inv.id);
      setNotice(`Declined invitation to "${inv.orgName}".`);
      await invites.reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to decline invitation.');
    } finally {
      setInviteBusyId(null);
    }
  }

  async function handleAddMember(e: FormEvent) {
    e.preventDefault();
    if (!detail) return;
    setError(null);
    setNotice(null);
    try {
      const result = await addOrganizationMember(detail.organization.id, {
        email: memberEmail.trim(),
        ...(memberName.trim() ? { displayName: memberName.trim() } : {}),
        role: memberRole,
      });
      setMemberEmail('');
      setMemberName('');
      const invitedRole = result.invite.role === 'manager' ? 'Manager' : 'Member';
      setNotice(
        result.resent
          ? `Pending invitation resent with the original role: ${invitedRole}.`
          : `Invitation sent for the ${invitedRole} role. The recipient must accept to join.`,
      );
      await loadDetail(detail.organization.id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to send invitation.');
    }
  }

  async function handleRemoveMember(uid: string) {
    if (!detail) return;
    setError(null);
    setNotice(null);
    try {
      await removeOrganizationMember(detail.organization.id, uid);
      setNotice('Member removed from organization.');
      await loadDetail(detail.organization.id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to remove member.');
    }
  }

  async function handleTransferOwnership() {
    if (!detail || !transferTarget || transferBusy || detail.organization.id !== selectedOrgId)
      return;
    setTransferBusy(true);
    setError(null);
    try {
      await transferOrganizationOwnership(detail.organization.id, transferTarget.uid);
      setTransferTarget(null);
      setNotice('Ownership transferred. Pending invitations remain with the organization.');
      await loadDetail(detail.organization.id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to transfer ownership.');
      setTransferTarget(null);
    } finally {
      setTransferBusy(false);
    }
  }

  function clearAssignment() {
    setEditingAssignment(null);
    setAssignTitle('');
    setAssignLabIds([]);
    setAssignDueAt(new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10));
    setAssignmentError(null);
  }

  function editAssignment(assignment: OrgAssignmentItem) {
    if (!detail || detail.organization.id !== selectedOrgId) return;
    setEditingAssignment({ orgId: detail.organization.id, id: assignment.id });
    setAssignTitle(assignment.title);
    setAssignLabIds(assignment.labIds);
    setAssignDueAt(new Date(assignment.dueAt).toISOString().slice(0, 10));
    setAssignmentError(null);
    document.getElementById('assignment-title')?.focus();
  }

  async function handleSaveAssignment(e: FormEvent) {
    e.preventDefault();
    if (!detail || detail.organization.id !== selectedOrgId || assignmentInFlight.current) return;
    if (editingAssignment && editingAssignment.orgId !== selectedOrgId) return;
    setAssignmentError(null);
    setNotice(null);
    if (assignLabIds.length === 0) {
      setAssignmentError('Choose at least one lab from the catalog.');
      return;
    }
    assignmentInFlight.current = true;
    setAssignmentBusy(true);
    try {
      const payload = {
        title: assignTitle.trim(),
        labIds: assignLabIds,
        dueAt: new Date(`${assignDueAt}T23:59:59Z`).getTime(),
      };
      if (editingAssignment) {
        await updateOrganizationAssignment(detail.organization.id, editingAssignment.id, payload);
      } else {
        const fingerprint = JSON.stringify([detail.organization.id, payload]);
        if (lastAssignmentRequest.current?.fingerprint !== fingerprint) {
          lastAssignmentRequest.current = { fingerprint, id: crypto.randomUUID() };
        }
        await createOrganizationAssignment(detail.organization.id, {
          ...payload,
          requestId: lastAssignmentRequest.current.id,
        });
        lastAssignmentRequest.current = null;
      }
      clearAssignment();
      setNotice(
        editingAssignment
          ? 'Assignment updated.'
          : 'Assignment created and assigned to organization members.',
      );
      await loadDetail(detail.organization.id);
    } catch (err) {
      setAssignmentError(err instanceof ApiError ? err.message : 'Unable to save assignment.');
    } finally {
      assignmentInFlight.current = false;
      setAssignmentBusy(false);
    }
  }

  async function handleSaveSso(e: FormEvent) {
    e.preventDefault();
    if (!detail) return;
    setError(null);
    setNotice(null);
    try {
      await updateOrganizationSso(detail.organization.id, {
        protocol: ssoProtocol,
        enabled: ssoEnabled,
        allowedDomain: ssoAllowedDomain.trim().toLowerCase(),
        ...(ssoProtocol === 'saml2'
          ? {
              idpEntityId: ssoEntityId.trim() || undefined,
              ssoUrl: ssoUrl.trim() || undefined,
              certificateFingerprint: ssoCertFingerprint.trim() || undefined,
              secondaryCertificateFingerprint: ssoSecondaryCertFingerprint.trim() || undefined,
            }
          : {
              clientId: ssoEntityId.trim() || undefined,
              issuerUrl: ssoUrl.trim() || undefined,
              ...(ssoOidcClientSecret.trim()
                ? { oidcClientSecret: ssoOidcClientSecret.trim() }
                : {}),
            }),
      });
      setSsoOidcClientSecret('');
      setNotice('Enterprise SSO configuration updated.');
      await loadDetail(detail.organization.id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to update SSO configuration.');
    }
  }

  async function handleRotateScim() {
    if (!detail) return;
    setError(null);
    try {
      const res = await rotateOrganizationScimToken(detail.organization.id);
      setIssuedScimToken(res.scimToken);
      setNotice('SCIM 2.0 bearer token rotated. Copy it now — it will not be displayed again.');
      await loadDetail(detail.organization.id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to rotate SCIM token.');
    }
  }

  const canManage = detail?.myRole === 'owner' || detail?.myRole === 'manager';
  const assignableLabs = detail?.assignableLabs ?? [];
  const assignmentTitles = new Map(assignableLabs.map((lab) => [lab.id, lab.title]));
  const isOwner = detail?.myRole === 'owner';
  const publicOrigin = typeof window !== 'undefined' ? window.location.origin : SITE_URL;
  const orgSlugEncoded = detail ? encodeURIComponent(detail.organization.slug) : '';
  const samlAcsUrl = detail ? `${publicOrigin}/api/auth/saml/${orgSlugEncoded}/acs` : '';
  const samlMetadataUrl = detail ? `${publicOrigin}/api/auth/saml/${orgSlugEncoded}/metadata` : '';
  const oidcCallbackUrl = detail ? `${publicOrigin}/api/auth/oidc/${orgSlugEncoded}/callback` : '';

  async function copySsoEndpoint(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedSsoKey(key);
      setTimeout(() => {
        setCopiedSsoKey((cur) => (cur === key ? null : cur));
      }, 1800);
    } catch {
      setNotice(`Copy failed. Endpoint: ${value}`);
    }
  }

  return (
    <div className={styles.page}>
      <section className={styles.header}>
        <div>
          <PageTitle
            className={styles.title}
            text="B2B Organizations &amp; Enterprise Security Teams"
          />
          <p className={styles.subtitle}>
            Manage seats, cohorts, lab assignments, private team leaderboards, CISO OWASP skill
            reports, and SAML 2.0 / OIDC SSO + SCIM 2.0 user provisioning.
          </p>
        </div>

        <div className={styles.toolbar}>
          {orgs.length > 0 && (
            <select
              aria-label="Switch organization"
              className={styles.select}
              value={selectedOrgId}
              onChange={(e) => void handleSelectOrg(e.target.value)}
            >
              {orgs.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name} ({org.seatUsage?.used ?? org.members.length}/{org.seatLimit} seats)
                </option>
              ))}
            </select>
          )}
          {canCreateOrganization === true && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setShowCreate((prev) => !prev)}
            >
              {showCreate ? 'Close Form' : '+ New Organization'}
            </button>
          )}
          {canCreateOrganization === false && (
            <Link href="/billing" className="btn btn-ghost">
              View Enterprise plan
            </Link>
          )}
          {detail && canManage && (
            <a
              href={`/api/orgs/${encodeURIComponent(detail.organization.id)}/report.csv`}
              className="btn btn-ghost"
            >
              Download CISO CSV Report
            </a>
          )}
        </div>
      </section>

      {canCreateOrganization === false && (
        <p className="muted small">
          Creating an organization requires Enterprise. You can still accept an invitation to join
          one.
        </p>
      )}

      {error && (
        <div className={`${styles.notice} ${styles.noticeError}`} role="alert">
          {error}
        </div>
      )}

      {notice && (
        <div className={`${styles.notice} ${styles.noticeSuccess}`} role="status">
          {notice}
        </div>
      )}

      {issuedScimToken && (
        <div className={styles.notice} role="status">
          <strong>One-time SCIM 2.0 Bearer Token:</strong>{' '}
          <code className="mono">{issuedScimToken}</code>
        </div>
      )}

      {(invites.loading || invites.error || myInvites.length > 0) && (
        <section className={styles.card} aria-label="Pending organization invitations">
          <h2 className={styles.cardTitle}>
            Pending Organization Invitations
            {!invites.loading && !invites.error && ` (${myInvites.length})`}
          </h2>
          {invites.loading && (
            <p role="status" className="muted small">
              Loading invitations…
            </p>
          )}
          {invites.error && (
            <div className={`${styles.notice} ${styles.noticeError}`} role="alert">
              Could not load organization invitations.{' '}
              <button type="button" className="btn btn-ghost" onClick={() => void invites.reload()}>
                Retry invitations
              </button>
            </div>
          )}
          {myInvites.length > 0 && (
            <p className="muted small" style={{ margin: 0 }}>
              Accepting shares your lab progress, XP, and active study time with organization
              admins.
            </p>
          )}
          {myInvites.map((inv) => (
            <div key={inv.id} className={styles.assignmentItem}>
              <div className={styles.assignmentHead}>
                <div>
                  <strong>{inv.orgName}</strong> <span className={styles.rolePill}>{inv.role}</span>
                  <div className="muted small">
                    Invited for <code className="mono">{inv.email}</code> · Expires{' '}
                    {new Date(inv.expiresAt).toLocaleDateString()}
                  </div>
                </div>
                <div className={styles.toolbar}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={inviteBusyId === inv.id}
                    onClick={() => void handleAcceptInvite(inv)}
                  >
                    {inviteBusyId === inv.id ? 'Processing…' : 'Accept & Join'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    disabled={inviteBusyId === inv.id}
                    onClick={() => void handleDeclineInvite(inv)}
                  >
                    Decline
                  </button>
                </div>
              </div>
            </div>
          ))}
        </section>
      )}

      {showCreate && canCreateOrganization && (
        <section className={styles.card} aria-label="Create organization">
          <h2 className={styles.cardTitle}>Create B2B Organization</h2>
          <form className={styles.formGrid} onSubmit={(e) => void handleCreateOrg(e)}>
            <label className={styles.field}>
              Organization Name
              <input
                className={styles.input}
                required
                placeholder="Acme AppSec Team"
                value={orgName}
                onChange={(e) => {
                  const nextName = e.target.value;
                  setOrgName(nextName);
                  if (!slugManuallyEdited) {
                    setOrgSlug(slugifyOrgName(nextName));
                  }
                }}
              />
            </label>
            <label className={styles.field}>
              URL Slug
              <input
                className={styles.input}
                required
                placeholder="acme-appsec"
                value={orgSlug}
                onChange={(e) => {
                  const nextSlug = e.target.value;
                  setOrgSlug(nextSlug);
                  setSlugManuallyEdited(nextSlug.trim().length > 0);
                }}
              />
            </label>
            <label className={styles.field}>
              Seat Limit
              <input
                className={styles.input}
                type="number"
                min={1}
                max={500}
                value={seatLimit}
                onChange={(e) => setSeatLimit(e.target.value)}
              />
            </label>
            <label className={styles.field}>
              SSO Domain (optional)
              <input
                className={styles.input}
                placeholder="acme.com"
                value={ssoDomainInput}
                onChange={(e) => setSsoDomainInput(e.target.value)}
              />
            </label>
            <button type="submit" className="btn btn-primary">
              Create Organization
            </button>
          </form>
        </section>
      )}

      {(loading || detailLoading) && !detail ? (
        <p className="muted">Loading organization workspace…</p>
      ) : selectedOrgId && !detail ? (
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            setError(null);
            void loadDetail(selectedOrgId);
          }}
        >
          Retry loading organization
        </button>
      ) : !detail ? (
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>No Organization Yet</h2>
          <p className="muted small" style={{ margin: 0 }}>
            {canCreateOrganization
              ? 'Create an organization to invite teammates, assign labs, and track progress.'
              : !invites.error && !invites.loading
                ? 'When someone invites you to an organization, the invitation appears here.'
                : 'You are not a member of an organization.'}
          </p>
        </section>
      ) : (
        <>
          <section className={styles.card} aria-label="Seat usage overview">
            <div className={styles.assignmentHead}>
              <div>
                <h2 className={styles.cardTitle}>{detail.organization.name}</h2>
                <span className="muted small">
                  Slug: <code className="mono">{detail.organization.slug}</code> · Role:{' '}
                  <strong className="mono">{detail.myRole.toUpperCase()}</strong> · SCIM Endpoint:{' '}
                  <code
                    className="mono"
                    style={{ overflowWrap: 'anywhere', wordBreak: 'break-all' }}
                  >
                    /api/orgs/{detail.organization.id}/scim/v2/Users
                  </code>
                </span>
              </div>
              <strong className="mono">
                {detail.seatUsage.used} / {detail.seatUsage.limit} seats (
                {detail.seatUsage.utilizationPct}%)
              </strong>
            </div>
            <div className={styles.meterTrack} aria-label="Seat utilization meter">
              <div
                className={styles.meterFill}
                style={{ width: `${detail.seatUsage.utilizationPct}%` }}
              />
            </div>
          </section>

          <div className={styles.gridTwo}>
            <section className={styles.card} aria-label="Organization members">
              <h2 className={styles.cardTitle}>Members ({detail.organization.members.length})</h2>
              {isOwner &&
                detail.organization.members.every(
                  (member) => member.uid === detail.organization.ownerUid,
                ) && (
                  <p className="muted small">
                    To transfer ownership, invite another person and wait until they accept. Then
                    use Transfer ownership next to their name.
                  </p>
                )}
              {canManage && (
                <form className={styles.formGrid} onSubmit={(e) => void handleAddMember(e)}>
                  <label className={styles.field}>
                    Member Email
                    <input
                      className={styles.input}
                      type="email"
                      required
                      placeholder="engineer@acme.com"
                      value={memberEmail}
                      onChange={(e) => setMemberEmail(e.target.value)}
                    />
                  </label>
                  <label className={styles.field}>
                    Display Name
                    <input
                      className={styles.input}
                      placeholder="Alex Rivera"
                      value={memberName}
                      onChange={(e) => setMemberName(e.target.value)}
                    />
                  </label>
                  <label className={styles.field}>
                    Role
                    <select
                      className={styles.select}
                      value={memberRole}
                      onChange={(e) => setMemberRole(e.target.value as 'member' | 'manager')}
                    >
                      <option value="member">Member</option>
                      <option value="manager">Manager</option>
                    </select>
                  </label>
                  <button type="submit" className="btn btn-primary">
                    Send Invite
                  </button>
                </form>
              )}

              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Member</th>
                      <th>Role</th>
                      <th>Source</th>
                      {canManage && <th>Action</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {detail.organization.members.map((m) => (
                      <tr key={m.uid}>
                        <td>
                          <div>{m.displayName || m.uid}</div>
                          <div className="muted small mono">{m.email || m.uid}</div>
                        </td>
                        <td>
                          <span className={styles.rolePill}>{m.role}</span>
                        </td>
                        <td className="mono">{m.provisionedBy ?? 'manual'}</td>
                        {canManage && (
                          <td>
                            {m.role !== 'owner' ? (
                              <>
                                <button
                                  type="button"
                                  className="btn btn-ghost"
                                  onClick={() => void handleRemoveMember(m.uid)}
                                >
                                  Remove
                                </button>
                                {isOwner && (
                                  <button
                                    type="button"
                                    className="btn btn-ghost"
                                    onClick={() =>
                                      setTransferTarget({
                                        uid: m.uid,
                                        name: m.displayName || m.uid,
                                      })
                                    }
                                  >
                                    Transfer ownership
                                  </button>
                                )}
                              </>
                            ) : (
                              <span className="muted small">Owner</span>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {canManage && (detail.pendingInvites?.length ?? 0) > 0 && (
                <div>
                  <h3 className={styles.cardTitle} style={{ fontSize: '0.92rem', marginBottom: 8 }}>
                    Pending Invitations ({detail.pendingInvites?.length ?? 0})
                  </h3>
                  <div className={styles.tableWrap}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th>Invited Email</th>
                          <th>Role</th>
                          <th>Status</th>
                          <th>Expires</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(detail.pendingInvites ?? []).map((inv) => (
                          <tr key={inv.id}>
                            <td>
                              {inv.displayName && <div>{inv.displayName}</div>}
                              <div className="muted small mono">{inv.email}</div>
                            </td>
                            <td>
                              <span className={styles.rolePill}>{inv.role}</span>
                            </td>
                            <td className="mono">{inv.status}</td>
                            <td className="muted small">
                              {new Date(inv.expiresAt).toLocaleDateString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </section>

            <section className={styles.card} aria-label="Private organization leaderboard">
              <h2 className={styles.cardTitle}>Private Org Leaderboard</h2>
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Engineer</th>
                      <th>Solved</th>
                      <th>Points</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.leaderboard.map((row) => (
                      <tr key={row.uid}>
                        <td className="mono">#{row.rank}</td>
                        <td>{row.displayName}</td>
                        <td className="mono">
                          {row.solvedCount} / {detail.totalLiveLabs}
                        </td>
                        <td className="mono">{row.points} XP</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          <section className={styles.card} aria-label="Lab assignments tracker">
            <h2 className={styles.cardTitle}>Lab Assignments ({detail.assignments.length})</h2>
            {canManage && (
              <form className={styles.formGrid} onSubmit={(e) => void handleSaveAssignment(e)}>
                <label className={styles.field}>
                  Assignment Title
                  <input
                    id="assignment-title"
                    className={styles.input}
                    required
                    placeholder="Q3 OWASP Access Control Sprint"
                    value={assignTitle}
                    onChange={(e) => setAssignTitle(e.target.value)}
                  />
                </label>
                <label className={styles.field}>
                  Add a lab from the catalog
                  <select
                    className={styles.select}
                    value=""
                    disabled={assignmentBusy || assignLabIds.length >= 100}
                    onChange={(e) => {
                      const id = e.target.value;
                      if (id) setAssignLabIds((ids) => [...ids, id]);
                    }}
                  >
                    <option value="">
                      {assignableLabs.length ? 'Choose a lab' : 'No labs available'}
                    </option>
                    {assignableLabs
                      .filter((lab) => !assignLabIds.includes(lab.id))
                      .map((lab) => (
                        <option key={lab.id} value={lab.id}>
                          {lab.title}
                        </option>
                      ))}
                  </select>
                </label>
                {assignLabIds.length > 0 && (
                  <ul aria-label="Selected labs" className="stack">
                    {assignLabIds.map((id) => (
                      <li key={id} className="row">
                        <span>{assignmentTitles.get(id) ?? `${id} (unavailable)`}</span>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={assignmentBusy}
                          aria-label={`Remove ${assignmentTitles.get(id) ?? id}`}
                          onClick={() =>
                            setAssignLabIds((ids) => ids.filter((selected) => selected !== id))
                          }
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <label className={styles.field}>
                  Due Date (UTC)
                  <input
                    className={styles.input}
                    type="date"
                    required
                    aria-describedby="assignment-due-help"
                    value={assignDueAt}
                    onChange={(e) => setAssignDueAt(e.target.value)}
                  />
                  <span id="assignment-due-help" className="muted small">
                    The assignment is due at 23:59:59 UTC on this date.
                  </span>
                </label>
                {assignmentError && (
                  <p className="form-err" role="alert">
                    {assignmentError}
                  </p>
                )}
                <div className="row">
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={assignmentBusy || !assignLabIds.length}
                  >
                    {assignmentBusy
                      ? 'Saving…'
                      : editingAssignment
                        ? 'Save Assignment'
                        : 'Create Assignment'}
                  </button>
                  {editingAssignment && (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      disabled={assignmentBusy}
                      onClick={clearAssignment}
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>
              </form>
            )}

            {detail.assignments.length === 0 ? (
              <p className="muted small" style={{ margin: 0 }}>
                No assignments created yet. Assign required labs to track team completion.
              </p>
            ) : (
              detail.assignments.map((asgn) => (
                <div key={asgn.id} className={styles.assignmentItem}>
                  <div className={styles.assignmentHead}>
                    <strong>{asgn.title}</strong>
                    <span className="mono small">
                      Avg Completion: {asgn.averageCompletionPct}% ({asgn.completedMembersCount}/
                      {asgn.totalMembersCount} finished) · Due{' '}
                      {new Date(asgn.dueAt).toLocaleDateString(undefined, { timeZone: 'UTC' })} UTC
                    </span>
                  </div>
                  <div className={styles.meterTrack}>
                    <div
                      className={styles.meterFill}
                      style={{ width: `${asgn.averageCompletionPct}%` }}
                    />
                  </div>
                  <ul className="small" aria-label={`Labs for ${asgn.title}`}>
                    {(asgn.labLinks ?? []).map(({ id, title, status }) => (
                      <li key={id}>
                        {status === 'open' ? (
                          <Link href={`/labs/${encodeURIComponent(id)}`} className="link">
                            {title}
                          </Link>
                        ) : (
                          <span className="muted">
                            {title} · {status === 'hidden' ? 'Hidden' : 'Unavailable'}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                  {canManage && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={assignmentBusy}
                      aria-label={`Edit assignment ${asgn.title}`}
                      onClick={() => editAssignment(asgn)}
                    >
                      Edit Assignment
                    </button>
                  )}
                </div>
              ))
            )}
          </section>

          <div className={styles.gridTwo}>
            <section className={styles.card} aria-label="OWASP skill matrix">
              <h2 className={styles.cardTitle}>OWASP Skill Matrix Summary</h2>
              <div className={styles.skillGrid}>
                {detail.owaspSkillMatrix.map((row) => (
                  <div key={row.topic} className={styles.skillCell}>
                    <div className={styles.skillCellHead}>
                      <strong className={`mono ${styles.skillTopic}`}>{row.topic}</strong>
                      <span className={`muted small ${styles.skillCount}`}>
                        {row.memberSolves}/{row.possibleSolves} solves ({row.coveragePct}%)
                      </span>
                    </div>
                    <div className={styles.meterTrack}>
                      <div className={styles.meterFill} style={{ width: `${row.coveragePct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className={styles.card} aria-label="Enterprise SSO and SCIM configuration">
              <div className={styles.assignmentHead}>
                <h2 className={styles.cardTitle}>Enterprise SSO &amp; SCIM 2.0</h2>
                {isOwner && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => void handleRotateScim()}
                  >
                    Rotate SCIM Token
                  </button>
                )}
              </div>
              <p className="muted small" style={{ margin: 0 }}>
                SCIM token prefix:{' '}
                <code className="mono">{detail.organization.scimTokenPrefix ?? 'Not issued'}</code>
              </p>

              <div className={styles.ssoEndpointBox}>
                <div className="muted small" style={{ fontWeight: 600 }}>
                  Service Provider &amp; Callback Endpoints
                </div>
                {[
                  { key: 'saml_acs', label: 'SAML ACS URL', value: samlAcsUrl },
                  {
                    key: 'saml_meta',
                    label: 'SP Entity ID / Metadata URL',
                    value: samlMetadataUrl,
                  },
                  {
                    key: 'oidc_cb',
                    label: 'OIDC Redirect / Callback URL',
                    value: oidcCallbackUrl,
                  },
                ].map((item) => (
                  <div key={item.key} className={styles.ssoEndpointRow}>
                    <div className={styles.ssoEndpointMeta}>
                      <div className="muted small">{item.label}</div>
                      <code className={`mono small ${styles.ssoEndpointCode}`}>{item.value}</code>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => void copySsoEndpoint(item.key, item.value)}
                    >
                      {copiedSsoKey === item.key ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                ))}
              </div>

              <form className={styles.formGrid} onSubmit={(e) => void handleSaveSso(e)}>
                <label className={styles.field}>
                  Protocol
                  <select
                    className={styles.select}
                    disabled={!isOwner}
                    value={ssoProtocol}
                    onChange={(e) => setSsoProtocol(e.target.value as 'saml2' | 'oidc')}
                  >
                    <option value="saml2">SAML 2.0</option>
                    <option value="oidc">OIDC</option>
                  </select>
                </label>
                <label className={styles.field}>
                  Allowed Email Domain
                  <input
                    className={styles.input}
                    required
                    disabled={!isOwner}
                    placeholder="acme.com"
                    value={ssoAllowedDomain}
                    onChange={(e) => setSsoAllowedDomain(e.target.value)}
                  />
                </label>
                <label className={styles.field}>
                  {ssoProtocol === 'saml2'
                    ? 'IdP SSO URL (https://)'
                    : 'OIDC Issuer URL (https://)'}
                  <input
                    className={styles.input}
                    disabled={!isOwner}
                    placeholder="https://idp.acme.com/sso"
                    value={ssoUrl}
                    onChange={(e) => setSsoUrl(e.target.value)}
                  />
                </label>
                <label className={styles.field}>
                  {ssoProtocol === 'saml2' ? 'IdP Entity ID' : 'OIDC Client ID'}
                  <input
                    className={styles.input}
                    disabled={!isOwner}
                    placeholder={ssoProtocol === 'saml2' ? 'urn:acme:idp' : 'try2at-oidc-client'}
                    value={ssoEntityId}
                    onChange={(e) => setSsoEntityId(e.target.value)}
                  />
                </label>
                {ssoProtocol === 'oidc' && (
                  <label className={styles.field}>
                    OIDC Client Secret
                    <input
                      className={styles.input}
                      type="password"
                      autoComplete="new-password"
                      disabled={!isOwner}
                      placeholder={
                        detail.organization.ssoConfig?.hasOidcClientSecret
                          ? 'Configured (leave blank to keep)'
                          : 'Optional client secret (AES-256-GCM encrypted)'
                      }
                      value={ssoOidcClientSecret}
                      onChange={(e) => setSsoOidcClientSecret(e.target.value)}
                    />
                  </label>
                )}
                {ssoProtocol === 'saml2' && (
                  <>
                    <label className={styles.field}>
                      IdP X.509 SHA-256 Fingerprint
                      <input
                        className={styles.input}
                        disabled={!isOwner}
                        placeholder="AA:BB:CC:... (64 hex chars)"
                        value={ssoCertFingerprint}
                        onChange={(e) => setSsoCertFingerprint(e.target.value)}
                      />
                    </label>
                    <label className={styles.field}>
                      Secondary SAML Certificate Fingerprint
                      <input
                        className={styles.input}
                        disabled={!isOwner}
                        placeholder="Optional rollover SHA-256 fingerprint"
                        value={ssoSecondaryCertFingerprint}
                        onChange={(e) => setSsoSecondaryCertFingerprint(e.target.value)}
                      />
                    </label>
                  </>
                )}
                <label className={styles.field}>
                  Status
                  <select
                    className={styles.select}
                    disabled={!isOwner}
                    value={ssoEnabled ? 'enabled' : 'disabled'}
                    onChange={(e) => setSsoEnabled(e.target.value === 'enabled')}
                  >
                    <option value="enabled">Enabled</option>
                    <option value="disabled">Disabled</option>
                  </select>
                </label>
                {isOwner && (
                  <button type="submit" className="btn btn-primary">
                    Save SSO Config
                  </button>
                )}
              </form>
            </section>
          </div>
        </>
      )}
      <ConfirmDialog
        open={Boolean(transferTarget)}
        title="Transfer organization ownership?"
        description={`${transferTarget?.name ?? 'This member'} will become the owner. You will become a manager, and pending invitations will remain with the organization.`}
        confirmLabel="Transfer ownership"
        busy={transferBusy}
        onConfirm={() => void handleTransferOwnership()}
        onCancel={() => {
          if (!transferBusy) setTransferTarget(null);
        }}
      />
    </div>
  );
}
