import { localText } from './admin-vi';
import { clearApiCache, forgetKeptPages } from './api-cache';
import { publishSessionChange } from './session-change';
import type {
  ActivityFilterType,
  ActivityTimelineResponse,
  ApiTokenItem,
  BillingCheckoutResponse,
  BillingMeResponse,
  BillingPlanId,
  BillingPlansResponse,
  BillingPortalResponse,
  CapstoneStepsResponse,
  ClaimMissionResponse,
  CommunityHubWriteup,
  CommunityHubWriteupsResponse,
  CommunityUpvoteResponse,
  CommunityWriteupItem,
  CreateOrgResponse,
  CreatedApiTokenResponse,
  ExamAttemptView,
  ExamLaunchStageResponse,
  ExamOverviewResponse,
  ExamSubmitFlagResponse,
  ExamTierId,
  FirstBloodsResponse,
  InstanceStatusResponse,
  LabNoteItem,
  LabProxyRequest,
  LabProxyResponse,
  LabTrafficResponse,
  LeaderboardResponse,
  LeaderboardWindow,
  LeagueName,
  LearningPathDetail,
  LearningPathsResponse,
  Me,
  MfaDisableResponse,
  MfaEnableResponse,
  MfaSetupResponse,
  MfaStatusResponse,
  MissionsResponse,
  OrgDetailResponse,
  OrgInviteItem,
  OrgSsoConfig,
  OrgSummaryItem,
  PublicCertificateResponse,
  PublicProfileResponse,
  QuoteRequestResponse,
  SeasonsResponse,
  SecurityOverviewResponse,
  SessionItem,
  SsoLookupResponse,
} from './types';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
    public traceId?: string,
    public retryAfterSec?: number,
  ) {
    super(message);
  }
}

function parseRetryAfter(res: Response): number | undefined {
  const ra = res.headers.get('retry-after');
  if (ra) {
    const asNum = Number(ra);
    if (Number.isFinite(asNum) && asNum > 0) return Math.ceil(asNum);
  }
  const reset = res.headers.get('x-ratelimit-reset');
  if (reset) {
    const asNum = Number(reset);
    if (Number.isFinite(asNum) && asNum > 0) {
      const nowSec = Math.floor(Date.now() / 1000);
      const diff = asNum > 1_000_000_000 ? asNum - nowSec : asNum;
      if (diff > 0) return Math.ceil(diff);
    }
  }
  return undefined;
}

/** Requests after which the browser may belong to someone else. */
const CHANGES_ACCOUNT = /^\/(login|logout|register|auth\/|me$)/;

const SLOW_AFTER_MS = 4_000;
const WAKE_RETRY_MS = 3_000;
const WAKE_LIMIT_MS = 75_000;

let slowRequests = 0;
const slowListeners = new Set<() => void>();
function changeSlowRequests(by: number) {
  slowRequests += by;
  for (const listener of slowListeners) listener();
}
export const isServerSlow = () => slowRequests > 0;
export function subscribeServerSlow(listener: () => void): () => void {
  slowListeners.add(listener);
  return () => void slowListeners.delete(listener);
}

/** The host answers for a sleeping server with its own HTML error page, never with our JSON. */
function isSleepingServer(res: Response): boolean {
  return (
    (res.status === 502 || res.status === 503 || res.status === 504) &&
    !(res.headers.get('content-type') ?? '').includes('json')
  );
}

let rulesGate: (() => Promise<boolean>) | null = null;

/** Hộp nội quy đăng ký ở đây; trả true khi người học vừa đồng ý. */
export function setRulesGate(gate: (() => Promise<boolean>) | null): void {
  rulesGate = gate;
}

/** Fired when the local admin console has locked itself; the shell then shows the unlock screen. */
export const ADMIN_LOCKED_EVENT = 'try2at:admin-locked';

let reasonGate: (() => Promise<string | null>) | null = null;

/** Local admin console only: asks for a reason before a change. Null means the operator cancelled. */
export function setReasonGate(gate: (() => Promise<string | null>) | null): void {
  reasonGate = gate;
}

