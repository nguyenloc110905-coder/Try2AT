'use client';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import type { AdminCertificate } from '../../lib/admin-control-types';
import { api } from '../../lib/api';
import Badge from '../Badge';
import Button from '../Button';
import Modal from '../Modal';
import TextInput from '../TextInput';

/** Certificates with revoke and restore; the holder column only appears across accounts. */
export default function CertificateTable({
  certificates,
  busy,
  run,
  showHolder = false,
}: {
  certificates: AdminCertificate[];
  busy: boolean;
  run: (action: () => Promise<unknown>, done: string) => Promise<boolean>;
  showHolder?: boolean;
}) {
  const [revoking, setRevoking] = useState<AdminCertificate | null>(null);
  const [reason, setReason] = useState('');
  const url = (c: AdminCertificate, action: 'revoke' | 'restore') =>
    `/admin/certificates/${encodeURIComponent(c.id)}/${action}`;

  function revoke(e: FormEvent) {
    e.preventDefault();
    const c = revoking;
    if (!c) return;
    setRevoking(null);
    void run(
      () => api(url(c, 'revoke'), { method: 'POST', body: { reason: reason.trim() } }),
      `${c.pathTitle} đã bị thu hồi.`,
    );
  }

  return (
    <>
      <Modal
        open={revoking !== null}
        title={`Thu hồi ${revoking?.pathTitle ?? ''}?`}
        onClose={() => setRevoking(null)}
      >
        <form onSubmit={revoke} className="stack">
          <p style={{ margin: 0 }}>Người kiểm tra chứng chỉ này sẽ thấy nó không còn hiệu lực.</p>
          <TextInput
            id="cert-revoke-reason"
            label="Lý do hiện công khai"
            required
            autoFocus
            minLength={5}
            maxLength={400}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <div className="modal-foot">
            <Button variant="ghost" onClick={() => setRevoking(null)}>
              Hủy
            </Button>
            <Button type="submit" variant="danger" disabled={reason.trim().length < 5}>
              Thu hồi
            </Button>
          </div>
        </form>
      </Modal>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Chứng chỉ</th>
              {showHolder && <th scope="col">Người nhận</th>}
              <th scope="col">Ngày cấp</th>
              <th scope="col">Trạng thái</th>
              <th scope="col">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {certificates.map((c) => (
              <tr key={c.id}>
                <td>
                  <strong>{c.pathTitle}</strong>
                  <div className="small muted mono">{c.id}</div>
                </td>
                {showHolder && (
                  <td>
                    <Link className="link" href={`/admin/users/${encodeURIComponent(c.uid)}`}>
                      {c.userName ?? c.uid}
                    </Link>
                  </td>
                )}
                <td className="small muted">{new Date(c.issuedAt).toLocaleDateString('vi-VN')}</td>
                <td>
                  <Badge
                    label={
                      c.revoked
                        ? 'Đã thu hồi'
                        : c.isStaffPractice
                          ? 'Quản trị luyện tập'
                          : 'Còn hiệu lực'
                    }
                    tone={c.revoked ? 'danger' : c.isStaffPractice ? 'neutral' : 'success'}
                  />
                  {c.revokedReason && <div className="small muted">{c.revokedReason}</div>}
                </td>
                <td>
                  <Button
                    variant={c.revoked ? 'secondary' : 'danger'}
                    disabled={busy}
                    onClick={() => {
                      if (c.revoked) {
                        void run(
                          () => api(url(c, 'restore'), { method: 'POST', body: {} }),
                          `${c.pathTitle} đã được khôi phục.`,
                        );
                      } else {
                        setReason('');
                        setRevoking(c);
                      }
                    }}
                  >
                    {c.revoked ? 'Khôi phục' : 'Thu hồi'}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
