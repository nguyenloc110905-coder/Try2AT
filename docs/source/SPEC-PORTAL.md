# SPEC-PORTAL.md — Đặc tả portal

> Nền tảng thực hành bảo mật web. Tên: **Try2AT**.
>
> File này là hợp đồng giữa thiết kế, frontend, backend và kiểm thử. Task trong
> `BACKLOG-FULL.md` trỏ vào các mục ở đây bằng mã màn hình (`SCR-xx`) và mã
> endpoint (`EP-xx`).
>
> Khi hành vi thật khác file này, sửa file này trước rồi mới sửa mã.

**Mục lục**

1. Quy ước chung
2. Mã lỗi
3. Hợp đồng API — 37 endpoint
4. Đặc tả màn hình — 13 màn hình
5. Trạng thái toàn cục

---

## 1 · Quy ước chung

### 1.1 Xác thực

Mọi endpoint dưới `/api/` trừ `EP-35` đều yêu cầu header:

```
Authorization: Bearer <Firebase ID token>
```

Server xác minh token trước mọi logic nghiệp vụ. Thiếu token, token hỏng, token
hết hạn đều trả `401` với mã `AUTH_REQUIRED` — **không** phân biệt ba trường hợp
trong thông báo.

Endpoint `/api/internal/` không dùng token người dùng. Chúng dùng header riêng, với
khoá riêng mỗi lab suy từ `labSecret` (orchestrator dùng khoá riêng, chỉ cho `EP-26`);
khoá của lab nào chỉ hợp lệ cho `labId` của lab đó (QĐ PLN-002):

```
X-Internal-Key: <khoá nội bộ của môi trường>
```

Sai hoặc thiếu khoá → `401` `INTERNAL_AUTH_FAILED`. Các endpoint này không bao
giờ được proxy ra internet.

### 1.2 Hình dạng response

Thành công:

```json
{ "ok": true, "data": { } }
```

Thất bại:

```json
{ "ok": false, "error": { "code": "RATE_LIMITED", "message": "...", "details": { } } }
```

- `code` là hằng số, client dịch sang tiếng Việt. Không hiển thị thẳng `message`
  cho người dùng — `message` chỉ để người phát triển đọc trong log.
- `details` tuỳ chọn, chỉ chứa dữ liệu an toàn để lộ.
- Không bao giờ chứa vết ngăn xếp, tên collection, câu truy vấn.

### 1.3 Phân trang

Endpoint danh sách nhận `?limit=&cursor=`. Mặc định `limit=20`, tối đa `100`.

```json
{ "ok": true, "data": { "items": [], "nextCursor": "..." } }
```

`nextCursor` là `null` khi hết. Không trả tổng số bản ghi — đếm toàn bộ là truy
vấn đắt và không ai dùng tới.

### 1.4 Giới hạn tần suất

Endpoint có giới hạn trả thêm header:

```
X-RateLimit-Limit: 10
X-RateLimit-Remaining: 3
X-RateLimit-Reset: 1764320400
```

Vượt giới hạn → `429` `RATE_LIMITED`, `details.retryAfterSeconds`.

### 1.5 Thời gian

Mọi mốc thời gian trong response là chuỗi ISO 8601 ở múi giờ UTC, hậu tố `Z`.
Client tự đổi sang giờ địa phương để hiển thị.

### 1.6 Quy tắc 404 và 403

- Lab không tồn tại, **hoặc** tồn tại nhưng người gọi không được phép biết nó
  tồn tại (lab chưa xuất bản với học viên) → `404`. Hai trường hợp cho cùng
  phản hồi.
- Lab tồn tại và người gọi biết nó tồn tại, nhưng chưa mở khoá → `403`
  `LAB_LOCKED`, kèm điều kiện còn thiếu.

### 1.7 Giới hạn kích thước

Thân request tối đa `32 KB` cho mọi endpoint trừ `EP-21` (ghi chú) là `16 KB`.
Vượt → `413` `PAYLOAD_TOO_LARGE`, từ chối trước khi đọc hết vào bộ nhớ.

---

## 2 · Mã lỗi

