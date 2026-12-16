'use client';
import Link from 'next/link';
import {
  resolveFirstLabTarget,
  type FirstLabHomeInput,
  type FirstLabTarget,
} from '@/lib/first-lab';
import type { LabSummary } from '@/lib/types';

export interface StartFirstLabCtaProps {
  target?: FirstLabTarget;
  labs?: readonly LabSummary[] | null;
  home?: FirstLabHomeInput | null;
  labsHref?: string;
  headingId?: string;
  onStart?: () => void;
}

/**
 * UXP-011: Khối dẫn trực tiếp vào lab đầu tiên với đúng một nút hành động chính,
 * giúp người học mới bắt đầu ngay sau màn hình chào mà không phải tự tìm.
 */
export default function StartFirstLabCta({
  target,
  labs,
  home,
  labsHref = '/labs',
  headingId = 'first-lab-cta-title',
  onStart,
}: StartFirstLabCtaProps) {
  const resolved = target ?? resolveFirstLabTarget(labs, home);

  return (
    <section className="panel next" aria-labelledby={headingId}>
      <p className="eyebrow">
        {resolved.chapter !== undefined
          ? `Lab đầu tiên · Chương ${resolved.chapter}`
          : 'Lab đầu tiên'}
      </p>
      <h2 id={headingId} className="next-title">
        {resolved.title}
      </h2>
      {resolved.tags && resolved.tags.length > 0 && (
        <div className="tags">
          {resolved.tags.map((tag) => (
            <span className="tag" key={tag}>
              {tag}
            </span>
          ))}
        </div>
      )}
      <p className="muted next-d">
        {resolved.inProgress
          ? 'Bạn đang mở dở lab đầu tiên này. Vào lại để tiếp tục từ chỗ đã dừng và nộp flag.'
          : 'Lab nhập môn được chọn sẵn để bạn làm quen cách mở ứng dụng, tìm lỗ hổng và nộp flag.'}
      </p>
      <div className="row" style={{ alignItems: 'center', gap: '18px' }}>
        <Link href={resolved.href} className="btn btn-primary" onClick={onStart}>
          {resolved.ctaLabel}
        </Link>
        <Link href={labsHref} className="link-arrow">
          Xem danh sách lab
        </Link>
      </div>
    </section>
  );
}
