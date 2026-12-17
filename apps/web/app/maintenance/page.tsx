import type { Metadata } from 'next';
import MaintenanceView from './MaintenanceView';
import './maintenance.css';
import { resolveMaintenanceInfo, type MaintenanceSearchParams } from '../../lib/maintenance-page';

export const metadata: Metadata = {
  title: 'Bảo trì hệ thống',
  description: 'Thông báo lý do bảo trì và thời điểm dự kiến hoạt động trở lại.',
};

type MaintenancePageProps = {
  readonly searchParams?: Promise<MaintenanceSearchParams>;
};

/** DSN-039 / UXP-038: Trang bảo trì nói rõ lý do, thời điểm dự kiến quay lại, cam kết giữ tiến độ và kênh liên hệ giảng viên. */
export default async function MaintenancePage({ searchParams }: MaintenancePageProps) {
  const resolvedParams = searchParams ? await searchParams : undefined;
  const info = resolveMaintenanceInfo({
    env: {
      NEXT_PUBLIC_MAINTENANCE_UNTIL: process.env.NEXT_PUBLIC_MAINTENANCE_UNTIL,
      NEXT_PUBLIC_MAINTENANCE_REASON: process.env.NEXT_PUBLIC_MAINTENANCE_REASON,
      NEXT_PUBLIC_MAINTENANCE_CONTACT: process.env.NEXT_PUBLIC_MAINTENANCE_CONTACT,
    },
    searchParams: resolvedParams,
  });

  return <MaintenanceView initialInfo={info} />;
}
