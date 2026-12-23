'use client';

import PageTitle from '@/components/PageTitle';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ApiError,
  acceptOrgInvite,
  addOrganizationMember,
  createOrganization,
  createOrganizationAssignment,
  declineOrgInvite,
  fetchMyOrgInvites,
  fetchMyOrganizations,
  fetchOrganizationDetail,
  removeOrganizationMember,
  rotateOrganizationScimToken,
  updateOrganizationSso,
} from '../../../lib/api';
import { SITE_URL } from '../../../lib';
import type { OrgDetailResponse, OrgInviteItem, OrgSummaryItem } from '../../../lib/types';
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
  const [myInvites, setMyInvites] = useState<OrgInviteItem[]>([]);
  const [inviteBusyId, setInviteBusyId] = useState<string | null>(null);
  const [selectedOrgId, setSelectedOrgId] = useState<string>('');
  const [detail, setDetail] = useState<OrgDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [issuedScimToken, setIssuedScimToken] = useState<string | null>(null);

  // Create org form
  const [showCreate, setShowCreate] = useState(false);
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
  const [assignLabIds, setAssignLabIds] = useState('ch01-orders-idor,ch01-tickets-bola');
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
    if (!orgId) {
      setDetail(null);
      return;
    }
    const res = await fetchOrganizationDetail(orgId);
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

  const loadOrgs = useCallback(
    async (preferOrgId?: string) => {
      setLoading(true);
      setError(null);
      try {
        const [listRes, invitesRes] = await Promise.all([
          fetchMyOrganizations(),
          fetchMyOrgInvites().catch(() => ({ invites: [] as OrgInviteItem[] })),
        ]);
        setOrgs(listRes.organizations);
        setMyInvites(invitesRes.invites);
        const nextId =
          preferOrgId ||
          (listRes.organizations.some((o) => o.id === selectedOrgId)
            ? selectedOrgId
            : (listRes.organizations[0]?.id ?? ''));
        setSelectedOrgId(nextId);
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
    [loadDetail, selectedOrgId],
  );

  useEffect(() => {
    void loadOrgs();
  }, [loadOrgs]);

  async function handleSelectOrg(nextId: string) {
    setSelectedOrgId(nextId);
    setNotice(null);
    setIssuedScimToken(null);
    setError(null);
    try {
      await loadDetail(nextId);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load organization details.');
    }
  }

  async function handleCreateOrg(e: FormEvent) {
    e.preventDefault();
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
      await loadOrgs(inv.orgId);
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
      await loadOrgs();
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
      await addOrganizationMember(detail.organization.id, {
        email: memberEmail.trim(),
        ...(memberName.trim() ? { displayName: memberName.trim() } : {}),
        role: memberRole,
      });
      setMemberEmail('');
      setMemberName('');
      setNotice('Invitation sent. The member will join once they explicitly accept.');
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

  async function handleCreateAssignment(e: FormEvent) {
    e.preventDefault();
    if (!detail) return;
    setError(null);
    setNotice(null);
    const labIds = assignLabIds
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (labIds.length === 0) {
      setError('Enter at least one lab ID separated by commas.');
      return;
    }
    try {
      await createOrganizationAssignment(detail.organization.id, {
        title: assignTitle.trim(),
        labIds,
        dueAt: new Date(`${assignDueAt}T23:59:59Z`).getTime(),
      });
      setAssignTitle('');
      setNotice('Assignment created and assigned to organization members.');
      await loadDetail(detail.organization.id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to create assignment.');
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
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setShowCreate((prev) => !prev)}
          >
            {showCreate ? 'Close Form' : '+ New Organization'}
          </button>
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

      {myInvites.length > 0 && (
        <section className={styles.card} aria-label="Pending organization invitations">
          <h2 className={styles.cardTitle}>
            Pending Organization Invitations ({myInvites.length})
          </h2>
          <p className="muted small" style={{ margin: 0 }}>
            Accepting shares your lab progress, XP, and active study time with organization admins.
          </p>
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

      {showCreate && (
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

      {loading && !detail ? (
        <p className="muted">Loading organization workspace…</p>
      ) : !detail ? (
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>No Organization Yet</h2>
          <p className="muted small" style={{ margin: 0 }}>
            Create your first B2B organization to invite engineers, assign labs with due dates,
            track OWASP coverage, and configure Enterprise SAML/OIDC SSO + SCIM provisioning.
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
                              <button
                                type="button"
                                className="btn btn-ghost"
                                onClick={() => void handleRemoveMember(m.uid)}
                              >
                                Remove
                              </button>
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
              <form className={styles.formGrid} onSubmit={(e) => void handleCreateAssignment(e)}>
                <label className={styles.field}>
                  Assignment Title
                  <input
                    className={styles.input}
                    required
                    placeholder="Q3 OWASP Access Control Sprint"
                    value={assignTitle}
                    onChange={(e) => setAssignTitle(e.target.value)}
                  />
                </label>
                <label className={styles.field}>
                  Lab IDs (comma-separated)
                  <input
                    className={styles.input}
                    required
                    value={assignLabIds}
                    onChange={(e) => setAssignLabIds(e.target.value)}
                  />
                </label>
                <label className={styles.field}>
                  Due Date
                  <input
                    className={styles.input}
                    type="date"
                    required
                    value={assignDueAt}
                    onChange={(e) => setAssignDueAt(e.target.value)}
                  />
                </label>
                <button type="submit" className="btn btn-primary">
                  Create Assignment
                </button>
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
                      {new Date(asgn.dueAt).toLocaleDateString()}
                    </span>
                  </div>
                  <div className={styles.meterTrack}>
                    <div
                      className={styles.meterFill}
                      style={{ width: `${asgn.averageCompletionPct}%` }}
                    />
                  </div>
                  <div className="muted small mono">Labs: {asgn.labIds.join(', ')}</div>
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
    </div>
  );
}
