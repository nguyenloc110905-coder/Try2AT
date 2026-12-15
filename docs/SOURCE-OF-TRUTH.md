# Nguồn sự thật và các chỗ code lệch spec

Theo quyết định PLN-001 (`docs/04-DECISIONS.md`). Khi hai nơi mâu thuẫn, thứ tự ưu
tiên: nguyên tắc bất biến, sổ quyết định, `SPEC-PORTAL.md`, `CONVENTIONS.md`,
`TASKS.md` và `BACKLOG-FULL.md`, rồi code.

Bảng so sánh dưới đây lấy từ `SPEC-PORTAL.md`, `TASKS.md` và code prototype v2.1
(`docs/API-CONTRACT.md`, `docs/DATA-MODEL.md` nếu có trên nhánh). Cột "Xử lý" là
đề xuất, chưa phải quyết định cuối.

## Xác thực và vai trò

| Chủ đề | Spec | Prototype | Xử lý đề xuất |
|---|---|---|---|
| Xác thực API | `Authorization: Bearer <Firebase ID token>` | Cookie `psess` ký HMAC | Đổi code theo spec |
| Vai trò | Custom claims `student`, `instructor` | `users.role` là `student`, `staff` | Đổi code theo spec |
| Tên khu giảng viên | `/api/admin/*` | `/api/staff/*` | Đổi code theo spec |
| Phương thức đăng nhập | Email + mật khẩu (P0-04) | Mã mời, Google, Facebook | Lộc chốt: giữ cả hai, sửa P0-04 và SCR-01 |

## Endpoint

| Spec | Prototype | Ghi chú |
|---|---|---|
| `EP-35 GET /api/healthz` | `GET /healthz` | Đổi đường dẫn |
| `EP-12 POST /api/labs/:id/open` | `POST /api/labs/:id/launch` | Đổi tên, thêm hàng đợi và state |
| `EP-18 POST /api/labs/:id/hints/:level` | Chưa thấy trong `docs/API-CONTRACT.md` | Kiểm lại rồi làm |
| `EP-31..34` admin | `/api/staff/reviews`, `submissions`, `events` | Đổi tên và bổ sung |
| Hình dạng response (spec 1.2) | `{ ok, data }` / `{ ok, error:{code} }` | `{ error, code }` | Đổi theo spec |

## Collection

| Collection | Spec (TASKS Phụ lục A) | Prototype | Xử lý đề xuất |
|---|---|---|---|
| `labs` | Có, đồng bộ từ `lab.yaml` | Không, đọc `lab.yaml` + `data/health.json` | Lộc chốt: theo spec, thêm collection `labs` |
| `progress` | `status`, `hintLevel`, `failedAttempts`, `stepsDone` | `activeMinutes`, `wrongSubmits`, `solvedAt` | Thống nhất tên trường |
| `hint_notes` | `{uid}_{labId}` | Subcollection `progress/{id}/notes` | Theo spec, hoặc sửa spec |
| `submissions` | `suspicious` trong cùng collection | Tách thành `reviewQueue` | Cần chọn một |
| `users.role` | Cấm | Có | Bỏ, dùng claims |
| `events`, `identities`, `inviteClaims`, `rate`, `meta` | Chưa có trong spec | Có | Bổ sung vào Phụ lục A nếu giữ |

Ghi chú tài liệu: `TASKS.md` mục 1 dùng tên `hints_unlocked`, còn Phụ lục A và
`CONVENTIONS.md` dùng `hint_notes`. Chốt `hint_notes` cho ghi chú; nếu cần lưu mức
đã mở thì đặt tên riêng và ghi vào Phụ lục A.

## Việc còn lại để đóng PLN-001

- [x] Lộc chốt năm điểm (xem mục "Các điểm Lộc đã chốt" của QĐ PLN-001)
- [ ] Anh và Tuấn review
- [ ] Thay "Không Đề" bằng "Try2AT" trong `TASKS.md`, `BACKLOG-FULL.md`,
      `SPEC-PORTAL.md`, `CONVENTIONS.md` (bốn file này chưa nằm trong repo)
- [ ] Sửa `TASKS.md` P0-04, `SPEC-PORTAL.md` SCR-01 (đăng nhập xã hội) và "bốn mức" thành "năm mức"
- [ ] Cập nhật Phụ lục A của `TASKS.md` theo quyết định về collection
