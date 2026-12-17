import type { Metadata } from 'next';
import WelcomeScreen from '@/components/WelcomeScreen';
import { DEFAULT_FIRST_LAB_HREF } from '@/lib/welcome';

export const metadata: Metadata = {
  title: 'Getting Started',
};

/** UXP-005: Welcome onboarding guide at /welcome, skippable and revisit-friendly anytime. */
export default function WelcomePage() {
  return <WelcomeScreen firstLabHref={DEFAULT_FIRST_LAB_HREF} />;
}
