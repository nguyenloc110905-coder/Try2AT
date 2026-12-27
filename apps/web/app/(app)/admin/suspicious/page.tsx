'use client';
import PageTitle from '@/components/PageTitle';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import Badge from '../../../../components/Badge';
import Button from '../../../../components/Button';
import EmptyState from '../../../../components/EmptyState';
import InlineError from '../../../../components/InlineError';
import Modal from '../../../../components/Modal';
import Pagination from '../../../../components/Pagination';
import Select from '../../../../components/Select';
import Skeleton from '../../../../components/Skeleton';
import TextArea from '../../../../components/TextArea';
import type {
  AdminSuspiciousDetailResponse,
  AdminSuspiciousItem,
} from '../../../../lib/admin-types';
import { ApiError, api } from '../../../../lib/api';
import { useApi } from '../../../../lib/use-api';

type StatusFilter = 'all' | 'open' | 'reviewed' | 'dismissed' | 'confirmed';
const PAGE_SIZE = 15;

const STATUS_META: Record<
  NonNullable<AdminSuspiciousItem['status']>,
  { label: string; tone: 'warning' | 'success' | 'neutral' }
> = {
  pending: { label: 'Chưa xử lý', tone: 'warning' },
  reviewed: { label: 'Đã xem xét', tone: 'success' },
  dismissed: { label: 'Đã bỏ qua (bình thường)', tone: 'neutral' },
  confirmed: { label: 'Đã xác nhận, cần trao đổi', tone: 'warning' },
};

/**
 * SCR-12 / ADM-024..ADM-028:
 * Neutral Verification & Integrity Review Queue.
 * - Uses strictly neutral, non-accusatory wording everywhere (ADM-027).
 * - Never executes any automated punitive action (ADM-028).
 * - Side-by-side context modal shows both accounts' submission history (ADM-025).
 * - Resolve modal requires a neutral resolution note and persists to reviewQueue & audit_logs (ADM-026).
 */
