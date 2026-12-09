import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { BRAND } from '../lib';
import './globals.css';

export const metadata: Metadata = {
  title: `${BRAND} — Thực hành bảo mật web có người đồng hành`,
  description: 'Phòng lab bảo mật web tự host cho nhóm nhỏ: flag riêng mỗi người, thang gợi ý theo tiến độ, môi trường cô lập. Chỉ nhận lời mời.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
