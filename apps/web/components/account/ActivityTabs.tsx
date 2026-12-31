'use client';
import Link from 'next/link';
import styles from '@/app/(app)/profile/profile.module.css';
import Badge from '@/components/Badge';
import DataTable, { type DataColumn } from '@/components/DataTable';
import InlineError from '@/components/InlineError';

export interface MyLabRow {
  id: string;
  chapter: number;
  title: string;
  solved: boolean;
  started: boolean;
  activeMinutes: number;
  wrongSubmits: number;
}

export function BookmarksTab({
  bookmarkedLabs,
  onRemoveBookmark,
  actions,
  loading,
  error,
  hasData,
  onRetry,
}: {
  bookmarkedLabs: MyLabRow[];
  onRemoveBookmark: (labId: string) => void;
  actions: Record<string, 'removing' | 'removed' | 'error'>;
  loading: boolean;
  error: boolean;
  hasData: boolean;
  onRetry: () => void;
}) {
  return (
    <section className="panel" aria-labelledby="saved-title">
      <h2 id="saved-title" className="h-panel">
        {hasData ? `Bookmarked Labs (${bookmarkedLabs.length})` : 'Bookmarked Labs'}
      </h2>
      {loading ? (
        <p role="status">Loading bookmarks…</p>
      ) : error && !hasData ? (
        <InlineError
          message="Could not load bookmarks."
          onRetry={onRetry}
          retryLabel="Retry loading bookmarks"
        />
      ) : (
        <>
          {error && (
            <InlineError
              message="Could not refresh bookmarks. Showing the last loaded list."
              onRetry={onRetry}
              retryLabel="Retry loading bookmarks"
            />
          )}
          {bookmarkedLabs.length === 0 ? (
            <p className="muted small">
              You haven&apos;t bookmarked any labs yet. Star labs from the{' '}
              <Link href="/labs" className="link">
                All labs directory
              </Link>{' '}
              to keep a study queue here.
            </p>
          ) : (
            <div className={styles.listStack}>
              {bookmarkedLabs.map((l) => (
                <div key={l.id} className={styles.itemRow}>
                  <Link href={`/labs/${l.id}`} style={{ fontWeight: 600 }}>
                    {l.title}
                  </Link>
                  <div className="row" style={{ gap: '0.5rem' }}>
                    <Badge
                      label={l.solved ? 'Solved' : 'Saved'}
                      tone={l.solved ? 'success' : 'neutral'}
                    />
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: '6px 10px', fontSize: '0.82rem' }}
                      aria-label={`Remove bookmark for ${l.title}`}
                      aria-busy={actions[l.id] === 'removing'}
                      aria-describedby={
                        actions[l.id] === 'error'
                          ? `bookmark-error-${encodeURIComponent(l.id)}`
                          : undefined
                      }
                      disabled={actions[l.id] === 'removing'}
                      onClick={() => onRemoveBookmark(l.id)}
                    >
                      {actions[l.id] === 'removing' ? 'Removing…' : 'Remove'}
                    </button>
                  </div>
                  {actions[l.id] === 'error' && (
                    <p
                      id={`bookmark-error-${encodeURIComponent(l.id)}`}
                      className="form-err small"
                      role="alert"
                    >
                      Could not remove this bookmark. Try again.
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}

export function SolveHistoryTab({ labs }: { labs: MyLabRow[] }) {
  const columns: DataColumn<MyLabRow>[] = [
    {
      key: 'title',
      header: 'Lab',
      render: (l) => (
        <Link href={`/labs/${l.id}`} style={{ fontWeight: 600 }}>
          {l.title}
        </Link>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (l) => (
        <Badge
          label={l.solved ? 'Solved' : l.started ? 'In progress' : 'Not started'}
          tone={l.solved ? 'success' : l.started ? 'warning' : 'neutral'}
        />
      ),
    },
    { key: 'time', header: 'Active min', render: (l) => Math.floor(l.activeMinutes) },
    { key: 'wrong', header: 'Failed flags', render: (l) => l.wrongSubmits },
    {
      key: 'action',
      header: 'Actions',
      render: (l) => (
        <div className="row" style={{ gap: '0.5rem' }}>
          <Link href={`/labs/${l.id}`} className="link small">
            Open
          </Link>
          {l.solved && (
            <Link href={`/labs/${l.id}/writeup`} className="link small">
              Writeup
            </Link>
          )}
        </div>
      ),
    },
  ];

  return (
    <section className="panel" aria-labelledby="history-title">
      <h2 id="history-title" className="h-panel">
        Lab Activity &amp; Solve History
      </h2>
      <DataTable columns={columns} rows={labs} keyOf={(l) => l.id} />
    </section>
  );
}
