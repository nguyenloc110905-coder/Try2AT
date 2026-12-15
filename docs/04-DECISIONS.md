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

## PLN-001 · Tên dự án và nguồn sự thật

- **Mã task:** PLN-001 · Sprint 001
- **Trạng thái:** Đề xuất, chờ Lộc ký và Anh + Tuấn review
- **Ngày:** 2026-12-15
- **Người quyết định:** Lộc · reviewer đề xuất: Anh, Tuấn

### Bối cảnh

Bốn tài liệu gốc (`TASKS.md`, `BACKLOG-FULL.md`, `SPEC-PORTAL.md`, `CONVENTIONS.md`)
gọi dự án là "Không Đề (tên tạm)". Jira, repo GitHub và các tài liệu trong repo gọi
là Try2AT. Code hiện có (prototype v2.1) lệch với `SPEC-PORTAL.md` ở mã endpoint,
cơ chế xác thực và phạm vi collection; xem bảng đầy đủ ở `docs/SOURCE-OF-TRUTH.md`.
Không có quy tắc nào nói bên nào đúng khi hai bên khác nhau.

### Quyết định

1. **Tên dự án: Try2AT.** "Không Đề" bỏ khỏi bốn tài liệu gốc.
2. **Nguồn sự thật theo thứ tự ưu tiên khi mâu thuẫn:**
   1. Nguyên tắc bất biến (`TASKS.md` mục 1, `docs/INVARIANTS.md`)
   2. Sổ quyết định này (mục mới hơn thay mục cũ)
   3. `SPEC-PORTAL.md` (hành vi, endpoint, màn hình)
   4. `CONVENTIONS.md`, rồi `TASKS.md` và `BACKLOG-FULL.md`
   5. Code hiện có
3. **Code hiện có là prototype, không phải hợp đồng.** Chỗ code khác spec thì sửa
   code theo spec, trừ khi có mục QĐ mới đổi spec (`CONVENTIONS.md` 4.5: spec trước,
   code sau). Danh sách lệch và hướng xử lý: `docs/SOURCE-OF-TRUTH.md`.
4. **Mã endpoint:** `EP-01` đến `EP-35` trong `SPEC-PORTAL.md` là mã chuẩn, mã nhận
   dạng không đổi sau khi phát hành. **Phạm vi collection:** theo `TASKS.md` Phụ lục A,
   bổ sung theo bảng đã duyệt ở `docs/SOURCE-OF-TRUTH.md`.

### Điểm chưa chốt (cần Lộc quyết)

- Xác thực: spec dùng Firebase ID token qua `Authorization: Bearer`; prototype dùng
  cookie `psess` và mã mời. Đề xuất theo spec.
- Vai trò: spec là custom claims `student|instructor`; prototype lưu `role` trong
  `users` với `student|staff`. Đề xuất theo spec (nguyên tắc bất biến 2).
- Đăng nhập Google/Facebook (commit `0380d2e`): `TASKS.md` P0-04 chọn một phương thức
  email + mật khẩu. Giữ hay bỏ cần một mục QĐ riêng.
- Catalog lab: spec có collection `labs` đồng bộ từ `lab.yaml`; prototype chỉ đọc
  `lab.yaml` trực tiếp. Cần chọn một.
- Số mức gợi ý: tài liệu ghi "bốn mức" nhưng bảng có L0 đến L4 (năm mức).

### Bằng chứng / bàn giao

- `docs/SOURCE-OF-TRUTH.md`
- Cập nhật tên trong bốn tài liệu gốc (bản gốc nằm ngoài repo, xem checklist trong
  file trên).

### Mở tiếp

REP-002, V4-001, V4-002, V4-003, V4-004, V4-022, V4-029.
