'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import Badge from '../../../components/Badge';
import DataTable, { type DataColumn } from '../../../components/DataTable';
import EmptyState from '../../../components/EmptyState';
import InlineError from '../../../components/InlineError';
import ProgressBar from '../../../components/ProgressBar';
import Skeleton from '../../../components/Skeleton';
import { ApiError, api } from '../../../lib/api';
import type { Me } from '../../../lib/types';
import { useApi } from '../../../lib/use-api';

interface MyLabRow {
  id: string;
  chapter: number;
  title: string;
  solved: boolean;
  started: boolean;
  activeMinutes: number;
  wrongSubmits: number;
}
interface MyProgress {
  uid: string;
  labs: MyLabRow[];
}

/** PAG-053: Trang hồ sơ người dùng và bảng tiến độ cá nhân. */
export default function ProfilePage() {
  const router = useRouter();
  const me = useApi<Me>('/me');
  const prog = useApi<MyProgress>('/me/progress');
  const [nameInput, setNameInput] = useState('');
  const [renameBusy, setRenameBusy] = useState(false);
  const [renameMsg, setRenameMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [actionErr, setActionErr] = useState('');

  useEffect(() => {
    if (me.data?.name) setNameInput(me.data.name);
  }, [me.data?.name]);

  if (me.loading || prog.loading) return <Skeleton lines={5} />;
  if (me.error || prog.error) return <InlineError message={(me.error ?? prog.error)!.message} />;
  if (!me.data) return null;

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = nameInput.trim();
    if (!cleaned) {
      setRenameMsg({ kind: 'err', text: 'Tên hiển thị không được để trống.' });
      return;
    }
    setRenameBusy(true);
    setRenameMsg(null);
    try {
      await api<Me>('/me', { method: 'PATCH', body: { name: cleaned } });
      await me.reload();
      window.dispatchEvent(new Event('try2at:me-updated'));
      setRenameMsg({ kind: 'ok', text: 'Đã cập nhật tên hiển thị.' });
    } catch (err) {
      setRenameMsg({ kind: 'err', text: (err as ApiError).message });
    } finally {
      setRenameBusy(false);
    }
  }

  async function deleteAccount() {
    setDeleteBusy(true);
    setActionErr('');
    try {
      await api<{ ok: boolean }>('/me', { method: 'DELETE' });
      router.replace('/login');
    } catch (err) {
      setActionErr((err as ApiError).message);
      setDeleteBusy(false);
    }
  }

  const labs = prog.data?.labs ?? [];
  const solvedCount = labs.filter((l) => l.solved).length;
  const startedOrSolvedCount = labs.filter((l) => l.started || l.solved).length;
  const firstLabHref = labs[0] ? `/labs/${labs[0].id}` : '/labs';

  const columns: DataColumn<MyLabRow>[] = [
    { key: 'chap', header: 'Chương', render: (l) => `C${l.chapter}` },
    { key: 'title', header: 'Bài lab', render: (l) => l.title },
    {
      key: 'status',
      header: 'Trạng thái',
      render: (l) => (
        <Badge
          label={l.solved ? 'Đã giải' : l.started ? 'Đang làm' : 'Chưa mở'}
          tone={l.solved ? 'success' : l.started ? 'warning' : 'neutral'}
        />
      ),
    },
    { key: 'time', header: 'Phút hoạt động', render: (l) => Math.floor(l.activeMinutes) },
    { key: 'wrong', header: 'Nộp sai', render: (l) => l.wrongSubmits },
  ];

  return (
    <section aria-labelledby="profile-title">
      <h1 id="profile-title" className="h-page">
        Hồ sơ cá nhân
      </h1>
      <p className="muted">
        {me.data.name} (<code>{me.data.id}</code>) · Vai trò: <Badge label={me.data.role} />
      </p>
      <ProgressBar
        value={solvedCount}
        max={labs.length || 1}
        label={`Hoàn thành ${solvedCount}/${labs.length} bài`}
      />
      <section className="panel" aria-labelledby="rename-title">
        <h2 id="rename-title" className="h-panel">
          Đổi tên hiển thị
        </h2>
        <form onSubmit={saveName} className="row">
          <label htmlFor="display-name" className="sr-only">
            Tên hiển thị
          </label>
          <input
            id="display-name"
            className="input"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            maxLength={80}
            required
          />
          <button className="btn btn-primary" disabled={renameBusy}>
            {renameBusy ? 'Đang lưu…' : 'Lưu tên'}
          </button>
        </form>
        <div aria-live="polite">
          {renameMsg && (
            <p className={renameMsg.kind === 'ok' ? 'form-ok' : 'form-err'}>{renameMsg.text}</p>
          )}
        </div>
      </section>

      {startedOrSolvedCount === 0 ? (
        <EmptyState
          title="Bạn chưa bắt đầu lab nào"
          description="Mở lab đầu tiên để làm quen môi trường thực hành, cách tìm lỗ hổng và nộp flag."
          actionLabel="Vào lab đầu tiên"
          actionHref={firstLabHref}
        />
      ) : (
        <DataTable columns={columns} rows={labs} keyOf={(l) => l.id} />
      )}

      <section className="panel" aria-labelledby="privacy-title">
        <h2 id="privacy-title" className="h-panel">
          Dữ liệu cá nhân &amp; tài khoản
        </h2>
        <div className="row">
          <a className="btn btn-ghost" href="/api/me/export" download>
            Tải xuống dữ liệu cá nhân (JSON)
          </a>
          {!confirmDelete ? (
            <button type="button" className="btn btn-ghost" onClick={() => setConfirmDelete(true)}>
              Xoá tài khoản
            </button>
          ) : (
            <div className="row">
              <button
                type="button"
                className="btn btn-primary"
                disabled={deleteBusy}
                onClick={deleteAccount}
              >
                {deleteBusy ? 'Đang xoá…' : 'Xác nhận xoá vĩnh viễn'}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={deleteBusy}
                onClick={() => setConfirmDelete(false)}
              >
                Huỷ
              </button>
            </div>
          )}
        </div>
        {actionErr && (
          <p className="form-err" role="alert">
            {actionErr}
          </p>
        )}
      </section>
    </section>
  );
}
