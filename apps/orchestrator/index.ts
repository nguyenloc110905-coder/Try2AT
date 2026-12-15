/**
 * ORC-* / FLG-023 / ADM-040 / QAT-030:
 * Bộ quản lý instance Class B (hàng đợi giới hạn song song, gia hạn có trần, truyền FLAG env, dọn container mồ côi).
 */
import express from 'express';

export interface ContainerResources {
  cpus: number;
  memoryMb: number;
  buildTimeoutMs: number;
  dockerCmdTimeoutMs: number;
}

export interface LabInstance {
  id: string;
  uid: string;
  labId: string;
  status: 'starting' | 'ready' | 'failed' | 'stopped';
  url?: string;
  env: Record<string, string>;
  resources: ContainerResources;
  createdAt: number;
  expiresAt: number;
  extensions: number;
  error?: string;
}

export interface QueueEntry {
  uid: string;
  labId: string;
  enqueuedAt: number;
}

export interface OrchestratorOpts {
  maxConcurrent: number;
  maxQueue: number;
  defaultTtlMs: number;
  extensionMs: number;
  maxExtensions: number;
  avgDurationMs: number;
  minFreeDiskMb?: number;
  freeDiskMbFn?: () => number;
  readyCheck?: (inst: LabInstance) => Promise<boolean>;
}

const DEFAULT_OPTS: OrchestratorOpts = {
  maxConcurrent: 20,
  maxQueue: 50,
  defaultTtlMs: 30 * 60_000,
  extensionMs: 15 * 60_000,
  maxExtensions: 3,
  avgDurationMs: 120_000,
};

export class OrchestratorError extends Error {
  constructor(
    public status: number,
    message: string,
    public code: string,
  ) {
    super(message);
  }
}

/** ORC-011: Đọc khai báo tài nguyên từ lab.yaml với giá trị mặc định an toàn. */
export function parseResourceSpec(raw?: Partial<ContainerResources>): ContainerResources {
  return {
    cpus: typeof raw?.cpus === 'number' && raw.cpus > 0 ? Math.min(raw.cpus, 4) : 0.5,
    memoryMb:
      typeof raw?.memoryMb === 'number' && raw.memoryMb >= 64 ? Math.min(raw.memoryMb, 2048) : 256,
    buildTimeoutMs:
      typeof raw?.buildTimeoutMs === 'number' && raw.buildTimeoutMs > 0
        ? raw.buildTimeoutMs
        : 60_000,
    dockerCmdTimeoutMs:
      typeof raw?.dockerCmdTimeoutMs === 'number' && raw.dockerCmdTimeoutMs > 0
        ? raw.dockerCmdTimeoutMs
        : 15_000,
  };
}

export function logStructured(
  level: 'info' | 'warn' | 'error',
  event: string,
  data: Record<string, unknown> = {},
): void {
  const entry = { ts: new Date().toISOString(), level, event, ...data };
  if (level === 'error') console.error(JSON.stringify(entry));
  else console.log(JSON.stringify(entry));
}

export class Orchestrator {
  private opts: OrchestratorOpts;
  private instances = new Map<string, LabInstance>();
  private queue: QueueEntry[] = [];
  private seq = 0;

  constructor(opts: Partial<OrchestratorOpts> = {}) {
    this.opts = { ...DEFAULT_OPTS, ...opts };
  }

  /** ORC-044: Liệt kê các instance đang chạy. */
  listRunning(): LabInstance[] {
    return [...this.instances.values()].filter(
      (i) => i.status === 'ready' || i.status === 'starting',
    );
  }

  /** ORC-028 / API-032: Tra trạng thái instance của người dùng cho một lab. */
  getUserInstance(uid: string, labId: string): LabInstance | null {
    for (const inst of this.instances.values()) {
      if (inst.uid === uid && inst.labId === labId && inst.status !== 'stopped') return inst;
    }
    return null;
  }

