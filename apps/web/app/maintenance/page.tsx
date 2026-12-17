import type { Metadata } from 'next';
import MaintenanceView from './MaintenanceView';
import './maintenance.css';
import { resolveMaintenanceInfo, type MaintenanceSearchParams } from '../../lib/maintenance-page';

export const metadata: Metadata = {
  title: 'Scheduled Maintenance',
  description: 'Platform maintenance notice, estimated return time, and progress commitments.',
};

type MaintenancePageProps = {
  readonly searchParams?: Promise<MaintenanceSearchParams>;
};

/** DSN-039 / UXP-038: Maintenance page explaining reason, ETA, progress safety, and instructor contact. */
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
