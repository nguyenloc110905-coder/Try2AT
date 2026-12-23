import assert from 'node:assert/strict';
import { it } from 'node:test';
import { sortLabs } from './labs-service.ts';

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