| Mã | HTTP | Khi nào | Client hiển thị |
| --- | --- | --- | --- |
| `AUTH_REQUIRED` | 401 | Thiếu, hỏng, hết hạn token | Chuyển về đăng nhập |
| `INTERNAL_AUTH_FAILED` | 401 | Sai khoá nội bộ | Không hiển thị cho người dùng |
| `FORBIDDEN` | 403 | Không đủ vai trò | "Bạn không có quyền với mục này" |
| `LAB_LOCKED` | 403 | Chưa mở khoá lab | Nêu điều kiện còn thiếu |
| `HINT_LOCKED` | 403 | Chưa đủ điều kiện mở gợi ý | Nêu điều kiện còn thiếu |
| `WRITEUP_LOCKED` | 403 | Chưa đủ điều kiện xem writeup | "Giải xong hoặc đủ 7 ngày mới xem được" |
| `RULES_NOT_ACCEPTED` | 403 | Chưa đồng ý nội quy | Chuyển sang trang nội quy |
| `NOT_FOUND` | 404 | Không tồn tại hoặc không được biết | "Không tìm thấy" |
| `VALIDATION_FAILED` | 400 | Đầu vào sai schema | Nêu trường sai |
| `INVITE_INVALID` | 400 | Mã mời sai, hết hạn, đã dùng | "Lời mời không còn hiệu lực" |
| `NOTE_TOO_SHORT` | 400 | Ghi chú chưa đủ dài | Nêu số ký tự còn thiếu |
| `ALREADY_SOLVED` | 409 | Nộp lại lab đã giải | Không báo lỗi, coi như thành công |
| `INSTANCE_PENDING` | 409 | Instance đang dựng | Hiện trạng thái chờ |
| `QUEUE_FULL` | 503 | Hàng đợi đầy | "Hệ thống đang bận, thử lại sau" |
| `INSTANCE_FAILED` | 503 | Không dựng được instance | "Không mở được lab, thử lại sau" |
| `RATE_LIMITED` | 429 | Vượt giới hạn tần suất | Nêu thời gian chờ |
| `PAYLOAD_TOO_LARGE` | 413 | Thân request quá lớn | "Nội dung quá dài" |
| `INTERNAL_ERROR` | 500 | Lỗi không lường trước | Nêu mã theo dõi để báo lỗi |

---

## 3 · Hợp đồng API

### 3.1 Tài khoản và lời mời

#### EP-01 · `POST /api/invites`
Vai trò: `admin` · Giới hạn: 20 lần / giờ

```json
// request
{ "email": "a@example.com", "note": "lớp K19" }

// 200
{ "ok": true, "data": { "inviteId": "inv_...", "expiresAt": "2026-12-16T10:00:00Z" } }
```

Sinh mã ngẫu nhiên, lưu **bản băm** của mã, trả đường dẫn kích hoạt một lần duy
nhất trong response này. Không lưu mã gốc.

Lỗi: `VALIDATION_FAILED` nếu email sai định dạng · `FORBIDDEN`

#### EP-02 · `GET /api/invites`
Vai trò: `admin` · Phân trang

```json
{ "ok": true, "data": { "items": [
  { "inviteId": "inv_...", "email": "a@example.com", "status": "pending",
    "invitedBy": "uid_...", "createdAt": "...", "expiresAt": "..." }
], "nextCursor": null } }
```

`status`: `pending` | `accepted` | `revoked` | `expired`

#### EP-03 · `DELETE /api/invites/:inviteId`
Vai trò: `admin`

Thu hồi lời mời chưa dùng. Lời mời đã dùng → `409`. Sau khi thu hồi, mã không
kích hoạt được nữa.

#### EP-04 · `POST /api/invites/accept`
Vai trò: không cần token (người dùng chưa có tài khoản) · Giới hạn: 10 lần / giờ / IP

```json
// request
{ "code": "...", "password": "..." }

// 200
{ "ok": true, "data": { "customToken": "..." } }
```

Tạo tài khoản Firebase Auth, đặt custom claim `role: student`, tạo document
`users`, đánh dấu lời mời đã dùng. Trả custom token để client đăng nhập ngay.

Lỗi: `INVITE_INVALID` cho mọi trường hợp mã sai, hết hạn, đã dùng, đã thu hồi —
**một mã duy nhất**, không phân biệt.

#### EP-05 · `GET /api/me`

```json
{ "ok": true, "data": {
  "uid": "...", "email": "...", "displayName": "...",
  "role": "student", "createdAt": "...", "rulesAcceptedAt": null } }
```

`rulesAcceptedAt` là `null` khi chưa đồng ý nội quy.

#### EP-06 · `PATCH /api/me`

```json
// request — chỉ chấp nhận đúng các trường này
{ "displayName": "Nguyễn Văn A" }
```

Danh sách trắng cứng. Trường ngoài danh sách → `VALIDATION_FAILED`, không âm
thầm bỏ qua. `displayName` 2–50 ký tự.

#### EP-07 · `POST /api/me/rules-accept`

Ghi `rulesAcceptedAt`. Gọi lại khi đã đồng ý → trả `200`, không đổi mốc cũ.

