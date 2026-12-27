'use client';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import AccessPanel from '../../../../../components/admin/AccessPanel';
import CertificatesPanel from '../../../../../components/admin/CertificatesPanel';
import PlanPanel from '../../../../../components/admin/PlanPanel';
import Badge from '../../../../../components/Badge';
import Button from '../../../../../components/Button';
import Card from '../../../../../components/Card';
import ConfirmDialog from '../../../../../components/ConfirmDialog';
import EmptyState from '../../../../../components/EmptyState';
import InlineError from '../../../../../components/InlineError';
import Modal from '../../../../../components/Modal';
import Pagination from '../../../../../components/Pagination';
import Skeleton from '../../../../../components/Skeleton';
import TextInput from '../../../../../components/TextInput';
import type { AdminUserControl } from '../../../../../lib/admin-control-types';
import type { AdminUserDetailResponse } from '../../../../../lib/admin-types';
import { ApiError, api } from '../../../../../lib/api';
import type { Me } from '../../../../../lib/types';
import { useApi } from '../../../../../lib/use-api';
import { vi } from '../../../../../lib/admin-vi';

type DetailTab = 'access' | 'plan' | 'certificates' | 'labs' | 'notes' | 'hints' | 'submissions';
const SUB_PAGE_SIZE = 15;

/**
 * SCR-11 Detail / ADM-010..ADM-018:
 * Comprehensive learner detail with lab progress, reflection notes (+ revision history),
 * hint unlock history, paginated flag submissions, role toggle (self-blocked),
 * disable+revoke, 2-step delete, and CSV export.
 */
