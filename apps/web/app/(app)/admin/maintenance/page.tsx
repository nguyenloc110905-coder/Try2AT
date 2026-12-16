'use client';
import MaintenanceModeControl from '../../../../components/MaintenanceModeControl';

/** ADM-042: Trang quản lý bật/tắt chế độ bảo trì dành cho giảng viên. */
export default function AdminMaintenancePage() {
  return (
    <section aria-labelledby="adm-maintenance-title">
      <h1 id="adm-maintenance-title" className="h-page">
        Chế độ bảo trì
      </h1>
      <p className="muted">
        Tạm dừng mở phiên lab mới khi cần nâng cấp hệ thống mà không làm gián đoạn các phiên lab
        đang chạy của người học.
      </p>
      <MaintenanceModeControl />
    </section>
  );
}
