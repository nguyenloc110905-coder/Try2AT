# Sổ quyết định (Decision Log)

Mỗi mục là một quyết định đã chốt cho nền tảng Try2AT. Thay đổi contract/kiến trúc
phải bổ sung một mục mới ở đây trước khi hiện thực.

---

## REP-001 · Trình quản lý gói và phiên bản Node

- **Mã task:** REP-001 (TR2-2036) · Sprint 001
- **Trạng thái:** Đã chốt
- **Ngày:** 2026-12-13
- **Người quyết định:** Tuấn (FullStack) · reviewer đề xuất: Anh

### Bối cảnh

Repo là một monorepo nhiều phần (`apps/portal`, `apps/web`, `apps/lab-shop`,
`core/`, `cli/`, `labs/`) chạy trên Node.js + TypeScript. Cần chốt **một** trình
quản lý gói và **một** phiên bản Node dùng chung cho mọi máy dev và CI, để tránh
lệch lockfile và lệch runtime giữa các thành viên.

### Các lựa chọn đã cân nhắc

| Tiêu chí | npm workspaces | pnpm | yarn (berry) |
|---|---|---|---|
| Tốc độ cài | Trung bình | Nhanh nhất (hard-link store) | Nhanh |
| Hỗ trợ workspace | Có, gắn sẵn trong npm ≥ 7 | Có, mạnh (filter, `-r`) | Có |
| Bộ nhớ đệm trong CI | `actions/setup-node` cache sẵn, `npm ci` ổn định | Cần `pnpm/action-setup` + cache store | Cần cấu hình cache riêng |
| Phụ thuộc thêm | Không (đi kèm Node) | Phải cài corepack/pnpm | Phải cài corepack/yarn |
| Hiện trạng repo | `package-lock.json` đã có sẵn | Phải chuyển lockfile | Phải chuyển lockfile |

### Quyết định

1. **Trình quản lý gói: `npm` (npm workspaces).**
   - Lý do: repo đã dùng `package-lock.json`, chuyển sang pnpm/yarn tốn công và
     rủi ro lệch lockfile mà không đổi lại lợi ích đáng kể ở quy mô đội 5 người.
   - npm đi kèm Node nên không cần công cụ ngoài; CI dùng `npm ci` tái lập chính xác.
   - Lợi thế tốc độ của pnpm chưa đủ để bù chi phí di cư ở giai đoạn này; nếu sau này
     số package tăng mạnh và thời gian cài CI thành nút cổ chai, sẽ mở một quyết định
     mới để xét lại pnpm.

2. **Phiên bản Node: Node 20 LTS ("Iron").**
   - Lý do: khớp `@types/node ^20` đang dùng; là bản LTS được hỗ trợ dài hạn, ổn định
     cho cả Next.js 15 và các script `tsx`.
   - Khoá bằng `.nvmrc` (giá trị `20`) ở gốc repo; trường `engines` trong
     `package.json` chặn chạy trên phiên bản thấp hơn.

### Bằng chứng / bàn giao

- `.nvmrc` ở gốc repo (giá trị `20`).
- `engines` trong `package.json`: `node >= 20`, `npm >= 10`.
- Cài đặt chuẩn trên máy mới: `nvm use` rồi `npm ci`.

### Mở tiếp

- REP-002 · Khởi tạo workspace gốc (dùng npm workspaces theo quyết định này).

---

## PLN-003 · Phạm vi secret, lưu submission và chính sách nộp flag của người khác

- **Mã task:** PLN-003 · Sprint 001
- **Trạng thái:** Đã chốt 2026-12-15
- **Ngày:** 2026-12-15
- **Người quyết định:** Lộc

### Bối cảnh

Người học là người đang được dạy tấn công, nên mọi thứ họ chạm được phải coi là có thể
bị khai thác. App lab được thiết kế để bị khai thác. Cần chốt ba việc: flag không
được lưu, ai giữ secret nào, và portal ghi gì về lần nộp flag rồi giữ bao lâu.
Prototype hiện lưu nguyên giá trị mọi lần nộp (`submissions.value`).

### Quyết định

**1. Không lưu flag (nguyên tắc bất biến 5, QĐ-04).** Flag luôn tính từ
`labSecret` và uid đã xác thực, tại chỗ cần dùng. Không bảng flag, không cột flag,
không bộ nhớ đệm, không trong repo, seed, HTML ban đầu hay response.

**2. Phạm vi secret.**

