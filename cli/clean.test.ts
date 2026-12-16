import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { cleanBuildArtifacts } from './clean.ts';

test('REP-043: cleanBuildArtifacts xoá các thư mục sản phẩm build đã biết', () => {
  const root = mkdtempSync(join(tmpdir(), 'clean-test-'));
  try {
    mkdirSync(join(root, 'apps/web/.next'), { recursive: true });
    mkdirSync(join(root, 'dist'), { recursive: true });
    writeFileSync(join(root, 'dist/bundle.js'), '');

    const removed = cleanBuildArtifacts(root);

    assert.deepEqual(removed.sort(), ['apps/web/.next', 'dist'].sort());
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('REP-043: cleanBuildArtifacts ở chế độ dry-run không xoá gì, chỉ báo cáo', () => {
  const root = mkdtempSync(join(tmpdir(), 'clean-test-'));
  try {
    mkdirSync(join(root, 'dist'), { recursive: true });

    const removed = cleanBuildArtifacts(root, true);

    assert.deepEqual(removed, ['dist']);
    assert.deepEqual(cleanBuildArtifacts(root), ['dist']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('REP-043: cleanBuildArtifacts không báo lỗi khi không có gì để dọn', () => {
  const root = mkdtempSync(join(tmpdir(), 'clean-test-'));
  try {
    assert.deepEqual(cleanBuildArtifacts(root), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
