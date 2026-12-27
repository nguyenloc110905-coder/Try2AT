# Mỗi lab một tên miền phụ

Mỗi lab chạy ở `<lab>.<BASE>`, nên script trong lab này không đọc hay gọi được lab khác.

## Chọn `BASE`

Đang dùng `labs.try2at.online` (không tốn thêm tiền). Lab nằm dưới tên miền của portal nên
cookie đăng nhập trên HTTPS mang tiền tố `__Host-`: tên miền phụ không ghi đè được. Portal còn
chặn request ghi có `Origin` khác `WEB_ORIGIN`.

Rủi ro còn lại: script trong lab vẫn ghi được cookie khác lên `try2at.online` (ví dụ nhồi đầy
để làm đăng xuất). Muốn hết hẳn thì chuyển sang một tên miền riêng chỉ dành cho lab.

## Các bước (làm liền một lượt)

1. Render → `try2at-lab-hub` → Settings → Custom Domains: thêm `*.<BASE>`.
2. Ở nhà đăng ký tên miền, tạo đúng các bản ghi CNAME mà Render hiện ra. Chờ Render báo đã
   xác minh và cấp chứng chỉ.
3. Render → `try2at-lab-hub` → Environment: `LAB_BASE_DOMAIN=<BASE>`.
4. Render → `try2at-portal`: `LAB_URL_TEMPLATE=https://{lab}.<BASE>/lab/{lab}`.
5. Vercel (web): `LAB_ORIGIN=https://*.<BASE>` rồi **redeploy** (CSP được tạo lúc build).

Giữa bước 3 và 5 lab không mở được, nên làm lúc vắng người.

## Kiểm tra

- Mở một lab từ portal: khung lab hiện ở `https://<lab>.<BASE>/lab/<lab>/`.
- Khung lab thật ra mang địa chỉ riêng của người học: `https://<lab>--<mã>.<BASE>/...`. Chép địa chỉ đó
  sang trình duyệt khác khi lab còn giờ: vào được ngay, không hỏi đăng nhập. Phòng thi không có địa chỉ này.
- Giải lab ở trình duyệt đó: trang lab trên web tự chuyển sang "Lab solved" sau khoảng 10 giây.
  Hub cần `WEB_ORIGIN` là địa chỉ web để báo kết quả về.
- Đổi đường dẫn sang `/lab/<lab-khác>/` trên cùng host: phải trả 421.

## Quay lại

Xoá `LAB_BASE_DOMAIN`, trả `LAB_URL_TEMPLATE` và `LAB_ORIGIN` về địa chỉ `onrender.com`,
redeploy web.

## Chi phí

Theo tài liệu Render (tra ngày 2026-12-23), gói Hobby có sẵn 2 custom domain, thêm mỗi cái
0,25 USD/tháng. Chưa xác nhận wildcard được tính là một: xem lại trên trang Render khi thêm.
