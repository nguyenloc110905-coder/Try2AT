import { createHash, randomBytes } from 'node:crypto';
import type { InviteRec, PortalStore, User } from '../../core/store.ts';
import type { Config } from './config.ts';
import { HttpError } from './http.ts';

export const hashCode = (c: string) => createHash('sha256').update(c).digest('hex');
/** Mã tạo trong hệ thống không phân biệt hoa thường, dấu gạch và khoảng trắng. */
export const normalize = (c: string) => c.replace(/[^A-Za-z0-9]/g, '').toUpperCase();

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';  // bỏ I, L, O, 0, 1 cho khỏi nhầm khi đọc/gõ
export function generateCode(): string {
  const bytes = randomBytes(12);
  const chars = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]);
  return [chars.slice(0, 4), chars.slice(4, 8), chars.slice(8, 12)].map((g) => g.join('')).join('-');
}

export interface Resolved { id: string; name: string; role: 'student' | 'staff'; hash: string }

export class InviteService {
  constructor(private store: PortalStore, private cfg: Config) {}

  /** Mã trong .env (khởi tạo ban đầu) hoặc mã do người đứng lớp tạo. null = không tồn tại. */
  async resolve(code: string): Promise<Resolved | null> {
    const env = this.cfg.invites.get(code.trim());
    if (env) return { id: env.id, name: env.name, role: env.role, hash: hashCode(env.code) };
    const hash = hashCode(normalize(code));
    const rec = await this.store.getInvite(hash);
    if (!rec) return null;
    if (rec.revoked) throw new HttpError(403, 'Mã mời này đã bị thu hồi.', 'invite_revoked');
    return { id: rec.userId, name: rec.name, role: rec.role, hash };
  }

  async create(a: { name: string; role: 'student' | 'staff'; label?: string; createdBy: User }) {
    for (let i = 0; i < 5; i++) {
      const code = generateCode();
      const rec: InviteRec = { hash: hashCode(normalize(code)), userId: `u_${randomBytes(5).toString('hex')}`, name: a.name, role: a.role,
        ...(a.label ? { label: a.label } : {}), createdBy: a.createdBy.id, createdAt: Date.now(), revoked: false };
      if (await this.store.createInvite(rec)) return { code, ...rec };
    }
    throw new HttpError(500, 'Không tạo được mã mời. Thử lại.', 'internal');
  }

  async list() {
    const [invites, users] = await Promise.all([this.store.listInvites(), this.store.listUsers()]);
    const byId = new Map(users.map((u) => [u.id, u]));
    return invites.map((i) => {
      const u = byId.get(i.userId);
      return { hash: i.hash, userId: i.userId, name: i.name, role: i.role, label: i.label ?? null, createdAt: i.createdAt,
        createdBy: byId.get(i.createdBy)?.name ?? i.createdBy, revoked: i.revoked, used: !!u?.lastLoginAt, lastLoginAt: u?.lastLoginAt ?? null };
    });
  }

  async setRevoked(hash: string, revoked: boolean, actor: User) {
    const rec = await this.store.getInvite(hash);
    if (!rec) throw new HttpError(404, 'Không có lời mời này.', 'not_found');
    if (rec.userId === actor.id) throw new HttpError(400, 'Bạn không thể thu hồi lời mời của chính mình.', 'bad_request');
    await this.store.setInviteRevoked(hash, revoked);
    await this.store.setUserDisabled(rec.userId, revoked);   // thu hồi thì khoá luôn tài khoản đã tạo từ lời mời
  }
}
