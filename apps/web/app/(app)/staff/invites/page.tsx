'use client';
import { useState } from 'react';
import { ApiError, api } from '../../../../lib/api';
import type { InviteRow, NewInvite } from '../../../../lib/types';
import { useApi } from '../../../../lib/use-api';
import { CopyButton, EmptyState, PageSkeleton, useToast } from '../../../../components/ui';

const when = (ts: number | null) => (ts ? new Date(ts).toLocaleString('vi-VN') : '—');

export default function InvitesPage() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi<InviteRow[]>('/staff/invites');
  const [name, setName] = useState('');
  const [label, setLabel] = useState('');
  const [role, setRole] = useState<'student' | 'staff'>('student');
  const [busy, setBusy] = useState(false);
  const [fresh, setFresh] = useState<NewInvite | null>(null);   // mã vừa tạo, chỉ hiện một lần
  const [confirm, setConfirm] = useState<string | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    try {
      const r = await api<NewInvite>('/staff/invites', { method: 'POST', body: { name, role, ...(label.trim() ? { label } : {}) } });
      setFresh(r); setName(''); setLabel(''); void reload();
    } catch (err) { toast((err as ApiError).message, 'err'); } finally { setBusy(false); }
  }
  async function setRevoked(hash: string, revoked: boolean) {
    try { await api(`/staff/invites/${hash}/revoke`, { method: 'POST', body: { revoked } }); toast(revoked ? 'Đã thu hồi và khoá tài khoản' : 'Đã khôi phục', 'ok'); setConfirm(null); void reload(); }
    catch (err) { toast((err as ApiError).message, 'err'); }
  }

  return (
    <>
      <section className="panel" aria-labelledby="tao">
        <h2 id="tao" className="h-panel">Tạo lời mời</h2>
        <form onSubmit={create} className="invite-form">
          <div className="field"><label htmlFor="n">Tên người được mời</label><input id="n" className="input" value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} placeholder="Nguyễn Văn A" /></div>
          <div className="field"><label htmlFor="l">Nhãn (tuỳ chọn)</label><input id="l" className="input" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} placeholder="Lớp K18, buổi 1" /></div>
          <div className="field"><label htmlFor="r">Vai trò</label>
            <select id="r" className="input" value={role} onChange={(e) => setRole(e.target.value as 'student' | 'staff')}>
              <option value="student">Học viên</option><option value="staff">Người đứng lớp</option>
            </select></div>
          <button className="btn btn-primary" disabled={busy || !name.trim()}>{busy ? 'Đang tạo…' : 'Tạo mã mời'}</button>
        </form>
        {role === 'staff' && <p className="small warn">Người đứng lớp xem được log nộp flag và tạo/thu hồi lời mời. Chỉ cấp cho người tin cậy.</p>}

        {fresh && (
          <div className="reveal" role="status">
            <p className="small muted">Mã mời cho <strong>{fresh.name}</strong>. <strong>Chỉ hiện một lần</strong>: hệ thống chỉ lưu băm, không xem lại được. Hãy gửi cho họ ngay.</p>
            <div className="reveal-code"><code>{fresh.code}</code><CopyButton text={fresh.code} /></div>
            <button className="link small" onClick={() => setFresh(null)}>Ẩn mã</button>
          </div>
        )}
      </section>

      <section className="chap" aria-labelledby="ds">
        <h2 id="ds" className="h-chap">Danh sách lời mời</h2>
        {loading ? <PageSkeleton rows={1} /> : error ? <div className="notice err" role="alert">{error.message}</div> : (data ?? []).length === 0 ? (
          <EmptyState title="Chưa có lời mời nào">Mã mời đặt trong <code>.env</code> (INVITES) không hiện ở đây. Chỉ lời mời tạo trong hệ thống mới quản lý được tại trang này.</EmptyState>
        ) : (
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th scope="col">Tên</th><th scope="col">Vai trò</th><th scope="col">Nhãn</th><th scope="col">Trạng thái</th><th scope="col">Tạo</th><th scope="col"><span className="sr-only">Thao tác</span></th></tr></thead>
            <tbody>{data!.map((i) => (
              <tr key={i.hash} className={i.revoked ? 'dim-row' : ''}>
                <td><strong>{i.name}</strong></td>
                <td>{i.role === 'staff' ? 'Người đứng lớp' : 'Học viên'}</td>
                <td>{i.label ?? '—'}</td>
                <td>{i.revoked ? <span className="pill bad">Đã thu hồi</span> : i.used ? <span className="pill on">Đã dùng · {when(i.lastLoginAt)}</span> : <span className="pill">Chưa dùng</span>}</td>
                <td className="small muted">{when(i.createdAt)}<br />bởi {i.createdBy}</td>
                <td className="actions">
                  {confirm === i.hash ? (
                    <><button className="btn btn-danger btn-sm" onClick={() => setRevoked(i.hash, true)}>Xác nhận thu hồi</button> <button className="link" onClick={() => setConfirm(null)}>Huỷ</button></>
                  ) : i.revoked ? <button className="btn btn-ghost btn-sm" onClick={() => setRevoked(i.hash, false)}>Khôi phục</button>
                    : <button className="btn btn-ghost btn-sm" onClick={() => setConfirm(i.hash)}>Thu hồi</button>}
                </td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </section>
    </>
  );
}
