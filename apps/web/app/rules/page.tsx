'use client';
import PageTitle from '@/components/PageTitle';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import Logo from '../../components/Logo';
import RulesList, { RULES_VERSION } from '../../components/RulesList';
import Skeleton from '../../components/Skeleton';
import { ApiError, acceptRules, api } from '../../lib/api';
import type { Me } from '../../lib/types';

/**
 * PAG-064 / PAG-065: Scroll-to-bottom Academy Rules of Engagement acceptance flow.
 * Records acceptance timestamp (`rulesAcceptedAt`) and version on the server.
 */
export default function RulesPage() {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [scrolledToBottom, setScrolledToBottom] = useState(false);
  const [checked, setChecked] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  // Until the account is known, offering the form would ask people who already agreed.
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    void api<Me>('/me')
      .then((u) => {
        setMe(u);
        if (u.rulesAcceptedAt) {
          setScrolledToBottom(true);
          setChecked(true);
        }
      })
      .catch(() => {
        setMe(null);
      })
      .finally(() => setChecking(false));
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    // If content fits without scrolling, mark as read immediately.
    if (el.scrollHeight <= el.clientHeight + 8) {
      setScrolledToBottom(true);
    }
  }, []);

  function handleScroll() {
    const el = scrollRef.current;
    if (!el) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 16) {
      setScrolledToBottom(true);
    }
  }

  async function handleAccept(e: React.FormEvent) {
    e.preventDefault();
    if (!scrolledToBottom || !checked) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await acceptRules(RULES_VERSION);
      setMe((prev) =>
        prev
          ? { ...prev, rulesAcceptedAt: res.rulesAcceptedAt, rulesVersion: res.rulesVersion }
          : prev,
      );
      window.dispatchEvent(new Event('try2at:me-updated'));
      setStatusMsg({
        kind: 'ok',
        text: `Rules accepted (version ${res.rulesVersion}) on ${new Date(res.rulesAcceptedAt).toLocaleString('en-US')}.`,
      });
    } catch (err) {
      setStatusMsg({
        kind: 'err',
        text: (err as ApiError).message || 'Unable to record acceptance. Sign in first.',
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main id="main-content" tabIndex={-1} className="wrap narrow" style={{ paddingBlock: '3rem' }}>
      <Logo href="/" />
      <PageTitle
        className="h-page"
        style={{ marginTop: '1.5rem' }}
        text="Academy Scope &amp; Rules of Engagement"
      />
      <p className="muted">
        Hands-on web security practice relies on strict legal and ethical boundaries. Scroll through
        all sections below and confirm your agreement before launching labs.
      </p>

      <section className="panel" aria-labelledby="rules-box-heading">
        <h2 id="rules-box-heading" className="h-panel">
          Rules of Engagement (v{RULES_VERSION})
        </h2>
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          tabIndex={0}
          aria-label="Scrollable Rules of Engagement text"
          className="rules-scrollbox"
        >
          <RulesList />
        </div>

        <form onSubmit={handleAccept} style={{ marginTop: 16, display: 'grid', gap: 12 }}>
          {checking ? (
            <Skeleton lines={2} />
          ) : me?.rulesAcceptedAt ? (
            <div className="notice" role="status">
              <strong>Agreement recorded:</strong> Accepted v{me.rulesVersion ?? RULES_VERSION} on{' '}
              {new Date(me.rulesAcceptedAt).toLocaleString('en-US')}.
            </div>
          ) : (
            <>
              {!scrolledToBottom && (
                <p className="small muted" style={{ margin: 0 }}>
                  Scroll to the bottom of the rules box above to enable confirmation.
                </p>
              )}
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={!scrolledToBottom}
                  onChange={(e) => setChecked(e.target.checked)}
                />
                <span className="small">
                  I have read and agree to follow the Academy Scope &amp; Rules of Engagement.
                </span>
              </label>
              <div className="row">
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={!scrolledToBottom || !checked || busy}
                >
                  {busy ? 'Recording agreement…' : 'Accept Rules of Engagement'}
                </button>
                {!me && (
                  <Link href="/login" className="btn btn-ghost">
                    Sign in to record agreement
                  </Link>
                )}
              </div>
            </>
          )}

          <div aria-live="polite">
            {statusMsg && (
              <p className={statusMsg.kind === 'ok' ? 'form-ok' : 'form-err'}>{statusMsg.text}</p>
            )}
          </div>
        </form>
      </section>

      <nav
        aria-label="Legal navigation"
        className="row"
        style={{ marginTop: '1.5rem', gap: '1.25rem', flexWrap: 'wrap' }}
      >
        <Link href="/privacy" className="link">
          Privacy Policy
        </Link>
        <Link href="/terms" className="link">
          Terms of Service &amp; Licenses
        </Link>
        <Link href="/labs" className="link-arrow">
          ← Back to All labs
        </Link>
      </nav>
    </main>
  );
}
