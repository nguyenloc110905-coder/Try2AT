import Link from 'next/link';
import type { ReactNode } from 'react';
import Logo from '../../components/Logo';
import ThemeToggle from '../../components/ThemeToggle';
import styles from './guides.module.css';

/** Study guide introductions, open to visitors and search engines without an account. */
export default function GuidesLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="nav">
        <div className="wrap nav-in">
          <Logo href="/" />
          <div className={styles.actions}>
            <ThemeToggle />
            <Link href="/login" className="btn btn-primary">
              Sign in
            </Link>
          </div>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className={`wrap ${styles.page}`}>
        {children}
      </main>
    </>
  );
}
