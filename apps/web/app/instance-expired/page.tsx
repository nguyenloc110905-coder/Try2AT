import type { Metadata } from 'next';
import Link from 'next/link';
import Logo from '@/components/Logo';
import { type QueryParamValue, resolveExpiredPageModel } from './expired-helpers';
import styles from './expired.module.css';

export const metadata: Metadata = {
  title: 'Phiên lab đã hết hạn',
  description:
    'Môi trường thực hành của bạn đã hết thời lượng phiên và dừng hoạt động. Mở lại lab để tiếp tục.',
  robots: { index: false, follow: false },
};

interface InstanceExpiredPageProps {
  searchParams: Promise<Record<string, QueryParamValue>>;
}

/** ORC-042: Trang báo instance lab đã hết hạn rõ ràng (3 phần), chống open redirect ở returnUrl. */
export default async function InstanceExpiredPage({ searchParams }: InstanceExpiredPageProps) {
  const params = await searchParams;
  const model = resolveExpiredPageModel({
    lab: params.lab,
    returnUrl: params.returnUrl,
  });

  return (
    <main className={`wrap ${styles.page}`}>
      <div className={styles.brand}>
        <Logo href="/home" size={32} />
      </div>

      <section className={`panel ${styles.card}`} aria-labelledby="expired-title">
        <p className={`eyebrow ${styles.eyebrow}`}>{model.eyebrow}</p>
        <h1 id="expired-title" className="h-page">
          {model.title}
        </h1>

        {model.labId && (
          <p className={styles.meta}>
            <span className="tag">Lab: {model.labId}</span>
          </p>
        )}

        <p className={styles.lead} role="status">
          {model.whatHappened}
        </p>

        <div className={styles.details}>
          <div className={styles.box}>
            <h2 className={styles.boxTitle}>Vì sao phiên bị đóng?</h2>
            <p className={`muted ${styles.boxText}`}>{model.whyItHappened}</p>
          </div>
          <div className={styles.box}>
            <h2 className={styles.boxTitle}>Bạn cần làm gì tiếp?</h2>
            <p className={`muted ${styles.boxText}`}>{model.whatToDoNext}</p>
          </div>
        </div>

        <div className={`row ${styles.actions}`}>
          <Link href={model.primaryAction.href} className="btn btn-primary">
            {model.primaryAction.label}
          </Link>
          <Link href={model.secondaryAction.href} className="btn btn-ghost">
            {model.secondaryAction.label}
          </Link>
        </div>
      </section>
    </main>
  );
}
