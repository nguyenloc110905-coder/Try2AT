import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MemoryStore } from '../../core/store.ts';
import { loadConfig } from './config.ts';
import { LabsService, computeLabLockReason, computeLabLocks, sortLabs } from './labs-service.ts';

describe('API-022: computeLabLocks', () => {
  const sample = [
    { id: 'c1-a', chapter: 1, mode: 'guided' as const },
    { id: 'c1-cap', chapter: 1, mode: 'capstone' as const },
    { id: 'c2-a', chapter: 2, mode: 'guided' as const },
    { id: 'c2-cap', chapter: 2, mode: 'capstone' as const },
    { id: 'c3-a', chapter: 3, mode: 'guided' as const },
  ];

  it('chương 1 luôn mở; chương 2 và 3 bị khoá khi chưa qua capstone chương 1', () => {
    const locks = computeLabLocks(sample, new Set(['c1-a']));
    assert.equal(locks.get('c1-a'), false);
    assert.equal(locks.get('c1-cap'), false);
    assert.equal(locks.get('c2-a'), true);
    assert.equal(locks.get('c2-cap'), true);
    assert.equal(locks.get('c3-a'), true);
  });

  it('qua capstone chương 1 thì mở chương 2, nhưng chương 3 vẫn khoá tới khi qua capstone chương 2', () => {
    const locks = computeLabLocks(sample, new Set(['c1-cap']));
    assert.equal(locks.get('c2-a'), false);
    assert.equal(locks.get('c2-cap'), false);
    assert.equal(locks.get('c3-a'), true);

    const allOpen = computeLabLocks(sample, new Set(['c1-cap', 'c2-cap']));
    assert.equal(allOpen.get('c3-a'), false);
  });

  it('chương không có capstone thì không khoá chương kế tiếp', () => {
    const noCapstone = [
      { id: 'c1-a', chapter: 1, mode: 'guided' as const },
      { id: 'c2-a', chapter: 2, mode: 'guided' as const },
    ];
    const locks = computeLabLocks(noCapstone, new Set());
    assert.equal(locks.get('c1-a'), false);
    assert.equal(locks.get('c2-a'), false);
  });

  it('LabsService.list trả về trường locked cho từng lab', async () => {
    const cfg = loadConfig({
      MASTER_SECRET: 'test-master-secret-test-master-secret-00',
      ALLOW_UNVERIFIED: '1',
      HEALTH_FILE: '/nonexistent',
      LAB_URL_TEMPLATE: 'http://lab.test',
      INVITES: 'a:u_a:An',
      FIREBASE_PROJECT_ID: 'test',
    } as NodeJS.ProcessEnv);
    const svc = new LabsService(new MemoryStore(), cfg);
    const list = await svc.list('u_a');
    assert.equal(list.length >= 1, true);
    assert.equal(list[0].locked, false);
  });

  it('API-021: sortLabs sắp xếp theo chương, guided trước capstone, rồi theo id', () => {
    const unsorted = [
      { id: 'c2-a', chapter: 2, mode: 'guided' as const },
      { id: 'c1-cap', chapter: 1, mode: 'capstone' as const },
      { id: 'c1-b', chapter: 1, mode: 'guided' as const },
      { id: 'c1-a', chapter: 1, mode: 'guided' as const },
    ];
    assert.deepEqual(
      sortLabs(unsorted).map((x) => x.id),
      ['c1-a', 'c1-b', 'c1-cap', 'c2-a'],
    );
  });

  it('computeLabLockReason gives non-self-referential lock message for ch01-capstone and chapter gates', () => {
    const labs = [
      { id: 'ch01-orders-idor', chapter: 1, mode: 'guided' as const },
      { id: 'ch01-info-errors', chapter: 1, mode: 'guided' as const },
      {
        id: 'ch01-capstone',
        chapter: 1,
        mode: 'capstone' as const,
        prerequisites: ['ch01-orders-idor', 'ch01-info-errors'],
      },
      { id: 'ch02-mfa-step', chapter: 2, mode: 'guided' as const },
    ];

    assert.equal(
      computeLabLockReason(labs[2], labs, new Set(['ch01-orders-idor'])),
      'Complete all Chapter 1 guided labs to unlock this Capstone assessment',
    );
    assert.equal(
      computeLabLockReason(labs[3], labs, new Set(['ch01-orders-idor'])),
      'Complete Chapter 1 Capstone to unlock Chapter 2 labs',
    );
    assert.equal(
      computeLabLockReason(labs[2], labs, new Set(['ch01-orders-idor', 'ch01-info-errors'])),
      null,
    );
  });
});
