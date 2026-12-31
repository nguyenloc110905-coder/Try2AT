'use client';

import PageTitle from '@/components/PageTitle';
import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Modal from '@/components/Modal';
import { useApi } from '@/lib/use-api';
import {
  ApiError,
  confirmSandboxBilling,
  createBillingCheckout,
  createBillingPortalSession,
  fetchBillingMe,
  fetchBillingPlans,
  submitSeatQuoteRequest,
} from '../../../lib/api';
import type {
  BillingCheckoutResponse,
  BillingMeResponse,
  BillingPlanId,
  BillingPlansResponse,
  ExamTierId,
  Me,
} from '../../../lib/types';
import styles from './billing.module.css';

function formatDate(ts: number | null | undefined): string {
  if (!ts) return '—';
  return new Date(ts).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatVnd(amount: number): string {
  return `₫${Math.round(amount).toLocaleString('en-US')}`;
}

export default function BillingPage() {
  const me = useApi<Me>('/me');
  const [plansData, setPlansData] = useState<BillingPlansResponse | null>(null);
  const [billingMe, setBillingMe] = useState<BillingMeResponse | null>(null);
  const [provider, setProvider] = useState<'stripe' | 'payos'>('stripe');
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [infoNote, setInfoNote] = useState<string | null>(null);
  const [checkoutNote, setCheckoutNote] = useState<BillingCheckoutResponse | null>(null);

  // Enterprise Seat Quote modal state
  const [quoteModalOpen, setQuoteModalOpen] = useState(false);
  const [quoteOrgName, setQuoteOrgName] = useState('');
  const [quoteEmail, setQuoteEmail] = useState('');
  const [quoteSeats, setQuoteSeats] = useState('25');
  const [quoteNotes, setQuoteNotes] = useState('');
  const [quoteSubmitting, setQuoteSubmitting] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  const loadBilling = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [plans, me] = await Promise.all([fetchBillingPlans(), fetchBillingMe()]);
      setPlansData(plans);
      setProvider((p) => (plans.providers.includes(p) ? p : (plans.providers[0] ?? p)));
      setBillingMe(me);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load billing information.');
    } finally {
      setLoading(false);
    }
  }, []);

  const sandboxModalOpen = Boolean(
    checkoutNote && checkoutNote.mode === 'sandbox' && !checkoutNote.activated,
  );

  useEffect(() => {
    void loadBilling();
  }, [loadBilling]);

  useEffect(() => {
    if (!sandboxModalOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      if (sandboxModalOpen && busyKey !== 'sandbox_confirm') {
        setCheckoutNote(null);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sandboxModalOpen, busyKey]);

  async function handlePlanCheckout(planId: BillingPlanId) {
    setBusyKey(`plan_${planId}`);
    setError(null);
    setInfoNote(null);
    setCheckoutNote(null);
    try {
      const res = await createBillingCheckout({ planId, provider });
      setCheckoutNote(res);
      if (res.mode === 'live' && res.checkoutUrl) {
        window.open(res.checkoutUrl, '_blank', 'noopener,noreferrer');
      } else if (res.activated) {
        await loadBilling();
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to initiate plan checkout.');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleVoucherCheckout(voucherTier: ExamTierId) {
    setBusyKey(`voucher_${voucherTier}`);
    setError(null);
    setInfoNote(null);
    setCheckoutNote(null);
    try {
      const res = await createBillingCheckout({ voucherTier, quantity: 1, provider });
      setCheckoutNote(res);
      if (res.mode === 'live' && res.checkoutUrl) {
        window.open(res.checkoutUrl, '_blank', 'noopener,noreferrer');
      } else if (res.activated) {
        await loadBilling();
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to purchase exam voucher.');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleConfirmSandbox() {
    if (!checkoutNote?.sessionId) return;
    setBusyKey('sandbox_confirm');
    setError(null);
    setInfoNote(null);
    try {
      const confirmed = await confirmSandboxBilling(checkoutNote.sessionId);
      setCheckoutNote(confirmed);
      setInfoNote(
        `Test payment done. ${confirmed.itemId.toUpperCase()} ${confirmed.itemType === 'voucher' ? 'voucher added' : 'plan is active'}.`,
      );
      await loadBilling();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to confirm sandbox payment.');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleManageSubscription() {
    setBusyKey('portal');
    setError(null);
    setInfoNote(null);
    try {
      const res = await createBillingPortalSession();
      if (res.mode === 'live' && res.portalUrl) {
        window.open(res.portalUrl, '_blank', 'noopener,noreferrer');
        setInfoNote('Opened Stripe Customer Portal in a new tab.');
      } else {
        setInfoNote(res.message || 'Stripe Customer Portal requires live STRIPE_SECRET_KEY.');
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to open subscription portal.');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleQuoteSubmit(e: FormEvent) {
    e.preventDefault();
    if (quoteSubmitting) return;
    setQuoteSubmitting(true);
    setQuoteError(null);
    setInfoNote(null);
    try {
      const res = await submitSeatQuoteRequest({
        orgName: quoteOrgName.trim(),
        contactEmail: quoteEmail.trim(),
        seats: Math.max(1, Number.parseInt(quoteSeats, 10) || 10),
        ...(quoteNotes.trim() ? { notes: quoteNotes.trim() } : {}),
      });
      setQuoteModalOpen(false);
      setQuoteOrgName('');
      setQuoteEmail('');
      setQuoteSeats('25');
      setQuoteNotes('');
      setInfoNote(
        `Seat quote request submitted (${res.quote.id}) for ${res.quote.orgName} (${res.quote.seats} seats). Confirmation sent to ${res.quote.contactEmail}.`,
      );
    } catch (err) {
      setQuoteError(err instanceof ApiError ? err.message : 'Unable to submit seat quote request.');
      if (err instanceof ApiError && err.code === 'feature_paused') {
        setPlansData(
          (current) => current && { ...current, checkoutOpen: false, quoteRequestsPaused: true },
        );
      }
    } finally {
      setQuoteSubmitting(false);
    }
  }

  const activePlan = billingMe?.plan ?? 'free';
  const vouchers = billingMe?.vouchers ?? { tcwa: 0, tcwp: 0, tcae: 0 };
  const isPayos = provider === 'payos';
  const checkoutOpen = plansData?.checkoutOpen === true;
  const quoteRequestsPaused = plansData?.quoteRequestsPaused === true && me.data?.role !== 'staff';
  const providers = plansData?.providers ?? [];
  const sandboxEnabled = Boolean(plansData?.sandboxEnabled ?? billingMe?.sandboxEnabled);

  return (
    <div className={styles.page}>
      <section className={styles.hero}>
        <div>
          <PageTitle className={styles.heroTitle} text="Billing, Plans &amp; Exam Vouchers" />
          <p className={styles.heroSub}>
            See your plan, your exam vouchers and your receipts. Every lab is free on every plan.
          </p>
        </div>

        <div className={styles.statusStrip}>
          <div className={styles.planPill}>
            <span>Current Plan:</span>
            <strong className="mono">{activePlan.toUpperCase()}</strong>
            {billingMe?.status && <span className="muted small">({billingMe.status})</span>}
          </div>
          {billingMe && billingMe.subscribedPlan && billingMe.subscribedPlan !== activePlan && (
            <p className="muted small">
              Subscribed plan: {billingMe.subscribedPlan.toUpperCase()} · Payment status:{' '}
              {billingMe.status} · Effective access: {activePlan.toUpperCase()}
            </p>
          )}

          {billingMe?.hasStripeCustomer && (
            <button
              type="button"
              className="btn btn-ghost"
              disabled={busyKey === 'portal'}
              onClick={() => void handleManageSubscription()}
            >
              {busyKey === 'portal' ? 'Opening…' : 'Manage Subscription'}
            </button>
          )}

          {checkoutOpen && providers.length > 1 && (
            <div className={styles.providerToggle} role="group" aria-label="Payment provider">
              <button
                type="button"
                className={`${styles.providerBtn} ${provider === 'stripe' ? styles.providerBtnActive : ''}`}
                onClick={() => setProvider('stripe')}
              >
                Stripe (USD)
              </button>
              <button
                type="button"
                className={`${styles.providerBtn} ${provider === 'payos' ? styles.providerBtnActive : ''}`}
                onClick={() => setProvider('payos')}
              >
                PayOS (VN / VND)
              </button>
            </div>
          )}
        </div>
      </section>

      {plansData && !checkoutOpen && (
        <div className={styles.notice} role="status">
          <strong>Upgrades are closed for now.</strong> You can still open every lab for free, and
          any plan or voucher you already have keeps working.
        </div>
      )}
      {checkoutOpen && sandboxEnabled && (
        <div className={styles.notice} role="status">
          <strong>Test payments.</strong> No money is charged. What you buy is added to this account
          right away.
        </div>
      )}

      {error && (
        <div className={`${styles.notice} ${styles.noticeError}`} role="alert">
          {error}
        </div>
      )}

      {infoNote && (
        <div className={`${styles.notice} ${styles.noticeSuccess}`} role="status">
          {infoNote}
        </div>
      )}

      {checkoutNote && checkoutNote.mode === 'live' && checkoutNote.checkoutUrl && (
        <div className={`${styles.notice} ${styles.noticeSuccess}`} role="status">
          <strong>Live checkout ready ({checkoutNote.provider.toUpperCase()}):</strong> Session{' '}
          <code className="mono">{checkoutNote.sessionId}</code> for{' '}
          {checkoutNote.currency === 'VND' && checkoutNote.amountVnd
            ? formatVnd(checkoutNote.amountVnd)
            : `$${checkoutNote.amountUsd} USD`}
          .{' '}
          <a
            href={checkoutNote.checkoutUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="link"
          >
            Continue to hosted checkout →
          </a>
        </div>
      )}

      <section aria-label="Subscription and exam voucher summary">
        <div className={styles.voucherSummary}>
          <div className={styles.statCard}>
            <span className={styles.statLabel}>Active Tier</span>
            <span className={styles.statValue}>{activePlan.toUpperCase()}</span>
            <span className="muted small">
              {billingMe?.currentPeriodEnd
                ? `${billingMe.provider === 'stripe' ? 'Renews' : 'Active until'} ${formatDate(billingMe.currentPeriodEnd)}`
                : 'No recurring charge'}
            </span>
          </div>
          <div className={styles.statCard}>
            <span className={styles.statLabel}>TCWA Vouchers</span>
            <span className={styles.statValue}>{vouchers.tcwa}</span>
            <span className="muted small">Web Associate Exam</span>
          </div>
          <div className={styles.statCard}>
            <span className={styles.statLabel}>TCWP Vouchers</span>
            <span className={styles.statValue}>{vouchers.tcwp}</span>
            <span className="muted small">Web Practitioner Exam</span>
          </div>
          <div className={styles.statCard}>
            <span className={styles.statLabel}>TCAE Vouchers</span>
            <span className={styles.statValue}>{vouchers.tcae}</span>
            <span className="muted small">AppSec Expert Exam</span>
          </div>
        </div>
      </section>

      <section aria-label="Commercial subscription plans">
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>Subscription Plans</h2>
          <span className="muted small">
            {isPayos
              ? 'Displaying Vietnam Dong (VND) pricing for PayOS VietQR'
              : 'Displaying US Dollar (USD) pricing for Stripe'}
          </span>
        </div>

        {loading && !plansData ? (
          <p className="muted">Loading plans…</p>
        ) : (
          <div className={styles.planGrid}>
            {(plansData?.plans ?? []).map((plan) => {
              const isCurrent = activePlan === plan.id;
              const displayPrice = isPayos ? plan.priceLabelVnd : plan.priceLabel;
              return (
                <article
                  key={plan.id}
                  className={`${styles.planCard} ${plan.highlighted ? styles.planCardHighlighted : ''}`}
                >
                  <div className={styles.planHead}>
                    <h3 className={styles.planName}>{plan.name}</h3>
                    {isCurrent ? (
                      <span className={`${styles.badge} ${styles.badgeAccent}`}>Active</span>
                    ) : plan.highlighted ? (
                      <span className={`${styles.badge} ${styles.badgeAccent}`}>Recommended</span>
                    ) : null}
                  </div>
                  <div className={styles.price}>{displayPrice}</div>
                  <p className={styles.tagline}>{plan.tagline}</p>

                  <ul className={styles.featureList}>
                    {plan.highlights.map((item) => (
                      <li key={item} className={styles.featureItem}>
                        <span className={styles.check} aria-hidden="true">
                          ✓
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>

                  {plan.id === 'free' ? (
                    <button type="button" className="btn btn-ghost" disabled>
                      {isCurrent ? 'Current Plan' : 'Included Base Tier'}
                    </button>
                  ) : plan.id === 'enterprise' ? (
                    <div className={styles.enterpriseActions}>
                      <div className={styles.enterpriseBtnRow}>
                        <Link href="/org" className="btn btn-primary" style={{ flex: 1 }}>
                          Manage B2B Org
                        </Link>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          disabled={quoteRequestsPaused}
                          onClick={() => {
                            setQuoteError(null);
                            setQuoteModalOpen(true);
                          }}
                        >
                          Request Seat Quote
                        </button>
                      </div>
                      {quoteRequestsPaused && (
                        <p className="muted small">
                          Enterprise seat quote requests are paused. Please try again later.
                        </p>
                      )}
                      {sandboxEnabled && checkoutOpen && (
                        <button
                          type="button"
                          className={`btn btn-ghost ${styles.sandboxTestBtn}`}
                          disabled={isCurrent || busyKey === 'plan_enterprise'}
                          onClick={() => void handlePlanCheckout('enterprise')}
                        >
                          {isCurrent
                            ? 'Enterprise Active (Sandbox)'
                            : busyKey === 'plan_enterprise'
                              ? 'Preparing Enterprise sandbox…'
                              : 'Test Enterprise Sandbox'}
                        </button>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={
                        !checkoutOpen || activePlan !== 'free' || busyKey === `plan_${plan.id}`
                      }
                      onClick={() => void handlePlanCheckout(plan.id)}
                    >
                      {isCurrent
                        ? 'Current Plan'
                        : activePlan === 'enterprise'
                          ? 'Included in Enterprise'
                          : !checkoutOpen
                            ? 'Upgrades closed'
                            : busyKey === `plan_${plan.id}`
                              ? 'Preparing checkout…'
                              : `Upgrade to Pro (${isPayos ? 'PayOS VND' : 'Stripe USD'})`}
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section id="exam-vouchers" aria-label="Practical exam vouchers">
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>Practical Certification Exam Vouchers</h2>
          <Link href="/exam" className="link small">
            Go to Certification Center →
          </Link>
        </div>

        <div className={styles.voucherGrid}>
          {(plansData?.voucherSkus ?? []).map((sku) => (
            <article key={sku.tierId} className={styles.voucherCard}>
              <div className={styles.planHead}>
                <span className={styles.voucherCode}>{sku.code}</span>
                <span className={styles.badge}>
                  Owned: <strong>{vouchers[sku.tierId]}</strong>
                </span>
              </div>
              <h3 className={styles.planName}>{sku.title}</h3>
              <div className={styles.price}>
                {isPayos ? formatVnd(sku.priceVnd) : `$${sku.priceUsd}`}
              </div>
              <p className={styles.tagline}>{sku.description}</p>
              <span className="muted small">
                Retake cooldown window: {sku.retakeCooldownHours}h
              </span>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!checkoutOpen || busyKey === `voucher_${sku.tierId}`}
                onClick={() => void handleVoucherCheckout(sku.tierId)}
              >
                {!checkoutOpen
                  ? 'Purchases closed'
                  : busyKey === `voucher_${sku.tierId}`
                    ? 'Processing…'
                    : `Buy ${sku.code} Voucher (${isPayos ? 'PayOS' : 'Stripe'})`}
              </button>
            </article>
          ))}
        </div>
      </section>

      <section aria-label="Billing receipts">
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>Invoices &amp; Receipts</h2>
        </div>

        {!billingMe || billingMe.receipts.length === 0 ? (
          <div className={styles.notice}>No receipts yet.</div>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Receipt ID</th>
                  <th>Item</th>
                  <th>Provider</th>
                  <th>Amount</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {billingMe.receipts.map((rcpt) => (
                  <tr key={rcpt.id}>
                    <td>{formatDate(rcpt.createdAt)}</td>
                    <td className="mono">{rcpt.id}</td>
                    <td>
                      {rcpt.kind === 'voucher' ? 'Exam Voucher' : 'Subscription'} (
                      <span className="mono">{rcpt.itemId.toUpperCase()}</span>)
                    </td>
                    <td className="mono">
                      {rcpt.provider === 'sandbox' ? 'TEST' : rcpt.provider.toUpperCase()}
                    </td>
                    <td className="mono">
                      {rcpt.currency === 'VND'
                        ? formatVnd(rcpt.amountVnd ?? rcpt.amountUsd)
                        : `$${rcpt.amountUsd} ${rcpt.currency}`}
                    </td>
                    <td>{rcpt.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {sandboxModalOpen && checkoutNote && (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          aria-labelledby="sandbox-checkout-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && busyKey !== 'sandbox_confirm') {
              setCheckoutNote(null);
            }
          }}
        >
          <div className={`${styles.modalCard} ${styles.sandboxModalCard}`}>
            <div className={styles.sandboxModalHead}>
              <h2 id="sandbox-checkout-title" className={styles.sectionTitle}>
                Confirm test payment
              </h2>
              <span className={`${styles.badge} ${styles.badgeAccent}`}>
                {checkoutNote.provider === 'payos' ? 'PAYOS · VND' : 'STRIPE · USD'}
              </span>
            </div>
            <p className="muted small" style={{ margin: 0 }}>
              This is a test payment. No money is charged, and the item is added to your account
              right away.
            </p>
            <div className={styles.sandboxSummary}>
              <div className={styles.sandboxSummaryRow}>
                <span className={styles.sandboxSummaryLabel}>Item</span>
                <strong>
                  {checkoutNote.itemType === 'voucher' ? 'Exam Voucher' : 'Subscription'} ·{' '}
                  <span className="mono">{checkoutNote.itemId.toUpperCase()}</span>
                  {checkoutNote.itemType === 'plan' && checkoutNote.itemId === 'enterprise'
                    ? ' (25 seats)'
                    : ''}
                </strong>
              </div>
              <div className={styles.sandboxSummaryRow}>
                <span className={styles.sandboxSummaryLabel}>Provider</span>
                <span>
                  {checkoutNote.provider === 'payos' ? 'PayOS (VN / VND)' : 'Stripe (USD)'}
                </span>
              </div>
              <div className={styles.sandboxSummaryRow}>
                <span className={styles.sandboxSummaryLabel}>Amount</span>
                <span className={styles.sandboxSummaryAmount}>
                  {checkoutNote.currency === 'VND' && checkoutNote.amountVnd
                    ? formatVnd(checkoutNote.amountVnd)
                    : `$${checkoutNote.amountUsd} USD`}
                </span>
              </div>
              <div className={styles.sandboxSummaryRow}>
                <span className={styles.sandboxSummaryLabel}>Session</span>
                <code className="mono small">{checkoutNote.sessionId}</code>
              </div>
            </div>
            <div className={styles.modalActions}>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={busyKey === 'sandbox_confirm'}
                onClick={() => setCheckoutNote(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busyKey === 'sandbox_confirm'}
                onClick={() => void handleConfirmSandbox()}
              >
                {busyKey === 'sandbox_confirm' ? 'Confirming…' : 'Confirm test payment'}
              </button>
            </div>
          </div>
        </div>
      )}

      <Modal
        open={quoteModalOpen}
        title="Request Enterprise Seat Quote"
        onClose={() => {
          if (!quoteSubmitting) setQuoteModalOpen(false);
        }}
      >
        <p className="muted small" style={{ margin: 0 }}>
          Tell us about your security team size and SSO/SCIM requirements. Our enterprise team will
          respond within 1 business day.
        </p>
        <form className={styles.modalForm} onSubmit={(e) => void handleQuoteSubmit(e)}>
          {quoteError && (
            <p className="form-err" role="alert">
              {quoteError}
            </p>
          )}
          <label className={styles.field}>
            Organization Name
            <input
              className={styles.input}
              required
              placeholder="Acme Security Engineering"
              value={quoteOrgName}
              onChange={(e) => setQuoteOrgName(e.target.value)}
            />
          </label>
          <label className={styles.field}>
            Work Contact Email
            <input
              className={styles.input}
              type="email"
              required
              placeholder="security-lead@acme.com"
              value={quoteEmail}
              onChange={(e) => setQuoteEmail(e.target.value)}
            />
          </label>
          <label className={styles.field}>
            Estimated Seats
            <input
              className={styles.input}
              type="number"
              min={1}
              max={100000}
              required
              value={quoteSeats}
              onChange={(e) => setQuoteSeats(e.target.value)}
            />
          </label>
          <label className={styles.field}>
            Notes &amp; Compliance Requirements (optional)
            <textarea
              className={styles.textarea}
              placeholder="Okta SAML 2.0, SCIM 2.0 provisioning, quarterly CISO reports..."
              maxLength={2000}
              value={quoteNotes}
              onChange={(e) => setQuoteNotes(e.target.value)}
            />
          </label>
          <div className={styles.modalActions}>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={quoteSubmitting}
              onClick={() => setQuoteModalOpen(false)}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={quoteSubmitting}>
              {quoteSubmitting ? 'Submitting…' : 'Submit Quote Request'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
