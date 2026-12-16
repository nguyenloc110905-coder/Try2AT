'use client';

import { useEffect, useState } from 'react';
import {
  getNetworkState,
  readNetworkState,
  subscribeNetworkStatus,
  type NetworkState,
} from '../lib/network-status';
import styles from './OfflineBanner.module.css';

/** Thanh báo cố định ở đầu trang khi mất kết nối mạng; tự biến mất ngay khi có mạng trở lại. */
export default function OfflineBanner() {
  const [networkState, setNetworkState] = useState<NetworkState>(() => getNetworkState('online'));

  useEffect(() => {
    setNetworkState(readNetworkState());
    return subscribeNetworkStatus(setNetworkState);
  }, []);

  if (!networkState.visible || !networkState.message) {
    return null;
  }

  return (
    <div className={styles.banner} role="status" aria-live="polite" aria-atomic="true">
      <div className={styles.inner}>
        <span className={styles.dot} aria-hidden="true" />
        <p className={styles.message}>{networkState.message}</p>
      </div>
    </div>
  );
}