  /** ORC-029 / ORC-030 / ORC-031 / ORC-032 / ORC-036 / ORC-037: Cấp slot hoặc xếp hàng đợi ưu tiên người chờ lâu. */
  async launch(input: {
    uid: string;
    labId: string;
    flag: string;
    resources?: Partial<ContainerResources>;
  }): Promise<
    | { state: 'ready'; instance: LabInstance }
    | { state: 'queued'; position: number; estimatedWaitMs: number }
  > {
    const existing = this.getUserInstance(input.uid, input.labId);
    if (existing && existing.status === 'ready') return { state: 'ready', instance: existing };

    // ORC-058: Kiểm tra dung lượng đĩa trống trước khi dựng container mới.
    if (this.opts.freeDiskMbFn && this.opts.freeDiskMbFn() < (this.opts.minFreeDiskMb ?? 512)) {
      throw new OrchestratorError(507, 'Máy chủ hết dung lượng đĩa tạm thời.', 'disk_full');
    }

    const activeCount = this.listRunning().length;
    if (activeCount >= this.opts.maxConcurrent) {
      let idx = this.queue.findIndex((q) => q.uid === input.uid && q.labId === input.labId);
      if (idx === -1) {
        if (this.queue.length >= this.opts.maxQueue) {
          throw new OrchestratorError(
            503,
            'Hệ thống đang quá tải hàng đợi, vui lòng thử lại sau.',
            'queue_full',
          );
        }
        this.queue.push({ uid: input.uid, labId: input.labId, enqueuedAt: Date.now() });
        this.queue.sort((a, b) => a.enqueuedAt - b.enqueuedAt);
        idx = this.queue.findIndex((q) => q.uid === input.uid && q.labId === input.labId);
      }
      const position = idx + 1;
      const estimatedWaitMs = Math.round(
        (position / Math.max(1, this.opts.maxConcurrent)) * this.opts.avgDurationMs,
      );
      return { state: 'queued', position, estimatedWaitMs };
    }

    const id = `inst_${++this.seq}`;
    const now = Date.now();
    const inst: LabInstance = {
      id,
      uid: input.uid,
      labId: input.labId,
      status: 'starting',
      url: `http://127.0.0.1:${4200 + this.seq}`,
      env: { LAB_ID: input.labId, FLAG: input.flag, TENANT_UID: input.uid },
      resources: parseResourceSpec(input.resources),
      createdAt: now,
      expiresAt: now + this.opts.defaultTtlMs,
      extensions: 0,
    };
    this.instances.set(id, inst);

    try {
      const ready = this.opts.readyCheck ? await this.opts.readyCheck(inst) : true;
      if (!ready) throw new Error('container không sẵn sàng trong thời gian quy định');
      inst.status = 'ready';
      logStructured('info', 'instance_ready', { id: inst.id, uid: inst.uid, labId: inst.labId });
      return { state: 'ready', instance: inst };
    } catch (err) {
      inst.status = 'failed';
      inst.error = err instanceof Error ? err.message : 'khởi động thất bại';
      logStructured('error', 'instance_failed', { id: inst.id, error: inst.error });
      throw new OrchestratorError(
        502,
        `Không khởi động được môi trường lab: ${inst.error}`,
        'container_failed',
      );
    }
  }

  /** ORC-034: Bỏ khỏi hàng đợi khi người học rời đi. */
  leaveQueue(uid: string, labId: string): boolean {
    const before = this.queue.length;
    this.queue = this.queue.filter((q) => !(q.uid === uid && q.labId === labId));
    return this.queue.length < before;
  }

  /** ADM-040 / ORC-022: Gia hạn một instance, chặn vượt trần gia hạn. */
  extend(instanceId: string): LabInstance {
    const inst = this.instances.get(instanceId);
    if (!inst || inst.status !== 'ready')
      throw new OrchestratorError(404, 'Không tìm thấy instance đang chạy.', 'not_found');
    if (inst.extensions >= this.opts.maxExtensions) {
      throw new OrchestratorError(
        400,
        `Đã đạt trần gia hạn (${this.opts.maxExtensions} lần).`,
        'extension_limit',
      );
    }
    inst.extensions += 1;
    inst.expiresAt += this.opts.extensionMs;
    return inst;
  }

  /** ADM-039: Huỷ cưỡng bức một instance đang chạy. */
  cancel(instanceId: string): boolean {
    const inst = this.instances.get(instanceId);
    if (!inst || inst.status === 'stopped') return false;
    inst.status = 'stopped';
    return true;
  }

  /** ORC-024: Dọn container mồ côi / hết hạn khi khởi động lại. */
  cleanupOrphans(now = Date.now()): number {
    let cleaned = 0;
    for (const inst of this.instances.values()) {
      if (inst.status !== 'stopped' && (inst.expiresAt <= now || inst.status === 'failed')) {
        inst.status = 'stopped';
        cleaned += 1;
      }
    }
    if (cleaned > 0) logStructured('info', 'cleanup_orphans', { cleaned });
    return cleaned;
  }
}

export function createOrchestratorApp(orc = new Orchestrator()) {
  const app = express();
  app.use(express.json());

  app.get('/healthz', (_q, r) => void r.send('ok'));
  app.get('/instances', (_q, r) => void r.json({ instances: orc.listRunning() }));

  app.post('/instances/launch', async (req, res) => {
    try {
      const { uid, labId, flag, resources } = (req.body ?? {}) as {
        uid?: string;
        labId?: string;
        flag?: string;
        resources?: Partial<ContainerResources>;
      };
      if (!uid || !labId || !flag)
        return void res.status(400).json({ error: 'Thiếu uid, labId hoặc flag.' });
      const out = await orc.launch({ uid, labId, flag, resources });
      res.status(out.state === 'ready' ? 201 : 202).json(out);
    } catch (err) {
      if (err instanceof OrchestratorError)
        return void res.status(err.status).json({ error: err.message, code: err.code });
      res.status(500).json({ error: 'Lỗi orchestrator nội bộ.' });
    }
  });

  app.post('/instances/:id/extend', (req, res) => {
    try {
      res.json(orc.extend(String(req.params.id)));
    } catch (err) {
      if (err instanceof OrchestratorError)
        return void res.status(err.status).json({ error: err.message, code: err.code });
      res.status(500).json({ error: 'Lỗi orchestrator nội bộ.' });
    }
  });

  app.delete('/queue', (req, res) => {
    const uid = String(req.query.uid ?? '');
    const labId = String(req.query.labId ?? '');
    res.json({ removed: orc.leaveQueue(uid, labId) });
  });

  return app;
}
