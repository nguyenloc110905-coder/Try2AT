/** DSN-039 / UXP-038: Trang đang bảo trì nói rõ lý do và thời gian dự kiến quay lại. */
export default function MaintenancePage() {
  const eta = process.env.NEXT_PUBLIC_MAINTENANCE_ETA?.trim();
  return (
    <main className="wrap app-main">
      <section className="panel" aria-labelledby="maint-title">
        <h1 id="maint-title" className="h-page">
          Hệ thống đang bảo trì
        </h1>
        <p className="muted">
          Portal đang được nâng cấp định kỳ. Dữ liệu tiến độ và flag của bạn được giữ nguyên.
        </p>
        <p className="small muted">
          {eta
            ? `Dự kiến hoạt động trở lại: ${eta}.`
            : 'Dự kiến hoạt động trở lại sau khoảng 15 phút.'}
        </p>
      </section>
    </main>
  );
}
