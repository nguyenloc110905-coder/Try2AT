import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Orchestrator, OrchestratorError, parseResourceSpec } from './index.ts';

describe('ORC-* / FLG-023 / ADM-040 / QAT-030: orchestrator quản lý instance & hàng đợi', () => {
  it('cấp instance kèm FLAG env, parseResourceSpec và gia hạn có trần', async () => {
    const orc = new Orchestrator({ maxConcurrent: 2, maxQueue: 2, maxExtensions: 2 });
    const r = await orc.launch({
      uid: 'u1',
      labId: 'ch04-ssrf',
      flag: 'FLAG{abc}',
      resources: { cpus: 1, memoryMb: 512 },
    });
    assert.equal(r.state, 'ready');
    assert.equal(r.instance.env.FLAG, 'FLAG{abc}');
    assert.equal(r.instance.resources.cpus, 1);

    const ext1 = orc.extend(r.instance.id);
    assert.equal(ext1.extensions, 1);
    const ext2 = orc.extend(r.instance.id);
    assert.equal(ext2.extensions, 2);
    assert.throws(() => orc.extend(r.instance.id), OrchestratorError);

    const def = parseResourceSpec();
    assert.equal(def.cpus, 0.5);
    assert.equal(def.memoryMb, 256);
  });

  it('xếp hàng đợi khi vượt maxConcurrent, từ chối khi đầy, rời hàng và dọn container mồ côi', async () => {
    const orc = new Orchestrator({ maxConcurrent: 1, maxQueue: 1 });
    const first = await orc.launch({ uid: 'u1', labId: 'l1', flag: 'F1' });
    assert.equal(first.state, 'ready');

    const queued = await orc.launch({ uid: 'u2', labId: 'l1', flag: 'F2' });
    assert.equal(queued.state, 'queued');
    assert.equal(queued.position, 1);
    assert.ok(queued.estimatedWaitMs > 0);

    await assert.rejects(
      () => orc.launch({ uid: 'u3', labId: 'l1', flag: 'F3' }),
      (e: unknown) => {
        return e instanceof OrchestratorError && e.status === 503;
      },
    );

    assert.equal(orc.leaveQueue('u2', 'l1'), true);
    assert.equal(orc.cleanupOrphans(first.instance.expiresAt + 1), 1);
    assert.equal(orc.listRunning().length, 0);
  });

  it('báo lỗi 502 khi container khởi động thất bại', async () => {
    const orc = new Orchestrator({ readyCheck: async () => false });
    await assert.rejects(
      () => orc.launch({ uid: 'u1', labId: 'l1', flag: 'F1' }),
      (e: unknown) => {
        return e instanceof OrchestratorError && e.status === 502;
      },
    );
  });
});
