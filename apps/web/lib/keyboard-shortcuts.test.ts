import assert from 'node:assert/strict';
import test from 'node:test';
import {
  KEYBOARD_SHORTCUTS,
  isEditableTarget,
  matchShortcutAction,
  type EditableTargetLike,
} from './keyboard-shortcuts';

test('KEYBOARD_SHORTCUTS: có đủ danh sách lối tắt hay dùng cho portal', () => {
  const keySignatures = KEYBOARD_SHORTCUTS.map((item) => item.keys.join(' '));
  assert.ok(keySignatures.includes('?'));
  assert.ok(keySignatures.includes('Esc'));
  assert.ok(keySignatures.includes('g h'));
  assert.ok(keySignatures.includes('g l'));
  assert.ok(keySignatures.includes('g p'));
  assert.ok(keySignatures.includes('/'));
  for (const item of KEYBOARD_SHORTCUTS) {
    assert.ok(item.description.trim().length > 0);
  }
});

test('matchShortcutAction: bấm một phím ? để bật/tắt bảng tra lối tắt', () => {
  assert.deepEqual(matchShortcutAction({ key: '?' }, null), { type: 'toggle-help' });
  assert.deepEqual(matchShortcutAction({ key: '?', shiftKey: true }, null), {
    type: 'toggle-help',
  });
});

test('isEditableTarget & matchShortcutAction: bỏ qua phím tắt khi đang gõ trong input/textarea/select/contentEditable (chỉ giữ Esc)', () => {
  const inputTarget: EditableTargetLike = { tagName: 'INPUT' };
  const textareaTarget: EditableTargetLike = { tagName: 'textarea' };
  const selectTarget: EditableTargetLike = { tagName: 'SELECT' };
  const editablePropTarget: EditableTargetLike = { tagName: 'DIV', isContentEditable: true };
  const editableAttrTarget: EditableTargetLike = {
    tagName: 'DIV',
    getAttribute: (name: string) => (name === 'contenteditable' ? 'true' : null),
  };
  const buttonTarget: EditableTargetLike = { tagName: 'BUTTON', isContentEditable: false };

  assert.equal(isEditableTarget(inputTarget), true);
  assert.equal(isEditableTarget(textareaTarget), true);
  assert.equal(isEditableTarget(selectTarget), true);
  assert.equal(isEditableTarget(editablePropTarget), true);
  assert.equal(isEditableTarget(editableAttrTarget), true);
  assert.equal(isEditableTarget(buttonTarget), false);
  assert.equal(isEditableTarget(null), false);
  assert.equal(isEditableTarget(undefined), false);

  for (const target of [
    inputTarget,
    textareaTarget,
    selectTarget,
    editablePropTarget,
    editableAttrTarget,
  ]) {
    assert.deepEqual(matchShortcutAction({ key: '?', target }, null), { type: 'none' });
    assert.deepEqual(matchShortcutAction({ key: '/', target }, null), { type: 'none' });
    assert.deepEqual(matchShortcutAction({ key: 'g', target }, null), { type: 'none' });
    assert.deepEqual(matchShortcutAction({ key: 'h', target }, 'g'), { type: 'none' });
    assert.deepEqual(matchShortcutAction({ key: 'Escape', target }, null), {
      type: 'close-dialog',
    });
  }
});

test('matchShortcutAction: chuỗi g + h/l/p điều hướng đúng trang và bỏ qua phím lạ', () => {
  assert.deepEqual(matchShortcutAction({ key: 'g' }, null), { type: 'pending', prefix: 'g' });
  assert.deepEqual(matchShortcutAction({ key: 'h' }, 'g'), { type: 'navigate', href: '/home' });
  assert.deepEqual(matchShortcutAction({ key: 'l' }, 'g'), { type: 'navigate', href: '/labs' });
  assert.deepEqual(matchShortcutAction({ key: 'p' }, 'g'), { type: 'navigate', href: '/profile' });
  assert.deepEqual(matchShortcutAction({ key: 'z' }, 'g'), { type: 'none' });
  assert.deepEqual(matchShortcutAction({ key: 'h', shiftKey: true }, 'g'), { type: 'none' });
});

test('matchShortcutAction: phím / đưa con trỏ vào ô tìm kiếm hoặc nhập flag và bỏ qua tổ hợp phím hệ thống', () => {
  assert.deepEqual(matchShortcutAction({ key: '/' }, null), { type: 'focus-input' });
  assert.deepEqual(matchShortcutAction({ key: '/', ctrlKey: true }, null), { type: 'none' });
  assert.deepEqual(matchShortcutAction({ key: '?', metaKey: true }, null), { type: 'none' });
  assert.deepEqual(matchShortcutAction({ key: 'g', altKey: true }, null), { type: 'none' });
  assert.deepEqual(matchShortcutAction({ key: 'Escape' }, null), { type: 'close-dialog' });
});
