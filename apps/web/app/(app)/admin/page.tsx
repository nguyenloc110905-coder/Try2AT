'use client';
import PageTitle from '@/components/PageTitle';
import Link from 'next/link';
import { useState } from 'react';
import Badge from '../../../components/Badge';
import Card from '../../../components/Card';
import ConfirmDialog from '../../../components/ConfirmDialog';
import EmptyState from '../../../components/EmptyState';
import FailingLabsList from '../../../components/FailingLabsList';
import InlineError from '../../../components/InlineError';
import Skeleton from '../../../components/Skeleton';
import type { AdminOverviewResponse } from '../../../lib/admin-types';
import { IS_LOCAL_ADMIN } from '../../../lib/admin-surface';
import { ApiError, api } from '../../../lib/api';
import { useApi } from '../../../lib/use-api';
import { formatLastCheckedAt } from '../../../lib/lab-check-status';
import { vi } from '../../../lib/admin-vi';

const STATUS_BADGE: Record<string, { label: string; tone: 'warning' | 'success' | 'neutral' }> = {
  pending: { label: 'Cần xem xét', tone: 'warning' },
  reviewed: { label: 'Đã xem xét', tone: 'success' },
  dismissed: { label: 'Đã bỏ qua', tone: 'neutral' },
  confirmed: { label: 'Đã xác nhận', tone: 'warning' },
};

/**
 * SCR-10 / ADM-002 / ADM-004 / ADM-005 / ADM-006:
 * Admin & Instructor Command Center Overview Dashboard.
 */