#### EP-08 · `POST /api/me/export`
Giới hạn: 1 lần / 24 giờ

Xuất toàn bộ dữ liệu cá nhân: `users`, `progress`, `submissions`, `hint_notes`.
Trả `202` kèm `exportId`; tệp sẵn sàng sau xử lý nền.

#### EP-09 · `DELETE /api/me`

```json
// request
{ "confirm": "XOA TAI KHOAN" }
```

Chuỗi xác nhận phải khớp chính xác. Xoá tài khoản Auth và mọi document liên
quan. Không hoàn tác được — client phải cảnh báo rõ trước khi gọi.

### 3.2 Lab

#### EP-10 · `GET /api/labs`

```json
{ "ok": true, "data": { "chapters": [
  { "chapter": 1, "title": "Kiểm soát truy cập và luồng nghiệp vụ",
    "solved": 2, "total": 5,
    "labs": [
      { "id": "ch01-orders-idor", "title": "Đơn hàng của người khác",
        "order": 1, "mode": "guided", "tags": ["idor"],
        "status": "solved", "locked": false, "healthy": true,
        "hintLevel": 1, "solvedAt": "..." }
    ] } ] } }
```

- `status`: `locked` | `open` | `solved`
- `mode: "capstone"` → `tags` luôn là `[]`, server **xoá** trường chứ không để
  client ẩn.
- `healthy: false` khi bộ kiểm đang đỏ; client cho lab mờ và không bấm được.
- Học viên không bao giờ thấy lab `published: false`.

#### EP-11 · `GET /api/labs/:labId`

```json
{ "ok": true, "data": {
  "id": "...", "title": "...", "chapter": 1, "order": 1,
  "mode": "guided", "tags": ["idor"], "description": "<markdown>",
  "class": "A", "status": "open", "healthy": true,
  "hintLevel": 1, "failedAttempts": 3, "activeMinutes": 12,
  "openedAt": "...", "solvedAt": null,
  "steps": null } }
```

- `mode: "capstone"` → không có `tags`, không có `class`, và `steps` là
  `{ "done": 2, "total": 3 }`.
- `description` là markdown thô; client chịu trách nhiệm làm sạch trước khi
  hiển thị.

Lỗi: `NOT_FOUND` · `LAB_LOCKED` kèm `details.requires`

#### EP-12 · `POST /api/labs/:labId/open`
Giới hạn: 30 lần / giờ

Ghi nhận mở lab, tạo `progress` nếu chưa có. Với Class A gọi lab cấp tenant;
với Class B gọi orchestrator.

```json
// 200 — sẵn sàng
{ "ok": true, "data": { "state": "ready", "url": "https://...",
  "expiresAt": "2026-12-09T13:45:00Z" } }

// 200 — đang dựng
{ "ok": true, "data": { "state": "pending", "pollAfterSeconds": 3 } }

// 200 — đang xếp hàng
{ "ok": true, "data": { "state": "queued", "position": 4,
  "estimatedWaitSeconds": 300 } }
```

Lỗi: `RULES_NOT_ACCEPTED` · `LAB_LOCKED` · `QUEUE_FULL` · `INSTANCE_FAILED`

#### EP-13 · `GET /api/labs/:labId/instance`

Cùng hình dạng `data` với `EP-12`, thêm `state: "none"` khi chưa có instance.
Dùng để hỏi lại trạng thái, client gọi theo `pollAfterSeconds`.

#### EP-14 · `POST /api/labs/:labId/reset`
Giới hạn: 5 lần / giờ / lab

Xoá dữ liệu tenant và seed lại. **Không** đụng `progress` — tiến độ, mức gợi ý,
số lần sai giữ nguyên.

```json
{ "ok": true, "data": { "state": "ready", "url": "...", "expiresAt": "..." } }
```

#### EP-15 · `POST /api/labs/:labId/submit`
Giới hạn: **10 lần / 5 phút / lab**

```json
// request
{ "flag": "FLAG{...}" }

// 200 — đúng
{ "ok": true, "data": { "correct": true, "solvedAt": "...",
  "unlockedLabs": ["ch01-profile-mass-assign"] } }

// 200 — sai
{ "ok": true, "data": { "correct": false, "failedAttempts": 4 } }
```

Server cắt khoảng trắng đầu cuối trước khi so sánh. So sánh chống đo thời gian.

Lưu trữ (QĐ PLN-003): nộp đúng không lưu giá trị; nộp sai thường lưu băm có khoá
và độ dài; flag của người khác lưu nguyên giá trị kèm `belongsToUid`. Giữ 180 ngày.

