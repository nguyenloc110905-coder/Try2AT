MiniMart là một sàn thương mại điện tử nhỏ. Bạn có một tài khoản khách hàng và chỉ có quyền xem các đơn hàng của chính mình.

**Mục tiêu:** Lấy được thông tin của đơn hàng mục tiêu không thuộc về bạn để thu được flag có dạng `FLAG{...}`. Trong hệ thống có nhiều đơn hàng thuộc người khác, nhưng chỉ một đơn hàng mục tiêu chứa flag. Dữ liệu đơn hàng và flag được tạo riêng cho từng người học, nên mã đơn hay flag từ người khác sẽ không dùng được.

**Tài khoản mẫu và cách vào lab:** `alice` / `alice123`. Đây là tài khoản mẫu bên trong MiniMart, tách biệt với tài khoản đăng nhập portal của bạn. Luôn bấm **Mở lab** từ portal để khởi tạo phiên làm việc (liên kết có hiệu lực trong hai phút) trước khi đăng nhập bằng tài khoản mẫu trên tab lab.

**Quan sát ứng dụng:** Giao diện MiniMart chỉ liệt kê các đơn hàng của `alice` qua nút **Đơn hàng của tôi** và không có nút ẩn để xem đơn của người khác. Hãy quan sát lưu lượng mạng (yêu cầu và phản hồi HTTP trong công cụ trình duyệt) hoặc làm việc trực tiếp với API của chính ứng dụng lab để tìm cách truy xuất thông tin.

**Làm lại từ đầu:** Nút **Làm lại từ đầu** trong MiniMart chỉ đặt lại dữ liệu lab trong phiên hiện tại và đăng xuất tài khoản mẫu. Sau khi bấm, bạn chỉ cần đăng nhập lại `alice` / `alice123`. Thao tác này không làm mất tiến độ hay các mức gợi ý đã mở trên portal.

**Phạm vi:** Chỉ kiểm tra trên URL của ứng dụng MiniMart ở tab lab vừa mở. Phân biệt rõ tab ứng dụng lab với tab portal; không tấn công hay chỉnh sửa yêu cầu gửi tới portal.
