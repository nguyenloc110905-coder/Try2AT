'use client';

import StopAllLabsControl from '../../../../components/StopAllLabsControl';

/** ADM-041: Trang điều khiển vận hành khẩn cấp dành cho giảng viên (/admin/operations). */
export default function AdminOperationsPage() {
  return (
    <section aria-labelledby="adm-ops-title" className="stack">
      <div>
        <h1 id="adm-ops-title" className="h-page">
          Vận hành khẩn cấp
        </h1>
        <p className="muted">
          Khu vực điều khiển các tác vụ can thiệp trực tiếp vào hệ thống lab đang chạy. Chỉ sử dụng
          khi cần xử lý sự cố hoặc tạm dừng thực hành trên toàn hệ thống.
        </p>
      </div>
      <StopAllLabsControl />
    </section>
  );
}
