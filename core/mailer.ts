/**
 * @module core/mailer (server-only)
 *
 * Production-ready transactional email adapter with zero external npm dependencies.
 * Supports:
 *  - Resend HTTP API (`RESEND_API_KEY`)
 *  - Generic JSON webhook (`EMAIL_WEBHOOK_URL` + optional `EMAIL_WEBHOOK_SECRET`)
 *  - Bounded in-memory outbox for local development & automated tests (`getDevMailOutbox()`)
 *
 * In `NODE_ENV=production`, fails closed unless a real provider (`RESEND_API_KEY` or
 * `EMAIL_WEBHOOK_URL`) is configured (or `ALLOW_IN_MEMORY_MAILER=1` is explicitly opted in).
 */
import { randomBytes } from 'node:crypto';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
  from?: string;
  replyTo?: string;
  tags?: Record<string, string>;
}

export interface MailSendResult {
  ok: true;
  id: string;
  provider: 'resend' | 'webhook' | 'memory';
  acceptedAt: number;
}

export interface OutboxEmail extends EmailMessage {
  id: string;
  from: string;
  provider: 'memory';
  sentAt: number;
}

const DEFAULT_FROM = 'Try2AT Security Academy <security@try2at.dev>';
const MAX_OUTBOX_SIZE = 200;
const MAIL_HTTP_TIMEOUT_MS = 8_000;

const devMailOutbox: OutboxEmail[] = [];

/** Return a copy of captured development/test transactional emails (oldest to newest). */
export function getDevMailOutbox(): OutboxEmail[] {
  return devMailOutbox.map((m) => ({
    ...m,
    ...(m.tags ? { tags: { ...m.tags } } : {}),
  }));
}

/** Clear the in-memory development/test mail outbox. */
export function clearDevMailOutbox(): void {
  devMailOutbox.length = 0;
}

/**
 * Send a transactional email via Resend, generic webhook, or dev/test in-memory outbox.
 * Never fails silently in production.
 */
export async function sendEmail(
  message: EmailMessage,
  env: NodeJS.ProcessEnv = process.env,
): Promise<MailSendResult> {
  const to = message.to.trim();
  const subject = message.subject.trim();
  const text = message.text.trim();
  if (!to || !subject || !text) {
    throw new Error('sendEmail requires non-empty to, subject, and text fields.');
  }

  const from = (message.from ?? env.EMAIL_FROM ?? DEFAULT_FROM).trim();
  const resendKey = env.RESEND_API_KEY?.trim();
  if (resendKey) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${resendKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        text,
        ...(message.html ? { html: message.html } : {}),
        ...(message.replyTo ? { reply_to: message.replyTo } : {}),
      }),
      signal: AbortSignal.timeout(MAIL_HTTP_TIMEOUT_MS),
    });
    if (!res.ok) {
      throw new Error(`Resend email delivery failed with HTTP ${res.status}`);
    }
    const body = (await res.json().catch(() => ({}))) as { id?: string };
    return {
      ok: true,
      id:
        typeof body.id === 'string' && body.id
          ? body.id
          : `resend_${randomBytes(8).toString('hex')}`,
      provider: 'resend',
      acceptedAt: Date.now(),
    };
  }

  const webhookUrl = env.EMAIL_WEBHOOK_URL?.trim();
  if (webhookUrl) {
    const headers: Record<string, string> = {
      'content-type': 'application/json',
    };
    const webhookSecret = env.EMAIL_WEBHOOK_SECRET?.trim();
    if (webhookSecret) {
      headers.authorization = `Bearer ${webhookSecret}`;
    }
    const acceptedAt = Date.now();
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        from,
        to,
        subject,
        text,
        ...(message.html ? { html: message.html } : {}),
        ...(message.replyTo ? { replyTo: message.replyTo } : {}),
        ...(message.tags ? { tags: message.tags } : {}),
        ts: acceptedAt,
      }),
      signal: AbortSignal.timeout(MAIL_HTTP_TIMEOUT_MS),
    });
    if (!res.ok) {
      throw new Error(`Email webhook delivery failed with HTTP ${res.status}`);
    }
    const body = (await res.json().catch(() => ({}))) as { id?: string };
    return {
      ok: true,
      id:
        typeof body.id === 'string' && body.id
          ? body.id
          : `webhook_${randomBytes(8).toString('hex')}`,
      provider: 'webhook',
      acceptedAt,
    };
  }

  if (env.NODE_ENV === 'production' && env.ALLOW_IN_MEMORY_MAILER !== '1') {
    throw new Error(
      'Transactional email provider is not configured in production. Set RESEND_API_KEY or EMAIL_WEBHOOK_URL.',
    );
  }

  const sentAt = Date.now();
  const id = `mail_${randomBytes(8).toString('hex')}`;
  devMailOutbox.push({
    ...message,
    to,
    subject,
    text,
    from,
    id,
    provider: 'memory',
    sentAt,
  });
  if (devMailOutbox.length > MAX_OUTBOX_SIZE) {
    devMailOutbox.splice(0, devMailOutbox.length - MAX_OUTBOX_SIZE);
  }
  return {
    ok: true,
    id,
    provider: 'memory',
    acceptedAt: sentAt,
  };
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface PasswordResetEmailParams {
  to: string;
  resetUrl: string;
  token: string;
  expiresMinutes?: number;
}

