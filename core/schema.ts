/**
 * Nguồn sự thật duy nhất cho mô hình dữ liệu Firestore. Mô tả đầy đủ: docs/DATA-MODEL.md.
 * Không có collection flag: flag luôn được tính từ HMAC, không lưu ở đâu cả.
 */
export const C = {
  users: 'users', // users/{userId}
  progress: 'progress', // progress/{userId}_{labId}
  notes: (progressId: string) => `progress/${progressId}/notes`, // ghi chú "đã thử gì" (mở L3)
  submissions: 'submissions', // log mọi lần nộp flag, kèm giá trị
  reviewQueue: 'reviewQueue', // flag của người khác bị nộp lên, cho người đứng lớp xem
  events: 'events', // nhật ký hoạt động: login, launch, solve
  identities: 'identities', // {provider}_{firebaseUid} -> userId (đăng nhập Google/Facebook)
  inviteClaims: 'inviteClaims', // sha256(mã mời) -> danh tính đã dùng
  rate: 'rate', // bộ đếm giới hạn tốc độ, tự xoá nhờ TTL trên expireAt
  meta: 'meta', // meta/schema: phiên bản mô hình dữ liệu
  invites: 'invites', // mã mời do giảng viên cấp (AUT-041 / ADM-019)
  writeups: 'writeups', // writeup người học nộp (HNT-042 / ADM-043)
  feedback: 'feedback', // phản hồi/báo hỏng lab (PAG-074 / ADM-045)
  steps: 'steps', // bước capstone đạt được (API-054 / API-055)
} as const;

export const SCHEMA_VERSION = 2;

export type EventType = 'login' | 'launch' | 'solve';
export interface ActivityEvent {
  uid: string;
  type: EventType;
  labId?: string;
  provider?: string;
  ts: number;
}

/** Mọi collection (không kể subcollection) để script kiểm tra duyệt qua. */
export const ROOT_COLLECTIONS = [
  'users',
  'progress',
  'submissions',
  'reviewQueue',
  'events',
  'identities',
  'inviteClaims',
  'rate',
  'meta',
] as const;
