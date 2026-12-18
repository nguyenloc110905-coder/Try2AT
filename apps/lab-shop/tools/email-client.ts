import type { Router } from 'express';
import type { LabContext, LabReq } from '../context.ts';
import type { Db } from '../tenant.ts';
import { escHtml } from '../ui.ts';

export interface EmailRecord {
  id: number;
  tenant_id: string;
  recipient: string;
  sender: string;
  subject: string;
  body_html: string;
  body_text: string;
  is_read: number;
  created_at: number;
}

export interface SendTenantEmailInput {
  recipient?: string;
  sender: string;
  subject: string;
  bodyHtml?: string;
  bodyText?: string;
}

const INTERNAL_UID_PREFIX_RE = /^(?:u|uid|usr)_/i;
const OPAQUE_UID_RE = /^[a-z0-9]{24,}$/i;

export function tenantEmailAddress(tenantId: string): string {
  const raw = tenantId.trim();
  if (!raw || INTERNAL_UID_PREFIX_RE.test(raw) || OPAQUE_UID_RE.test(raw)) {
    return 'learner@mail.try2at.local';
  }
  const slug = raw.replace(/[^a-z0-9._-]/gi, '').slice(0, 32);
  if (!slug || INTERNAL_UID_PREFIX_RE.test(slug) || OPAQUE_UID_RE.test(slug)) {
    return 'learner@mail.try2at.local';
  }
  return `${slug}@mail.try2at.local`;
}

export function sanitizeDisplayEmail(rawAddress: string | undefined, fallback: string): string {
  const trimmed = rawAddress?.trim();
  if (!trimmed) return fallback;
  const atIdx = trimmed.indexOf('@');
  if (atIdx <= 0) return fallback;
  const local = trimmed.slice(0, atIdx);
  if (INTERNAL_UID_PREFIX_RE.test(local) || OPAQUE_UID_RE.test(local)) {
    return fallback;
  }
  return trimmed;
}

function resolveMailboxAddress(req: LabReq, ctx: LabContext): string {
  const actor = req.s.actor !== undefined ? ctx.loadActor(req.db, req.s.actor) : null;
  if (actor?.email?.trim()) {
    return sanitizeDisplayEmail(actor.email.trim(), 'learner@mail.try2at.local');
  }
  if (actor?.username?.trim()) {
    const cleanActor = actor.username
      .trim()
      .replace(/[^a-z0-9._-]/gi, '')
      .slice(0, 32);
    if (cleanActor && !INTERNAL_UID_PREFIX_RE.test(cleanActor)) {
      return `${cleanActor}@mail.try2at.local`;
    }
  }
  return tenantEmailAddress(req.s.tenant);
}