Flag của người khác, flag của lab khác, và flag sai đều trả **đúng một hình
dạng**: `correct: false`. Trường hợp flag người khác được đánh dấu `suspicious`
trong `submissions` và vào hàng chờ của quản trị viên — người nộp không biết.

Nộp lại lab đã giải → `correct: true`, `solvedAt` giữ nguyên mốc cũ, không ghi
bản ghi mới.

#### EP-16 · `GET /api/labs/:labId/steps`

```json
{ "ok": true, "data": { "done": 2, "total": 3 } }
```

Chỉ hai con số. Không tên bước, không mô tả, không thứ tự, không cờ nào khác.
Lab không phải capstone → `NOT_FOUND`.

### 3.3 Gợi ý và ghi chú

#### EP-17 · `GET /api/labs/:labId/hints`

```json
{ "ok": true, "data": { "levels": [
  { "level": 0, "unlocked": true, "content": "<markdown>" },
  { "level": 1, "unlocked": true, "content": "<markdown>" },
  { "level": 2, "unlocked": false, "requires":
    { "activeMinutes": { "need": 30, "have": 12 },
      "failedAttempts": { "need": 5, "have": 3 } } },
  { "level": 3, "unlocked": false, "requires": { "noteWritten": false } }
] } }
```

Mức chưa mở **không có** trường `content`. Không trả nội dung kèm cờ ẩn.

Capstone → chỉ có mức 4, các mức khác không xuất hiện.

#### EP-18 · `POST /api/labs/:labId/hints/:level`

Mở một mức. Kiểm điều kiện ở server. Ghi log kèm lý do mở (`time` | `attempts` |
`solved` | `elapsed_days`).

```json
{ "ok": true, "data": { "level": 2, "content": "<markdown>" } }
```

Lỗi: `HINT_LOCKED` kèm `details.requires` giống hình dạng ở `EP-17`.

#### EP-19 · `GET /api/labs/:labId/notes`

```json
{ "ok": true, "data": { "text": "...", "writtenAt": "...", "revisions": 2 } }
```

Chưa viết → `data.text` là `null`.

#### EP-20 · `POST /api/labs/:labId/notes`

```json
// request
{ "text": "Mình đã thử ..." }
```

Tối thiểu 120 ký tự sau khi bỏ khoảng trắng thừa. Chặn nội dung lặp một ký tự
hoặc lặp một từ quá ngưỡng. Lưu lịch sử phiên bản, không ghi đè mất bản cũ.

Lỗi: `NOTE_TOO_SHORT` kèm `details.need` và `details.have`

#### EP-21 · `GET /api/labs/:labId/writeup`

Trả writeup khi đã giải, hoặc đã qua 7 ngày kể từ `openedAt`.

Lỗi: `WRITEUP_LOCKED` — response **không** chứa bất kỳ phần nào của nội dung.

### 3.4 Tiến độ

#### EP-22 · `GET /api/me/progress`
Phân trang

```json
{ "ok": true, "data": { "items": [
  { "labId": "...", "status": "solved", "hintLevel": 2,
    "failedAttempts": 4, "activeMinutes": 47,
    "openedAt": "...", "solvedAt": "..." } ], "nextCursor": null } }
```

Chỉ dữ liệu của người gọi. Không nhận tham số `uid`.

#### EP-23 · `GET /api/me/summary`

```json
{ "ok": true, "data": {
  "chapters": [ { "chapter": 1, "solved": 2, "inProgress": 1, "total": 5 } ],
  "totalSolved": 2, "totalLabs": 20,
  "currentChapter": 1 } }
```

### 3.5 Endpoint nội bộ

> Chỉ app lab và orchestrator gọi. Không bao giờ expose ra internet.

#### EP-24 · `POST /api/internal/activity`
Xác thực: `X-Internal-Key`

```json
{ "uid": "...", "labId": "...", "activeSeconds": 60 }
```

App lab gửi khi phát hiện hoạt động thật. Server cộng dồn, chặn gửi dồn: tối đa
một lần mỗi 30 giây mỗi cặp uid–lab; vượt thì bỏ qua im lặng, không trả lỗi.

#### EP-25 · `POST /api/internal/steps`
Xác thực: `X-Internal-Key`

```json
{ "uid": "...", "labId": "...", "step": 2 }
```

Ghi nhận một bước của capstone. Ghi nhận một lần, gọi lại cùng bước không tăng
số đếm.

#### EP-26 · `POST /api/internal/instance-state`
Xác thực: `X-Internal-Key`

Orchestrator báo trạng thái instance đổi: `ready` | `expired` | `failed`.

### 3.6 Quản trị viên

