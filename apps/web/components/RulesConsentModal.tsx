'use client';
import Link from 'next/link';
import { useEffect, useId, useState } from 'react';
import Modal from './Modal';

export interface RulesConsentModalProps {
  open: boolean;
  onClose: () => void;
  onAccept: () => void;
}

/**
 * Hộp thoại bắt buộc đồng ý nội quy thực hành trước khi mở bài lab đầu tiên.
 * Người dùng phải chủ động đánh dấu xác nhận mới kích hoạt được nút "Đồng ý và mở lab".
 */
export default function RulesConsentModal({ open, onClose, onAccept }: RulesConsentModalProps) {
  const [checked, setChecked] = useState(false);
  const checkId = useId();

  useEffect(() => {
    if (!open) setChecked(false);
  }, [open]);

  return (
    <Modal open={open} title="Đồng ý nội quy thực hành" onClose={onClose}>
      <p>
        Trước khi mở môi trường lab đầu tiên, bạn cần xác nhận tuân thủ các quy tắc an toàn sau:
      </p>
      <ul className="rules-consent-list">
        <li>Chỉ kiểm thử trên ứng dụng lab được cấp riêng cho phiên làm bài của bạn.</li>
        <li>Không quét, tấn công portal, hệ thống máy chủ hay hạ tầng của người khác.</li>
        <li>Không chia sẻ tài khoản, cờ (flag) hoặc lời giải khi lớp đang diễn ra.</li>
        <li>
          Chỉ áp dụng kỹ thuật học được trong phạm vi được phép theo quy định pháp luật hiện hành.
        </li>
      </ul>
      <p className="small muted">
        Xem toàn văn tại{' '}
        <Link href="/rules" target="_blank" rel="noopener noreferrer">
          Trang nội quy sử dụng
        </Link>{' '}
        (mở ở tab mới).
      </p>
      <label
        htmlFor={checkId}
        className="check-field"
        style={{ display: 'flex', gap: '8px', alignItems: 'center', margin: '12px 0' }}
      >
        <input
          id={checkId}
          type="checkbox"
          checked={checked}
          onChange={(e) => setChecked(e.target.checked)}
        />
        <span>Tôi đã đọc và đồng ý tuân thủ toàn bộ nội quy thực hành của Try2AT.</span>
      </label>
      <div className="row" style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Để sau
        </button>
        <button type="button" className="btn btn-primary" disabled={!checked} onClick={onAccept}>
          Đồng ý và mở lab
        </button>
      </div>
    </Modal>
  );
}
