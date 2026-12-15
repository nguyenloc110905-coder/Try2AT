'use client';
import { useState } from 'react';

export interface CodeBlockProps {
  code: string;
  label?: string;
}

/** Component hiển thị mã/flag kèm nút sao chép và phản hồi trạng thái. */
export default function CodeBlock({ code, label }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    await navigator.clipboard?.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="codeblock" aria-label={label ?? 'Đoạn mã'}>
      <pre>
        <code>{code}</code>
      </pre>
      <button type="button" className="btn btn-ghost" onClick={handleCopy} aria-live="polite">
        {copied ? 'Đã sao chép' : 'Sao chép'}
      </button>
    </div>
  );
}
