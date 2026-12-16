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

| Tiêu chí            | npm workspaces                                   | pnpm                                  | yarn (berry)             |
| ------------------- | ------------------------------------------------ | ------------------------------------- | ------------------------ |
| Tốc độ cài          | Trung bình                                       | Nhanh nhất (hard-link store)          | Nhanh                    |
| Hỗ trợ workspace    | Có, gắn sẵn trong npm ≥ 7                        | Có, mạnh (filter, `-r`)               | Có                       |
| Bộ nhớ đệm trong CI | `actions/setup-node` cache sẵn, `npm ci` ổn định | Cần `pnpm/action-setup` + cache store | Cần cấu hình cache riêng |
| Phụ thuộc thêm      | Không (đi kèm Node)                              | Phải cài corepack/pnpm                | Phải cài corepack/yarn   |
| Hiện trạng repo     | `package-lock.json` đã có sẵn                    | Phải chuyển lockfile                  | Phải chuyển lockfile     |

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

## REP-001 (cập nhật) · Node 24 LTS, thay cho Node 20

- **Trạng thái:** Đã chốt 2026-12-15, thay mục REP-001 ở trên về phiên bản Node
- **Người quyết định:** Lộc

Phiên bản Node là **Node 24 LTS** (`.nvmrc` = `24`, `engines.node` >= 24.12). Trình quản
lý gói vẫn là npm workspaces.

_Vì sao:_ `firebase@13` yêu cầu Node >= 24.12; các test lab-shop dùng `node:sqlite`
(Node >= 22.5). Giữ Node 20 làm `npm ci` hỏng và 3 test không chạy được. Ràng buộc
phiên bản Node của nhóm là thoải mái, không phải điều kiện cứng.

Cùng lúc hạ `eslint` về `^9.39.5` (và `@eslint/js` về `^9.39.5`) vì `eslint-plugin-react@7.37.5`
chưa hỗ trợ `eslint@10`; lockfile được tạo lại để khớp workspace.

---

## ORC-042 · Trang báo instance đã hết hạn (`/instance-expired` và fallback tĩnh cho proxy)

- **Ngày:** 2026-12-17
- **Trạng thái:** Đã chốt

Khi phiên lab hết hạn hoặc người học mở lại URL cũ của một instance đã dừng, hệ thống dùng hai lớp hiển thị đồng bộ:

1. **Trang Next.js tại `apps/web/app/instance-expired/page.tsx`** (route `/instance-expired`, nhận tuỳ chọn `?lab=<labId>&returnUrl=<internalPath>`): dùng khi portal hoặc reverse proxy chuyển hướng về web app; `lab` chỉ chấp nhận slug hợp lệ và `returnUrl` chỉ chấp nhận đường dẫn nội bộ bắt đầu bằng `/` (chặn open redirect và vòng lặp tự chuyển hướng).
2. **Trang HTML tĩnh độc lập tại `deploy/caddy/instance-expired.html`** (gắn vào `deploy/Caddyfile` cho `*.lab.example.com` qua fallback `handle` và `handle_errors` 502/503/504): dùng khi người học mở thẳng URL cũ của instance đã tắt, không phụ thuộc Next.js hay container upstream.

_Vì sao:_ Người học truy cập lại URL instance cũ thường gặp lỗi `502/503` thô của reverse proxy nếu không có fallback tĩnh ở lớp proxy; đồng thời portal vẫn cần một route `/instance-expired` có ngữ cảnh bài lab (`?lab=...&returnUrl=...`) để đưa người học bấm **Mở lại lab** trong một bước.

_Đánh đổi:_ Cần duy trì hai mẫu giao diện (Next.js và HTML tĩnh cho Caddy) có cùng thông điệp 3 phần tiếng Việt. Đổi lại, trang báo hết hạn hoạt động ổn định cả khi upstream lab lẫn dịch vụ web gặp sự cố tạm thời và không phụ thuộc tài nguyên bên ngoài.
