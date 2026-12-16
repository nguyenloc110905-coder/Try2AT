'use client';
import Card from '../../../components/Card';
import InlineError from '../../../components/InlineError';
import Skeleton from '../../../components/Skeleton';
import { formatUserError } from '../../../lib/error-messages';
import { useApi } from '../../../lib/use-api';

interface AdminUserRow {
  id: string;
  role: 'student' | 'staff';
  solvedCount: number;
}
interface AdminStatRow {
  labId: string;
  solveRate: number;
}

/** ADM-002: Trang tổng quan giảng viên với 4 khối số liệu. */
export default function AdminOverviewPage() {
  const users = useApi<AdminUserRow[]>('/admin/users');
  const stats = useApi<AdminStatRow[]>('/admin/stats');
  const susp = useApi<unknown[]>('/admin/suspicious');

  if (users.loading || stats.loading || susp.loading) return <Skeleton lines={4} />;
  if (users.error || stats.error || susp.error) {
    return (
      <InlineError
        message={formatUserError(users.error ?? stats.error ?? susp.error)}
        onRetry={() => {
          void users.reload();
          void stats.reload();
          void susp.reload();
        }}
      />
    );
  }

  const students = (users.data ?? []).filter((u) => u.role === 'student');
  const totalSolved = students.reduce((s, u) => s + u.solvedCount, 0);
  const labCount = (stats.data ?? []).length;
  const suspiciousCount = (susp.data ?? []).length;

  return (
    <section aria-labelledby="adm-title">
      <h1 id="adm-title" className="h-page">
        Tổng quan giảng viên
      </h1>
      <div className="grid-4">
        <Card href="/admin/users">
          <div className="muted">Tổng người học</div>
          <strong>{students.length}</strong>
        </Card>
        <Card href="/admin/stats">
          <div className="muted">Số bài lab đang mở</div>
          <strong>{labCount}</strong>
        </Card>
        <Card>
          <div className="muted">Tổng lượt giải</div>
          <strong>{totalSolved}</strong>
        </Card>
        <Card href="/staff">
          <div className="muted">Hàng chờ đáng ngờ</div>
          <strong>{suspiciousCount}</strong>
        </Card>
      </div>
    </section>
  );
}
