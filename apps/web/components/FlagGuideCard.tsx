import Image from 'next/image';

export const FLAG_GUIDE_IMAGE_SRC = '/images/flag-submission-guide.svg';
export const FLAG_GUIDE_IMAGE_ALT =
  'Sơ đồ ba bước tìm chuỗi FLAG trong môi trường lab, dán vào ô Nộp flag trên trang chi tiết lab của portal và mở lời giải L4';
export const FLAG_GUIDE_EXAMPLE = 'FLAG{vi-du-minh-hoa-khong-phai-flag-that}';

export interface FlagGuideCardProps {
  className?: string;
}

/** UXP-009: Thẻ giải thích ngắn gọn flag là gì và quy trình nộp flag kèm hình minh hoạ. */
export default function FlagGuideCard({ className = '' }: FlagGuideCardProps) {
  const cls = `panel ${className}`.trim();

  return (
    <section className={cls} aria-labelledby="flag-guide-heading">
      <h2 id="flag-guide-heading" className="h-panel">
        Flag là gì và nộp ở đâu
      </h2>
      <p className="muted">
        Flag là chuỗi có dạng <code className="mono">FLAG&#123;...&#125;</code> xuất hiện khi bạn
        khai thác đúng lỗ hổng trong tab lab. Ví dụ minh hoạ:{' '}
        <code className="mono">{FLAG_GUIDE_EXAMPLE}</code>.
      </p>
      <p className="muted">
        Bạn dán trọn chuỗi vào khung <strong>Nộp flag</strong> ngay dưới mục{' '}
        <strong>Môi trường lab</strong> trên trang chi tiết lab rồi bấm <strong>Nộp</strong>. Mỗi
        người học có flag riêng cho từng lab và được nộp tối đa 10 lần trong 5 phút.
      </p>
      <figure style={{ margin: '14px 0 0' }}>
        <Image
          src={FLAG_GUIDE_IMAGE_SRC}
          alt={FLAG_GUIDE_IMAGE_ALT}
          width={1080}
          height={416}
          unoptimized
          style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 12 }}
        />
      </figure>
    </section>
  );
}
