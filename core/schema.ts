/**
 * Nguồn sự thật duy nhất cho mô hình dữ liệu Firestore. Mô tả đầy đủ: docs/DATA-MODEL.md.
 * Không có collection flag: flag luôn được tính từ HMAC, không lưu ở đâu cả.
 */
export const C = {
  users: 'users',                    // users/{userId}
  progress: 'progress',              // progress/{userId}_{labId}
  notes: (progressId: string) => `progress/${progressId}/notes`,  // ghi chú "đã thử gì" (mở L3)
  submissions: 'submissions',        // log mọi lần nộp flag, kèm giá trị
  reviewQueue: 'reviewQueue',        // flag của người khác bị nộp lên, cho người đứng lớp xem
  events: 'events',                  // nhật ký hoạt động: login, launch, solve
  identities: 'identities',          // {provider}_{firebaseUid} -> userId (đăng nhập Google/Facebook)
  inviteClaims: 'inviteClaims',      // sha256(mã mời) -> danh tính đã dùng
  feedback: 'feedback',              // phản hồi độ khó sau khi giải: feedback/{userId}_{labId}
  announcements: 'announcements',    // thông báo của người đứng lớp
  reports: 'reports',                // báo lỗi portal, kèm trạng thái xử lý
  invites: 'invites',                // lời mời do người đứng lớp tạo (lưu băm, không lưu mã)
  rate: 'rate',                      // bộ đếm giới hạn tốc độ, tự xoá nhờ TTL trên expireAt
  meta: 'meta',                      // meta/schema: phiên bản mô hình dữ liệu
} as const;

export const SCHEMA_VERSION = 4;

export type EventType = 'login' | 'launch' | 'solve';
export interface ActivityEvent { uid: string; type: EventType; labId?: string; provider?: string; ts: number }

/** Mọi collection (không kể subcollection) để script kiểm tra duyệt qua. */
export const ROOT_COLLECTIONS = ['users', 'progress', 'submissions', 'reviewQueue', 'events', 'identities', 'inviteClaims', 'invites', 'feedback', 'announcements', 'reports', 'rate', 'meta'] as const;
