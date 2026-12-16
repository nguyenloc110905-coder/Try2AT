import assert from 'node:assert/strict';
import test from 'node:test';
import { SHORTCUTS, isEditableElement, resolveShortcut } from './lib/shortcuts';

test('isEditableElement: bỏ qua khi đang gõ trong input/textarea/select/contentEditable', () => {
  assert.equal(isEditableElement({ tagName: 'INPUT' }), true);
  assert.equal(isEditableElement({ tagName: 'textarea' }), true);
  assert.equal(isEditableElement({ tagName: 'SELECT' }), true);
  assert.equal(isEditableElement({ tagName: 'DIV', isContentEditable: true }), true);
  assert.equal(isEditableElement({ tagName: 'BUTTON', isContentEditable: false }), false);
  assert.equal(isEditableElement(null), false);
});

test('resolveShortcut: phím ? bật/tắt bảng tra, f focus flag, g+<phím> điều hướng', () => {
  assert.deepEqual(resolveShortcut('?', null), { type: 'toggle-help' });
  assert.deepEqual(resolveShortcut('f', null), { type: 'focus-flag' });
  assert.deepEqual(resolveShortcut('g', null), { type: 'pending', prefix: 'g' });
  assert.deepEqual(resolveShortcut('h', 'g'), { type: 'navigate', href: '/home' });
  assert.deepEqual(resolveShortcut('l', 'g'), { type: 'navigate', href: '/labs' });
  assert.deepEqual(resolveShortcut('p', 'g'), { type: 'navigate', href: '/profile' });
  assert.deepEqual(resolveShortcut('r', 'g'), { type: 'navigate', href: '/rules' });
  assert.deepEqual(resolveShortcut('z', 'g'), { type: 'none' });
  assert.deepEqual(resolveShortcut('x', null), { type: 'none' });
});

test('SHORTCUTS: có đủ bảng tra lối tắt cho người dùng', () => {
  assert.ok(SHORTCUTS.length >= 6);
  assert.ok(SHORTCUTS.some((s) => s.keys[0] === '?'));
});
