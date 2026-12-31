import Link from 'next/link';
import type { ReactNode } from 'react';
import { parseMarkdownBlocks, type BlockNode, type InlineToken } from '@/lib/markdown';

function renderInlineTokens(tokens: InlineToken[], keyPrefix: string): ReactNode[] {
  return tokens.map((tok, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (tok.type) {
      case 'text':
        return tok.value;
      case 'code':
        return <code key={key}>{tok.value}</code>;
      case 'strong':
        return <strong key={key}>{renderInlineTokens(tok.children, key)}</strong>;
      case 'em':
        return <em key={key}>{renderInlineTokens(tok.children, key)}</em>;
      case 'link':
        return tok.external ? (
          <a key={key} href={tok.href} target="_blank" rel="noopener noreferrer">
            {tok.label}
          </a>
        ) : (
          <Link key={key} href={tok.href}>
            {tok.label}
          </Link>
        );
    }
  });
}

function renderBlock(block: BlockNode, idx: number, headingIdPrefix?: string): ReactNode {
  const key = `b-${idx}`;
  switch (block.type) {
    case 'heading':
      if (block.level === 1) {
        return (
          <h2 key={key} id={headingIdPrefix ? `${headingIdPrefix}-${idx}` : undefined}>
            {renderInlineTokens(block.children, key)}
          </h2>
        );
      }
      if (block.level === 2) {
        return (
          <h3 key={key} id={headingIdPrefix ? `${headingIdPrefix}-${idx}` : undefined}>
            {renderInlineTokens(block.children, key)}
          </h3>
        );
      }
      return (
        <h4 key={key} id={headingIdPrefix ? `${headingIdPrefix}-${idx}` : undefined}>
          {renderInlineTokens(block.children, key)}
        </h4>
      );
    case 'paragraph':
      return <p key={key}>{renderInlineTokens(block.children, key)}</p>;
    case 'codeblock':
      return (
        <pre key={key} className="md-pre" data-lang={block.lang || undefined}>
          <code>{block.code}</code>
        </pre>
      );
    case 'ul':
      return (
        <ul key={key}>
          {block.items.map((item, j) => (
            <li key={`${key}-li-${j}`}>{renderInlineTokens(item, `${key}-li-${j}`)}</li>
          ))}
        </ul>
      );
    case 'ol':
      return (
        <ol key={key}>
          {block.items.map((item, j) => (
            <li key={`${key}-li-${j}`}>{renderInlineTokens(item, `${key}-li-${j}`)}</li>
          ))}
        </ol>
      );
  }
}

/** Pure React Markdown renderer with zero raw HTML injection. */
export default function Markdown({
  text,
  headingIdPrefix,
}: {
  text: string;
  headingIdPrefix?: string;
}) {
  const blocks = parseMarkdownBlocks(text);
  return (
    <div className="md">{blocks.map((block, i) => renderBlock(block, i, headingIdPrefix))}</div>
  );
}