export default function AdminSuspiciousPage() {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [page, setPage] = useState(1);

  const queryPath =
    statusFilter === 'all'
      ? '/admin/suspicious'
      : `/admin/suspicious?status=${encodeURIComponent(statusFilter)}`;
  const queue = useApi<AdminSuspiciousItem[]>(queryPath);

  const [detailData, setDetailData] = useState<AdminSuspiciousDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);

  const [resolveTarget, setResolveTarget] = useState<AdminSuspiciousItem | null>(null);
  const [resolveStatus, setResolveStatus] = useState<'reviewed' | 'dismissed' | 'confirmed'>(
    'reviewed',
  );
  const [resolutionNote, setResolutionNote] = useState('');
  const [resolveBusy, setResolveBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const rows = useMemo(() => queue.data ?? [], [queue.data]);
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  async function openDetail(item: AdminSuspiciousItem) {
    if (!item.id) return;
    setDetailOpen(true);
    setDetailLoading(true);
    setDetailData(null);
    try {
      const res = await api<AdminSuspiciousDetailResponse>(
        `/admin/suspicious/${encodeURIComponent(item.id)}`,
      );
      setDetailData(res);
    } catch (e) {
      setNotice({ tone: 'err', text: (e as ApiError).message });
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  }

  function openResolveModal(item: AdminSuspiciousItem) {
    setResolveTarget(item);
    setResolveStatus('reviewed');
    setResolutionNote(item.resolutionNote ?? '');
    setNotice(null);
  }

  async function handleResolveSubmit() {
    if (!resolveTarget?.id || !resolutionNote.trim()) return;
    setResolveBusy(true);
    setNotice(null);
    try {
      await api(`/admin/suspicious/${encodeURIComponent(resolveTarget.id)}`, {
        method: 'PATCH',
        body: {
          status: resolveStatus,
          resolutionNote: resolutionNote.trim(),
        },
      });
      setResolveTarget(null);
      setResolutionNote('');
      setNotice({
        tone: 'ok',
        text: 'Đã lưu ghi chú xem xét và ghi vào nhật ký.',
      });
      await queue.reload();
    } catch (e) {
      setNotice({ tone: 'err', text: (e as ApiError).message });
    } finally {
      setResolveBusy(false);
    }
  }

  if (queue.loading && !queue.data) return <Skeleton lines={5} />;
  if (queue.error) {
    return (
      <InlineError
        message={queue.error.message}
        onRetry={() => void queue.reload()}
        retryLabel="Thử lại"
      />
    );
  }

  return (
    <section aria-labelledby="adm-review-title" className="stack">
      <div className="page-head">
        <div>
          <PageTitle id="adm-review-title" className="h-page" text="Danh sách cần xem xét" />
          <p className="muted small" style={{ margin: '4px 0 0' }}>
            Các tín hiệu kỹ thuật cần người quản trị xem lại bối cảnh.
          </p>
        </div>
      </div>

      {/* ADM-027 & ADM-028: Explicit neutral wording & zero automated penalty invariant */}
      <div className="notice" role="note">
        <strong>Chỉ để con người xem xét, không tự động xử phạt:</strong> Tín hiệu ở đây (như flag
        trùng giữa hai tài khoản hoặc giải nhanh khác thường) chỉ để tham khảo. Học viên làm theo
        cặp hoặc dùng chung máy cũng thường tạo tín hiệu tương tự. Hãy xem dòng thời gian và trao
        đổi trực tiếp với học viên trước khi kết luận.
      </div>

      {notice && (
        <div className={notice.tone === 'err' ? 'notice err' : 'notice'} role="status">
          {notice.text}
        </div>
      )}

      <div className="filters">
        <Select
          id="review-status-filter"
          label="Trạng thái"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as StatusFilter);
            setPage(1);
          }}
          options={[
            { value: 'all', label: 'Tất cả trạng thái' },
            { value: 'open', label: 'Chưa xử lý' },
            { value: 'reviewed', label: 'Đã xem xét' },
            { value: 'dismissed', label: 'Đã bỏ qua' },
            { value: 'confirmed', label: 'Đã xác nhận, cần trao đổi' },
          ]}
        />
      </div>

      {pageRows.length === 0 ? (
        <EmptyState
          title="Không có mục nào"
          description="Không có tín hiệu nào khớp trạng thái đang chọn."
        />
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Thời gian</th>
                <th scope="col">Lab</th>
                <th scope="col">Người nộp</th>
                <th scope="col">Tài khoản liên quan</th>
                <th scope="col">Nội dung tín hiệu</th>
                <th scope="col">Trạng thái</th>
                <th scope="col">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((item, idx) => {
                const st = item.status ?? 'pending';
                const meta = STATUS_META[st] ?? STATUS_META.pending;
                const key = item.id ?? `${item.uid}_${item.labId}_${item.ts}_${idx}`;
                return (
                  <tr key={key}>
                    <td className="small muted">{new Date(item.ts).toLocaleString('vi-VN')}</td>
                    <td className="mono small">{item.labId}</td>
                    <td>
                      <Link href={`/admin/users/${encodeURIComponent(item.uid)}`} className="link">
                        {item.submitter}
                      </Link>
                      <div className="small muted mono">{item.uid}</div>
                    </td>
                    <td>
                      {item.ownerUid ? (
                        <>
                          <Link
                            href={`/admin/users/${encodeURIComponent(item.ownerUid)}`}
                            className="link"
                          >
                            {item.owner || item.ownerUid}
                          </Link>
                          <div className="small muted mono">{item.ownerUid}</div>
                        </>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td>
                      <div>{item.summary ?? 'Tín hiệu kỹ thuật, cần xem xét'}</div>
                      {item.signals && item.signals.length > 1 && (
                        <span className="small muted">{item.signals.length} tín hiệu gộp lại</span>
                      )}
                      {item.resolutionNote && (
                        <div className="small muted" style={{ marginTop: 4 }}>
                          Ghi chú: {item.resolutionNote}
                        </div>
                      )}
                    </td>
                    <td>
                      <Badge label={meta.label} tone={meta.tone} />
                      {item.resolvedBy && (
                        <div className="small muted" style={{ marginTop: 4 }}>
                          Bởi {item.resolvedBy}
                          {item.resolvedAt
                            ? ` · ${new Date(item.resolvedAt).toLocaleString('vi-VN')}`
                            : ''}
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                        {item.id && (
                          <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() => void openDetail(item)}
                          >
                            Xem bối cảnh
                          </button>
                        )}
                        {item.id && (
                          <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => openResolveModal(item)}
                          >
                            {st === 'pending' ? 'Xử lý' : 'Sửa ghi chú'}
                          </button>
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

      <Pagination page={safePage} totalPages={totalPages} onPageChange={setPage} />

      {/* ADM-025: Side-by-side metadata & submission timeline modal */}
      <Modal open={detailOpen} title="So sánh hai tài khoản" onClose={() => setDetailOpen(false)}>
        {detailLoading ? (
          <Skeleton lines={4} />
        ) : detailData ? (
          <div className="stack" style={{ gap: 12 }}>
            <div className="notice">
              <strong>Tín hiệu:</strong> {detailData.review.summary}
              <div className="small muted" style={{ marginTop: 4 }}>
                Lab: <code>{detailData.review.labId}</code> · Ghi nhận:{' '}
                {new Date(detailData.review.ts).toLocaleString('vi-VN')}
              </div>
            </div>

            <div className="side-by-side">
              <div className="panel" style={{ padding: 12 }}>
                <h3 style={{ margin: '0 0 6px', fontSize: '0.95rem' }}>
                  Người nộp: {detailData.review.submitter}
                </h3>
                <div className="small muted mono" style={{ marginBottom: 8 }}>
                  {detailData.review.uid}
                </div>
                {detailData.submitterSubmissions.length === 0 ? (
                  <p className="small muted">Chưa có lần nộp nào cho lab này.</p>
                ) : (
                  <ul className="stack" style={{ gap: 4 }}>
                    {detailData.submitterSubmissions.slice(0, 8).map((s, i) => (
                      <li key={i} className="small">
                        <Badge
                          label={s.correct ? 'Đúng' : 'Sai'}
                          tone={s.correct ? 'success' : 'neutral'}
                        />{' '}
                        <span className="muted">{new Date(s.ts).toLocaleString('vi-VN')}</span>
                        {s.mismatchReason ? ` (${s.mismatchReason})` : ''}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="panel" style={{ padding: 12 }}>
                <h3 style={{ margin: '0 0 6px', fontSize: '0.95rem' }}>
                  Chủ của flag: {detailData.review.owner || 'N/A'}
                </h3>
                <div className="small muted mono" style={{ marginBottom: 8 }}>
                  {detailData.review.ownerUid || '—'}
                </div>
                {!detailData.review.ownerUid ? (
                  <p className="small muted">Tín hiệu chỉ liên quan một tài khoản.</p>
                ) : detailData.ownerSubmissions.length === 0 ? (
                  <p className="small muted">Chưa có lần nộp nào cho lab này.</p>
                ) : (
                  <ul className="stack" style={{ gap: 4 }}>
                    {detailData.ownerSubmissions.slice(0, 8).map((s, i) => (
                      <li key={i} className="small">
                        <Badge
                          label={s.correct ? 'Đúng' : 'Sai'}
                          tone={s.correct ? 'success' : 'neutral'}
                        />{' '}
                        <span className="muted">{new Date(s.ts).toLocaleString('vi-VN')}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="modal-foot">
              <Button variant="secondary" onClick={() => setDetailOpen(false)}>
                Đóng
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  const rev = detailData.review;
                  setDetailOpen(false);
                  openResolveModal(rev);
                }}
              >
                Ghi kết quả xem xét
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* ADM-026: Resolve modal with required neutral resolution note */}
      <Modal
        open={Boolean(resolveTarget)}
        title="Ghi kết quả xem xét"
        onClose={() => setResolveTarget(null)}
      >
        <p className="small muted" style={{ margin: 0 }}>
          Lab: <code>{resolveTarget?.labId}</code> · Người nộp:{' '}
          <strong>{resolveTarget?.submitter}</strong>
        </p>
        <Select
          id="resolve-status-select"
          label="Kết quả"
          value={resolveStatus}
          onChange={(e) =>
            setResolveStatus(e.target.value as 'reviewed' | 'dismissed' | 'confirmed')
          }
          options={[
            { value: 'reviewed', label: 'Đã xem xét, đã ghi bối cảnh' },
            {
              value: 'dismissed',
              label: 'Bỏ qua, bình thường (ví dụ làm theo cặp, dùng chung máy)',
            },
            { value: 'confirmed', label: 'Xác nhận, đã trao đổi với học viên' },
          ]}
        />
        <TextArea
          id="resolve-note-input"
          label="Ghi chú kết quả (bắt buộc)"
          rows={4}
          placeholder="Ghi lại điều quan sát được và nội dung trao đổi với học viên…"
          value={resolutionNote}
          onChange={(e) => setResolutionNote(e.target.value)}
        />
        <div className="modal-foot">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setResolveTarget(null)}
            disabled={resolveBusy}
          >
            Hủy
          </button>
          <Button
            variant="primary"
            disabled={resolveBusy || resolutionNote.trim().length < 3}
            onClick={() => void handleResolveSubmit()}
          >
            {resolveBusy ? 'Đang lưu…' : 'Lưu kết quả'}
          </Button>
        </div>
      </Modal>
    </section>
  );
}
