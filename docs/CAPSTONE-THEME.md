# Theme cho bài thi cuối chương (Capstone) — `marketplace`

- **Mã task:** CAP-008 (phụ thuộc `THM-035`)
- **Quyết định liên quan:** QĐ-13 trong `docs/04-DECISIONS.md`
- **Tên theme:** `marketplace`
- **Thương hiệu hiển thị:** **Chợ Phiên B2B**
- **File định nghĩa:** `apps/lab-shop/themes/marketplace.json`
- **Schema áp dụng:** `ThemeTokens` tại `apps/lab-shop/themes/tokens.ts`

## 1. Đối chiếu với 4 theme đã dùng trong Chương 1

Theo bảng phân bổ `THM-035`, cả 4 theme cửa hàng bán lẻ gốc đều đã được sử dụng cho 4 bài lab có hướng dẫn (`mode: 'guided'`) của Chương 1. Theme `marketplace` được tạo mới hoàn toàn và **chưa từng được dùng trong Chương 1**:

| Theme         | Phạm vi sử dụng trong Chương 1         | Mô hình nghiệp vụ                 | Trạng thái đối chiếu       |
| ------------- | -------------------------------------- | --------------------------------- | -------------------------- |
| `minimart`    | Lab có hướng dẫn (Chương 1, `THM-035`) | Tạp hoá trực tuyến đơn gian hàng  | Đã dùng trong Chương 1     |
| `fashion`     | Lab có hướng dẫn (Chương 1, `THM-035`) | Cửa hàng thời trang đơn lẻ        | Đã dùng trong Chương 1     |
| `electronics` | Lab có hướng dẫn (Chương 1, `THM-035`) | Cửa hàng điện tử đơn lẻ           | Đã dùng trong Chương 1     |
| `bookstore`   | Lab có hướng dẫn (Chương 1, `THM-035`) | Nhà sách trực tuyến đơn lẻ        | Đã dùng trong Chương 1     |
| `marketplace` | **Bài thi cuối chương (Capstone)**     | **Sàn giao dịch sỉ đa gian hàng** | **Chưa dùng trong chương** |

## 2. Lý do `marketplace` phù hợp cho bài thi cuối chương

1. **Tự nhiên cho bài thi đa module nghiệp vụ:** Khác với 4 cửa hàng bán lẻ đơn lẻ (`minimart`, `fashion`, `electronics`, `bookstore`), **Chợ Phiên B2B** là sàn giao dịch sỉ đa gian hàng — bối cảnh tự nhiên để phối hợp nhiều module nghiệp vụ cùng lúc (danh mục mặt hàng, đơn đặt sỉ, ví/thanh toán, khu quản lý chủ gian hàng, phân quyền giữa nhiều vai trò).
2. **Tách biệt rõ ranh giới `guided` và `capstone`:** Bảng màu xanh thép/ngọc lục bảo lạnh và kiểu chữ sans-serif hiện đại tách biệt trực quan với các bài lab thực hành, tránh để người học liên tưởng theo thói quen tới chuyên đề lỗ hổng của từng lab trước đó (khớp yêu cầu chế độ `capstone` không gắn `tags` tại `docs/LAB-SPEC.md`).
3. **Đạt chuẩn kỹ thuật và kiểm thử tự động:** Khai báo đủ schema `ThemeTokens` (`apps/lab-shop/themes/tokens.ts`), hỗ trợ đầy đủ dấu tiếng Việt (`hasVietnameseSafeFont`), đạt độ tương phản WCAG 2.1 cao và được kiểm định tự động trong `apps/lab-shop/themes/theme.test.ts`; tuyệt đối không chứa flag hay dữ liệu nhạy cảm.

## 3. Bảng token màu, font và hiển thị

### Token cốt lõi

| Token     | Giá trị                                          | Vai trò / Ghi chú                                   |
| --------- | ------------------------------------------------ | --------------------------------------------------- |
| `brand`   | `Chợ Phiên B2B`                                  | Tên thương hiệu hiển thị trên tiêu đề và `<title>`  |
| `tagline` | `Sàn giao dịch sỉ đa gian hàng cho doanh nghiệp` | Khẩu hiệu mô tả ngữ cảnh sàn giao dịch B2B          |
| `bg`      | `#f4f7f9`                                        | Màu nền sáng tông xám-xanh sạch, giảm chói          |
| `fg`      | `#102333`                                        | Màu chữ chính xanh than đậm                         |
| `accent`  | `#0f6b5e`                                        | Màu nhấn xanh ngọc đậm cho tiêu đề chính và nút bấm |
| `font`    | `'Inter', 'Noto Sans', system-ui, sans-serif`    | Chuỗi font sans-serif hỗ trợ đầy đủ dấu tiếng Việt  |

### Kiểm tra độ tương phản WCAG 2.1

Tính theo hàm `contrastRatio()` trong `apps/lab-shop/themes/tokens.ts`:

| Cặp màu         | Tỷ lệ tương phản | Chuẩn đạt được                      |
| --------------- | ---------------- | ----------------------------------- |
| `fg` / `bg`     | `14.9:1`         | Vượt WCAG AAA (≥ 7.0) và AA (≥ 4.5) |
| `accent` / `bg` | `5.94:1`         | Đạt WCAG AA cho chữ thường (≥ 4.5)  |

### Token mở rộng (`fontScale`, `space`, `radius`, `copy`)

| Nhóm        | Khóa                        | Giá trị                                     |
| ----------- | --------------------------- | ------------------------------------------- |
| `fontScale` | `sm` / `base` / `lg` / `xl` | `0.875rem` / `1rem` / `1.25rem` / `1.75rem` |
| `space`     | `xs` / `sm` / `md` / `lg`   | `0.25rem` / `0.5rem` / `1rem` / `1.5rem`    |
| `radius`    | `sm` / `md` / `lg`          | `4px` / `8px` / `12px`                      |
| `copy`      | `addToCart`                 | `Thêm vào đơn sỉ`                           |
| `copy`      | `emptyCatalog`              | `Chưa có mặt hàng nào trên sàn.`            |