| Secret | Ai giữ | Không được ở |
|---|---|---|
| `MASTER_SECRET` | Chỉ server portal | Bundle client, app lab, orchestrator, repo, log |
| `labSecret(labId, version)` | Portal tính; app lab đó chỉ nhận secret của chính nó | Lab khác, client, log |
| `LAB_API_KEY` | Portal và lab, khác nhau giữa dev và prod | Client, repo |
| Service account Firebase | Chỉ server portal | Container lab, orchestrator |
| Mã mời | Chỉ lưu bản băm | Lưu dạng gốc, log |

Trust boundary là ranh giới portal và lab. Chiều gọi duy nhất là portal gọi lab.
Lab bị chiếm hoàn toàn thì kẻ tấn công chỉ lấy được `labSecret` của lab đó, và flag
của lab đó chứ không phải lab khác.

**3. Xoay `labSecret` từng lab.** `labSecret = HMAC(MASTER_SECRET,
"lab:" + labId + ":v" + secretVersion)` với `secretVersion >= 2`; phiên bản `1` giữ
công thức cũ `"lab:" + labId` để flag đã phát hành không đổi. `secretVersion` là trường
trong `lab.yaml`, mặc định `1`. Nghi lộ một lab thì tăng version của lab đó; flag cũ của lab đó vô
hiệu, các lab khác không đổi. Cần thêm trường vào schema `lab.yaml` (task CON liên
quan) và cập nhật `docs/FLAG-SYSTEM.md`.

**4. Lưu submission.**
- Nộp sai thường: lưu **băm có khoá** của giá trị và độ dài, không lưu nguyên văn.
- Nộp đúng: lưu `correct: true`, `solvedAt`, không lưu giá trị.
- Flag của người khác (đáng ngờ): lưu **nguyên giá trị** kèm `belongsToUid`, để giảng
  viên đối chiếu. Chỉ quản trị viên đọc được.
- Mọi bản ghi có `uid`, `labId`, thời điểm. Client không đọc, không ghi
  (`allow read, write: if false`).
- Thay đổi so với prototype: prototype lưu nguyên giá trị mọi lần nộp; cần đổi.
  Đây là sai lệch so với `TASKS.md` P0-15 ("kèm giá trị"), P0-15 cần sửa cho khớp.

**5. Thời hạn lưu.** 180 ngày cho `submissions` và `hint_notes`, xoá tự động bằng
script prune. Xoá tài khoản (EP-09) xoá ngay mọi bản ghi của người đó, không chờ hết
hạn. Nội dung này phải ghi vào trang riêng tư (`/privacy`).

**6. Chính sách phát hiện nộp flag của người khác.**
- Phản hồi cho người nộp giống hệt nộp sai (`correct: false`), cùng hình dạng, thời
  gian xử lý tương đương, không tiết lộ đã bị đánh dấu.
- Bản ghi vào hàng chờ quản trị viên (`suspicious`). **Không có hình phạt tự động** nào.
- Giao diện quản trị viên trình bày dữ kiện, không dùng từ "gian lận": hai người ngồi cạnh
  nhau mượn máy trông y hệt.
- Không có cờ nào ngoài việc ghi nhận; quyết định xử lý là của quản trị viên.

**7. Sao lưu `MASTER_SECRET`.** Bản lưu ngoài trong trình quản lý mật khẩu, do Lộc và
Anh cùng giữ. Mất `MASTER_SECRET` thì flag chưa giải, token khởi chạy lab và phiên
đang mở đều mất hiệu lực; tiến độ đã ghi (`solvedAt`) vẫn còn.

### Đánh đổi và rủi ro còn lại

- Băm có khoá cho lần nộp sai thì quản trị viên không xem được người học gõ gì ở lần
  sai thường. Chấp nhận để giảm lượng flag nằm trong DB và bản sao lưu.
- Một người chiếm được portal server là lấy được `MASTER_SECRET`. Giảm thiểu bằng
  secret chỉ ở một service và quét secret trong CI; không loại bỏ hoàn toàn.
- Xoay `MASTER_SECRET` đổi mọi flag; chỉ làm khi nghi lộ toàn hệ thống.

### Bằng chứng / bàn giao

- Quyết định này và [docs/SECRET-SCOPE.md](SECRET-SCOPE.md).
- Việc kéo theo: sửa `TASKS.md` P0-15, thêm `secretVersion` vào `lab.yaml`, đổi cách ghi
  `submissions` trong `core/store.ts`, thêm mục lưu 180 ngày vào `/privacy`.

### Mở tiếp

DAT-016, FLG-001, V4-008, FLG-037, FLG-044, FLG-025, FLG-023.