export async function sendPasswordResetEmail(
  params: PasswordResetEmailParams,
  env: NodeJS.ProcessEnv = process.env,
): Promise<MailSendResult> {
  const expiresMinutes = params.expiresMinutes ?? 15;
  const subject = 'Reset your Try2AT Academy password';
  const text = [
    'We received a request to reset the password for your Try2AT Web Security Academy account.',
    '',
    `Reset link (valid for ${expiresMinutes} minutes, single-use):`,
    params.resetUrl,
    '',
    `Reset token: ${params.token}`,
    '',
    'If you did not request this reset, you can safely ignore this email.',
  ].join('\n');

  const html = [
    '<p>We received a request to reset the password for your <strong>Try2AT Web Security Academy</strong> account.</p>',
    `<p>Use the single-use link below within <strong>${expiresMinutes} minutes</strong>:</p>`,
    `<p><a href="${escapeHtml(params.resetUrl)}">Reset Password</a></p>`,
    `<p>If you did not request this reset, you can safely ignore this email.</p>`,
  ].join('');

  return sendEmail(
    {
      to: params.to,
      subject,
      text,
      html,
      tags: { category: 'password_reset' },
    },
    env,
  );
}

export interface NewDeviceLoginAlertParams {
  to: string;
  userName: string;
  userAgent: string;
  ipHash: string;
  provider: string;
  ts: number;
}

export async function sendNewDeviceLoginAlertEmail(
  params: NewDeviceLoginAlertParams,
  env: NodeJS.ProcessEnv = process.env,
): Promise<MailSendResult> {
  const timestamp = new Date(params.ts).toISOString();
  const subject = 'Security alert: New device sign-in on Try2AT Academy';
  const text = [
    `Hello ${params.userName},`,
    '',
    'A new device signed into your Try2AT Web Security Academy account.',
    `Time (UTC): ${timestamp}`,
    `Provider: ${params.provider}`,
    `Client: ${params.userAgent}`,
    `Network fingerprint: ${params.ipHash.slice(0, 12)}`,
    '',
    'If this was not you, sign out of all devices immediately from Account Security.',
  ].join('\n');

  const html = [
    `<p>Hello ${escapeHtml(params.userName)},</p>`,
    '<p>A new device signed into your <strong>Try2AT Web Security Academy</strong> account.</p>',
    '<ul>',
    `<li><strong>Time (UTC):</strong> ${escapeHtml(timestamp)}</li>`,
    `<li><strong>Provider:</strong> ${escapeHtml(params.provider)}</li>`,
    `<li><strong>Client:</strong> ${escapeHtml(params.userAgent)}</li>`,
    '</ul>',
    '<p>If this was not you, revoke all sessions immediately from Account Security.</p>',
  ].join('');

  return sendEmail(
    {
      to: params.to,
      subject,
      text,
      html,
      tags: { category: 'new_device_login_alert' },
    },
    env,
  );
}

export interface OrgInviteEmailParams {
  to: string;
  orgName: string;
  inviterName: string;
  role: 'manager' | 'member';
  acceptUrl: string;
  expiresDays?: number;
}

export async function sendOrgInviteEmail(
  params: OrgInviteEmailParams,
  env: NodeJS.ProcessEnv = process.env,
): Promise<MailSendResult> {
  const expiresDays = params.expiresDays ?? 7;
  const subject = `You're invited to join ${params.orgName} on Try2AT Academy`;
  const text = [
    `${params.inviterName} has invited you to join the organization "${params.orgName}" on Try2AT Web Security Academy as a ${params.role}.`,
    '',
    'Privacy Notice: Accepting this invitation shares your lab progress, XP, and active study time with organization admins.',
    '',
    `Review and accept or decline this invitation (expires in ${expiresDays} days):`,
    params.acceptUrl,
    '',
    'If you did not expect this invitation, you can safely ignore this email or decline it in your account.',
  ].join('\n');

  const html = [
    `<p><strong>${escapeHtml(params.inviterName)}</strong> has invited you to join <strong>${escapeHtml(params.orgName)}</strong> on Try2AT Web Security Academy as a <strong>${escapeHtml(params.role)}</strong>.</p>`,
    '<p><strong>Privacy Notice:</strong> Accepting this invitation shares your lab progress, XP, and active study time with organization admins.</p>',
    `<p><a href="${escapeHtml(params.acceptUrl)}">Review Invitation</a> (expires in ${expiresDays} days)</p>`,
    '<p>If you did not expect this invitation, you can safely ignore this email or decline it from your organization page.</p>',
  ].join('');

  return sendEmail(
    {
      to: params.to,
      subject,
      text,
      html,
      tags: { category: 'org_invite' },
    },
    env,
  );
}

