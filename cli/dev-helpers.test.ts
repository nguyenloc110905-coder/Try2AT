import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveDevStoreAndEmulator } from './dev-helpers.ts';

describe('CLI dev-helpers Windows STORE=memory fallback', () => {
  it('falls back to STORE=memory with a friendly warning when STORE=firestore and firebase CLI is missing', () => {
    const res = resolveDevStoreAndEmulator({
      argv: ['node', 'cli/dev.ts'],
      env: { STORE: 'firestore' },
      firebaseCliPath: '/nonexistent/firebase.js',
      probe: { hasLocalFirebaseCli: false, hasPathFirebaseCli: false },
    });

    assert.equal(res.store, 'memory');
    assert.equal(res.withEmulator, false);
    assert.equal(res.fellBackToMemory, true);
    assert.match(res.warning ?? '', /Falling back to STORE=memory/i);
  });

  it('keeps STORE=firestore and enables emulator when local firebase-tools CLI is installed', () => {
    const res = resolveDevStoreAndEmulator({
      argv: ['node', 'cli/dev.ts'],
      env: { STORE: 'firestore' },
      firebaseCliPath: '/repo/node_modules/firebase-tools/lib/bin/firebase.js',
      probe: { hasLocalFirebaseCli: true, hasPathFirebaseCli: false },
    });

    assert.equal(res.store, 'firestore');
    assert.equal(res.withEmulator, true);
    assert.equal(res.useLocalFirebaseCli, true);
    assert.equal(res.fellBackToMemory, false);
    assert.equal(res.warning, undefined);
  });

  it('keeps STORE=firestore and enables emulator when firebase/firebase.cmd is available on PATH', () => {
    const res = resolveDevStoreAndEmulator({
      argv: ['node', 'cli/dev.ts'],
      env: { STORE: 'firestore' },
      firebaseCliPath: '/nonexistent/firebase.js',
      probe: { hasLocalFirebaseCli: false, hasPathFirebaseCli: true },
    });

    assert.equal(res.store, 'firestore');
    assert.equal(res.withEmulator, true);
    assert.equal(res.useLocalFirebaseCli, false);
    assert.equal(res.fellBackToMemory, false);
  });

  it('keeps STORE=memory without emulator or warning when STORE is memory or unset', () => {
    const res = resolveDevStoreAndEmulator({
      argv: ['node', 'cli/dev.ts'],
      env: {},
      firebaseCliPath: '/nonexistent/firebase.js',
      probe: { hasLocalFirebaseCli: false, hasPathFirebaseCli: false },
    });

    assert.equal(res.store, 'memory');
    assert.equal(res.withEmulator, false);
    assert.equal(res.fellBackToMemory, false);
    assert.equal(res.warning, undefined);
  });
});