> Toàn bộ nhóm này qua `requireRole('admin')`. Có test gọi thẳng bằng
> tài khoản `student` cho từng endpoint.

#### EP-27 · `GET /api/admin/users`
Phân trang · Tham số: `?q=` tìm theo email hoặc tên

```json
{ "ok": true, "data": { "items": [
  { "uid": "...", "email": "...", "displayName": "...", "role": "student",
    "disabled": false, "solvedCount": 3, "lastActiveAt": "..." } ] } }
```

#### EP-28 · `GET /api/admin/users/:uid`

Trả hồ sơ, toàn bộ tiến độ, mức gợi ý từng lab, danh sách ghi chú.

#### EP-29 · `POST /api/admin/users/:uid/role`

```json
{ "role": "admin" }
```

Đặt custom claim. Không ghi vai trò vào Firestore. Sau khi đổi, buộc làm mới
token của người đó.

Tự đổi vai trò của chính mình → `403`.

#### EP-30 · `POST /api/admin/users/:uid/disable`

```json
{ "disabled": true }
```

Vô hiệu hoá tài khoản và thu hồi mọi phiên đang mở.

#### EP-31 · `GET /api/admin/suspicious`
Phân trang

```json
{ "ok": true, "data": { "items": [
  { "submissionId": "...", "uid": "...", "labId": "...",
    "belongsToUid": "...", "at": "...", "resolved": false } ] } }
```

`belongsToUid` là chủ thật của flag đã nộp.

#### EP-32 · `POST /api/admin/suspicious/:submissionId/resolve`

```json
{ "note": "Hai bạn ngồi cạnh nhau, đã nhắc" }
```

Đánh dấu đã xử lý. Không có hành động trừng phạt tự động nào trong hệ thống.

#### EP-33 · `GET /api/admin/labs`

```json
{ "ok": true, "data": { "items": [
  { "id": "...", "title": "...", "published": true, "healthy": true,
    "lastCheckAt": "...", "solveRate": 0.42,
    "avgHintLevel": 1.8, "avgMinutesToSolve": 73 } ] } }
```

#### EP-34 · `POST /api/admin/labs/:labId/publish`

```json
{ "published": false }
```

Ghi đè cờ xuất bản. Lần đồng bộ `lab.yaml` tiếp theo **không** ghi đè giá trị
này — đây là trường do portal quản lý.

#### EP-35 · `GET /api/healthz`
Không cần xác thực

```json
{ "ok": true, "data": { "version": "a1b2c3d", "time": "..." } }
```

Không lộ thông tin nào khác.


### 3.7 Bổ sung (PLN-005)

#### EP-36 · `POST /api/me/welcome-seen`

Ghi `welcomeSeenAt` khi người dùng xem hoặc bỏ qua trang chào (`SCR-02`). Gọi lại không
đổi mốc cũ.

```json
{ "ok": true, "data": { "welcomeSeenAt": "2026-12-16T08:00:00Z" } }
```

#### EP-37 · `POST /api/me/sessions/revoke`
Giới hạn: 10 lần / giờ

Thu hồi mọi phiên đăng nhập của chính người gọi (Firebase `revokeRefreshTokens`). Dùng cho
nút "đăng xuất khỏi mọi thiết bị" ở `SCR-08`. Người gọi phải đăng nhập lại.

---

## 4 · Đặc tả màn hình

> Mỗi màn hình nêu: mục đích, ai xem được, dữ liệu lấy từ đâu, bố cục, trạng
> thái, hành vi, màn hình hẹp, bàn phím. Thiết kế thị giác chi tiết nằm ở file
> thiết kế; file này chốt nội dung và hành vi.

### SCR-01 · Đăng nhập — `/login`

**Ai xem:** người chưa đăng nhập. Đã đăng nhập mà vào đây → chuyển về `/`.
**Dữ liệu:** không gọi API nội bộ; dùng Firebase Auth SDK.

**Bố cục**
- Tên nền tảng và một dòng mô tả
- Ô email, ô mật khẩu, nút đăng nhập
- Nút đăng nhập bằng Google và bằng Facebook; vẫn cần lời mời hợp lệ ở lần đầu
- Liên kết quên mật khẩu
- Một dòng: nền tảng chỉ dành cho thành viên được mời

**Trạng thái**
| Trạng thái | Hiển thị |
| --- | --- |
| Mặc định | Biểu mẫu trống, nút bật |
| Đang xử lý | Nút hiện chỉ báo, cả hai ô khoá |
| Sai thông tin | Một thông báo chung dưới biểu mẫu |
| Bị khoá tạm | Thông báo kèm thời gian chờ |
| Mạng lỗi | Thông báo có nút thử lại |

