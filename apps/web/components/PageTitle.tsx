import type { ComponentPropsWithoutRef } from 'react';
import BladeWord, { canForge } from './BladeWord';

/** Page heading in blade lettering; falls back to plain text for glyphs that are not drawn. */
export default function PageTitle({
  text,
  className = '',
  ...props
}: { text: string } & Omit<ComponentPropsWithoutRef<'h1'>, 'children'>) {
  const upper = text.toUpperCase();
  if (!canForge(upper)) {
    return (
      <h1 {...props} className={className}>
        {text}
      </h1>
    );
  }
  return (
    <h1 {...props} className={`${className} blade-title`} aria-label={text}>
      {upper.split(' ').map((word, i) => (
        <BladeWord key={i} text={word} />
      ))}
    </h1>
  );
}
