import type { Metadata } from 'next';
import PageTitle from '@/components/PageTitle';
import Link from 'next/link';
import LoginPanel from '../../components/LoginPanel';
import Logo from '../../components/Logo';
import ThemeToggle from '../../components/ThemeToggle';
import { IS_LOCAL_ADMIN } from '../../lib/admin-surface';

export const metadata: Metadata = { title: IS_LOCAL_ADMIN ? 'Quản trị' : 'Sign in' };

export default function LoginPage() {
  return (
    <main className="login">
      <div className="login-theme-corner">
        <ThemeToggle />
      </div>
      <Logo size={40} />
      <PageTitle
        className="h-page"
        text={IS_LOCAL_ADMIN ? 'Đăng nhập quản trị' : 'Sign in to Try2AT'}
      />
      <p className="muted">
        {IS_LOCAL_ADMIN
          ? 'Chỉ tài khoản đã cài đặt cho máy này mới vào được.'
          : 'Create a free account to track your progress across all web security topics, or sign in with an access code.'}
      </p>
      <LoginPanel />
      {!IS_LOCAL_ADMIN && (
        <nav
          aria-label="Legal links"
          className="row"
          style={{ marginTop: '1.25rem', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap' }}
        >
          <Link href="/rules" className="link small">
            Rules of Engagement
          </Link>
          <Link href="/privacy" className="link small">
            Privacy Policy
          </Link>
          <Link href="/terms" className="link small">
            Terms of Service
          </Link>
        </nav>
      )}
    </main>
  );
}
