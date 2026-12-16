# Điều hướng bằng bàn phím trên toàn bộ nền tảng

Tài liệu quy chuẩn và danh mục kiểm tra cho `PAG-066`: người học phải làm xong một bài lab từ đầu tới cuối mà không cần chạm chuột.

## Quy chuẩn kỹ thuật

1. **Liên kết bỏ qua điều hướng (`Skip link`)**: ở đầu mọi trang trong `AppLayout`, phím `Tab` đầu tiên focus vào liên kết _Chuyển tới nội dung chính_ (`#main-content`).
2. **Vòng focus rõ ràng**: mọi phần tử tương tác (`a`, `button`, `input`, `textarea`, `select`, `summary`, `.lab-row`, `.tbl-wrap`, `.table-wrap`) kế thừa `:focus-visible` với viền `2px solid var(--accent)` và `outline-offset: 3px`.
3. **Hộp thoại (`Modal`)**: tự động đưa focus vào phần tử tương tác đầu tiên khi mở, bẫy `Tab`/`Shift+Tab` bên trong hộp thoại, bấm `Escape` để đóng, và trả focus về nút đã mở hộp thoại.
4. **Bảng rộng có thể cuộn bằng bàn phím**: `.tbl-wrap` và `.table-wrap` có `tabIndex={0}`, `role="region"` và `aria-label` để bấm `Tab` vào rồi cuộn ngang bằng phím mũi tên trái/phải.
5. **Biểu mẫu và phím tắt**:
   - Nộp flag: nhập vào `#flag` rồi bấm `Enter` để gửi.
   - Ghi chú mở L3: nhập trong `#note` rồi bấm `Ctrl+Enter` (hoặc `Cmd+Enter` trên macOS) để lưu ngay, hoặc `Tab` tới nút _Lưu ghi chú_ rồi `Enter`.
   - Không có `<div>` hay `<span>` gắn `onClick` thay cho `<button>`/`<a>`.

## Kịch bản kiểm tra không chạm chuột

1. Mở `/login` → `Tab` tới ô mã mời/email → nhập → `Enter` để đăng nhập.
2. Tại `/home` → `Tab` vào _Chuyển tới nội dung chính_ (hoặc thanh điều hướng _Bài thực hành_) → `Enter`.
3. Tại `/labs` → `Tab` qua danh sách chương/bài → `Enter` mở một bài lab.
4. Tại `/labs/[id]`:
   - `Tab` tới nút _Mở lab_ → `Enter` (mở môi trường lab trong tab mới).
   - Nếu đang ở L2, `Tab` tới ô ghi chú `#note` → gõ ≥ 3 dòng → `Ctrl+Enter` để lưu.
   - `Tab` tới ô `#flag` → dán flag → `Enter` để nộp.
5. `Tab` lên nút _Đăng xuất_ trên thanh điều hướng → `Enter`.