export function sendTenantEmail(db: Db, tenantId: string, msg: SendTenantEmailInput): number {
  const recipient = msg.recipient?.trim() || tenantEmailAddress(tenantId);
  const res = db
    .prepare(
      `INSERT INTO emails(tenant_id, recipient, sender, subject, body_html, body_text, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
    )
    .run(
      tenantId,
      recipient,
      msg.sender,
      msg.subject,
      msg.bodyHtml ?? '',
      msg.bodyText ?? '',
      Date.now(),
    );
  return Number(res.lastInsertRowid);
}

export function countUnreadEmails(db: Db): number {
  const row = db.prepare('SELECT COUNT(*) AS cnt FROM emails WHERE is_read = 0').get() as
    { cnt: number } | undefined;
  return row?.cnt ?? 0;
}

/** Render plain text with clickable http/https or relative links safely. */
function linkifyText(text: string): string {
  const escaped = escHtml(text);
  return escaped
    .replace(
      /(https?:\/\/[^\s<>"']+|\/[a-zA-Z0-9._~:/?#[\]@!$&'()*+,;=%-]+)/g,
      (url) => `<a href="${url}">${url}</a>`,
    )
    .replace(/\n/g, '<br />');
}

/** Strip script/style/event handlers from HTML email bodies while preserving basic formatting and links. */
function sanitizeEmailHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, 'blocked:');
}

export function registerEmailClientRoutes(router: Router, ctx: LabContext): void {
  router.get('/mail', ctx.needTenant, (req, res) => {
    const labReq = req as LabReq;
    const { db, s } = labReq;
    const address = resolveMailboxAddress(labReq, ctx);
    const selectedId = Number(req.query.id ?? 0);

    if (selectedId > 0) {
      db.prepare('UPDATE emails SET is_read = 1 WHERE id = ? AND tenant_id = ?').run(
        selectedId,
        s.tenant,
      );
    }

    const emails = db
      .prepare(
        'SELECT id, tenant_id, recipient, sender, subject, body_html, body_text, is_read, created_at FROM emails WHERE tenant_id = ? ORDER BY id DESC',
      )
      .all(s.tenant) as EmailRecord[];

    const selected = (selectedId > 0 ? emails.find((e) => e.id === selectedId) : emails[0]) ?? null;

    if (selected && selected.is_read === 0 && selectedId === 0) {
      // Keep unread until explicitly clicked unless selected via ?id=
    }

    const listRows = emails.length
      ? emails
          .map((e) => {
            const active = selected && selected.id === e.id;
            const dt = new Date(e.created_at).toISOString().replace('T', ' ').slice(0, 19);
            return `<tr style="${active ? 'background:var(--surface-2)' : ''}">
              <td>${e.is_read ? '' : '<span class="badge badge-warn">NEW</span>'}</td>
              <td><a href="${escHtml(ctx.basePath)}/mail?id=${e.id}"><strong>${escHtml(e.subject)}</strong></a><div style="font-size:0.78rem;color:var(--muted)">From: ${escHtml(e.sender)}</div></td>
              <td style="white-space:nowrap;font-size:0.8rem;color:var(--muted)">${escHtml(dt)}</td>
            </tr>`;
          })
          .join('')
      : `<tr><td colspan="3" style="color:var(--muted)">No messages yet. Trigger an email notification from the application to inspect incoming messages here.</td></tr>`;

    const readerHtml = selected
      ? `<div class="panel">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:1rem;flex-wrap:wrap;border-bottom:1px solid var(--border);padding-bottom:0.85rem;margin-bottom:1rem">
            <div>
              <h2 style="margin:0 0 0.35rem">${escHtml(selected.subject)}</h2>
              <div style="font-size:0.85rem;color:var(--muted)">
                <strong>From:</strong> ${escHtml(selected.sender)} · <strong>To:</strong> ${escHtml(sanitizeDisplayEmail(selected.recipient, address))}
              </div>
            </div>
            <span class="badge">${escHtml(new Date(selected.created_at).toISOString().replace('T', ' ').slice(0, 19))}</span>
          </div>
          <div style="line-height:1.65;font-size:0.94rem">
            ${selected.body_html ? sanitizeEmailHtml(selected.body_html) : linkifyText(selected.body_text)}
          </div>
        </div>`
      : `<div class="panel">
          <h2>Message Reader</h2>
          <p style="color:var(--muted)">Select an email from your sandbox inbox to read its contents and open verification links.</p>
        </div>`;

    const body = `
      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap">
          <div>
            <h2 style="margin:0 0 0.25rem">Sandbox Email Client</h2>
            <p style="margin:0;color:var(--muted);font-size:0.88rem">Your isolated mailbox address: <code>${escHtml(address)}</code></p>
          </div>
          <div style="display:flex;gap:0.5rem;flex-wrap:wrap">
            <a class="btn btn-secondary" href="${escHtml(ctx.basePath)}/mail">Refresh Inbox</a>
            <form method="post" action="${escHtml(ctx.basePath)}/mail/clear" style="margin:0">
              <button class="btn btn-secondary" type="submit">Clear Inbox</button>
            </form>
          </div>
        </div>
      </div>
      <div class="two-col">
        <div class="panel">
          <h2>Inbox (${emails.length})</h2>
          <table class="table">
            <thead><tr><th>Status</th><th>Message</th><th>Received</th></tr></thead>
            <tbody>${listRows}</tbody>
          </table>
        </div>
        <div>${readerHtml}</div>
      </div>
    `;

    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'mail',
        topicLabel: 'Email Client',
        body,
      }),
    );
  });

  router.post('/mail/clear', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    db.prepare('DELETE FROM emails WHERE tenant_id = ?').run(s.tenant);
    res.redirect(`${ctx.basePath}/mail`);
  });

  router.get('/api/mail', ctx.needTenant, (req, res) => {
    const labReq = req as LabReq;
    const { db, s } = labReq;
    const address = resolveMailboxAddress(labReq, ctx);
    const emails = (
      db
        .prepare(
          'SELECT id, tenant_id, recipient, sender, subject, body_html, body_text, is_read, created_at FROM emails WHERE tenant_id = ? ORDER BY id DESC',
        )
        .all(s.tenant) as EmailRecord[]
    ).map((e) => ({
      ...e,
      recipient: sanitizeDisplayEmail(e.recipient, address),
    }));
    res.json({
      address,
      unread: emails.filter((e) => e.is_read === 0).length,
      emails,
    });
  });

  router.get('/api/mail/:id', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const id = Number(req.params.id);
    const email = db
      .prepare(
        'SELECT id, tenant_id, recipient, sender, subject, body_html, body_text, is_read, created_at FROM emails WHERE id = ? AND tenant_id = ?',
      )
      .get(id, s.tenant) as EmailRecord | undefined;
    if (!email) return void res.status(404).json({ error: 'Email not found' });
    db.prepare('UPDATE emails SET is_read = 1 WHERE id = ? AND tenant_id = ?').run(id, s.tenant);
    res.json({ ...email, is_read: 1 });
  });

  router.post('/api/mail/clear', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    db.prepare('DELETE FROM emails WHERE tenant_id = ?').run(s.tenant);
    res.json({ ok: true });
  });
}