/** Mọi lời gọi đi qua đây: cùng origin (rewrite sang portal), kèm header chống CSRF. */
export async function api<T>(
  path: string,
  init: { method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: unknown } = {},
): Promise<T> {
  const method = init.method ?? 'GET';
  const mayEndSession =
    (method === 'POST' && (path === '/logout' || path === '/logout-all')) ||
    (method === 'DELETE' && (path === '/me' || /^\/me\/sessions\/[^/]+$/.test(path)));
  const mayChangeAccount =
    mayEndSession || (method !== 'GET' && ['/login', '/register', '/auth/social'].includes(path));
  let reason: string | null = null;
  if (reasonGate && method !== 'GET' && /^\/(admin|staff)\//.test(path)) {
    reason = await reasonGate();
    if (reason === null)
      throw new ApiError(0, localText('Change cancelled. Nothing was saved.'), 'change_cancelled');
  }
  const send = () =>
    fetch(`/api${path}`, {
      method,
      headers: {
        'x-requested-with': 'fetch',
        ...(init.body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(reason ? { 'x-admin-reason': encodeURIComponent(reason) } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: 'no-store',
    });

  let res: Response;
  let reportedSlow = false;
  const startedAt = Date.now();
  const slowTimer = setTimeout(() => {
    reportedSlow = true;
    changeSlowRequests(1);
  }, SLOW_AFTER_MS);
  try {
    res = await send();
    // Reads are safe to repeat until the server is up; a write is never sent twice.
    while (method === 'GET' && isSleepingServer(res) && Date.now() - startedAt < WAKE_LIMIT_MS) {
      await new Promise((resolve) => setTimeout(resolve, WAKE_RETRY_MS));
      res = await send();
    }
  } catch {
    // A failed connection does not tell us whether the server already revoked the session.
    if (mayEndSession) publishSessionChange();
    throw new ApiError(0, localText('Unable to connect to the academy server.'), 'network_error');
  } finally {
    clearTimeout(slowTimer);
    if (reportedSlow) changeSlowRequests(-1);
    // A heartbeat only adds practice minutes; it must not throw away every saved page.
    if (method !== 'GET' && !path.endsWith('/heartbeat')) {
      clearApiCache();
      if (CHANGES_ACCOUNT.test(path) || mayEndSession) forgetKeptPages();
    }
  }
  if (isSleepingServer(res)) {
    if (mayEndSession) publishSessionChange();
    throw new ApiError(
      res.status,
      localText('The academy server is still starting. Please try again in a moment.'),
      'server_starting',
    );
  }
  const traceId = res.headers.get('x-request-id') ?? undefined;
  const retryAfterSec = res.status === 429 ? parseRetryAfter(res) : undefined;
  let data: unknown = {};
  if (res.status !== 204 && res.status !== 205) {
    try {
      data = await res.json();
    } catch {
      if (res.ok) {
        if (mayChangeAccount) publishSessionChange();
        throw new ApiError(
          res.status,
          localText('The server response could not be verified. Check the result before retrying.'),
          'invalid_response',
          traceId,
        );
      }
    }
  }
  const details =
    data && typeof data === 'object' && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : {};
  // Chưa đồng ý nội quy: hỏi ngay tại chỗ rồi chạy lại đúng thao tác vừa bị từ chối.
  if (res.status === 403 && details.code === 'rules_not_accepted' && rulesGate) {
    if (await rulesGate()) return api<T>(path, init);
  }
  if (res.status === 403 && details.code === 'admin_locked')
    window.dispatchEvent(new Event(ADMIN_LOCKED_EVENT));
  // A page left open when the site is locked moves to the maintenance screen on its next request.
  if (res.status === 503 && details.code === 'maintenance' && typeof window !== 'undefined')
    window.location.assign('/maintenance');
  if (!res.ok) {
    if (mayEndSession && res.status >= 500) publishSessionChange();
    throw new ApiError(
      res.status,
      localText(
        typeof details.error === 'string' ? details.error : 'The request could not be completed.',
      ),
      typeof details.code === 'string' ? details.code : undefined,
      traceId,
      retryAfterSec,
    );
  }
  if (mayChangeAccount) {
    publishSessionChange();
  }
  return data as T;
}

export interface LeaderboardQuery {
  window?: LeaderboardWindow;
  topic?: string;
  league?: LeagueName | '';
  q?: string;
  page?: number;
  limit?: number;
}

export function buildLeaderboardPath(params: LeaderboardQuery = {}): string {
  const qs = new URLSearchParams();
  if (params.window) qs.set('window', params.window);
  if (params.topic) qs.set('topic', params.topic);
  if (params.league) qs.set('league', params.league);
  if (params.q && params.q.trim()) qs.set('q', params.q.trim());
  if (params.page && params.page > 1) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));
  const encoded = qs.toString();
  return encoded ? `/leaderboard?${encoded}` : '/leaderboard';
}

export function fetchLeaderboard(params: LeaderboardQuery = {}): Promise<LeaderboardResponse> {
  return api<LeaderboardResponse>(buildLeaderboardPath(params));
}

export function buildFirstBloodsPath(params: { limit?: number; topic?: string } = {}): string {
  const qs = new URLSearchParams();
  if (params.limit) qs.set('limit', String(params.limit));
  if (params.topic) qs.set('topic', params.topic);
  const encoded = qs.toString();
  return encoded ? `/leaderboard/first-bloods?${encoded}` : '/leaderboard/first-bloods';
}

export function fetchFirstBloods(
  params: { limit?: number; topic?: string } = {},
): Promise<FirstBloodsResponse> {
  return api<FirstBloodsResponse>(buildFirstBloodsPath(params));
}

export function fetchLeaderboardSeasons(): Promise<SeasonsResponse> {
  return api<SeasonsResponse>('/leaderboard/seasons');
}

export function buildActivityPath(
  params: { type?: ActivityFilterType; limit?: number } = {},
): string {
  const qs = new URLSearchParams();
  if (params.type && params.type !== 'all') qs.set('type', params.type);
  if (params.limit) qs.set('limit', String(params.limit));
  const encoded = qs.toString();
  return encoded ? `/me/activity?${encoded}` : '/me/activity';
}

export function fetchActivityTimeline(
  params: { type?: ActivityFilterType; limit?: number } = {},
): Promise<ActivityTimelineResponse> {
  return api<ActivityTimelineResponse>(buildActivityPath(params));
}

export function fetchLearningPaths(): Promise<LearningPathsResponse> {
  return api<LearningPathsResponse>('/paths');
}

export function fetchLearningPathDetail(pathId: string): Promise<LearningPathDetail> {
  return api<LearningPathDetail>(`/paths/${encodeURIComponent(pathId)}`);
}

export function fetchPublicCertificate(certId: string): Promise<PublicCertificateResponse> {
  return api<PublicCertificateResponse>(`/public/certificates/${encodeURIComponent(certId)}`);
}

export function updateWeeklyGoal(weeklyGoalLabs: number): Promise<Me> {
  return api<Me>('/me', {
    method: 'PATCH',
    body: { preferences: { weeklyGoalLabs } },
  });
}

export function fetchPublicProfile(handle: string): Promise<PublicProfileResponse> {
  return api<PublicProfileResponse>(`/public/users/${encodeURIComponent(handle)}`);
}

export function fetchApiTokens(): Promise<{ tokens: ApiTokenItem[] }> {
  return api<{ tokens: ApiTokenItem[] }>('/me/tokens');
}

export function createApiToken(payload: {
  name: string;
  scopes?: string[];
  expiresInDays?: number;
}): Promise<CreatedApiTokenResponse> {
  return api<CreatedApiTokenResponse>('/me/tokens', {
    method: 'POST',
    body: payload,
  });
}

export function revokeApiToken(tokenId: string): Promise<{ ok: boolean; id: string }> {
  return api<{ ok: boolean; id: string }>(`/me/tokens/${encodeURIComponent(tokenId)}`, {
    method: 'DELETE',
  });
}

export function fetchSessions(): Promise<{ sessions: SessionItem[] }> {
  return api<{ sessions: SessionItem[] }>('/me/sessions');
}

export function revokeSession(sessionId: string): Promise<{ ok: boolean; id: string }> {
  return api<{ ok: boolean; id: string }>(`/me/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'DELETE',
  });
}

export function revokeOtherSessions(): Promise<{ ok: boolean; revokedCount: number }> {
  return api<{ ok: boolean; revokedCount: number }>('/me/sessions/revoke-others', {
    method: 'POST',
  });
}

export function fetchSecurityOverview(): Promise<SecurityOverviewResponse> {
  return api<SecurityOverviewResponse>('/me/security');
}

export function fetchMfaStatus(): Promise<MfaStatusResponse> {
  return api<MfaStatusResponse>('/me/mfa/status');
}

export function setupMfa(): Promise<MfaSetupResponse> {
  return api<MfaSetupResponse>('/me/mfa/setup', {
    method: 'POST',
    body: {},
  });
}

export function enableMfa(code: string): Promise<MfaEnableResponse> {
  return api<MfaEnableResponse>('/me/mfa/enable', {
    method: 'POST',
    body: { code },
  });
}

export function disableMfa(code: string): Promise<MfaDisableResponse> {
  return api<MfaDisableResponse>('/me/mfa/disable', {
    method: 'POST',
    body: { code },
  });
}

export function acceptRules(
  version = '2026.1',
): Promise<{ ok: boolean; rulesAcceptedAt: number; rulesVersion: string }> {
  return api<{ ok: boolean; rulesAcceptedAt: number; rulesVersion: string }>('/me/accept-rules', {
    method: 'POST',
    body: { version },
  });
}

export function fetchInstanceStatus(labId: string): Promise<InstanceStatusResponse> {
  return api<InstanceStatusResponse>(`/labs/${encodeURIComponent(labId)}/instance`);
}

export function resetLab(labId: string): Promise<{ ok: boolean; runtimeReset: boolean }> {
  return api<{ ok: boolean; runtimeReset: boolean }>(`/labs/${encodeURIComponent(labId)}/reset`, {
    method: 'POST',
    body: {},
  });
}

export function sendLabProxyRequest(
  labId: string,
  payload: LabProxyRequest,
): Promise<LabProxyResponse> {
  return api<LabProxyResponse>(`/labs/${encodeURIComponent(labId)}/proxy`, {
    method: 'POST',
    body: payload,
  });
}

export function fetchLabTraffic(
  labId: string,
  after = 0,
  runId?: string,
): Promise<LabTrafficResponse> {
  const params = new URLSearchParams();
  if (after > 0) params.set('after', String(Math.floor(after)));
  if (runId) params.set('run', runId);
  const qs = params.size ? `?${params.toString()}` : '';
  return api<LabTrafficResponse>(`/labs/${encodeURIComponent(labId)}/traffic${qs}`);
}

export function clearLabTraffic(
  labId: string,
): Promise<{ ok: true; labId: string; cleared: true; latestId: number; runId?: string }> {
  return api<{ ok: true; labId: string; cleared: true; latestId: number; runId?: string }>(
    `/labs/${encodeURIComponent(labId)}/traffic/clear`,
    {
      method: 'POST',
      body: {},
    },
  );
}

export function fetchCapstoneSteps(labId: string): Promise<CapstoneStepsResponse> {
  return api<CapstoneStepsResponse>(`/labs/${encodeURIComponent(labId)}/steps`);
}

export function fetchLabNotes(labId: string): Promise<{ notes: LabNoteItem[] } | LabNoteItem[]> {
  return api<{ notes: LabNoteItem[] } | LabNoteItem[]>(`/labs/${encodeURIComponent(labId)}/notes`);
}

export function fetchVersion(): Promise<{ version: string; commit?: string }> {
  return api<{ version: string; commit?: string }>('/version');
}

export function fetchCommunityWriteups(
  labId: string,
): Promise<
  { items?: CommunityWriteupItem[]; writeups?: CommunityWriteupItem[] } | CommunityWriteupItem[]
> {
  return api(`/labs/${encodeURIComponent(labId)}/community-writeups`);
}

export function submitCommunityWriteup(
  labId: string,
  payload: { title: string; content: string },
): Promise<CommunityWriteupItem> {
  return api<CommunityWriteupItem>(`/labs/${encodeURIComponent(labId)}/community-writeups`, {
    method: 'POST',
    body: payload,
  });
}

export function fetchExamsOverview(): Promise<ExamOverviewResponse> {
  return api<ExamOverviewResponse>('/exams');
}

export function startExamAttempt(tierId: ExamTierId, requestId?: string): Promise<ExamAttemptView> {
  return api<ExamAttemptView>('/exams/start', {
    method: 'POST',
    body: { tierId, ...(requestId ? { requestId } : {}) },
  });
}

export function fetchExamAttempt(attemptId: string): Promise<ExamAttemptView> {
  return api<ExamAttemptView>(`/exams/${encodeURIComponent(attemptId)}`);
}

export function launchExamStage(
  attemptId: string,
  stageIndex: number,
): Promise<ExamLaunchStageResponse> {
  return api<ExamLaunchStageResponse>(
    `/exams/${encodeURIComponent(attemptId)}/launch/${stageIndex}`,
    {
      method: 'POST',
      body: {},
    },
  );
}

export function submitExamFlag(
  attemptId: string,
  payload: { stageIndex: number; flag: string },
): Promise<ExamSubmitFlagResponse> {
  return api<ExamSubmitFlagResponse>(`/exams/${encodeURIComponent(attemptId)}/submit`, {
    method: 'POST',
    body: payload,
  });
}

export function finishExamAttempt(attemptId: string): Promise<ExamAttemptView> {
  return api<ExamAttemptView>(`/exams/${encodeURIComponent(attemptId)}/finish`, {
    method: 'POST',
    body: {},
  });
}

export function fetchMissions(): Promise<MissionsResponse> {
  return api<MissionsResponse>('/me/missions');
}

export function claimMission(missionId: string): Promise<ClaimMissionResponse> {
  return api<ClaimMissionResponse>(`/me/missions/${encodeURIComponent(missionId)}/claim`, {
    method: 'POST',
    body: {},
  });
}

export interface CommunityHubQuery {
  labId?: string;
  topic?: string;
  sort?: 'top' | 'newest';
  q?: string;
}

export function buildCommunityWriteupsPath(params: CommunityHubQuery = {}): string {
  const qs = new URLSearchParams();
  if (params.labId) qs.set('labId', params.labId);
  if (params.topic) qs.set('topic', params.topic);
  if (params.sort) qs.set('sort', params.sort);
  if (params.q && params.q.trim()) qs.set('q', params.q.trim());
  const encoded = qs.toString();
  return encoded ? `/community/writeups?${encoded}` : '/community/writeups';
}

export function fetchCommunityHubWriteups(
  params: CommunityHubQuery = {},
): Promise<CommunityHubWriteupsResponse> {
  return api<CommunityHubWriteupsResponse>(buildCommunityWriteupsPath(params));
}

export function publishCommunityHubWriteup(payload: {
  labId: string;
  title: string;
  summary?: string;
  body: string;
}): Promise<CommunityHubWriteup> {
  return api<CommunityHubWriteup>('/community/writeups', {
    method: 'POST',
    body: payload,
  });
}

export function toggleCommunityWriteupUpvote(writeupId: string): Promise<CommunityUpvoteResponse> {
  return api<CommunityUpvoteResponse>(
    `/community/writeups/${encodeURIComponent(writeupId)}/upvote`,
    {
      method: 'POST',
      body: {},
    },
  );
}

export interface TopicProgressApiEntry {
  read: boolean;
  revision?: number;
  readAt?: number;
  quizScore?: number;
  quizTotal?: number;
  quizMastered?: boolean;
  checklistDone?: number[];
}

export function fetchTopicProgress(): Promise<{
  topics: Record<string, TopicProgressApiEntry>;
}> {
  return api<{ topics: Record<string, TopicProgressApiEntry> }>('/me/topic-progress');
}

export type TopicProgressChange =
  | { kind: 'read'; read: boolean }
  | { kind: 'quiz'; score: number; total: number }
  | { kind: 'checklist'; index: number; checked: boolean };

export function saveTopicProgressRemote(slug: string, change: TopicProgressChange) {
  return api<{ entry: TopicProgressApiEntry }>(`/me/topic-progress/${encodeURIComponent(slug)}`, {
    method: 'PATCH',
    body: change,
  });
}

export function fetchBillingPlans(): Promise<BillingPlansResponse> {
  return api<BillingPlansResponse>('/billing/plans');
}

export function fetchBillingMe(): Promise<BillingMeResponse> {
  return api<BillingMeResponse>('/billing/me');
}

export function createBillingCheckout(payload: {
  planId?: BillingPlanId;
  voucherTier?: ExamTierId;
  quantity?: number;
  provider: 'stripe' | 'payos';
}): Promise<BillingCheckoutResponse> {
  return api<BillingCheckoutResponse>('/billing/checkout', {
    method: 'POST',
    body: payload,
  });
}

export function confirmSandboxBilling(sessionId: string): Promise<BillingCheckoutResponse> {
  return api<BillingCheckoutResponse>('/billing/sandbox/confirm', {
    method: 'POST',
    body: { sessionId },
  });
}

export function createBillingPortalSession(): Promise<BillingPortalResponse> {
  return api<BillingPortalResponse>('/billing/portal', {
    method: 'POST',
    body: {},
  });
}

export function submitSeatQuoteRequest(payload: {
  orgName: string;
  contactEmail: string;
  seats: number;
  notes?: string;
}): Promise<QuoteRequestResponse> {
  return api<QuoteRequestResponse>('/billing/quote-request', {
    method: 'POST',
    body: payload,
  });
}

export function lookupOrgSso(orgSlug: string): Promise<SsoLookupResponse> {
  return api<SsoLookupResponse>(
    `/auth/sso/lookup/${encodeURIComponent(orgSlug.trim().toLowerCase())}`,
  );
}

export function fetchMyOrganizations(): Promise<{
  organizations: OrgSummaryItem[];
  canCreateOrganization: boolean;
}> {
  return api('/orgs');
}

export function fetchOrganizationDetail(orgId: string): Promise<OrgDetailResponse> {
  return api<OrgDetailResponse>(`/orgs/${encodeURIComponent(orgId)}`);
}

export function createOrganization(payload: {
  name: string;
  slug: string;
  seatLimit: number;
  ssoDomain?: string;
}): Promise<CreateOrgResponse> {
  return api<CreateOrgResponse>('/orgs', {
    method: 'POST',
    body: payload,
  });
}

export function addOrganizationMember(
  orgId: string,
  payload: {
    email: string;
    displayName?: string;
    role?: 'manager' | 'member';
    cohortId?: string;
  },
): Promise<{ ok: boolean; status: 'invited'; resent: boolean; invite: OrgInviteItem }> {
  return api(`/orgs/${encodeURIComponent(orgId)}/members`, {
    method: 'POST',
    body: payload,
  });
}

export function acceptOrgInvite(
  orgId: string,
  inviteId: string,
): Promise<{ ok: boolean; status: 'accepted'; invite: OrgInviteItem }> {
  return api(`/orgs/${encodeURIComponent(orgId)}/invites/${encodeURIComponent(inviteId)}/accept`, {
    method: 'POST',
    body: {},
  });
}

export function declineOrgInvite(
  orgId: string,
  inviteId: string,
): Promise<{ ok: boolean; status: 'declined'; invite: OrgInviteItem }> {
  return api(`/orgs/${encodeURIComponent(orgId)}/invites/${encodeURIComponent(inviteId)}/decline`, {
    method: 'POST',
    body: {},
  });
}

export function removeOrganizationMember(
  orgId: string,
  uid: string,
): Promise<{ ok: boolean; removedUid: string }> {
  return api(`/orgs/${encodeURIComponent(orgId)}/members/${encodeURIComponent(uid)}`, {
    method: 'DELETE',
  });
}

export function createOrganizationAssignment(
  orgId: string,
  payload: {
    title: string;
    labIds: string[];
    dueAt: string | number;
    cohortId?: string;
    requestId?: string;
  },
): Promise<{ assignment: unknown }> {
  return api(`/orgs/${encodeURIComponent(orgId)}/assignments`, {
    method: 'POST',
    body: payload,
  });
}

export function updateOrganizationAssignment(
  orgId: string,
  assignmentId: string,
  payload: { title: string; labIds: string[]; dueAt: string | number; cohortId?: string },
) {
  return api(`/orgs/${encodeURIComponent(orgId)}/assignments/${encodeURIComponent(assignmentId)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function transferOrganizationOwnership(orgId: string, memberUid: string) {
  return api(`/orgs/${encodeURIComponent(orgId)}/transfer-ownership`, {
    method: 'POST',
    body: { memberUid },
  });
}

export function updateOrganizationSso(
  orgId: string,
  payload: {
    protocol: 'saml2' | 'oidc';
    enabled: boolean;
    allowedDomain: string;
    idpEntityId?: string;
    ssoUrl?: string;
    issuerUrl?: string;
    clientId?: string;
    oidcClientSecret?: string;
    clearOidcClientSecret?: boolean;
    certificateFingerprint?: string;
    secondaryCertificateFingerprint?: string;
    idpCertificatePem?: string;
    secondaryIdpCertificatePem?: string;
  },
): Promise<{ ok: boolean; ssoConfig: OrgSsoConfig }> {
  return api(`/orgs/${encodeURIComponent(orgId)}/sso`, {
    method: 'PUT',
    body: payload,
  });
}

export function rotateOrganizationScimToken(
  orgId: string,
): Promise<{ ok: boolean; scimToken: string; scimTokenPrefix: string }> {
  return api(`/orgs/${encodeURIComponent(orgId)}/sso/scim-token`, {
    method: 'POST',
    body: {},
  });
}
