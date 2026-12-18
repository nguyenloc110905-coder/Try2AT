import Link from 'next/link';
import { BRAND } from '../lib';

/** Brand mark: Signal Violet defense shield with crisp chevron and Exploit Amber terminal cursor. */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden focusable="false">
      <path
        d="M16 2 4.5 6.4v8.3c0 7 4.7 12.8 11.5 15.1 6.8-2.3 11.5-8.1 11.5-15.1V6.4L16 2Z"
        fill="var(--accent)"
      />
      <path
        d="m11.4 12.2 4.6 3.8-4.6 3.8"
        fill="none"
        stroke="var(--accent-ink)"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M17.6 20.6h4.2" stroke="var(--reward)" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

/** Brand wordmark: "Try" + accented "2" + "AT". */
export function Wordmark() {
  const [a, b] = BRAND.split('2');
  return (
    <span className="wordmark">
      {a}
      <b>2</b>
      {b}
    </span>
  );
}

export default function Logo({ href = '/', size = 28 }: { href?: string; size?: number }) {
  return (
    <Link href={href} className="logo" aria-label={`${BRAND}, home`}>
      <LogoMark size={size} />
      <Wordmark />
    </Link>
  );
}
