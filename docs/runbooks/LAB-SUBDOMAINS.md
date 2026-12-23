# Mỗi lab một tên miền phụ

Mỗi lab chạy ở `<lab>.<BASE>`, nên script trong lab này không đọc hay gọi được lab khác.

## Chọn `BASE`

Dùng **một tên miền riêng** (ví dụ mua thêm `try2at-labs.xyz`), không dùng tên miền con của
portal. `docs/ISOLATION.md` cấm điều đó: lab bị XSS có thể ghi cookie lên tên miền cha và đè
cookie đăng nhập `psess`. Nếu buộc phải dùng `labs.try2at.online` thì phải đổi cookie portal
sang tiền tố `__Host-` trước (chưa làm).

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
- Đổi đường dẫn sang `/lab/<lab-khác>/` trên cùng host: phải trả 421.

## Quay lại

Xoá `LAB_BASE_DOMAIN`, trả `LAB_URL_TEMPLATE` và `LAB_ORIGIN` về địa chỉ `onrender.com`,
redeploy web.

## Chi phí

Theo tài liệu Render (tra ngày 2026-12-23), gói Hobby có sẵn 2 custom domain, thêm mỗi cái
0,25 USD/tháng. Chưa xác nhận wildcard được tính là một: xem lại trên trang Render khi thêm.
