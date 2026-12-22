'use client';
import PageTitle from '@/components/PageTitle';
import DataTable, { type DataColumn } from '../../../../components/DataTable';
import InlineError from '../../../../components/InlineError';
import Skeleton from '../../../../components/Skeleton';
import { useApi } from '../../../../lib/use-api';

interface LabDifficultyStat {
  labId: string;
  chapter: number;
  title: string;
  started: number;
  solved: number;
  solveRate: number;
  avgActiveMinutes: number;
  avgWrongSubmits: number;
}

/** ADM-034: Thống kê độ khó từng lab (tỉ lệ giải, thời gian TB, số lần sai TB). */
export default function AdminStatsPage() {
  const { data, loading, error } = useApi<LabDifficultyStat[]>('/admin/stats');

  if (loading) return <Skeleton lines={5} />;
  if (error) return <InlineError message={error.message} />;

  const columns: DataColumn<LabDifficultyStat>[] = [
    { key: 'chap', header: 'Chương', render: (s) => `C${s.chapter}` },
    { key: 'title', header: 'Bài lab', render: (s) => s.title },
    { key: 'started', header: 'Đã mở', render: (s) => s.started },
    { key: 'solved', header: 'Đã giải', render: (s) => s.solved },
    { key: 'rate', header: 'Tỉ lệ giải', render: (s) => `${Math.round(s.solveRate * 100)}%` },
    { key: 'avgMin', header: 'Phút TB', render: (s) => s.avgActiveMinutes },
    { key: 'avgWrong', header: 'Sai TB', render: (s) => s.avgWrongSubmits },
  ];

  return (
    <section aria-labelledby="adm-stats-title">
      <PageTitle id="adm-stats-title" className="h-page" text="Thống kê độ khó theo lab" />
      <DataTable columns={columns} rows={data ?? []} keyOf={(s) => s.labId} />
    </section>
  );
}
