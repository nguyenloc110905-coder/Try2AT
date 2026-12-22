import Link from 'next/link';
import { BRAND } from '../lib';
import BladeWord from './BladeWord';

/** Brand mark: a solid "2" whose foot ends in a blade point. */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden focusable="false">
      <path fill="var(--accent)" d="M12 10H70L88 28V44L44 74H70L98 66L84 92H10V72L66 36V30H22Z" />
      <path fill="var(--success)" d="M70 74L98 66L84 92H62Z" />
    </svg>
  );
}

/** Brand wordmark drawn with the blade lettering. */
export function Wordmark() {
  return <BladeWord text={BRAND.toUpperCase()} accentIndex={3} className="wordmark" />;
}

export default function Logo({ href = '/', size = 28 }: { href?: string; size?: number }) {
  return (
    <Link href={href} className="logo" aria-label={`${BRAND}, home`}>
      <LogoMark size={size} />
      <Wordmark />
    </Link>
  );
}