**Hành vi**
- Email sai định dạng báo ngay phía client, không gọi mạng.
- Email không tồn tại và mật khẩu sai cho **cùng một thông báo**: "Email hoặc
  mật khẩu không đúng."
- Sau khi đăng nhập, về trang người dùng định vào trước đó; nếu không có thì về
  `/`. Địa chỉ chuyển hướng ngoài domain bị bỏ qua.
- Thuộc tính tự điền đúng chuẩn để trình quản lý mật khẩu nhận ra.

**Màn hình hẹp:** biểu mẫu chiếm toàn chiều rộng, bàn phím ảo không che ô đang gõ.
**Bàn phím:** tiêu điểm vào ô email khi tải; phím Enter ở ô mật khẩu gửi biểu mẫu.

### SCR-02 · Chào lần đầu — `/welcome`

**Ai xem:** người đã đăng nhập, chưa từng mở lab nào. Bỏ qua được và không hiện lại.
**Dữ liệu:** `EP-05`

**Bố cục** — ba phần, cuộn dọc
1. Nền tảng này là gì, học theo chương, mỗi chương kết thúc bằng một bài không đề.
2. Cơ chế gợi ý: năm mức, mở dần theo điều kiện, mở mức nào có ghi lại.
3. Vì sao không có đáp án sẵn — một đoạn ngắn, không giảng đạo.

**Hành vi**
- Nút "Bắt đầu" đưa về `/`.
- Nút "Bỏ qua" ở góc, ghi nhận đã xem.
- Vào lại bằng URL vẫn xem được.

### SCR-03 · Danh sách lab — `/`

**Ai xem:** mọi người đã đăng nhập.
**Dữ liệu:** `EP-10`

**Bố cục**
- Thanh tiến độ tổng: đã giải bao nhiêu trên tổng số
- Bộ lọc trạng thái: tất cả · đang làm · đã giải · chưa mở
- Mỗi chương một khối: tiêu đề, mô tả ngắn, tiến độ chương
- Trong khối là lưới thẻ lab

**Thẻ lab chứa**
- Số thứ tự và tiêu đề
- Huy hiệu trạng thái
- Tags — **chỉ khi** `mode: "guided"`
- Mức gợi ý đã dùng, nếu lớn hơn 0
- Thời điểm giải, nếu đã giải

**Trạng thái thẻ**
| Trạng thái | Hiển thị |
| --- | --- |
| `locked` | Mờ, không bấm được, hiện điều kiện mở khi di chuột hoặc chạm |
| `open` | Bình thường, bấm được |
| `solved` | Dấu hoàn thành, vẫn bấm được |
| `healthy: false` | Mờ, nhãn "Đang bảo trì", không bấm được |
| Chưa xuất bản | Chỉ quản trị viên thấy, nhãn "Nháp" |

**Trạng thái trang**
- Đang tải: khung xương đúng hình dạng lưới, không nhảy bố cục khi dữ liệu về
- Rỗng: "Chưa có lab nào được mở. Quản trị viên sẽ mở khi sẵn sàng."
- Lỗi: thông báo kèm nút thử lại

**Hành vi**
- Bộ lọc lưu trong URL; bấm lùi về đúng bộ lọc cũ.
- Vừa giải xong một lab rồi quay lại → thẻ đã cập nhật, không cần tải lại thủ công.

**Màn hình hẹp:** lưới thành một cột; bộ lọc thành thanh cuộn ngang.

### SCR-04 · Chi tiết lab, chế độ chuyên đề — `/lab/:id`

**Ai xem:** người đã đồng ý nội quy và lab đã mở khoá.
**Dữ liệu:** `EP-11`, `EP-13`, `EP-17`, `EP-19`

**Bố cục** — hai cột trên màn rộng, một cột trên màn hẹp

Cột chính:
1. Tiêu đề, chương, tags
2. Mô tả lab (markdown đã làm sạch)
3. Khối instance: nút mở lab · URL · đồng hồ còn lại · nút reset
4. Khối nộp flag: ô nhập · nút nộp · số lần đã thử
5. Khối gợi ý: năm mức

Cột phụ: trạng thái lab, thời gian đã dành, mức gợi ý đã dùng.

**Khối instance — các trạng thái**
| `state` | Hiển thị |
| --- | --- |
| `none` | Nút "Mở lab" |
| `pending` | "Đang dựng lab…" kèm chỉ báo, tự hỏi lại theo `pollAfterSeconds` |
| `queued` | "Đang xếp hàng, vị trí 4" kèm ước lượng thời gian |
| `ready` | URL, nút mở tab mới, nút sao chép, đồng hồ đếm ngược |
| Hết hạn | Đồng hồ về 0, nút đổi thành "Mở lại" |
| `INSTANCE_FAILED` | Thông báo kèm nút thử lại |

