'use client';
import Badge from '../../../components/Badge';
import DataTable, { type DataColumn } from '../../../components/DataTable';
import InlineError from '../../../components/InlineError';
import ProgressBar from '../../../components/ProgressBar';
import Skeleton from '../../../components/Skeleton';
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
  const me = useApi<Me>('/me');
  const prog = useApi<MyProgress>('/me/progress');

  if (me.loading || prog.loading) return <Skeleton lines={5} />;
  if (me.error || prog.error) return <InlineError message={(me.error ?? prog.error)!.message} />;
  if (!me.data) return null;

  const labs = prog.data?.labs ?? [];
  const solvedCount = labs.filter((l) => l.solved).length;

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
      <ProgressBar value={solvedCount} max={labs.length || 1} label={`Hoàn thành ${solvedCount}/${labs.length} bài`} />
      <DataTable columns={columns} rows={labs} keyOf={(l) => l.id} />
    </section>
  );
}
