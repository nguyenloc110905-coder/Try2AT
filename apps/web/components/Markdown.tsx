import type { ReactNode } from 'react';

/** Renderer tối giản, không dùng dangerouslySetInnerHTML: đoạn văn, `code`, **đậm**, liên kết http(s). */
function inline(s: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(`[^`]+`|\*\*[^*]+\*\*|https?:\/\/[^\s)]+)/g;
  let last = 0,
    i = 0,
    m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    const t = m[0];
    if (t.startsWith('`')) out.push(<code key={i++}>{t.slice(1, -1)}</code>);
    else if (t.startsWith('**')) out.push(<strong key={i++}>{t.slice(2, -2)}</strong>);
    else
      out.push(
        <a key={i++} href={t} target="_blank" rel="noopener noreferrer">
          {t}
        </a>,
      );
    last = m.index + t.length;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}

export default function Markdown({ text }: { text: string }) {
  return (
    <div className="md">
      {text
        .split(/\n{2,}/)
        .filter(Boolean)
        .map((p, i) => (
          <p key={i}>{inline(p.trim())}</p>
        ))}
    </div>
  );
}
