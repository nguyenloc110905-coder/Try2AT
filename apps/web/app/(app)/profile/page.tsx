'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import Badge from '../../../components/Badge';
import DataTable, { type DataColumn } from '../../../components/DataTable';
import InlineError from '../../../components/InlineError';
import ProgressBar from '../../../components/ProgressBar';
import Skeleton from '../../../components/Skeleton';
import { ApiError, api } from '../../../lib/api';
import type { Me } from '../../../lib/types';
import { useApi } from '../../../lib/use-api';
import { formatRoleLabel, UI_LABELS } from '../../../lib/ux-copy';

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
  if (me.error || prog.error) {
    return (
      <InlineError
        message={(me.error ?? prog.error)!.message}
        onRetry={() => {
          void me.reload();
          void prog.reload();
        }}
        retryLabel="Tải lại hồ sơ"
      />
    );
  }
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

  const columns: DataColumn<MyLabRow>[] = [
    { key: 'chap', header: 'Chương', render: (l) => `C${l.chapter}` },
    { key: 'title', header: 'Lab', render: (l) => l.title },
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
        {me.data.name} (<code>{me.data.id}</code>) · Vai trò:{' '}
        <Badge label={formatRoleLabel(me.data.role)} />
      </p>
      <ProgressBar
        value={solvedCount}
        max={labs.length || 1}
        label={`Hoàn thành ${solvedCount}/${labs.length} lab`}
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
          <button type="submit" className="btn btn-primary" disabled={renameBusy}>
            {renameBusy ? UI_LABELS.savingDisplayName : UI_LABELS.saveDisplayName}
          </button>
        </form>
        <div aria-live="polite">
          {renameMsg && (
            <p className={renameMsg.kind === 'ok' ? 'form-ok' : 'form-err'}>{renameMsg.text}</p>
          )}
        </div>
      </section>

      <DataTable
        columns={columns}
        rows={labs}
        keyOf={(l) => l.id}
        emptyTitle="Chưa có lab nào đang mở"
        emptyDescription="Tiến độ từng lab sẽ hiện tại đây ngay khi lớp mở lab mới."
      />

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
              {UI_LABELS.deleteAccount}
            </button>
          ) : (
            <div className="row">
              <button
                type="button"
                className="btn btn-danger"
                disabled={deleteBusy}
                onClick={deleteAccount}
              >
                {deleteBusy ? UI_LABELS.deletingAccount : UI_LABELS.confirmDeleteAccount}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={deleteBusy}
                onClick={() => setConfirmDelete(false)}
              >
                {UI_LABELS.keepAccount}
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
