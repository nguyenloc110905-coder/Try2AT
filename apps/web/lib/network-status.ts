export type NetworkStatus = 'online' | 'offline';

export interface NetworkState {
  readonly status: NetworkStatus;
  readonly isOffline: boolean;
  readonly visible: boolean;
  readonly message: string | null;
}

export interface NavigatorLike {
  readonly onLine?: boolean;
}

export type NetworkEventType = 'online' | 'offline';

export interface NetworkEventTarget {
  addEventListener(type: NetworkEventType, listener: () => void): void;
  removeEventListener(type: NetworkEventType, listener: () => void): void;
}

export interface NetworkEnv {
  readonly navigator?: NavigatorLike | null;
  readonly window?: NetworkEventTarget | null;
}

/** Thông điệp mất mạng chuẩn 3 phần (CONVENTIONS.md §7.3). */
export const OFFLINE_BANNER_MESSAGE =
  'Mất kết nối mạng. Các thay đổi chưa gửi sẽ không lưu được lên máy chủ lúc này. Kiểm tra kết nối; nội dung bạn đang gõ vẫn được giữ trên trình duyệt.';

const ONLINE_STATE: NetworkState = Object.freeze({
  status: 'online',
  isOffline: false,
  visible: false,
  message: null,
});

const OFFLINE_STATE: NetworkState = Object.freeze({
  status: 'offline',
  isOffline: true,
  visible: true,
  message: OFFLINE_BANNER_MESSAGE,
});

/** Đọc trạng thái kết nối từ navigator.onLine; an toàn khi SSR (mặc định online). */
export function getNetworkStatus(nav?: NavigatorLike | null): NetworkStatus {
  const target = nav !== undefined ? nav : typeof navigator !== 'undefined' ? navigator : undefined;
  if (!target || typeof target.onLine !== 'boolean') {
    return 'online';
  }
  return target.onLine ? 'online' : 'offline';
}

/** Chuyển trạng thái mạng sang trạng thái hiển thị của thanh báo (tự ẩn khi online). */
export function getNetworkState(status: NetworkStatus): NetworkState {
  return status === 'offline' ? OFFLINE_STATE : ONLINE_STATE;
}

/** Đọc nhanh trạng thái hiển thị hiện tại từ môi trường trình duyệt hoặc SSR. */
export function readNetworkState(nav?: NavigatorLike | null): NetworkState {
  return getNetworkState(getNetworkStatus(nav));
}

/** Theo dõi sự kiện online/offline của window; an toàn khi SSR và trả hàm huỷ đăng ký. */
export function subscribeNetworkStatus(
  onChange: (state: NetworkState) => void,
  env?: NetworkEnv,
): () => void {
  const targetWindow =
    env && 'window' in env ? env.window : typeof window !== 'undefined' ? window : undefined;

  if (!targetWindow) {
    return () => {};
  }

  const handleOffline = () => {
    onChange(OFFLINE_STATE);
  };

  const handleOnline = () => {
    onChange(ONLINE_STATE);
  };

  targetWindow.addEventListener('offline', handleOffline);
  targetWindow.addEventListener('online', handleOnline);

  return () => {
    targetWindow.removeEventListener('offline', handleOffline);
    targetWindow.removeEventListener('online', handleOnline);
  };
}
