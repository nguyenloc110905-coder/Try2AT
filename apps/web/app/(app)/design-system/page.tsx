'use client';
import { useState } from 'react';
import Badge from '../../../components/Badge';
import Button from '../../../components/Button';
import Card from '../../../components/Card';
import Checkbox from '../../../components/Checkbox';
import CodeBlock from '../../../components/CodeBlock';
import Countdown from '../../../components/Countdown';
import DataTable, { type DataColumn } from '../../../components/DataTable';
import EmptyState from '../../../components/EmptyState';
import FieldBadge from '../../../components/FieldBadge';
import InlineError from '../../../components/InlineError';
import Markdown from '../../../components/Markdown';
import Modal from '../../../components/Modal';
import Pagination from '../../../components/Pagination';
import ProgressBar from '../../../components/ProgressBar';
import Select from '../../../components/Select';
import Skeleton from '../../../components/Skeleton';
import TextArea from '../../../components/TextArea';
import TextInput from '../../../components/TextInput';
import Toast from '../../../components/Toast';

interface SampleRow {
  id: string;
  title: string;
  status: 'solved' | 'open' | 'locked';
}

const SAMPLE_ROWS: SampleRow[] = [
  { id: 'ch01-orders-idor', title: 'Xem đơn hàng của người khác', status: 'solved' },
  { id: 'ch01-profile-mass-assign', title: 'Gán thuộc tính hàng loạt', status: 'open' },
  { id: 'ch01-capstone', title: 'Bài thi cuối chương 1', status: 'locked' },
];

