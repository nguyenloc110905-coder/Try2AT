'use client';
import type { ReactNode } from 'react';
import { useToast } from './ui';

/** Renderer tối giản, không dùng dangerouslySetInnerHTML: đoạn văn, `code`, **đậm**, liên kết http(s). */
function inline(s: string, copy: (t: string) => void): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(`[^`]+`|\*\*[^*]+\*\*|https?:\/\/[^\s)]+)/g;
  let last = 0, i = 0, m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    const t = m[0];
    if (t.startsWith('`')) { const c = t.slice(1, -1); out.push(<code key={i++} className="copyable" role="button" tabIndex={0} title="Bấm để sao chép" onClick={() => copy(c)} onKeyDown={(e) => e.key === 'Enter' && copy(c)}>{c}</code>); }
    else if (t.startsWith('**')) out.push(<strong key={i++}>{t.slice(2, -2)}</strong>);
    else out.push(<a key={i++} href={t} target="_blank" rel="noopener noreferrer">{t}</a>);
    last = m.index + t.length;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}

export default function Markdown({ text }: { text: string }) {
  const toast = useToast();
  const copy = (t: string) => navigator.clipboard?.writeText(t).then(() => toast('Đã sao chép', 'ok'), () => {});
  return <div className="md">{text.split(/\n{2,}/).filter(Boolean).map((p, i) => <p key={i}>{inline(p.trim(), copy)}</p>)}</div>;
}
