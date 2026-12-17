'use client';
import { useCallback, useEffect, useState } from 'react';
import styles from '@/app/(app)/profile/profile.module.css';
import Badge from '@/components/Badge';
import Skeleton from '@/components/Skeleton';
import { ApiError, createApiToken, fetchApiTokens, revokeApiToken } from '@/lib/api';
import type { ApiTokenItem, CreatedApiTokenResponse } from '@/lib/types';

const TOKEN_SCOPES = [
  { id: 'read:profile', label: 'read:profile' },
  { id: 'read:labs', label: 'read:labs' },
  { id: 'write:labs', label: 'write:labs' },
  { id: 'read:progress', label: 'read:progress' },
  { id: 'cli:full', label: 'cli:full' },
];

export default function ApiTokensTab() {
  const [tokens, setTokens] = useState<ApiTokenItem[]>([]);
  const [tokensLoading, setTokensLoading] = useState(false);
  const [tokenName, setTokenName] = useState('');
  const [tokenScopes, setTokenScopes] = useState<string[]>([
    'read:profile',
    'read:labs',
    'read:progress',
  ]);
  const [tokenExpiry, setTokenExpiry] = useState<string>('90');
  const [tokenBusy, setTokenBusy] = useState(false);
  const [tokenErr, setTokenErr] = useState('');
  const [newlyCreatedToken, setNewlyCreatedToken] = useState<CreatedApiTokenResponse | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);

  const loadTokens = useCallback(async () => {
    setTokensLoading(true);
    setTokenErr('');
    try {
      const res = await fetchApiTokens();
      setTokens(res.tokens);
    } catch (e) {
      setTokenErr((e as ApiError).message);
    } finally {
      setTokensLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTokens();
  }, [loadTokens]);

  function toggleScope(scope: string) {
    setTokenScopes((prev) =>
      prev.includes(scope)
        ? prev.length > 1
          ? prev.filter((s) => s !== scope)
          : prev
        : [...prev, scope],
    );
  }

  async function handleCreateToken(e: React.FormEvent) {
    e.preventDefault();
    if (!tokenName.trim()) return;
    setTokenBusy(true);
    setTokenErr('');
    setNewlyCreatedToken(null);
    try {
      const expiresInDays = tokenExpiry === 'never' ? undefined : Number(tokenExpiry);
      const created = await createApiToken({
        name: tokenName.trim(),
        scopes: tokenScopes,
        expiresInDays,
      });
      setNewlyCreatedToken(created);
      setTokenName('');
      setCopiedToken(false);
      await loadTokens();
    } catch (err) {
      setTokenErr((err as ApiError).message);
    } finally {
      setTokenBusy(false);
    }
  }

  async function handleRevokeToken(tokenId: string) {
    setTokenErr('');
    try {
      await revokeApiToken(tokenId);
      await loadTokens();
    } catch (err) {
      setTokenErr((err as ApiError).message);
    }
  }

  async function copyCreatedToken() {
    if (!newlyCreatedToken) return;
    try {
      await navigator.clipboard.writeText(newlyCreatedToken.token);
      setCopiedToken(true);
      setTimeout(() => setCopiedToken(false), 2500);
    } catch {
      setCopiedToken(false);
    }
  }

  return (
    <>
      <section className="panel" aria-labelledby="create-token-heading">
        <h2 id="create-token-heading" className="h-panel">
          Create API Token / CLI Key
        </h2>
        <p className="muted small">
          Personal API tokens authenticate CLI tools and scripts via{' '}
          <code>Authorization: Bearer try2at_…</code>. Token hashes are stored with SHA-256 and the
          secret is revealed only once upon creation.
        </p>

        {newlyCreatedToken && (
          <div className={styles.secretReveal} role="status">
            <div>
              <strong>Copy your new API token now</strong> — for security, you will not be able to
              view the plaintext token again.
            </div>
            <div className={styles.secretCode}>
              <span>{newlyCreatedToken.token}</span>
              <button
                type="button"
                className="btn btn-primary"
                style={{ padding: '6px 12px', fontSize: '0.82rem' }}
                onClick={copyCreatedToken}
              >
                {copiedToken ? 'Copied ✓' : 'Copy Token'}
              </button>
            </div>
            <div className="muted small">
              Example:{' '}
              <code>
                curl -H &quot;Authorization: Bearer {newlyCreatedToken.token}&quot; /api/me
              </code>
            </div>
          </div>
        )}

        <form onSubmit={handleCreateToken} className={styles.formGrid}>
          <div className={styles.twoCol}>
            <div className={styles.field}>
              <label htmlFor="tok-name" className={styles.label}>
                Token Name
              </label>
              <input
                id="tok-name"
                className="input"
                placeholder="e.g. Local CLI / CI Runner"
                value={tokenName}
                onChange={(e) => setTokenName(e.target.value)}
                maxLength={80}
                required
              />
            </div>
            <div className={styles.field}>
              <label htmlFor="tok-expiry" className={styles.label}>
                Expiration
              </label>
              <select
                id="tok-expiry"
                className="input"
                value={tokenExpiry}
                onChange={(e) => setTokenExpiry(e.target.value)}
              >
                <option value="30">30 days</option>
                <option value="90">90 days</option>
                <option value="365">1 year</option>
                <option value="never">No expiration</option>
              </select>
            </div>
          </div>

          <div className={styles.field}>
            <span className={styles.label}>Scopes</span>
            <div className={styles.scopeList}>
              {TOKEN_SCOPES.map((sc) => (
                <label key={sc.id} className={styles.scopeChip}>
                  <input
                    type="checkbox"
                    checked={tokenScopes.includes(sc.id)}
                    onChange={() => toggleScope(sc.id)}
                  />
                  <code>{sc.label}</code>
                </label>
              ))}
            </div>
          </div>

          <div className="row">
            <button className="btn btn-primary" disabled={tokenBusy}>
              {tokenBusy ? 'Generating…' : 'Generate API Token'}
            </button>
          </div>
          {tokenErr && (
            <p className="form-err" role="alert">
              {tokenErr}
            </p>
          )}
        </form>
      </section>

      <section className="panel" aria-labelledby="active-tokens-heading">
        <h2 id="active-tokens-heading" className="h-panel">
          Your API Tokens ({tokens.filter((t) => !t.revoked).length} active)
        </h2>
        {tokensLoading ? (
          <Skeleton lines={3} />
        ) : tokens.length === 0 ? (
          <p className="muted small" style={{ margin: 0 }}>
            No API tokens created yet.
          </p>
        ) : (
          <div className={styles.listStack}>
            {tokens.map((t) => (
              <div key={t.id} className={styles.itemRow}>
                <div>
                  <div className="row" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
                    <strong>{t.name}</strong>
                    <code>{t.prefix}…</code>
                    <Badge
                      label={t.revoked ? 'Revoked' : 'Active'}
                      tone={t.revoked ? 'danger' : 'success'}
                    />
                  </div>
                  <div className="muted small" style={{ marginTop: '0.25rem' }}>
                    Scopes: {t.scopes.join(', ')} · Created{' '}
                    {new Date(t.createdAt).toLocaleDateString()} · Last used:{' '}
                    {t.lastUsedAt ? new Date(t.lastUsedAt).toLocaleString() : 'Never'}
                    {t.expiresAt ? ` · Expires ${new Date(t.expiresAt).toLocaleDateString()}` : ''}
                  </div>
                </div>
                {!t.revoked && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ padding: '6px 12px', fontSize: '0.84rem' }}
                    onClick={() => void handleRevokeToken(t.id)}
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
