import { notFound } from 'next/navigation';
import DesignSystemClient from './DesignSystemClient';

/** DSN-054: Internal Design System showcase — strictly gated out of production builds. */
export default function DesignSystemPage() {
  if (process.env.NODE_ENV === 'production') {
    notFound();
  }
  return <DesignSystemClient />;
}
