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
- **Trạng thái:** Lộc đã chốt 2026-12-15, chờ Anh + Tuấn review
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

### Các điểm Lộc đã chốt

1. **Xác thực API:** Firebase ID token qua `Authorization: Bearer`, theo
   `SPEC-PORTAL.md` 1.1. Cookie `psess` của prototype sẽ được thay.
2. **Vai trò:** custom claims `student` và `instructor`, không lưu `role` trong
   Firestore (nguyên tắc bất biến 2). `staff` đổi thành `instructor`.
3. **Phương thức đăng nhập:** hỗ trợ **cả hai**: email + mật khẩu qua lời mời
   (`TASKS.md` P0-04) và đăng nhập Google/Facebook (commit `0380d2e`). Đây là
   ngoại lệ so với "chọn một phương thức" của P0-04; cần sửa `TASKS.md` P0-04 và
   `SPEC-PORTAL.md` SCR-01 cho khớp. Lời mời vẫn là cổng vào duy nhất (QĐ-11:
   không đăng ký công khai).
4. **Catalog lab:** collection `labs` đồng bộ từ `lab.yaml` khi deploy. Trường
   `published` do portal quản lý, lần đồng bộ sau không ghi đè (EP-34).
5. **Thang gợi ý:** năm mức L0 đến L4. Sửa chữ "bốn mức" thành "năm mức" ở mọi
   tài liệu.

### Bằng chứng / bàn giao

- `docs/SOURCE-OF-TRUTH.md`
- Cập nhật tên trong bốn tài liệu gốc (bản gốc nằm ngoài repo, xem checklist trong
  file trên).

### Mở tiếp

REP-002, V4-001, V4-002, V4-003, V4-004, V4-022, V4-029.