export default function AdminUserDetailPage() {
  const { uid } = useParams<{ uid: string }>();
  const router = useRouter();
  const me = useApi<Me>('/me');
  const detail = useApi<AdminUserDetailResponse>(`/admin/users/${encodeURIComponent(uid)}`);

  const control = useApi<AdminUserControl>(`/admin/users/${encodeURIComponent(uid)}/control`);
  const openPlan = useSearchParams().get('tab') === 'plan';
  const [tab, setTab] = useState<DetailTab>(openPlan ? 'plan' : 'access');
  const [resetAllOpen, setResetAllOpen] = useState(false);
  const [subPage, setSubPage] = useState(1);
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [disableModalOpen, setDisableModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  if (detail.loading && !detail.data) return <Skeleton lines={6} />;
  if (detail.error) {
    return (
      <InlineError
        message={detail.error.message}
        onRetry={() => void detail.reload()}
        retryLabel="Thử lại"
      />
    );
  }
  if (!detail.data) return null;

  const { user, labs, submissions, notes, noteEntries, hintLevels, hintHistory = [] } = detail.data;
  const isSelf = me.data?.id === user.id;
  const solvedCount = labs.filter((l) => l.solved).length;
  const totalMinutes = Math.round(labs.reduce((sum, l) => sum + l.activeMinutes, 0));
  const targetRole = user.role === 'staff' ? 'student' : 'instructor';

  const subTotalPages = Math.max(1, Math.ceil(submissions.length / SUB_PAGE_SIZE));
  const safeSubPage = Math.min(subPage, subTotalPages);
  const pagedSubs = submissions.slice(
    (safeSubPage - 1) * SUB_PAGE_SIZE,
    safeSubPage * SUB_PAGE_SIZE,
  );

  async function handleRoleChange() {
    setBusy(true);
    setNotice(null);
    try {
      await api(`/admin/users/${encodeURIComponent(user.id)}/role`, {
        method: 'PATCH',
        body: { role: targetRole },
      });
      setRoleModalOpen(false);
      setNotice({
        tone: 'ok',
        text: `Đã đổi vai trò thành ${targetRole === 'instructor' ? 'Quản trị (staff)' : 'Học viên'} và ghi vào nhật ký.`,
      });
      await detail.reload();
    } catch (e) {
      setNotice({ tone: 'err', text: (e as ApiError).message });
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleDisable() {
    setBusy(true);
    setNotice(null);
    const nextDisabled = !user.disabled;
    try {
      const res = await api<{ revokedSessions?: number }>(
        `/admin/users/${encodeURIComponent(user.id)}/disable`,
        {
          method: 'POST',
          body: { disabled: nextDisabled },
        },
      );
      setDisableModalOpen(false);
      setNotice({
        tone: 'ok',
        text: nextDisabled
          ? `Đã khóa tài khoản. Đã kết thúc ${res.revokedSessions ?? 0} phiên đăng nhập và thu hồi mọi token.`
          : 'Đã mở lại tài khoản. Học viên đăng nhập lại được và tiến độ vẫn còn.',
      });
      await detail.reload();
    } catch (e) {
      setNotice({ tone: 'err', text: (e as ApiError).message });
    } finally {
      setBusy(false);
    }
  }

  const reloadAll = () => Promise.all([detail.reload(), control.reload()]);

  async function changeProgress(labId: string, action: 'reset' | 'solve' | 'unsolve') {
    setBusy(true);
    setNotice(null);
    try {
      const res = await api<{ certificatesUsingLab: string[] }>(
        `/admin/users/${encodeURIComponent(user.id)}/progress/${encodeURIComponent(labId)}`,
        { method: 'PATCH', body: { action } },
      );
      const what = {
        reset: 'đã được đặt lại',
        solve: 'được đánh dấu đã giải',
        unsolve: 'được đánh dấu chưa giải',
      }[action];
      setNotice({
        tone: 'ok',
        text:
          `${labId} ${what}.` +
          (res.certificatesUsingLab.length
            ? ` Chứng chỉ ${res.certificatesUsingLab.join(', ')} vẫn tính lab này; hãy thu hồi nếu không còn phù hợp.`
            : ''),
      });
      await reloadAll();
    } catch (e) {
      setNotice({ tone: 'err', text: (e as ApiError).message });
    } finally {
      setBusy(false);
    }
  }

  async function handleResetAll() {
    setBusy(true);
    setNotice(null);
    try {
      const res = await api<{ reset: number }>(
        `/admin/users/${encodeURIComponent(user.id)}/progress/reset-all`,
        { method: 'POST', body: { confirm: user.id } },
      );
      setNotice({ tone: 'ok', text: `Đã đặt lại tiến độ của ${res.reset} lab.` });
      await reloadAll();
    } catch (e) {
      setNotice({ tone: 'err', text: (e as ApiError).message });
    } finally {
      setResetAllOpen(false);
      setBusy(false);
    }
  }

  async function handleDeleteUser() {
    if (deleteConfirmText.trim() !== user.id) return;
    setBusy(true);
    setNotice(null);
    try {
      await api(`/admin/users/${encodeURIComponent(user.id)}`, { method: 'DELETE' });
      router.replace('/admin/users');
    } catch (e) {
      setNotice({ tone: 'err', text: (e as ApiError).message });
      setBusy(false);
    }
  }

  const labIdsWithNotes = Array.from(
    new Set([...Object.keys(notes ?? {}), ...Object.keys(noteEntries ?? {})]),
  );

  return (
    <section aria-labelledby="adm-u-title" className="stack">
      <div className="page-head">
        <div>
          <Link href="/admin/users" className="link small">
            ← Về danh sách học viên
          </Link>
          <h1 id="adm-u-title" className="h-page" style={{ marginTop: 6 }}>
            {user.name} <code className="small muted">({user.id})</code>
          </h1>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
            <Badge
              label={user.role === 'staff' ? 'Quản trị (staff)' : 'Học viên'}
              tone={user.role === 'staff' ? 'warning' : 'neutral'}
            />
            <Badge
              label={user.disabled ? 'Bị khóa' : 'Đang hoạt động'}
              tone={user.disabled ? 'danger' : 'success'}
            />
            {control.data && (
              <>
                <Badge label={`Gói ${vi(control.data.plan.effectivePlan)}`} />
                <span className="small muted">
                  Đăng nhập bằng: {control.data.signInMethods.map(vi).join(', ') || 'Mã mời'} ·
                </span>
              </>
            )}
            {user.handle && <span className="small muted">@{user.handle}</span>}
            {user.organization && <span className="small muted">· {user.organization}</span>}
            {user.lastLoginAt && (
              <span className="small muted">
                · Đăng nhập gần nhất: {new Date(user.lastLoginAt).toLocaleString('vi-VN')}
              </span>
            )}
          </div>
        </div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <a
            href={`/api/admin/users/${encodeURIComponent(user.id)}/export.csv`}
            className="btn btn-secondary"
            download
          >
            Xuất CSV
          </a>
          <Button variant="secondary" onClick={() => setTab('plan')}>
            Đổi gói
          </Button>
          <Button
            variant="secondary"
            disabled={isSelf || busy}
            onClick={() => setRoleModalOpen(true)}
            title={isSelf ? 'Không thể tự đổi vai trò của mình' : undefined}
          >
            {user.role === 'staff' ? 'Hạ xuống học viên' : 'Nâng lên quản trị'}
          </Button>
          <button
            type="button"
            className={user.disabled ? 'btn btn-primary' : 'btn btn-danger'}
            disabled={isSelf || busy}
            onClick={() => setDisableModalOpen(true)}
            title={isSelf ? 'Không thể tự khóa tài khoản của mình' : undefined}
          >
            {user.disabled ? 'Mở khóa tài khoản' : 'Khóa tài khoản'}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={isSelf || busy}
            onClick={() => {
              setDeleteConfirmText('');
              setDeleteModalOpen(true);
            }}
          >
            Xóa tài khoản
          </button>
        </div>
      </div>

      {isSelf && (
        <div className="notice">
          Đây là tài khoản của bạn. Để an toàn, bạn không thể tự đổi vai trò, tự khóa hay tự xóa.
        </div>
      )}

      {notice && (
        <div className={notice.tone === 'err' ? 'notice err' : 'notice'} role="status">
          {notice.text}
        </div>
      )}

      <div className="grid-4">
        <Card>
          <div className="muted small">Lab đã giải</div>
          <strong>
            {solvedCount}/{labs.length}
          </strong>
        </Card>
        <Card>
          <div className="muted small">Thời gian học</div>
          <strong>{totalMinutes} phút</strong>
        </Card>
        <Card>
          <div className="muted small">Ghi chú</div>
          <strong>{labIdsWithNotes.length} lab</strong>
        </Card>
        <Card>
          <div className="muted small">Lần nộp flag</div>
          <strong>{detail.data.totalSubmissions ?? submissions.length}</strong>
        </Card>
      </div>

      <div className="admin-tabs" role="tablist" aria-label="Các mục của học viên">
        {(
          [
            ['access', 'Tài khoản và truy cập'],
            ['plan', 'Gói và bài thi'],
            ['certificates', `Chứng chỉ (${control.data?.certificates.length ?? 0})`],
            ['labs', `Tiến độ lab (${labs.length})`],
            ['notes', `Ghi chú (${labIdsWithNotes.length})`],
            ['hints', `Lịch sử gợi ý (${hintHistory.length})`],
            ['submissions', `Lần nộp flag (${submissions.length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`btn ${tab === id ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {(tab === 'access' || tab === 'plan' || tab === 'certificates') &&
        (control.error ? (
          <InlineError message={control.error.message} onRetry={() => void control.reload()} />
        ) : !control.data ? (
          <Skeleton lines={4} />
        ) : tab === 'access' ? (
          <AccessPanel data={control.data} reload={reloadAll} />
        ) : tab === 'plan' ? (
          <PlanPanel data={control.data} reload={reloadAll} />
        ) : (
          <CertificatesPanel data={control.data} reload={reloadAll} />
        ))}

      {tab === 'labs' && (
        <div className="row">
          <Button
            variant="danger"
            disabled={busy || !labs.some((l) => l.started || l.solved)}
            onClick={() => setResetAllOpen(true)}
          >
            Đặt lại toàn bộ tiến độ
          </Button>
        </div>
      )}
      {tab === 'labs' && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Chương</th>
                <th scope="col">Lab</th>
                <th scope="col">Trạng thái</th>
                <th scope="col">Mức gợi ý</th>
                <th scope="col">Lần nộp sai</th>
                <th scope="col">Phút học</th>
                <th scope="col">Giải lúc</th>
                <th scope="col">Thay đổi</th>
              </tr>
            </thead>
            <tbody>
              {labs.map((l) => {
                const lv = hintLevels[l.id];
                return (
                  <tr key={l.id}>
                    <td>C{l.chapter}</td>
                    <td>
                      <strong>{l.title}</strong>
                      <div className="small muted mono">{l.id}</div>
                    </td>
                    <td>
                      <Badge
                        label={l.solved ? 'Đã giải' : l.started ? 'Đang làm' : 'Chưa bắt đầu'}
                        tone={l.solved ? 'success' : l.started ? 'warning' : 'neutral'}
                      />
                    </td>
                    <td>{lv === -1 ? 'Capstone (không có)' : `L${lv ?? 0}`}</td>
                    <td>{l.wrongSubmits}</td>
                    <td>{Math.floor(l.activeMinutes)} phút</td>
                    <td className="small muted">
                      {l.solvedAt ? new Date(l.solvedAt).toLocaleString('vi-VN') : '—'}
                    </td>
                    <td>
                      <div className="row" style={{ gap: 6 }}>
                        <Button
                          variant="ghost"
                          disabled={busy}
                          onClick={() => void changeProgress(l.id, l.solved ? 'unsolve' : 'solve')}
                        >
                          {l.solved ? 'Đánh dấu chưa giải' : 'Đánh dấu đã giải'}
                        </Button>
                        {(l.started || l.solved) && (
                          <Button
                            variant="ghost"
                            disabled={busy}
                            onClick={() => void changeProgress(l.id, 'reset')}
                          >
                            Đặt lại
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'notes' && (
        <div className="stack">
          {labIdsWithNotes.length === 0 ? (
            <EmptyState title="Chưa có ghi chú" description="Học viên này chưa lưu ghi chú nào." />
          ) : (
            labIdsWithNotes.map((labId) => {
              const entries = noteEntries?.[labId];
              const legacy = notes?.[labId] ?? [];
              return (
                <section key={labId} className="panel">
                  <h3 className="h-panel" style={{ marginTop: 0 }}>
                    <code>{labId}</code>
                  </h3>
                  {entries && entries.length > 0 ? (
                    <div className="stack" style={{ gap: 12 }}>
                      {entries.map((entry) => (
                        <article
                          key={entry.id}
                          style={{
                            padding: 12,
                            border: '1px solid var(--line)',
                            borderRadius: 8,
                            background: 'var(--bg2)',
                          }}
                        >
                          <div className="row between" style={{ marginBottom: 6 }}>
                            <span className="small muted">
                              Tạo lúc: {new Date(entry.createdAt).toLocaleString('vi-VN')}
                            </span>
                            {entry.updatedAt !== entry.createdAt && (
                              <span className="small muted">
                                Sửa lúc: {new Date(entry.updatedAt).toLocaleString('vi-VN')}
                              </span>
                            )}
                          </div>
                          <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{entry.text}</p>
                          {entry.revisions.length > 1 && (
                            <details style={{ marginTop: 8 }}>
                              <summary className="small muted">
                                Lịch sử sửa ({entry.revisions.length} phiên bản)
                              </summary>
                              <ul className="stack" style={{ gap: 6, marginTop: 8 }}>
                                {entry.revisions.map((rev, idx) => (
                                  <li key={`${entry.id}_${idx}`} className="small">
                                    <span className="muted">
                                      {new Date(rev.ts).toLocaleString('vi-VN')}:
                                    </span>{' '}
                                    {rev.text}
                                  </li>
                                ))}
                              </ul>
                            </details>
                          )}
                        </article>
                      ))}
                    </div>
                  ) : (
                    <ul className="stack" style={{ gap: 8 }}>
                      {legacy.map((text, idx) => (
                        <li key={idx} style={{ whiteSpace: 'pre-wrap' }}>
                          {text}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })
          )}
        </div>
      )}

      {tab === 'hints' && (
        <>
          {hintHistory.length === 0 ? (
            <EmptyState
              title="Chưa mở gợi ý nào"
              description="Mức gợi ý, thời gian và lý do mở sẽ hiện ở đây."
            />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Thời gian</th>
                    <th scope="col">Lab</th>
                    <th scope="col">Mức đã mở</th>
                    <th scope="col">Lý do mở</th>
                  </tr>
                </thead>
                <tbody>
                  {hintHistory.map((h, idx) => (
                    <tr key={`${h.labId}_${h.level}_${h.ts}_${idx}`}>
                      <td className="small muted">{new Date(h.ts).toLocaleString('vi-VN')}</td>
                      <td className="mono small">{h.labId}</td>
                      <td>
                        <Badge
                          label={`Mức ${h.level}`}
                          tone={h.level >= 3 ? 'warning' : 'neutral'}
                        />
                      </td>
                      <td>{vi(h.reason)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {tab === 'submissions' && (
        <div className="stack">
          {pagedSubs.length === 0 ? (
            <EmptyState
              title="Chưa nộp flag nào"
              description="Các lần nộp flag và kết quả sẽ hiện ở đây."
            />
          ) : (
            <>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Thời gian</th>
                      <th scope="col">Lab</th>
                      <th scope="col">Kết quả</th>
                      <th scope="col">Ghi chú khi sai</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedSubs.map((s, idx) => (
                      <tr key={`${s.ts}_${idx}`}>
                        <td className="small muted">{new Date(s.ts).toLocaleString('vi-VN')}</td>
                        <td className="mono small">{s.labId}</td>
                        <td>
                          <Badge
                            label={s.correct ? 'Đúng' : 'Sai'}
                            tone={s.correct ? 'success' : 'neutral'}
                          />
                        </td>
                        <td className="small muted">
                          {s.mismatchReason ? vi(s.mismatchReason) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination page={safeSubPage} totalPages={subTotalPages} onPageChange={setSubPage} />
            </>
          )}
        </div>
      )}

      <ConfirmDialog
        open={resetAllOpen}
        title={`Đặt lại toàn bộ tiến độ của ${user.name}?`}
        description="Lab đã giải, mức gợi ý, số lần nộp sai và thời gian học đều về 0."
        bullets={[
          'Chứng chỉ, ghi chú và lịch sử nộp vẫn được giữ.',
          'Giá trị cũ được lưu trong nhật ký.',
        ]}
        confirmLabel="Đặt lại toàn bộ tiến độ"
        tone="danger"
        busy={busy}
        onConfirm={() => void handleResetAll()}
        onCancel={() => setResetAllOpen(false)}
      />

      {/* ADM-015: Role change confirmation */}
      <ConfirmDialog
        open={roleModalOpen}
        title={`Đổi vai trò của ${user.name}?`}
        description={`Bạn đang đổi ${user.id} từ ${user.role} thành ${targetRole}.`}
        bullets={[
          'Quyền trên Firebase và trên web được cập nhật ngay.',
          'Token cũ bị thu hồi để vai trò mới có hiệu lực ở lần tải sau.',
          'Được ghi vào nhật ký.',
        ]}
        confirmLabel={targetRole === 'instructor' ? 'Nâng lên quản trị' : 'Đổi thành học viên'}
        tone="primary"
        busy={busy}
        onConfirm={() => void handleRoleChange()}
        onCancel={() => setRoleModalOpen(false)}
      />

      {/* ADM-016: Disable / Re-enable confirmation */}
      <ConfirmDialog
        open={disableModalOpen}
        title={user.disabled ? `Mở lại ${user.name}?` : `Khóa ${user.name} và đăng xuất?`}
        description={
          user.disabled
            ? `Mở lại ${user.id} cho phép học viên đăng nhập lại. Tiến độ và ghi chú cũ vẫn còn nguyên.`
            : `Khóa ${user.id} sẽ chặn truy cập ngay, kết thúc mọi phiên đăng nhập và thu hồi token.`
        }
        bullets={
          user.disabled
            ? ['Lab đã giải và ghi chú vẫn được giữ.', 'Học viên phải đăng nhập lại.']
            : [
                'Mọi phiên đăng nhập và token Firebase bị thu hồi ngay.',
                'Không đăng nhập được bằng mạng xã hội hay mã mời khi đang bị khóa.',
                'Tiến độ vẫn được giữ và dùng lại được khi mở lại tài khoản.',
              ]
        }
        confirmLabel={user.disabled ? 'Mở khóa tài khoản' : 'Khóa tài khoản'}
        tone={user.disabled ? 'primary' : 'danger'}
        busy={busy}
        onConfirm={() => void handleToggleDisable()}
        onCancel={() => setDisableModalOpen(false)}
      />

      {/* ADM-017: Two-step permanent account deletion */}
      <Modal
        open={deleteModalOpen}
        title={`Xóa vĩnh viễn ${user.name}?`}
        onClose={() => setDeleteModalOpen(false)}
      >
        <p style={{ margin: 0 }}>
          Thao tác này xóa vĩnh viễn tài khoản và mọi dữ liệu học tập liên quan. Không thể hoàn tác.
        </p>
        <ul className="checks">
          <li>Toàn bộ tiến độ lab, thời gian học và chứng chỉ</li>
          <li>Toàn bộ ghi chú và lịch sử sửa</li>
          <li>Toàn bộ lần nộp flag, phiên đăng nhập, API token và tài khoản liên kết</li>
        </ul>
        <TextInput
          id="confirm-delete-uid"
          label={`Nhập "${user.id}" để xác nhận xóa vĩnh viễn`}
          placeholder={user.id}
          value={deleteConfirmText}
          onChange={(e) => setDeleteConfirmText(e.target.value)}
        />
        <div className="modal-foot">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setDeleteModalOpen(false)}
            disabled={busy}
          >
            Hủy
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={busy || deleteConfirmText.trim() !== user.id}
            onClick={() => void handleDeleteUser()}
          >
            {busy ? 'Đang xóa…' : 'Xóa vĩnh viễn tài khoản'}
          </button>
        </div>
      </Modal>
    </section>
  );
}
