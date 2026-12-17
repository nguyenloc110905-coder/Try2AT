import type { Metadata } from 'next';
import WelcomeScreen from '@/components/WelcomeScreen';
import { DEFAULT_FIRST_LAB_HREF } from '@/lib/welcome';

export const metadata: Metadata = {
  title: 'Hướng dẫn mở đầu',
};

/** UXP-005: Trang màn hình chào tại /welcome, cho phép bỏ qua hoặc vào lại bất cứ lúc nào. */
export default function WelcomePage() {
  return <WelcomeScreen firstLabHref={DEFAULT_FIRST_LAB_HREF} />;
}
