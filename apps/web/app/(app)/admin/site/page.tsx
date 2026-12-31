'use client';
import { useState, type FormEvent } from 'react';
import Notice from '@/components/admin/Notice';
import { useAdminAction } from '@/components/admin/use-admin-action';
import Badge from '@/components/Badge';
import Button from '@/components/Button';
import InlineError from '@/components/InlineError';
import PageTitle from '@/components/PageTitle';
import Select from '@/components/Select';
import Skeleton from '@/components/Skeleton';
import TextInput from '@/components/TextInput';
import type { AdminSiteResponse, SiteFeature } from '@/lib/admin-control-types';
import { api } from '@/lib/api';
import { useApi } from '@/lib/use-api';

type Mode = 'off' | 'banner' | 'lock';
type MaintenanceDraft = { mode: Mode; message: string; eta: string };

const FEATURE: Record<SiteFeature, { title: string; effect: string }> = {
  signups: {
    title: 'Đăng ký mới',
    effect: 'Không nhận tài khoản mới. Học viên cũ và mã mời vẫn dùng được.',
  },
  labLaunch: {
    title: 'Mở lab',
    effect: 'Không mở hoặc đặt lại được lab nào. Lab đang chạy vẫn tiếp tục đến khi hết giờ.',
  },
  flagSubmit: { title: 'Nộp flag', effect: 'Không nhận flag.' },
  exams: {
    title: 'Bắt đầu bài thi',
    effect: 'Không bắt đầu được bài thi mới. Bài đang thi vẫn tiếp tục.',
  },
  billing: {
    title: 'Mua gói',
    effect: 'Đóng nút nâng cấp và mua lượt thi. Gói đang có vẫn dùng được.',
  },
  community: { title: 'Đăng bài cộng đồng', effect: 'Không nhận bài viết và lượt bình chọn.' },
};

const MODE_LABEL: Record<Mode, string> = {
  off: 'Đang mở',
  banner: 'Mở, có thông báo',
  lock: 'Đã khóa',
};

export default function AdminSitePage() {
  const { data, loading, error, reload } = useApi<AdminSiteResponse>('/admin/site');
  const { busy, notice, run } = useAdminAction(reload);
  const [draft, setDraft] = useState<MaintenanceDraft | null>(null);

  if (loading && !data) return <Skeleton lines={6} />;
  if (error) return <InlineError message={error.message} onRetry={() => void reload()} />;
  if (!data) return null;
  const live: Mode = data.maintenance.enabled ? (data.maintenance.mode ?? 'banner') : 'off';
  const saved: MaintenanceDraft = {
    mode: live,
    message: data.maintenance.message,
    eta: data.maintenance.eta ?? '',
  };
  const { mode, message, eta } = draft ?? saved;
  function editDraft(change: Partial<MaintenanceDraft>) {
    setDraft((current) => ({ ...(current ?? saved), ...change }));
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    const submitted = draft;
    const updated = await run(
      () =>
        api('/admin/maintenance', {
          method: 'POST',
          body: {
            enabled: mode !== 'off',
            ...(mode !== 'off' ? { mode } : {}),
            message: message.trim(),
            eta: eta.trim() || null,
          },
        }),
      'Đã lưu. Web thật cập nhật trong vòng một phút.',
    );
    if (updated) setDraft((current) => (current === submitted ? null : current));
  }

  return (
    <section aria-labelledby="site-title" className="stack">
      <div className="page-head">
        <PageTitle id="site-title" className="h-page" text="Điều khiển trang" />
      </div>
      <Notice notice={notice} />
      <div className="admin-grid-2">
        <section className="panel" aria-labelledby="site-maint">
          <div className="row between" style={{ marginBottom: 12 }}>
            <h2 id="site-maint" className="h-panel" style={{ margin: 0 }}>
              Bảo trì
            </h2>
            <Badge
              label={MODE_LABEL[live]}
              tone={live === 'lock' ? 'danger' : live === 'banner' ? 'warning' : 'success'}
            />
          </div>
          <form onSubmit={(event) => void save(event)} className="stack">
            <Select
              id="site-mode"
              label="Trạng thái trang"
              required
              value={mode}
              onChange={(e) => editDraft({ mode: e.target.value as Mode })}
              options={[
                { value: 'off', label: 'Đang mở' },
                { value: 'banner', label: 'Mở, hiện thông báo' },
                { value: 'lock', label: 'Khóa, chỉ quản trị vào được' },
              ]}
            />
            {mode === 'lock' && (
              <p className="small muted" style={{ margin: 0 }}>
                Học viên thấy trang bảo trì và không mở lab, nộp flag, thi hay vào tài khoản được.
                Lab đang mở vẫn chạy đến khi hết giờ. Kiểm tra chứng chỉ và xác nhận thanh toán vẫn
                hoạt động.
              </p>
            )}
            {mode !== 'off' && (
              <>
                <TextInput
                  id="site-msg"
                  label="Thông báo cho học viên"
                  maxLength={500}
                  value={message}
                  onChange={(e) => editDraft({ message: e.target.value })}
                />
                <TextInput
                  id="site-eta"
                  label="Dự kiến xong"
                  placeholder="ví dụ: 14:30 hôm nay"
                  maxLength={100}
                  value={eta}
                  onChange={(e) => editDraft({ eta: e.target.value })}
                />
              </>
            )}
            <div className="row">
              <Button
                type="submit"
                variant={mode === 'lock' ? 'danger' : 'primary'}
                disabled={busy || (mode === 'off' && live === 'off')}
              >
                {mode === 'lock' ? 'Khóa trang' : 'Lưu'}
              </Button>
              {draft && (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => setDraft(null)}
                >
                  Hủy bản nháp
                </Button>
              )}
            </div>
          </form>
        </section>

        <section className="panel" aria-labelledby="site-features">
          <h2 id="site-features" className="h-panel">
            Tính năng
          </h2>
          <ul className="labs">
            {data.features.map((f) => {
              const paused = data.paused.includes(f);
              return (
                <li key={f} className="lab-row">
                  <div>
                    <div className="row" style={{ gap: 8 }}>
                      <strong>{FEATURE[f].title}</strong>
                      <Badge
                        label={paused ? 'Đang tạm dừng' : 'Đang bật'}
                        tone={paused ? 'warning' : 'success'}
                      />
                    </div>
                    <p className="small muted" style={{ margin: '4px 0 0' }}>
                      Khi tạm dừng: {FEATURE[f].effect}
                    </p>
                  </div>
                  <Button
                    variant={paused ? 'primary' : 'secondary'}
                    disabled={busy}
                    aria-label={`${paused ? 'Bật lại' : 'Tạm dừng'} ${FEATURE[f].title.toLowerCase()}`}
                    onClick={() =>
                      void run(
                        () =>
                          api('/admin/site/features', {
                            method: 'PATCH',
                            body: { feature: f, paused: !paused },
                          }),
                        `${paused ? 'Đã bật lại' : 'Đã tạm dừng'}: ${FEATURE[f].title}. Web thật cập nhật trong vòng một phút.`,
                      )
                    }
                  >
                    {paused ? 'Bật lại' : 'Tạm dừng'}
                  </Button>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </section>
  );
}
