import assert from 'node:assert/strict';
import test from 'node:test';
import {
  OFFLINE_BANNER_MESSAGE,
  getNetworkState,
  getNetworkStatus,
  readNetworkState,
  subscribeNetworkStatus,
  type NetworkEventTarget,
  type NetworkEventType,
  type NetworkState,
} from './network-status.ts';

class MockWindow implements NetworkEventTarget {
  private readonly listeners: Record<NetworkEventType, Set<() => void>> = {
    online: new Set(),
    offline: new Set(),
  };

  addEventListener(type: NetworkEventType, listener: () => void): void {
    this.listeners[type].add(listener);
  }

  removeEventListener(type: NetworkEventType, listener: () => void): void {
    this.listeners[type].delete(listener);
  }

  emit(type: NetworkEventType): void {
    for (const listener of this.listeners[type]) {
      listener();
    }
  }

  listenerCount(type: NetworkEventType): number {
    return this.listeners[type].size;
  }
}

test('UXP-035: an toàn khi SSR (không có window hoặc navigator.onLine không phải boolean)', () => {
  assert.equal(getNetworkStatus(null), 'online');
  assert.equal(getNetworkStatus({}), 'online');
  assert.equal(getNetworkStatus(), 'online');

  const ssrState = readNetworkState();
  assert.deepEqual(ssrState, {
    status: 'online',
    isOffline: false,
    visible: false,
    message: null,
  });

  let called = false;
  const unsubscribeMissingWindow = subscribeNetworkStatus(() => {
    called = true;
  });
  const unsubscribeNullWindow = subscribeNetworkStatus(
    () => {
      called = true;
    },
    { window: null },
  );

  assert.doesNotThrow(() => {
    unsubscribeMissingWindow();
    unsubscribeNullWindow();
  });
  assert.equal(called, false);
});

test('UXP-035: đọc đúng trạng thái ban đầu từ navigator.onLine và trả thông điệp chuẩn 3 phần', () => {
  const onlineState = readNetworkState({ onLine: true });
  assert.deepEqual(onlineState, {
    status: 'online',
    isOffline: false,
    visible: false,
    message: null,
  });

  const offlineState = readNetworkState({ onLine: false });
  assert.deepEqual(offlineState, {
    status: 'offline',
    isOffline: true,
    visible: true,
    message:
      'Mất kết nối mạng. Các thay đổi chưa gửi sẽ không lưu được lên máy chủ lúc này. Kiểm tra kết nối; nội dung bạn đang gõ vẫn được giữ trên trình duyệt.',
  });
  assert.equal(offlineState.message, OFFLINE_BANNER_MESSAGE);
});

test('UXP-035: chuyển trạng thái online -> offline -> online tự hiện và tự biến mất khi có mạng lại', () => {
  const mockWindow = new MockWindow();
  const observed: NetworkState[] = [];

  let current = readNetworkState({ onLine: true });
  assert.equal(current.visible, false);
  assert.equal(current.status, 'online');

  const unsubscribe = subscribeNetworkStatus(
    (next) => {
      current = next;
      observed.push(next);
    },
    { window: mockWindow },
  );

  assert.equal(mockWindow.listenerCount('offline'), 1);
  assert.equal(mockWindow.listenerCount('online'), 1);

  mockWindow.emit('offline');
  assert.equal(current.status, 'offline');
  assert.equal(current.isOffline, true);
  assert.equal(current.visible, true);
  assert.equal(current.message, OFFLINE_BANNER_MESSAGE);

  mockWindow.emit('online');
  assert.equal(current.status, 'online');
  assert.equal(current.isOffline, false);
  assert.equal(current.visible, false);
  assert.equal(current.message, null);

  assert.deepEqual(observed, [getNetworkState('offline'), getNetworkState('online')]);

  unsubscribe();
  assert.equal(mockWindow.listenerCount('offline'), 0);
  assert.equal(mockWindow.listenerCount('online'), 0);

  mockWindow.emit('offline');
  assert.equal(observed.length, 2);
});
