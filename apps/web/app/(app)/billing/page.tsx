'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  ApiError,
  createBillingCheckout,
  fetchBillingMe,
  fetchBillingPlans,
} from '../../../lib/api';
import type {
  BillingCheckoutResponse,
  BillingMeResponse,
  BillingPlanId,
  BillingPlansResponse,
  ExamTierId,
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

export default function BillingPage() {
  const [plansData, setPlansData] = useState<BillingPlansResponse | null>(null);
  const [billingMe, setBillingMe] = useState<BillingMeResponse | null>(null);
  const [provider, setProvider] = useState<'stripe' | 'payos'>('stripe');
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checkoutNote, setCheckoutNote] = useState<BillingCheckoutResponse | null>(null);

  const loadBilling = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [plans, me] = await Promise.all([fetchBillingPlans(), fetchBillingMe()]);
      setPlansData(plans);
      setBillingMe(me);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load billing information.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBilling();
  }, [loadBilling]);

  async function handlePlanCheckout(planId: BillingPlanId) {
    setBusyKey(`plan_${planId}`);
    setError(null);
    setCheckoutNote(null);
    try {
      const res = await createBillingCheckout({ planId, provider });
      setCheckoutNote(res);
      if (res.activated) {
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
    setCheckoutNote(null);
    try {
      const res = await createBillingCheckout({ voucherTier, quantity: 1, provider });
      setCheckoutNote(res);
      if (res.activated) {
        await loadBilling();
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to purchase exam voucher.');
    } finally {
      setBusyKey(null);
    }
  }

  const activePlan = billingMe?.plan ?? 'free';
  const vouchers = billingMe?.vouchers ?? { tcwa: 0, tcwp: 0, tcae: 0 };

  return (
    <div className={styles.page}>
      <section className={styles.hero}>
        <div>
          <h1 className={styles.heroTitle}>Billing, Plans &amp; Exam Vouchers</h1>
          <p className={styles.heroSub}>
            Manage your Try2AT Academy subscription, practical certification exam vouchers, and
            payment receipts. Upgrades and voucher credits synchronize atomically via verified
            Stripe or PayOS webhooks.
          </p>
        </div>

        <div className={styles.statusStrip}>
          <div className={styles.planPill}>
            <span>Current Plan:</span>
            <strong className="mono">{activePlan.toUpperCase()}</strong>
            {billingMe?.status && <span className="muted small">({billingMe.status})</span>}
          </div>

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
              PayOS (VietQR)
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div className={`${styles.notice} ${styles.noticeError}`} role="alert">
          {error}
        </div>
      )}

      {checkoutNote && (
        <div className={`${styles.notice} ${styles.noticeSuccess}`} role="status">
          {checkoutNote.activated ? (
            <span>
              <strong>Sandbox activation complete:</strong> {checkoutNote.itemType}{' '}
              <code className="mono">{checkoutNote.itemId.toUpperCase()}</code> has been credited
              instantly (Checkout <code className="mono">{checkoutNote.checkoutId}</code>).
            </span>
          ) : (
            <span>
              <strong>Checkout session created ({checkoutNote.provider.toUpperCase()}):</strong>{' '}
              Session <code className="mono">{checkoutNote.checkoutId}</code> for $
              {checkoutNote.amountUsd} {checkoutNote.currency}.{' '}
              {checkoutNote.checkoutUrl && (
                <a
                  href={checkoutNote.checkoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="link"
                >
                  Open hosted checkout →
                </a>
              )}
            </span>
          )}
        </div>
      )}

      <section aria-label="Subscription and exam voucher summary">
        <div className={styles.voucherSummary}>
          <div className={styles.statCard}>
            <span className={styles.statLabel}>Active Tier</span>
            <span className={styles.statValue}>{activePlan.toUpperCase()}</span>
            <span className="muted small">
              {billingMe?.currentPeriodEnd
                ? `Renews ${formatDate(billingMe.currentPeriodEnd)}`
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
            {plansData?.sandboxEnabled
              ? 'Dev Sandbox Active (instant activation enabled)'
              : 'Secure checkout via Stripe or PayOS'}
          </span>
        </div>

        {loading && !plansData ? (
          <p className="muted">Loading plans…</p>
        ) : (
          <div className={styles.planGrid}>
            {(plansData?.plans ?? []).map((plan) => {
              const isCurrent = activePlan === plan.id;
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
                  <div className={styles.price}>{plan.priceLabel}</div>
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
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <Link href="/org" className="btn btn-primary" style={{ flex: 1 }}>
                        Manage B2B Org
                      </Link>
                      {!isCurrent && (
                        <button
                          type="button"
                          className="btn btn-ghost"
                          disabled={busyKey === `plan_${plan.id}`}
                          onClick={() => void handlePlanCheckout('enterprise')}
                        >
                          {busyKey === `plan_${plan.id}` ? 'Starting…' : 'Request Seat Quote'}
                        </button>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={isCurrent || busyKey === `plan_${plan.id}`}
                      onClick={() => void handlePlanCheckout(plan.id)}
                    >
                      {isCurrent
                        ? 'Current Plan'
                        : busyKey === `plan_${plan.id}`
                          ? 'Preparing checkout…'
                          : `Upgrade to Pro (${provider.toUpperCase()})`}
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section aria-label="Practical exam vouchers">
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
              <div className={styles.price}>${sku.priceUsd}</div>
              <p className={styles.tagline}>{sku.description}</p>
              <span className="muted small">
                Retake cooldown window: {sku.retakeCooldownHours}h
              </span>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busyKey === `voucher_${sku.tierId}`}
                onClick={() => void handleVoucherCheckout(sku.tierId)}
              >
                {busyKey === `voucher_${sku.tierId}`
                  ? 'Processing…'
                  : `Buy ${sku.code} Voucher (${provider.toUpperCase()})`}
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
          <div className={styles.notice}>
            No completed billing receipts yet. Completed Stripe or PayOS payments will appear here
            automatically.
          </div>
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
                    <td className="mono">{rcpt.provider.toUpperCase()}</td>
                    <td className="mono">
                      ${rcpt.amountUsd} {rcpt.currency}
                    </td>
                    <td>{rcpt.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
