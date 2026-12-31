# Trang quản trị chạy trên máy của bạn

Web công khai không có API quản trị: `/api/admin/*`, `/api/staff/*` và trang `/admin` đều trả 404. Mọi việc quản trị làm trên máy bạn, nối thẳng vào Firestore thật.

```
Máy của bạn                               Production
localhost:3901 (web admin)                Vercel (web học viên)
      |                                         |
127.0.0.1:3900 (API admin)                Render (portal, ADMIN_API=off)
      |                                         |
      +-------------> Firestore <---------------+
```

## Xem thử

```powershell
npm run admin:demo
```

Mở `http://localhost:3901/admin`, đăng nhập bằng mã `demo-admin`. Dữ liệu mẫu nằm ở `data/admin-demo.json` và được tạo lại mỗi lần chạy.
Liên kết học viên demo trỏ đến `http://localhost:3001` trên máy thử và cần web học viên dùng cùng kho dữ liệu mẫu.

## Cài lần đầu với dữ liệu thật

1. Đăng nhập web thật một lần để tài khoản của bạn tồn tại.
2. Firebase Console > Project settings > Service accounts > Generate new private key. Lưu file `.json` ra ngoài thư mục dự án.
3. Chạy lệnh dưới. Lệnh cấp vai trò staff cho tài khoản đó trên Firestore thật và ghi `.env.admin.local` (đã được gitignore).

```powershell
npm run admin:setup -- --email ban@example.com --key C:\keys\try2at-admin.json
```

4. Mở trang quản trị. Lần đầu, trang yêu cầu nối ứng dụng xác thực và cho bạn mã dự phòng.

```powershell
npm run admin
```

Nếu web học viên dùng tên miền riêng, đặt `NEXT_PUBLIC_APP_URL` trong `.env.admin.local` trước khi chạy console. Đây là địa chỉ dùng trong liên kết mời.

## Các lớp khóa

| Lớp           | Quy tắc                                                                                           |
| ------------- | ------------------------------------------------------------------------------------------------- |
| Mạng          | API và web chỉ nghe ở `127.0.0.1`                                                                 |
| Tài khoản     | Phải là staff và có trong `ADMIN_UIDS`; API token bị từ chối                                      |
| Mã xác thực   | Mã 6 số khi mở khóa, mỗi mã dùng một lần, sai 5 lần thì chờ 15 phút                               |
| Tự khóa       | Sau 15 phút không thao tác, hoặc 8 giờ kể từ lúc mở                                               |
| Lý do         | Mọi thay đổi phải ghi lý do, ít nhất 5 ký tự; lý do nằm trong Nhật ký cùng người làm và thời điểm |
| Xóa tài khoản | Bản sao được lưu vào `.admin-backups/` trước khi xóa; file này chứa dữ liệu cá nhân               |

## Bạn điều khiển được gì

| Trang            | Việc                                                                                                                                                   |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Học viên         | Đổi gói và khóa ngay trong danh sách, xem cách đăng nhập, hồ sơ, vai trò, xóa, phiên đăng nhập, API token, đặt lại xác thực hai bước, tiến độ từng lab |
| Gói nâng cấp     | Gói Free/Pro/Enterprise kèm ngày hết hạn, voucher thi, thời gian chờ thi lại                                                                           |
| Chứng chỉ        | Cấp, thu hồi, khôi phục                                                                                                                                |
| Điều khiển trang | Thông báo bảo trì, khóa toàn site, tạm dừng riêng đăng ký, mở lab, nộp flag, thi, mua hàng, cộng đồng                                                  |
| Vận hành lab     | Ẩn/hiện lab, bài viết cộng đồng, phản hồi                                                                                                              |
| Nhật ký          | Ai làm gì, lúc nào, vì sao                                                                                                                             |

## Cần biết

- Web thật đọc lại trạng thái tối đa sau 60 giây; kết thúc phiên đăng nhập có hiệu lực tối đa sau 30 giây.
- Khi khóa site, mọi trang (kể cả trang chủ và trang đăng nhập) hiện thông báo bảo trì, mở lại thì trang tự tải lại. Lab đang mở chạy tiếp cho tới khi hết giờ.
- Tài khoản staff vẫn dùng được web khi đang khóa, có dải nhắc ở đầu trang. Muốn xem đúng như học viên, mở cửa sổ ẩn danh. Staff chưa đăng nhập thì vào `/login?staff=1`.
- Nút "Kiểm tra" ở Vận hành lab chạy lab thật trên máy bạn, mất khoảng 15-60 giây. Kết quả không ẩn lab trên web.
- Mua gói và voucher đóng sẵn. Mở ở Điều khiển trang > Mua gói. Gói đang có vẫn dùng bình thường.
- Không thấy và không dừng được từng lab đang chạy từ đây, vì danh sách đó nằm trong bộ nhớ của server Render. Dùng "Mở lab" ở Điều khiển trang để chặn lab mới.
- Gói từ Stripe không tự hết hạn theo ngày; Stripe quyết định qua webhook. Gói bạn cấp tay và gói PayOS hết hạn đúng ngày ghi trên gói.
- Mất máy hoặc lộ file khóa: xóa khóa đó ở Google Cloud > IAM > Service accounts ngay, rồi làm theo [SECRET-LEAK](../runbooks/SECRET-LEAK.md).
