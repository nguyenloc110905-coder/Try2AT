import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ApiError } from './api';
import {
  DEFAULT_MAINTENANCE_MESSAGE,
  MAINTENANCE_API_PATH,
  MAX_MAINTENANCE_MESSAGE_LENGTH,
  createMaintenancePayload,
  fetchMaintenanceState,
  formatMaintenanceError,
  formatMaintenanceTime,
  normalizeMaintenanceState,
  submitMaintenanceState,
  toDateTimeLocalValue,
  validateMaintenanceInput,
  type MaintenanceApiCaller,
} from './maintenance-control';

const FIXED_NOW = Date.parse('2026-12-16T10:00:00.000Z');

describe('maintenance-control: validateMaintenanceInput & createMaintenancePayload', () => {
  it('bật bảo trì hợp lệ khi không nhập thời điểm dự kiến quay lại và luôn bật preserveRunningInstances', () => {
    const result = validateMaintenanceInput(
      {
        enabled: true,
        message: '  Đang nâng cấp cơ sở dữ liệu định kỳ.  ',
        expectedReturnAt: '',
      },
      FIXED_NOW,
    );

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.deepEqual(result.payload, {
      enabled: true,
      message: 'Đang nâng cấp cơ sở dữ liệu định kỳ.',
      expectedReturnAt: null,
      preserveRunningInstances: true,
    });
  });

  it('bật bảo trì hợp lệ khi nhập thời điểm dự kiến quay lại ở tương lai', () => {
    const payload = createMaintenancePayload(
      {
        enabled: true,
        message: 'Bảo trì máy chủ lab.',
        expectedReturnAt: '2026-12-16T11:30:00.000Z',
      },
      FIXED_NOW,
    );

    assert.equal(payload.enabled, true);
    assert.equal(payload.message, 'Bảo trì máy chủ lab.');
    assert.equal(payload.expectedReturnAt, '2026-12-16T11:30:00.000Z');
    assert.equal(payload.preserveRunningInstances, true);
  });

  it('từ chối bật bảo trì khi lý do rỗng', () => {
    const result = validateMaintenanceInput(
      {
        enabled: true,
        message: '   ',
        expectedReturnAt: null,
      },
      FIXED_NOW,
    );

    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.field, 'message');
    assert.match(result.error, /Chưa nhập lý do bảo trì/);
    assert.doesNotMatch(result.error, /!/);
  });

  it('từ chối bật bảo trì khi lý do vượt quá độ dài tối đa', () => {
    const tooLong = 'a'.repeat(MAX_MAINTENANCE_MESSAGE_LENGTH + 1);
    const result = validateMaintenanceInput(
      {
        enabled: true,
        message: tooLong,
      },
      FIXED_NOW,
    );

    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.field, 'message');
    assert.match(result.error, /vượt quá 300 ký tự/);
  });

  it('từ chối bật bảo trì khi thời điểm dự kiến quay lại sai định dạng', () => {
    const result = validateMaintenanceInput(
      {
        enabled: true,
        message: 'Nâng cấp định kỳ.',
        expectedReturnAt: 'ngay-khong-hop-le',
      },
      FIXED_NOW,
    );

    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.field, 'expectedReturnAt');
    assert.match(result.error, /không hợp lệ/);
  });

  it('từ chối bật bảo trì khi thời điểm dự kiến quay lại đã qua hoặc bằng hiện tại', () => {
    const past = validateMaintenanceInput(
      {
        enabled: true,
        message: 'Nâng cấp định kỳ.',
        expectedReturnAt: '2026-12-16T09:59:00.000Z',
      },
      FIXED_NOW,
    );
    assert.equal(past.ok, false);
    if (!past.ok) {
      assert.equal(past.field, 'expectedReturnAt');
      assert.match(past.error, /đã qua/);
    }

    const exactNow = validateMaintenanceInput(
      {
        enabled: true,
        message: 'Nâng cấp định kỳ.',
        expectedReturnAt: '2026-12-16T10:00:00.000Z',
      },
      FIXED_NOW,
    );
    assert.equal(exactNow.ok, false);
  });

  it('tắt bảo trì luôn hợp lệ, xoá expectedReturnAt và giữ preserveRunningInstances: true', () => {
    const result = validateMaintenanceInput(
      {
        enabled: false,
        message: '',
        expectedReturnAt: 'khong-can-kiem-tra-khi-tat',
      },
      FIXED_NOW,
    );

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.deepEqual(result.payload, {
      enabled: false,
      message: DEFAULT_MAINTENANCE_MESSAGE,
      expectedReturnAt: null,
      preserveRunningInstances: true,
    });
  });

  it('createMaintenancePayload ném lỗi khi dữ liệu không hợp lệ', () => {
    assert.throws(
      () =>
        createMaintenancePayload(
          { enabled: true, message: 'Bảo trì', expectedReturnAt: '2020-01-01T00:00:00.000Z' },
          FIXED_NOW,
        ),
      /đã qua/,
    );
  });
});