export default function AdminOverviewPage() {
  const overview = useApi<AdminOverviewResponse>('/admin/overview');
  const [stopAllOpen, setStopAllOpen] = useState(false);
  const [stopAllBusy, setStopAllBusy] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    tone: 'ok' | 'err';
    text: string;
  } | null>(null);

  async function handleStopAllLabs() {
    setStopAllBusy(true);
    setFeedbackBanner(null);
    try {
      const res = await api<{ ok: boolean; stoppedCount: number }>('/admin/labs/stop-all', {
        method: 'POST',
        body: {},
      });
      setStopAllOpen(false);
      setFeedbackBanner({
        tone: 'ok',
        text: `Đã dừng khẩn cấp: ${res.stoppedCount} phiên lab đang chạy hoặc đang chờ đã dừng.`,
      });
      await overview.reload();
    } catch (e) {
      setFeedbackBanner({ tone: 'err', text: (e as ApiError).message });
    } finally {
      setStopAllBusy(false);
    }
  }

  if (overview.loading && !overview.data) return <Skeleton lines={6} />;
  if (overview.error) {
    return (
      <InlineError
        message={overview.error.message}
        onRetry={() => void overview.reload()}
        retryLabel="Thử lại"
      />
    );
  }
  const data = overview.data!;
  const m = data.metrics;
  const { health } = data;
  const checked = health.passing + health.failing;
  const healthLabel =
    health.failing > 0
      ? `${health.failing} lỗi`
      : checked === 0
        ? 'Chưa kiểm'
        : health.unverified > 0
          ? `${health.passing} đạt · ${health.unverified} chưa kiểm`
          : 'Tất cả đã đạt';
  const maxDaySolves = Math.max(1, ...data.cohortTimeline.map((d) => d.solves));

  return (
    <section aria-labelledby="adm-title" className="stack">
      <div className="page-head">
        <div>
          <p className="eyebrow">Trang quản trị</p>
          <PageTitle id="adm-title" className="h-page" text="Tổng quan hệ thống" />
        </div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <Link href="/admin/invites" className="btn btn-secondary">
            Mời học viên
          </Link>
          <Link href="/admin/labs" className="btn btn-secondary">
            Vận hành lab
          </Link>
          <Link href="/admin/audit" className="btn btn-ghost">
            Nhật ký →
          </Link>
        </div>
      </div>

      {feedbackBanner && (
        <div
          className={feedbackBanner.tone === 'err' ? 'notice err' : 'notice'}
          role="status"
          aria-live="polite"
        >
          {feedbackBanner.text}
        </div>
      )}

      {/* ADM-002: Platform health KPI cards */}
      <div className="grid-4" aria-label="Tình trạng hệ thống">
        <Card href="/admin/users">
          <div className="muted small">Học viên đang hoạt động</div>
          <strong>{m.activeStudents}</strong>
          <span className="muted small">
            {m.totalStudents} học viên · {m.disabledUsers} bị khóa
          </span>
        </Card>
        <Card href="/admin/labs">
          <div className="muted small">Lab đang mở và tỉ lệ giải</div>
          <strong>
            {m.publishedLabs}/{m.totalLabs}
          </strong>
          <span className="muted small">
            {Math.round(m.overallSolveRate * 100)}% tỉ lệ giải · {m.totalSolves} lượt giải
          </span>
        </Card>
        <Card href="/admin/labs">
          <div className="muted small">Phiên lab đang chạy</div>
          <strong>{IS_LOCAL_ADMIN ? '—' : m.runningInstances}</strong>
          <span className="muted small">
            {IS_LOCAL_ADMIN ? 'Không xem được từ máy này' : `${m.queuedInstances} đang chờ`} ·{' '}
            {checked === 0 ? 'Chưa kiểm' : `${checked}/${health.total} lab đã kiểm`}
          </span>
        </Card>
        <Card href="/admin/suspicious">
          <div className="muted small">Tín hiệu chờ xem xét</div>
          <strong>{m.pendingSuspicious}</strong>
          <span className="muted small">
            {m.pendingWriteups} bài viết · {m.unresolvedFeedback} góp ý chưa xử lý
          </span>
        </Card>
      </div>

      {/* Platform Emergency & Maintenance Controls */}
      <div className="admin-grid-2">
        <section className="panel" aria-labelledby="adm-maint-title">
          <div className="row between" style={{ marginBottom: 12 }}>
            <h2 id="adm-maint-title" className="h-panel" style={{ margin: 0 }}>
              Chế độ bảo trì
            </h2>
            <Badge
              label={
                !data.maintenance.enabled
                  ? 'Đang mở'
                  : data.maintenance.mode === 'lock'
                    ? 'Đã khóa'
                    : 'Đang hiện thông báo'
              }
              tone={
                !data.maintenance.enabled
                  ? 'success'
                  : data.maintenance.mode === 'lock'
                    ? 'danger'
                    : 'warning'
              }
            />
          </div>
          <p className="muted small" style={{ marginTop: 0 }}>
            {data.maintenance.enabled
              ? data.maintenance.message
              : 'Hiện thông báo, khóa trang, hoặc tạm dừng riêng từng phần: đăng ký, lab, bài thi, mua gói.'}
          </p>
          <Link href="/admin/site" className="btn btn-secondary">
            Mở điều khiển trang
          </Link>
        </section>

        <section className="panel" aria-labelledby="adm-ops-title">
          <div className="row between" style={{ marginBottom: 12 }}>
            <h2 id="adm-ops-title" className="h-panel" style={{ margin: 0 }}>
              Thao tác khẩn cấp và lối tắt
            </h2>
            <Badge
              label={healthLabel}
              tone={
                health.failing > 0
                  ? 'danger'
                  : health.unverified > 0 || checked === 0
                    ? 'neutral'
                    : 'success'
              }
            />
          </div>
          <p className="muted small">
            {checked}/{health.total} lab có kết quả · Kiểm lần cuối:{' '}
            {formatLastCheckedAt(health.latestCheckAt, 'vi-VN')}
          </p>
          {IS_LOCAL_ADMIN ? (
            <p className="muted small" style={{ marginTop: 0 }}>
              Lab đang chạy nằm trên máy chủ web thật nên không hiện ở đây. Muốn chặn lab mới, hãy
              tạm dừng “Mở lab” trong phần Điều khiển trang.
            </p>
          ) : (
            <>
              <p className="muted small" style={{ marginTop: 0 }}>
                Dừng ngay mọi phiên lab đang chạy và đang chờ khi có sự cố hoặc trong giờ thi. Tiến
                độ và ghi chú của học viên không bị ảnh hưởng.
              </p>
              <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => setStopAllOpen(true)}
                >
                  Dừng mọi lab đang chạy ({m.runningInstances + m.queuedInstances})
                </button>
                <Link href="/admin/labs" className="btn btn-secondary">
                  Xem các phiên đang chạy
                </Link>
              </div>
            </>
          )}
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <Link href="/admin/users" className="link small">
              Quản lý học viên →
            </Link>
            <Link href="/admin/suspicious" className="link small">
              Cần xem xét →
            </Link>
            <Link href="/admin/lab-checks" className="link small">
              Kết quả bộ kiểm →
            </Link>
            <Link href="/admin/stats" className="link small">
              Thống kê độ khó →
            </Link>
          </div>
        </section>
      </div>

      {/* ADM-006: Cohort Progress Over Time Chart */}
      <section className="panel" aria-labelledby="adm-cohort-title">
        <div className="row between" style={{ marginBottom: 8 }}>
          <div>
            <h2 id="adm-cohort-title" className="h-panel" style={{ margin: 0 }}>
              Số lab giải được (14 ngày gần nhất)
            </h2>
            <p className="muted small" style={{ margin: '4px 0 0' }}>
              Số lab cả lớp giải được mỗi ngày, để sớm thấy lúc tăng hoặc chậm lại.
            </p>
          </div>
          <span className="muted small">
            Tổng lượt giải: <strong>{data.cohortTimeline.reduce((s, d) => s + d.solves, 0)}</strong>
          </span>
        </div>
        <div className="cohort-chart" role="img" aria-label="Biểu đồ lượt giải trong 14 ngày">
          {data.cohortTimeline.map((pt) => {
            const pct = Math.round((pt.solves / maxDaySolves) * 100);
            return (
              <div
                key={pt.date}
                className="cohort-col"
                title={`${pt.date}: ${pt.solves} lượt giải, ${pt.launches} lượt mở lab, ${pt.activeLearners} học viên hoạt động`}
              >
                <span className="cohort-label">{pt.solves > 0 ? pt.solves : ''}</span>
                <div className="cohort-bar-track">
                  <div
                    className="cohort-bar-fill"
                    style={{ height: `${pt.solves > 0 ? Math.max(8, pct) : 2}%` }}
                  />
                </div>
                <span className="cohort-label">{pt.label}</span>
              </div>
            );
          })}
        </div>
      </section>

      <div className="admin-grid-2">
        {/* ADM-004: Latest 5 items in neutral verification queue */}
        <section className="panel" aria-labelledby="adm-recent-review-title">
          <div className="row between" style={{ marginBottom: 12 }}>
            <h2 id="adm-recent-review-title" className="h-panel" style={{ margin: 0 }}>
              Tín hiệu gần đây
            </h2>
            <Link href="/admin/suspicious" className="link small">
              Mở danh sách →
            </Link>
          </div>
          {data.recentSuspicious.length === 0 ? (
            <EmptyState
              title="Không có mục nào"
              description="Hiện không có tín hiệu nào cần xem xét."
            />
          ) : (
            <ul className="labs">
              {data.recentSuspicious.map((item) => {
                const badge = STATUS_BADGE[item.status] ?? STATUS_BADGE.pending;
                return (
                  <li key={item.id} className="lab-row">
                    <div>
                      <div className="row" style={{ gap: 6, alignItems: 'center' }}>
                        <strong>{item.submitter}</strong>
                        <code className="small muted">{item.labId}</code>
                        <Badge label={badge.label} tone={badge.tone} />
                      </div>
                      <p className="small muted" style={{ margin: '4px 0 0' }}>
                        {vi(item.summary)}
                      </p>
                      <span className="small muted">
                        {new Date(item.ts).toLocaleString('vi-VN')}
                        {item.owner ? ` · Tài khoản liên quan: ${item.owner}` : ''}
                      </span>
                    </div>
                    <Link href="/admin/suspicious" className="link-arrow">
                      Xem →
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* ADM-005: Labs with highest L3 hint unlock rate */}
        <section className="panel" aria-labelledby="adm-l3-title">
          <div className="row between" style={{ marginBottom: 12 }}>
            <h2 id="adm-l3-title" className="h-panel" style={{ margin: 0 }}>
              Lab bị mở gợi ý L3 nhiều nhất
            </h2>
            <Link href="/admin/labs" className="link small">
              Tất cả lab →
            </Link>
          </div>
          <p className="muted small" style={{ marginTop: 0 }}>
            Tỉ lệ L3 cao cho thấy đề lab có thể chưa rõ hoặc khó hơn dự định.
          </p>
          {data.highL3Labs.length === 0 ? (
            <EmptyState
              title="Chưa có dữ liệu gợi ý"
              description="Dữ liệu xuất hiện khi học viên bắt đầu làm lab có gợi ý."
            />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Lab</th>
                    <th scope="col">Đã bắt đầu</th>
                    <th scope="col">Mức TB</th>
                    <th scope="col">Tỉ lệ L3</th>
                  </tr>
                </thead>
                <tbody>
                  {data.highL3Labs.slice(0, 6).map((lab) => (
                    <tr key={lab.labId}>
                      <td>
                        <strong>C{lab.chapter}</strong> · {lab.title}
                      </td>
                      <td>{lab.startedCount}</td>
                      <td>L{lab.avgHintLevel}</td>
                      <td>
                        <Badge
                          label={`${Math.round(lab.l3Rate * 100)}%`}
                          tone={lab.highL3Alert ? 'warning' : 'neutral'}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* ADM-003: Failing verifiers list */}
      <FailingLabsList />

      <ConfirmDialog
        open={stopAllOpen}
        title="Dừng mọi phiên lab đang chạy?"
        description="Thao tác khẩn cấp này dừng ngay mọi phiên lab đang chạy và đang chờ của tất cả học viên."
        bullets={[
          `Phiên đang chạy: ${m.runningInstances}`,
          `Phiên đang chờ: ${m.queuedInstances}`,
          'Flag đã giải, tiến độ và ghi chú của học viên vẫn được giữ.',
          'Thao tác được ghi vào nhật ký.',
        ]}
        confirmLabel="Dừng mọi lab"
        cancelLabel="Hủy"
        tone="danger"
        busy={stopAllBusy}
        onConfirm={() => void handleStopAllLabs()}
        onCancel={() => setStopAllOpen(false)}
      />
    </section>
  );
}