Còn 5 phút thì đồng hồ đổi màu và hiện cảnh báo một lần.

**Khối nộp flag**
- Dán kèm khoảng trắng vẫn nộp đúng.
- Nộp đúng: thông báo thành công, trạng thái lab đổi ngay, ô nhập thay bằng dấu
  hoàn thành và thời điểm giải. Nếu `unlockedLabs` không rỗng, hiện thêm một
  dòng cho biết đã mở khoá lab nào.
- Nộp sai: thông báo ngắn, **không** gợi ý gì về chỗ sai. Số lần thử tăng.
- `RATE_LIMITED`: ô nhập khoá, hiện đếm ngược tới khi thử lại được.
- Lab đã giải: ẩn ô nhập.

**Khối gợi ý**
- Mức đã mở: hiện nội dung markdown.
- Mức chưa mở: hiện khoá, nêu điều kiện còn thiếu bằng số cụ thể — "cần thêm 18
  phút trong lab, hoặc thêm 2 lần thử sai".
- Mức 3 chưa viết ghi chú: hiện ô viết ghi chú ngay tại chỗ, đếm ký tự, chỉ cho
  gửi khi đủ 120 ký tự, có lưu nháp khi đang gõ.
- Bấm mở một mức luôn qua hộp thoại xác nhận, nhắc rằng việc mở được ghi lại.
- Mức 4 chỉ xuất hiện khi đã giải hoặc đã qua 7 ngày.

**Bàn phím:** làm hết một lab mà không chạm chuột được — mở lab, nộp flag, mở
gợi ý đều có tiêu điểm và phím tắt.

### SCR-05 · Chi tiết lab, chế độ capstone — `/lab/:id`

Khác `SCR-04` ở những điểm sau, phần còn lại giữ nguyên:

- **Không** có tags, không có lớp lỗ hổng, không có tên kỹ thuật ở bất kỳ đâu.
- **Không** có khối gợi ý. Không có cả phần khoá — không có dấu vết nào cho
  thấy từng có gợi ý.
- Mô tả rất ngắn: chỉ nói đây là bài tổng kết chương và mục tiêu là lấy flag.
- Thêm **đồng hồ bước**: một dòng duy nhất, "Đã đạt 2 trong 3 bước". Không tên
  bước, không mô tả, không thanh tiến trình chia đoạn có nhãn.
- Đồng hồ bước tự cập nhật trong vòng vài giây sau khi đạt bước mới.
- Mã nguồn trang và mọi payload API đều không chứa thông tin về bước. Có task
  kiểm riêng cho điều này (`PAG-046`).
- Sau khi giải: mở khối writeup.

### SCR-06 · Writeup — `/lab/:id/writeup`

**Ai xem:** người đã giải lab đó, hoặc đã qua 7 ngày kể từ lần mở đầu.
**Dữ liệu:** `EP-21`

- Hiển thị markdown đầy đủ, có mục lục khi dài hơn một màn hình.
- Chưa đủ điều kiện → chuyển về trang lab kèm thông báo, kể cả khi gõ thẳng URL.
- *(Chưa làm, hoãn sang phase 4, QĐ PLN-005)* Có khu cho người học viết writeup của mình; chỉ hiện sau khi giải. Nội dung
  người học viết chờ quản trị viên duyệt mới hiện với người khác.

### SCR-07 · Tiến độ cá nhân — `/me`

**Dữ liệu:** `EP-22`, `EP-23`

**Bố cục**
- Dòng tổng: đã giải bao nhiêu trên tổng số, đang ở chương mấy
- Mỗi chương một khối, có thanh tiến độ
- Trong khối: bảng lab gồm tiêu đề · trạng thái · mức gợi ý đã dùng · thời gian
  đã dành · thời điểm giải
- Lab có ghi chú: có lối vào xem lại ghi chú

**Yêu cầu:** đọc hiểu được trong mười giây. Nếu phải cuộn để biết mình đang ở
đâu thì bố cục sai.

**Rỗng:** "Bạn chưa mở lab nào" kèm nút vào lab đầu tiên.

### SCR-08 · Hồ sơ — `/profile`

**Dữ liệu:** `EP-05`, `EP-06`

**Khối thông tin:** email (không sửa), tên hiển thị (sửa được), ngày tham gia, vai trò.

**Khối bảo mật:** đổi mật khẩu (yêu cầu mật khẩu hiện tại) · nút đăng xuất khỏi mọi thiết bị.

