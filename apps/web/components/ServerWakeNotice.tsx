'use client';
import { useSyncExternalStore } from 'react';
import { isServerSlow, subscribeServerSlow } from '../lib/api';

/** Explains a long wait: idle servers need up to a minute to start answering again. */
export default function ServerWakeNotice() {
  const slow = useSyncExternalStore(subscribeServerSlow, isServerSlow, () => false);
  return (
    <div role="status" aria-live="polite">
      {slow && (
        <div className="wake-notice">
          <span className="wake-notice-dot" aria-hidden="true" />
          <span>
            <strong>Waking the server up.</strong> The first visit after a quiet period can take up
            to a minute; until then you may see your last visit.
          </span>
        </div>
      )}
    </div>
  );
}
