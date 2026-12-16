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

## QĐ-13 · Tổng hợp chỗ hiểu sai L3 tiền dạy thử cho Chương 1

**Ngày:** 2026-12-17 · **Trạng thái:** còn hiệu lực

Nền tảng chưa có nhật ký ghi chú L3 từ đợt dạy thử với người học bên ngoài. Vì vậy, nhóm chọn phương án rà soát tĩnh đề bài, thang gợi ý và hành vi hiện hành của Chương 1, kết hợp mô phỏng hành trình người mới để lập báo cáo nền tại `docs/pilot/ch01-l3-notes-summary.md`. Báo cáo đi kèm cấu trúc nhập liệu chuẩn để tiếp nhận dữ liệu ghi chú L3 thật sau các buổi dạy thử (`L01-052` đến `L01-055`) và không tạo số liệu giả.

_Vì sao:_ các task kế tiếp (`L01-057`, `L01-058`) cần danh sách điểm gây hiểu sai gắn trực tiếp với văn bản và mã nguồn hiện có để xử lý sớm các lỗi hiển nhiên trước khi đưa ra dạy thử. Khung phân loại và biểu mẫu nhập liệu chuẩn giúp tổng hợp ghi chú L3 thật nhanh, nhất quán và không bỏ sót tín hiệu.

_Đánh đổi:_ báo cáo nền chưa có tần suất thống kê thực tế và mới kiểm chứng trực tiếp trên tệp hiện hành của Lab 1 (`ch01-orders-idor`), còn Lab 2 đến Lab 4 dựa trên đặc tả thiết kế. Sau khi thu đủ ghi chú L3 thật trong Firestore (`progress/{id}/notes`), nhóm cần cập nhật lại báo cáo này để hiệu chỉnh ưu tiên.
