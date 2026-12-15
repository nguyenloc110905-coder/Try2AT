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

## AUT-001 · Phương thức đăng nhập

- **Mã task:** AUT-001 · Sprint 002
- **Trạng thái:** Đã chốt 2026-12-15
- **Người quyết định:** Lộc

### Quyết định

Hỗ trợ **hai** phương thức, cả hai đều chỉ dùng được khi có lời mời hợp lệ:

1. Email + mật khẩu (Firebase Auth).
2. Đăng nhập Google hoặc Facebook (Firebase Auth), bật bằng cờ `SOCIAL_LOGIN`.

Đây là ngoại lệ so với mô tả gốc của AUT-001 ("chọn một phương thức duy nhất"). Lời mời
vẫn là cổng vào duy nhất: một mã mời gắn với đúng một danh tính, không có đăng ký công
khai (nguyên tắc bất biến 12).

### Vì sao không dùng các phương thức khác

| Phương thức | Lý do loại |
|---|---|
| Tự viết hệ thống mật khẩu | Nền tảng này dạy tấn công; xác thực tự viết là bề mặt rủi ro không cần thiết. Dùng Firebase Auth |
| SMS OTP | Tốn chi phí, thu thập số điện thoại (trái nguyên tắc không thu thập dữ liệu thừa), SIM swap |
| Magic link qua email | Phụ thuộc vào việc gửi email tới được, link hết hạn gây khó chịu, thêm luồng cần kiểm thử |
| GitHub, Apple, Microsoft | Không thêm giá trị so với Google và Facebook cho nhóm hiện có, mỗi nhà cung cấp là một bề mặt cấu hình |
| Đăng ký công khai | Cấm bởi nguyên tắc bất biến 12 |

### Điều kiện an toàn

- Chỉ chấp nhận danh tính xã hội có **email đã xác minh** từ nhà cung cấp; không tự liên
  kết hai danh tính theo email chưa xác minh (tránh chiếm tài khoản).
- Facebook có thể không trả email; khi đó chỉ dùng liên kết theo mã mời.
- Thông báo lỗi đăng nhập chung một câu, không phân biệt email không tồn tại và mật khẩu
  sai (`SPEC-PORTAL.md` SCR-01).

### Đánh đổi

Hai phương thức là hai luồng phải kiểm thử và hai chỗ cấu hình trên Firebase. Chấp nhận để
người học không phải tạo thêm mật khẩu nếu muốn dùng tài khoản sẵn có.
