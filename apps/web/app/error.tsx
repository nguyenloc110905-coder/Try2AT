'use client';
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="login" style={{ minHeight: '70vh', alignContent: 'center' }}>
      <h1 className="h-page">Có lỗi xảy ra</h1>
      <p className="muted">Trang không tải được. Thử lại, nếu vẫn lỗi hãy báo người phụ trách lớp.</p>
      <button className="btn btn-primary" onClick={reset}>Thử lại</button>
    </main>
  );
}
