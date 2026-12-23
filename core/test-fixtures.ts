import type { Progress } from './hints.ts';
import type { LabSpec } from './spec.ts';
import { MemoryStore, type User } from './store.ts';

let seq = 0;
const nextSeq = () => ++seq;

/** Tạo User giả bằng một dòng, hỗ trợ ghi đè từng trường. */
export function makeUser(over: Partial<User> = {}): User {
  const n = nextSeq();
  return {
    id: `u_test_${n}`,
    name: `Người dùng thử ${n}`,
    role: 'student',
    createdAt: 1_700_000_000_000,
    ...over,
  };
}

/** Tạo LabSpec giả bằng một dòng cho unit test. */
export function makeLabSpec(over: Partial<LabSpec> = {}): LabSpec {
  const n = nextSeq();
  const id = over.id ?? `ch01-test-${n}`;
  return {
    version: 1,
    id,
    chapter: 1,
    class: 'A',
    template: 'shop',
    theme: 'minimart',
    mode: 'guided',
    title: `Lab thử ${n}`,
    tags: ['test'],
    seed: 'seed.ts',
    flag: 'hmac',
    hints: 'hints.md',
    verify: { intended: 'verify.intended.ts', negative: 'verify.negative.ts' },
    modules: [],
    dir: `/tmp/${id}`,
    ...over,
  };
}

/** Tạo Progress giả bằng một dòng. */
export function makeProgress(over: Partial<Progress> = {}): Progress {
  return {
    firstOpenAt: 1_700_000_000_000,
    lastActivityAt: 1_700_000_060_000,
    activeMinutes: 1,
    wrongSubmits: 0,
    ...over,
  };
}

/** Khởi tạo nhanh MemoryStore có sẵn 1 user + 1 progress cho 1 lab bằng một dòng. */
export async function seedFixtureStore(
  opts: { user?: Partial<User>; labId?: string; progress?: Partial<Progress> } = {},
) {
  const store = new MemoryStore();
  const user = makeUser(opts.user);
  const lab = makeLabSpec(opts.labId ? { id: opts.labId } : {});
  const progress = makeProgress(opts.progress);
  await store.putUser(user);
  await store.putProgress(user.id, lab.id, progress);
  return { store, user, lab, progress };
}
