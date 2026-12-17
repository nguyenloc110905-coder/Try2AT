import Link from 'next/link';
import type { ReactNode } from 'react';

export interface CardProps {
  children: ReactNode;
  href?: string;
  onClick?: () => void;
  className?: string;
}

/** Component thẻ dùng cho danh sách lab: hỗ trợ biến thể bấm được (link/button) và tĩnh. */
export default function Card({ children, href, onClick, className = '' }: CardProps) {
  const cls = `card ${href || onClick ? 'card-interactive' : 'card-static'} ${className}`.trim();
  if (href) {
    return (
      <Link href={href} className={cls}>
        {children}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={cls}>
        {children}
      </button>
    );
  }
  return <div className={cls}>{children}</div>;
}
