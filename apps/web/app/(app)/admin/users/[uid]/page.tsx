'use client';
import { useParams } from 'next/navigation';
import Badge from '../../../../../components/Badge';
import DataTable, { type DataColumn } from '../../../../../components/DataTable';
import InlineError from '../../../../../components/InlineError';
import Skeleton from '../../../../../components/Skeleton';
import { formatUserError } from '../../../../../lib/error-messages';
import { useApi } from '../../../../../lib/use-api';

interface UserLabProgress {
  id: string;
  chapter: number;
  title: string;
  solved: boolean;
  started: boolean;
  activeMinutes: number;
  wrongSubmits: number;
}
interface AdminUserDetail {
  user: { id: string; name: string; role: 'student' | 'staff' };
  labs: UserLabProgress[];
}

/** ADM-010/011: Chi tiết một người học và bảng tiến độ từng lab. */
export default function AdminUserDetailPage() {
  const { uid } = useParams<{ uid: string }>();
  const { data, loading, error, reload } = useApi<AdminUserDetail>(`/admin/users/${uid}`);

  if (loading) return <Skeleton lines={5} />;
  if (error) return <InlineError message={formatUserError(error)} onRetry={reload} />;
  if (!data) return null;

  const columns: DataColumn<UserLabProgress>[] = [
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
    <section aria-labelledby="adm-u-title">
      <h1 id="adm-u-title" className="h-page">
        {data.user.name} <code>({data.user.id})</code>
      </h1>
      <DataTable columns={columns} rows={data.labs} keyOf={(l) => l.id} />
    </section>
  );
}
