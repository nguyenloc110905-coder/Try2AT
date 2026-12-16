'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import InlineError from '@/components/InlineError';
import Markdown from '@/components/Markdown';
import Skeleton from '@/components/Skeleton';
import { formatUserError } from '@/lib/error-messages';
import type { Hints } from '@/lib/types';
import { useApi } from '@/lib/use-api';

/** PAG-042 / HNT-041: Trang đọc writeup chính thức (L4) khi đủ điều kiện mở khoá. */
export default function LabWriteupPage() {
  const { id } = useParams<{ id: string }>();
  const { data, loading, error, reload } = useApi<Hints>(`/labs/${id}/hints`);

  if (loading) return <Skeleton lines={4} />;
  if (error) return <InlineError message={formatUserError(error)} onRetry={reload} />;
  if (!data) return null;

  const l4 = data.levels.find((lv) => lv.level === 4);

  return (
    <section aria-labelledby="wu-title">
      <div className="page-head">
        <h1 id="wu-title" className="h-page">
          Writeup: <code>{id}</code>
        </h1>
        <Link href={`/labs/${id}`} className="btn btn-secondary">
          Quay lại bài lab
        </Link>
      </div>
      {l4?.unlocked && l4.text ? (
        <Markdown text={l4.text} />
      ) : (
        <InlineError
          message={
            l4?.condition?.need
              ? `Chưa mở được lời giải (L4) vì chưa đủ điều kiện: ${l4.condition.need}. Quay lại trang lab để hoàn thành điều kiện này.`
              : formatUserError({ code: 'HINT_LOCKED' })
          }
        />
      )}
    </section>
  );
}