**Khối dữ liệu:** yêu cầu xuất dữ liệu cá nhân · xoá tài khoản.

**Xoá tài khoản** — hai bước:
1. Hộp thoại liệt kê cụ thể những gì sẽ mất: tiến độ, ghi chú, lịch sử nộp.
2. Gõ đúng chuỗi xác nhận mới bật được nút xoá.

### SCR-09 · Nội quy — `/rules`

**Dữ liệu:** `EP-07`

- Nội dung nội quy, có ngày cập nhật.
- Nêu rõ: kỹ thuật học ở đây chỉ được dùng trên hệ thống có phép; portal ngoài
  phạm vi tấn công và có kênh báo lỗi riêng.
- Nút "Tôi đã đọc và đồng ý" ở cuối, chỉ bật sau khi cuộn hết.
- Chưa đồng ý thì mọi lần gọi `EP-12` trả `RULES_NOT_ACCEPTED` và client đưa về
  đây.

### SCR-10 · Tổng quan quản trị viên — `/admin`

**Ai xem:** `admin`. `student` vào → 404, không phải 403.
**Dữ liệu:** `EP-27`, `EP-31`, `EP-33`

**Bố cục** — bốn khối số liệu ở trên, ba danh sách ở dưới
- Số liệu: số người học · số lab đã xuất bản · số lab đang hỏng · số mục trong
  hàng chờ đáng ngờ
- Danh sách 1: lab đang hỏng bộ kiểm, kèm hỏng từ lúc nào
- Danh sách 2: mục đáng ngờ mới nhất
- Danh sách 3: lab có tỉ lệ mở mức L3 cao nhất — tín hiệu lab quá khó

### SCR-11 · Chi tiết người học — `/admin/users/:uid`

**Dữ liệu:** `EP-28`

- Hồ sơ, vai trò, trạng thái tài khoản
- Bảng tiến độ từng lab: trạng thái · mức gợi ý · số lần sai · thời gian · thời
  điểm giải
- Danh sách ghi chú "đã thử gì", đọc được toàn văn, kèm thời điểm
- Hành động: đổi vai trò · vô hiệu hoá tài khoản

Đổi vai trò của chính mình bị chặn ở cả giao diện lẫn server.

### SCR-12 · Hàng chờ đáng ngờ — `/admin/suspicious`

**Dữ liệu:** `EP-31`, `EP-32`

- Bảng: thời điểm · người nộp · lab · flag đó thuộc về ai · trạng thái xử lý
- Bấm một dòng mở chi tiết: lịch sử nộp của cả hai người quanh thời điểm đó
- Hành động: đánh dấu đã xử lý, kèm ghi chú

**Nguyên tắc hiển thị:** trang này trình bày dữ kiện, không kết luận. Không dùng
từ "gian lận" ở bất kỳ nhãn nào — hai người ngồi cạnh nhau mượn máy nhau trông y
hệt như vậy.

### SCR-13 · Trạng thái lab — `/admin/labs`

**Dữ liệu:** `EP-33`, `EP-34`

- Bảng mọi lab: tiêu đề · chương · đã xuất bản · bộ kiểm xanh hay đỏ · lần kiểm
  gần nhất · tỉ lệ giải · mức gợi ý trung bình · thời gian giải trung bình
- Sắp xếp theo từng cột
- Hành động: bật tắt xuất bản
- Lab đỏ: hiện lý do và liên kết tới báo cáo bộ kiểm

---

## 5 · Trạng thái toàn cục

### 5.1 Không tìm thấy — 404

Một câu ngắn, nút về trang chủ. Không lộ thông tin về việc tài nguyên có tồn
tại hay không.

### 5.2 Lỗi hệ thống — 500

Một câu ngắn, **mã theo dõi** để người dùng gửi khi báo lỗi, nút thử lại. Không
có vết ngăn xếp, không tên dịch vụ, không câu truy vấn.

### 5.3 Đang bảo trì

Bật tắt bằng cấu hình, không cần triển khai lại. Quản trị viên vẫn vào được để
kiểm tra.

### 5.4 Mất mạng

Thanh thông báo ở trên cùng khi mất kết nối, tự biến mất khi có lại. Thao tác
đang dở không mất dữ liệu đã gõ.

### 5.5 Token hết hạn

Client tự làm mới và thử lại **đúng một lần**. Thất bại thì về `/login`, giữ
địa chỉ trang đang xem để quay lại sau khi đăng nhập.

### 5.6 Ranh giới lỗi

Một component lỗi không làm trắng cả trang. Khu vực lỗi hiện thông báo riêng
kèm nút thử lại, phần còn lại của trang vẫn dùng được.
