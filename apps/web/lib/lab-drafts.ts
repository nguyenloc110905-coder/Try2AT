export const LAB_DRAFT_PREFIX = 'try2at:draft:v1:';

export type LabDraftField = 'flag' | 'note';

export interface LabDraft {
  flag: string;
  note: string;
}

export interface LabDraftPatch {
  flag?: string;
  note?: string;
}

export interface DraftStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function labDraftKey(labId: string, field: LabDraftField): string {
  return `${LAB_DRAFT_PREFIX}${labId}:${field}`;
}

function resolveStorage(storage?: DraftStorage | null): DraftStorage | null {
  if (storage !== undefined) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function safeRead(storage: DraftStorage | null, key: string): string {
  if (!storage) return '';
  try {
    return storage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function safeWrite(storage: DraftStorage | null, key: string, value: string): boolean {
  if (!storage) return false;
  try {
    if (value.length === 0) {
      storage.removeItem(key);
    } else {
      storage.setItem(key, value);
    }
    return true;
  } catch {
    return false;
  }
}

function safeRemove(storage: DraftStorage | null, key: string): boolean {
  if (!storage) return false;
  try {
    storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

/** Khôi phục bản nháp flag và ghi chú cho một bài lab (an toàn khi SSR hoặc localStorage lỗi). */
export function loadLabDraft(labId: string, storage?: DraftStorage | null): LabDraft {
  if (!labId.trim()) return { flag: '', note: '' };
  const store = resolveStorage(storage);
  return {
    flag: safeRead(store, labDraftKey(labId, 'flag')),
    note: safeRead(store, labDraftKey(labId, 'note')),
  };
}

/** Lưu từng phần bản nháp (chỉ cập nhật trường có trong patch, không đụng trường còn lại). */
export function saveLabDraft(
  labId: string,
  patch: LabDraftPatch,
  storage?: DraftStorage | null,
): boolean {
  if (!labId.trim()) return false;
  const store = resolveStorage(storage);
  if (!store) return false;

  let ok = true;
  if (patch.flag !== undefined) {
    ok = safeWrite(store, labDraftKey(labId, 'flag'), patch.flag) && ok;
  }
  if (patch.note !== undefined) {
    ok = safeWrite(store, labDraftKey(labId, 'note'), patch.note) && ok;
  }
  return ok;
}

/** Chỉ xoá bản nháp flag (chỉ gọi sau khi nộp flag thành công). */
export function clearLabFlagDraft(labId: string, storage?: DraftStorage | null): boolean {
  if (!labId.trim()) return false;
  const store = resolveStorage(storage);
  return safeRemove(store, labDraftKey(labId, 'flag'));
}

/** Chỉ xoá bản nháp ghi chú (chỉ gọi sau khi lưu ghi chú lên máy chủ thành công). */
export function clearLabNoteDraft(labId: string, storage?: DraftStorage | null): boolean {
  if (!labId.trim()) return false;
  const store = resolveStorage(storage);
  return safeRemove(store, labDraftKey(labId, 'note'));
}