/** DSN-054: Trang nội bộ trưng bày toàn bộ component ở mọi trạng thái. */
export default function DesignSystemPage() {
  const [demoTarget] = useState(() => Date.now() + 15 * 60_000);
  const [note, setNote] = useState('Đã thử đổi mã đơn hàng sang giá trị lân cận.');
  const [chapter, setChapter] = useState('1');
  const [checked, setChecked] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  const columns: DataColumn<SampleRow>[] = [
    { key: 'id', header: 'Mã lab', render: (r) => <code>{r.id}</code> },
    { key: 'title', header: 'Tiêu đề', render: (r) => r.title },
    {
      key: 'status',
      header: 'Trạng thái',
      render: (r) => (
        <Badge
          label={r.status === 'solved' ? 'Đã giải' : r.status === 'open' ? 'Đang làm' : 'Chưa mở'}
          tone={r.status === 'solved' ? 'success' : r.status === 'open' ? 'warning' : 'neutral'}
        />
      ),
    },
  ];

  return (
    <section aria-labelledby="ds-title" className="stack">
      <div className="page-head">
        <h1 id="ds-title" className="h-page">
          Hệ thống thiết kế
        </h1>
        <span className="muted small">Trang trưng bày nội bộ mọi component dùng chung</span>
      </div>

      <section className="panel stack" aria-labelledby="ds-btn">
        <h2 id="ds-btn" className="h-panel">
          Nút bấm (Button)
        </h2>
        <div className="row">
          <Button variant="primary">Chính (Primary)</Button>
          <Button variant="secondary">Phụ (Secondary)</Button>
          <Button variant="danger">Nguy hiểm (Danger)</Button>
          <Button variant="ghost">Chỉ chữ (Ghost)</Button>
          <Button variant="primary" disabled>
            Vô hiệu hoá
          </Button>
        </div>
      </section>

      <section className="panel stack" aria-labelledby="ds-form">
        <h2 id="ds-form" className="h-panel">
          Biểu mẫu (TextInput, TextArea, Select, Checkbox, FieldBadge)
        </h2>
        <div className="row">
          <span>
            Bắt buộc: <FieldBadge required />
          </span>
          <span>
            Tuỳ chọn: <FieldBadge />
          </span>
        </div>
        <TextInput
          id="ds-email"
          label="Email đăng nhập"
          hint="Dùng địa chỉ email đã nhận lời mời."
          placeholder="ten@example.com"
          required
        />
        <TextInput
          id="ds-err"
          label="Ô nhập có lỗi"
          defaultValue="khong-hop-le"
          error="Định dạng chưa đúng. Hãy kiểm tra lại."
        />
        <TextInput id="ds-dis" label="Ô nhập vô hiệu" defaultValue="Chỉ đọc" disabled />
        <TextArea
          id="ds-note"
          label="Ghi chú đã thử gì"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={400}
          required
        />
        <Select
          id="ds-chap"
          label="Chương học"
          value={chapter}
          onChange={(e) => setChapter(e.target.value)}
          options={[
            { value: '1', label: 'Chương 1 — Kiểm soát truy cập' },
            { value: '2', label: 'Chương 2 — Xác thực và phiên' },
          ]}
        />
        <div className="row">
          <Checkbox
            id="ds-check"
            label="Đồng ý nội quy thực hành"
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
          />
          <Checkbox id="ds-radio" name="ds-mode" mode="radio" label="Chế độ chuẩn" defaultChecked />
        </div>
      </section>

      <section className="panel stack" aria-labelledby="ds-status">
        <h2 id="ds-status" className="h-panel">
          Trạng thái, thẻ, tiến trình và đếm ngược
        </h2>
        <div className="row">
          <Badge label="Chưa mở" tone="neutral" />
          <Badge label="Đang làm" tone="warning" />
          <Badge label="Đã giải" tone="success" />
          <Badge label="Đang hỏng" tone="danger" />
          <Countdown targetMs={demoTarget} />
        </div>
        <div className="grid4">
          <Card href="/labs">
            <h3>Thẻ bấm được</h3>
            <p>Dùng cho lab đã mở khoá.</p>
          </Card>
          <Card>
            <h3>Thẻ tĩnh</h3>
            <p>Dùng cho lab bị khoá hoặc chỉ hiển thị thông tin.</p>
          </Card>
        </div>
        <ProgressBar value={3} max={5} label="Tiến độ chương 1 (3/5)" />
      </section>

      <section className="panel stack" aria-labelledby="ds-overlay">
        <h2 id="ds-overlay" className="h-panel">
          Hộp thoại và thông báo nổi (Modal, Toast)
        </h2>
        <div className="row">
          <Button variant="secondary" onClick={() => setModalOpen(true)}>
            Mở hộp thoại mẫu
          </Button>
          <Button variant="ghost" onClick={() => setToastMsg('Đã sao chép liên kết mẫu.')}>
            Hiện thông báo nổi
          </Button>
        </div>
        <Toast message={toastMsg} kind="success" onClose={() => setToastMsg(null)} />
        <Modal open={modalOpen} title="Xác nhận mở gợi ý" onClose={() => setModalOpen(false)}>
          <p className="muted">Hành động mở gợi ý sẽ được ghi lại để giảng viên nắm tiến độ.</p>
          <div className="row">
            <Button variant="primary" onClick={() => setModalOpen(false)}>
              Mở gợi ý
            </Button>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Để sau
            </Button>
          </div>
        </Modal>
      </section>

      <section className="panel stack" aria-labelledby="ds-data">
        <h2 id="ds-data" className="h-panel">
          Bảng dữ liệu, phân trang, mã và Markdown
        </h2>
        <DataTable columns={columns} rows={SAMPLE_ROWS} keyOf={(r) => r.id} />
        <Pagination page={page} totalPages={3} onPageChange={setPage} />
        <CodeBlock code="GET /api/orders/1002 HTTP/1.1" label="Ví dụ yêu cầu HTTP" />
        <Markdown text={'Đoạn văn có **chữ đậm**, mã `GET /api/orders` và https://owasp.org'} />
      </section>

      <section className="panel stack" aria-labelledby="ds-states">
        <h2 id="ds-states" className="h-panel">
          Khung xương, trạng thái rỗng và lỗi trong khối
        </h2>
        <Skeleton lines={2} />
        <InlineError
          message="Không tải được danh sách bài lab. Kiểm tra kết nối và thử lại."
          onRetry={() => setToastMsg('Đã thử tải lại.')}
        />
        <EmptyState
          title="Chưa có bài lab nào"
          description="Khi giảng viên xuất bản bài mới, danh sách sẽ hiện ở đây."
          actionLabel="Về trang chủ"
          actionHref="/home"
        />
      </section>
    </section>
  );
}
