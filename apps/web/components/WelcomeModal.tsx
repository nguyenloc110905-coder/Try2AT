'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import Modal from './Modal';

const STORAGE_KEY = 'try2at:welcome-seen';

export interface WelcomeModalProps {
  firstLabHref?: string;
}

/** PAG-060 / UXP-005: Màn hình chào lần đầu đăng nhập, giải thích cách nền tảng hoạt động, bỏ qua được và mở lại được. */
export default function WelcomeModal({ firstLabHref = '/labs' }: WelcomeModalProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      if (!window.localStorage.getItem(STORAGE_KEY)) setOpen(true);
    } catch {
      // Bỏ qua khi localStorage bị chặn.
    }
  }, []);

  function dismiss() {
    setOpen(false);
    try {
      window.localStorage.setItem(STORAGE_KEY, '1');
    } catch {
      // Bỏ qua khi localStorage bị chặn.
    }
  }

  return (
    <>
      <button type="button" className="link small" onClick={() => setOpen(true)}>
        Xem lại hướng dẫn nhanh
      </button>
      <Modal open={open} title="Chào mừng bạn đến với Try2AT" onClose={dismiss}>
        <p className="muted">
          Try2AT là nền tảng thực hành bảo mật web trên ứng dụng thật. Mỗi lab được tách riêng dữ
          liệu và cấp một flag gắn với tài khoản của bạn.
        </p>
        <ol className="checks">
          <li>
            <strong>Cách làm bài:</strong> mở lab ở tab riêng, tìm và khai thác lỗ hổng, sau đó dán
            flag vào ô nộp trên portal.
          </li>
          <li>
            <strong>Thang gợi ý bốn mức:</strong> L0–L1 luôn mở; L2 mở sau 30 phút hoạt động hoặc
            năm lần nộp sai; L3 mở sau khi bạn viết ghi chú ít nhất ba dòng về những gì đã thử; L4
            (writeup đầy đủ) mở sau khi giải xong hoặc sau bảy ngày.
          </li>
          <li>
            <strong>Vì sao không có đáp án sẵn:</strong> đọc đáp án trước giúp qua nhanh nhưng không
            hình thành phản xạ tìm lỗi và vá lỗi khi đi làm.
          </li>
        </ol>
        <div className="row">
          <Link href={firstLabHref} className="btn btn-primary" onClick={dismiss}>
            Vào lab đầu tiên
          </Link>
          <button type="button" className="btn btn-ghost" onClick={dismiss}>
            Bỏ qua
          </button>
        </div>
      </Modal>
    </>
  );
}
