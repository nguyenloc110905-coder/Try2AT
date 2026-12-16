'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import InlineError from '@/components/InlineError';
import Markdown from '@/components/Markdown';
import Skeleton from '@/components/Skeleton';
import type { Hints } from '@/lib/types';
import { useApi } from '@/lib/use-api';

/** PAG-042 / HNT-041: Trang đọc writeup chính thức (L4) khi đủ điều kiện mở khoá. */
export default function LabWriteupPage() {
  const { id } = useParams<{ id: string }>();
  const { data, loading, error } = useApi<Hints>(`/labs/${id}/hints`);

  if (loading) return <Skeleton lines={4} />;
  if (error) return <InlineError message={error.message} />;
  if (!data) return null;

  const l4 = data.levels.find((lv) => lv.level === 4);

  return (
    <section aria-labelledby="wu-title">
      <div className="page-head">
        <h1 id="wu-title" className="h-page">
          Lời giải chính thức: <code>{id}</code>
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
              ? `Lời giải chính thức chưa mở khoá. Điều kiện: ${l4.condition.need}.`
              : 'Lời giải chính thức chưa mở khoá cho bài lab này.'
          }
        />
      )}
    </section>
  );
}
