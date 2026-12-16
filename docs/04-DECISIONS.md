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

## QĐ-13 · Chọn theme marketplace riêng cho bài thi cuối chương

- **Mã task:** CAP-008
- **Trạng thái:** Đã chốt
- **Ngày:** 2026-12-17

Bài thi cuối chương (capstone) Chương 1 sử dụng theme riêng `marketplace` (**Chợ Phiên B2B**, định nghĩa tại `apps/lab-shop/themes/marketplace.json`, chi tiết tại `docs/CAPSTONE-THEME.md`), không tái sử dụng 4 theme đã phân bổ cho 4 bài lab có hướng dẫn trong Chương 1 (`minimart`, `fashion`, `electronics`, `bookstore` theo `THM-035`).

_Vì sao:_ Bài thi capstone cần một bối cảnh nghiệp vụ và giao diện hoàn toàn mới để người học nhận diện rõ ranh giới với các bài lab thực hành, đồng thời tránh mọi liên tưởng ngầm tới chuyên đề lỗ hổng của từng lab trước đó. Mô hình sàn giao dịch sỉ đa gian hàng (**Chợ Phiên B2B**) cũng mở rộng tự nhiên cho các kịch bản phối hợp nhiều module nghiệp vụ (danh mục, đơn hàng, ví, quản lý gian hàng) mà không gượng ép như mô hình cửa hàng bán lẻ đơn lẻ.

_Đánh đổi:_ Phát sinh thêm một bộ token theme mới (`apps/lab-shop/themes/marketplace.json`) cần duy trì kiểm tra độ tương phản WCAG, hỗ trợ font tiếng Việt và tương thích schema `ThemeTokens` cùng các theme chuẩn; chi phí bảo trì rất nhỏ vì `apps/lab-shop/themes/theme.test.ts` đã kiểm định tự động mọi file `.json` trong thư mục `themes/`.
