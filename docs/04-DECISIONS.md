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

## PLN-005 · Đồng bộ API với quy tắc capstone, xác thực, ghi chú, writeup, reset, lời mời và export

- **Mã task:** PLN-005 · Sprint 002
- **Trạng thái:** Đã chốt 2026-12-15
- **Người quyết định:** Lộc

### Bối cảnh

`TASKS.md`, `SPEC-PORTAL.md` và code prototype nói khác nhau ở một số chỗ. PLN-001 đã
chốt thứ tự ưu tiên: spec thắng code. Quyết định này đối chiếu từng mục và chốt chỗ
còn mâu thuẫn giữa `TASKS.md` và `SPEC-PORTAL.md`.

### Đối chiếu

| Chủ đề | TASKS | SPEC | Kết luận |
|---|---|---|---|
| Xác thực | `verifyIdToken`, 401 | Bearer + `AUTH_REQUIRED` (EP chung 1.1) | Khớp, theo PLN-001 |
| Ghi chú mở L3 | "ba dòng" (P0-18) | tối thiểu **120 ký tự**, chặn lặp (EP-20) | **120 ký tự** theo SPEC. Sửa P0-18 |
| Writeup | L4 mở khi giải xong hoặc 7 ngày (P0-17) | EP-21, `WRITEUP_LOCKED` không lộ nội dung | Khớp |
| Reset lab | "reset lab của tôi", không xoá tiến độ (P1-06) | EP-14, 5 lần/giờ/lab | Khớp |
| Lời mời | mời tài khoản và đặt vai trò (P0-12) | EP-01 đến 04 | Khớp; vai trò đặt qua EP-29 |
| Export dữ liệu | người học tự xoá được (X-04) | EP-08, EP-09 | Khớp |
| Vai trò quản lý | `instructor` | `instructor` | **Đổi thành `admin`** (xem dưới) |
| Capstone: gợi ý | chỉ L4 sau khi giải (P2-04) | EP-17 chỉ trả mức 4 | Khớp |
| Capstone: bước | một con số, không lộ tên (P2-03) | EP-16 `{done,total}` | Khớp; chỉ hai số |
| Capstone: payload | không `tags`, không `class` (SCR-05) | EP-10, EP-11 xoá trường ở server | Khớp |

### Quyết định

1. **Ghi chú L3:** tối thiểu 120 ký tự sau khi bỏ khoảng trắng thừa, chặn nội dung lặp một
   ký tự hoặc một từ. Sửa `TASKS.md` P0-18 và `docs/DATA-MODEL.md` cho khớp. Kiểm ở server.
2. **Tên vai trò quản lý:** đổi `instructor` thành **`admin`**, chữ hiển thị là "quản trị
   viên" (không còn "giảng viên"). Đường dẫn `/api/admin/*` giữ nguyên. Thay trong
   `SPEC-PORTAL.md`, `CONVENTIONS.md` (bảng thuật ngữ 7.7), `TASKS.md`, rules và test.
3. **Writeup do người học viết** (SPEC SCR-06, chờ quản trị viên duyệt): **bỏ hẳn**. Chỉ có
   writeup chính thức do tác giả lab viết (EP-21). Bỏ phần "khu viết writeup của mình" khỏi
   SCR-06 và task P4-04 trong `TASKS.md` (đánh dấu huỷ, không tái sử dụng mã).
4. **Tính năng giao diện đã mô tả nhưng chưa có endpoint**, thêm vào `SPEC-PORTAL.md` ở
   phase 0 hoặc hoãn như sau:

| Cần | Quyết định |
|---|---|
| Đánh dấu "đã xem" trang chào (SCR-02) | Thêm `POST /api/me/welcome-seen`, ghi `welcomeSeenAt` (phase 0) |
| Lịch sử đăng nhập gần đây (SCR-08) | Hoãn; Firebase Auth không cho sẵn, cần bảng riêng. Bỏ khỏi SCR-08 phase 0 |
| Đăng xuất khỏi mọi thiết bị (SCR-08) | Dùng Firebase `revokeRefreshTokens` qua `POST /api/me/sessions/revoke` (phase 0) |
| Đổi mật khẩu (SCR-08) | Phía client bằng Firebase SDK, không cần endpoint portal |
| Chế độ bảo trì (5.3) | Cờ cấu hình, không cần endpoint |
| Writeup do người học viết (SCR-06) | Bỏ hẳn |

5. **Thêm vào `SPEC-PORTAL.md`** hai mục mới theo `CONVENTIONS.md` 4.5 (spec trước, code
   sau): `EP-36 POST /api/me/welcome-seen` và `EP-37 POST /api/me/sessions/revoke`, giới hạn
   tần suất 10 lần/giờ cho EP-37.

### Việc kéo theo

- [ ] Sửa `TASKS.md` P0-18 (120 ký tự) và các chỗ "giảng viên"/`instructor`
- [ ] Thêm EP-36 và EP-37 vào `SPEC-PORTAL.md`
- [ ] Bỏ khu writeup người học khỏi SCR-06 và đánh dấu huỷ P4-04
- [ ] Bỏ "lịch sử đăng nhập" khỏi SCR-08 phase 0
