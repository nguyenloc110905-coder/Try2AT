# Rà soát hiển thị màn hình hẹp (`DSN-042`)

Kiểm tra các trang của `apps/web` ở bề rộng hẹp (`360px`–`390px`) nhằm loại bỏ cuộn ngang ngoài ý muốn.

## Các biện pháp áp dụng trong `apps/web/app/globals.css`

- Đặt `overflow-x: clip` ở `html, body` (không phá `position: sticky` của thanh điều hướng).
- Đặt `min-width: 0` cho các phần tử con trong grid/flex (`.panel`, `.card`, `.stack > *`, `.lab-grid > *`, `.home-grid > *`, `.split > *`) để khối `<pre>` và bảng tự cuộn cục bộ thay vì đẩy rộng toàn trang.
- Đặt `overflow-wrap: anywhere` cho `.md` và `.panel` để URL dài hoặc chuỗi flag không tràn khung.
- Dưới `520px`: giảm đệm ngang `.wrap` xuống `16px`, cho phép `.lab-row` xuống dòng (`flex-wrap: wrap`) và `.stats > div` co linh hoạt (`min-width: 120px`).

## Bảng rà soát các trang

| Đường dẫn                            | Mục kiểm tra                               | Trạng thái                                                               |
| ------------------------------------ | ------------------------------------------ | ------------------------------------------------------------------------ |
| `/`                                  | Hero, bảng lộ trình, khung terminal        | Đã xử lý (`overflow-x: auto` trong `.term pre`, grid 1 cột dưới `880px`) |
| `/login`                             | Khung đăng nhập, nút xã hội, ô mã mời      | Đã xử lý (`max-width: 420px`, `width: 100%`)                             |
| `/home`                              | Thẻ thống kê, tiến độ chương, cột phụ      | Đã xử lý (`.home-grid` 1 cột dưới `880px`, `.stats` co theo chiều ngang) |
| `/labs`                              | Danh sách thẻ lab, nhãn tags               | Đã xử lý (`.lab-row` `flex-wrap: wrap`)                                  |
| `/labs/[id]`                         | Đề bài markdown, nộp flag, thang gợi ý     | Đã xử lý (`.lab-grid` 1 cột dưới `880px`, `overflow-wrap: anywhere`)     |
| `/profile`                           | Đổi tên, bảng tiến độ, hành động tài khoản | Đã xử lý (bảng nằm trong `.table-wrap` cuộn ngang riêng)                 |
| `/staff`, `/admin/*`                 | Bảng hàng chờ, bảng người học, thống kê    | Đã xử lý (`.tbl-wrap` / `.table-wrap` cuộn ngang cục bộ)                 |
| `/rules`, `/privacy`, `/maintenance` | Văn bản pháp lý và thông báo bảo trì       | Đã xử lý (văn bản tự xuống dòng trong `.wrap`)                           |