describe('maintenance-control: API & chuẩn hoá trạng thái', () => {
  it('normalizeMaintenanceState chuẩn hoá dữ liệu và luôn giữ preserveRunningInstances: true', () => {
    const normalized = normalizeMaintenanceState({
      enabled: true,
      message: '  Đang cập nhật hệ thống. ',
      expectedReturnAt: FIXED_NOW + 15 * 60_000,
      preserveRunningInstances: false,
      updatedAt: '2026-12-16T10:00:00.000Z',
    });

    assert.equal(normalized.enabled, true);
    assert.equal(normalized.message, 'Đang cập nhật hệ thống.');
    assert.equal(normalized.expectedReturnAt, '2026-12-16T10:15:00.000Z');
    assert.equal(normalized.preserveRunningInstances, true);
    assert.equal(normalized.updatedAt, '2026-12-16T10:00:00.000Z');

    const fallback = normalizeMaintenanceState(null);
    assert.equal(fallback.enabled, false);
    assert.equal(fallback.message, DEFAULT_MAINTENANCE_MESSAGE);
    assert.equal(fallback.preserveRunningInstances, true);
    assert.equal(fallback.expectedReturnAt, null);
    assert.equal(fallback.updatedAt, null);
  });

  it('submitMaintenanceState gọi POST /admin/maintenance với preserveRunningInstances: true', async () => {
    const calls: Array<{
      path: string;
      init?: { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: unknown };
    }> = [];

    const mockCaller: MaintenanceApiCaller = async <T>(
      path: string,
      init?: { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: unknown },
    ): Promise<T> => {
      calls.push({ path, init });
      return {
        enabled: true,
        message: 'Bảo trì định kỳ.',
        expectedReturnAt: '2026-12-16T11:00:00.000Z',
        preserveRunningInstances: true,
        updatedAt: '2026-12-16T10:05:00.000Z',
      } as T;
    };

    const payload = createMaintenancePayload(
      {
        enabled: true,
        message: 'Bảo trì định kỳ.',
        expectedReturnAt: '2026-12-16T11:00:00.000Z',
      },
      FIXED_NOW,
    );

    const saved = await submitMaintenanceState(payload, mockCaller, FIXED_NOW);
    assert.equal(calls.length, 1);
    assert.equal(calls[0]?.path, MAINTENANCE_API_PATH);
    assert.equal(calls[0]?.init?.method, 'POST');
    assert.deepEqual(calls[0]?.init?.body, {
      enabled: true,
      message: 'Bảo trì định kỳ.',
      expectedReturnAt: '2026-12-16T11:00:00.000Z',
      preserveRunningInstances: true,
    });
    assert.equal(saved.enabled, true);
    assert.equal(saved.preserveRunningInstances, true);
  });

  it('submitMaintenanceState xử lý phản hồi tối giản { ok: true } mà vẫn giữ trạng thái vừa gửi', async () => {
    const mockCaller: MaintenanceApiCaller = async <T>() => ({ ok: true }) as T;
    const payload = createMaintenancePayload(
      { enabled: false, message: 'Mở lại hệ thống.' },
      FIXED_NOW,
    );
    const saved = await submitMaintenanceState(payload, mockCaller, FIXED_NOW);

    assert.equal(saved.enabled, false);
    assert.equal(saved.preserveRunningInstances, true);
    assert.equal(saved.expectedReturnAt, null);
    assert.equal(saved.updatedAt, '2026-12-16T10:00:00.000Z');
  });

  it('fetchMaintenanceState đọc GET /admin/maintenance và chuẩn hoá kết quả', async () => {
    let seenPath = '';
    const mockCaller: MaintenanceApiCaller = async <T>(path: string) => {
      seenPath = path;
      return { enabled: true, message: 'Đang nâng cấp.' } as T;
    };

    const current = await fetchMaintenanceState(mockCaller);
    assert.equal(seenPath, MAINTENANCE_API_PATH);
    assert.equal(current.enabled, true);
    assert.equal(current.message, 'Đang nâng cấp.');
    assert.equal(current.preserveRunningInstances, true);
  });
});

describe('maintenance-control: định dạng thời gian và lỗi 3 phần', () => {
  it('formatMaintenanceError trả thông báo 3 phần rõ ràng, không dùng dấu chấm than', () => {
    const cases: Array<[unknown, 'load' | 'enable' | 'disable', RegExp]> = [
      [new ApiError(0, 'network'), 'enable', /Không kết nối được tới máy chủ/],
      [new ApiError(401, 'unauth'), 'enable', /Phiên đăng nhập giảng viên đã hết hạn/],
      [new ApiError(403, 'forbidden'), 'disable', /không có quyền giảng viên/],
      [new ApiError(404, 'not found'), 'load', /chưa kích hoạt điểm cuối/],
      [new ApiError(400, 'bad'), 'enable', /Dữ liệu gửi lên chưa hợp lệ/],
      [new ApiError(500, 'err'), 'enable', /instance lab đang chạy vẫn được giữ nguyên/],
    ];

    for (const [err, action, expected] of cases) {
      const msg = formatMaintenanceError(err, action);
      assert.match(msg, expected);
      assert.doesNotMatch(msg, /!/);
      const sentences = msg.split('.').filter((s) => s.trim().length > 0);
      assert.equal(sentences.length, 3, `Thông báo phải đủ 3 câu: ${msg}`);
    }
  });

  it('toDateTimeLocalValue và formatMaintenanceTime xử lý hợp lệ và giá trị rỗng', () => {
    assert.equal(toDateTimeLocalValue(null), '');
    assert.equal(toDateTimeLocalValue('khong-hop-le'), '');
    assert.match(
      toDateTimeLocalValue('2026-12-16T10:30:00.000Z'),
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/,
    );
    assert.equal(formatMaintenanceTime(null), 'Chưa xác định');
    assert.equal(formatMaintenanceTime('khong-hop-le'), 'Chưa xác định');
    assert.notEqual(formatMaintenanceTime('2026-12-16T10:30:00.000Z'), 'Chưa xác định');
  });
});