export interface SeatQuoteEmailParams {
  quoteId: string;
  orgName: string;
  contactEmail: string;
  seats: number;
  notes?: string;
  requestedByUid: string;
  createdAt: number;
}

export async function sendSeatQuoteEmails(
  params: SeatQuoteEmailParams,
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ confirmation: MailSendResult; salesAlert: MailSendResult }> {
  const salesTo = (env.SALES_ALERT_EMAIL?.trim() || 'sales@try2at.dev').trim();
  const submittedAt = new Date(params.createdAt).toISOString();

  const confirmText = [
    `Thank you for requesting an Enterprise seat quote for ${params.orgName} on Try2AT Web Security Academy.`,
    '',
    `Quote Reference: ${params.quoteId}`,
    `Organization: ${params.orgName}`,
    `Requested Seats: ${params.seats}`,
    ...(params.notes ? [`Notes: ${params.notes}`] : []),
    `Submitted (UTC): ${submittedAt}`,
    '',
    'Our enterprise security training team will follow up within 1 business day.',
  ].join('\n');

  const confirmHtml = [
    `<p>Thank you for requesting an <strong>Enterprise seat quote</strong> for <strong>${escapeHtml(params.orgName)}</strong> on Try2AT Web Security Academy.</p>`,
    '<ul>',
    `<li><strong>Quote Reference:</strong> ${escapeHtml(params.quoteId)}</li>`,
    `<li><strong>Requested Seats:</strong> ${params.seats}</li>`,
    ...(params.notes ? [`<li><strong>Notes:</strong> ${escapeHtml(params.notes)}</li>`] : []),
    `<li><strong>Submitted (UTC):</strong> ${escapeHtml(submittedAt)}</li>`,
    '</ul>',
    '<p>Our enterprise security training team will follow up within 1 business day.</p>',
  ].join('');

  const alertText = [
    `New Enterprise Seat Quote Request (${params.quoteId})`,
    '',
    `Organization: ${params.orgName}`,
    `Contact Email: ${params.contactEmail}`,
    `Seats Requested: ${params.seats}`,
    `Portal User UID: ${params.requestedByUid}`,
    ...(params.notes ? [`Notes: ${params.notes}`] : []),
    `Submitted (UTC): ${submittedAt}`,
  ].join('\n');

  const alertHtml = [
    `<p><strong>New Enterprise Seat Quote Request</strong> (<code>${escapeHtml(params.quoteId)}</code>)</p>`,
    '<ul>',
    `<li><strong>Organization:</strong> ${escapeHtml(params.orgName)}</li>`,
    `<li><strong>Contact Email:</strong> ${escapeHtml(params.contactEmail)}</li>`,
    `<li><strong>Seats Requested:</strong> ${params.seats}</li>`,
    `<li><strong>Portal User UID:</strong> ${escapeHtml(params.requestedByUid)}</li>`,
    ...(params.notes ? [`<li><strong>Notes:</strong> ${escapeHtml(params.notes)}</li>`] : []),
    `<li><strong>Submitted (UTC):</strong> ${escapeHtml(submittedAt)}</li>`,
    '</ul>',
  ].join('');

  const [confirmation, salesAlert] = await Promise.all([
    sendEmail(
      {
        to: params.contactEmail,
        subject: `We received your Try2AT Enterprise quote request (${params.quoteId})`,
        text: confirmText,
        html: confirmHtml,
        tags: { category: 'quote_request_confirmation', quoteId: params.quoteId },
      },
      env,
    ),
    sendEmail(
      {
        to: salesTo,
        replyTo: params.contactEmail,
        subject: `[Enterprise Quote] ${params.orgName} — ${params.seats} seats (${params.quoteId})`,
        text: alertText,
        html: alertHtml,
        tags: { category: 'quote_request_sales_alert', quoteId: params.quoteId },
      },
      env,
    ),
  ]);

  return { confirmation, salesAlert };
}
