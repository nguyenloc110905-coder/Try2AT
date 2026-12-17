'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import InlineError from '@/components/InlineError';
import Markdown from '@/components/Markdown';
import Skeleton from '@/components/Skeleton';
import { useApi } from '@/lib/use-api';

interface WriteupResponse {
  labId: string;
  title: string;
  writeup: string;
}

function extractHeadings(md: string): string[] {
  return md
    .split(/\r?\n/)
    .map((line) => line.match(/^#{1,3}\s+(.+)$/)?.[1]?.trim() ?? '')
    .filter(Boolean);
}

/** PAG-042 / HNT-041: Trang đọc writeup chính thức (L4) khi đủ điều kiện mở khoá, kèm mục lục nếu dài. */
export default function LabWriteupPage() {
  const { id } = useParams<{ id: string }>();
  const { data, loading, error } = useApi<WriteupResponse>(`/labs/${id}/writeup`);

  if (loading) return <Skeleton lines={4} />;
  if (error) {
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
        <InlineError message={error.message} />
      </section>
    );
  }
  if (!data) return null;

  const headings = extractHeadings(data.writeup);

  return (
    <section aria-labelledby="wu-title">
      <div className="page-head">
        <h1 id="wu-title" className="h-page">
          Writeup: {data.title || <code>{id}</code>}
        </h1>
        <Link href={`/labs/${id}`} className="btn btn-secondary">
          Quay lại bài lab
        </Link>
      </div>
      {headings.length >= 2 && (
        <nav aria-label="Mục lục writeup" className="notice" style={{ marginBottom: 16 }}>
          <strong>Mục lục</strong>
          <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
            {headings.map((h, i) => (
              <li key={i}>{h}</li>
            ))}
          </ul>
        </nav>
      )}
      <Markdown text={data.writeup} />
    </section>
  );
}
