## L0

Kiểm soát truy cập (Access Control) là cơ chế máy chủ dùng để quyết định một người dùng đã xác thực được phép xem hoặc thao tác trên tài nguyên nào. Xác thực chỉ trả lời câu hỏi người gọi là ai, còn phân quyền mới xác định người đó có quyền trên dữ liệu hay chức năng đang yêu cầu hay không. Khi máy chủ chỉ kiểm tra phiên đăng nhập hoặc kiểm tra tài nguyên có tồn tại mà bỏ qua bước đối chiếu quyền sở hữu hay vai trò, dữ liệu nội bộ hoặc chức năng giới hạn có thể bị truy cập trái phép. Đọc thêm tổng quan về Broken Access Control trong tài liệu OWASP.

## L1

Sau khi đăng nhập tài khoản mẫu trên MiniMart, hãy mở công cụ nhà phát triển của trình duyệt (thẻ Network) và quan sát yêu cầu HTTP được gửi đi khi bạn bấm **Đơn hàng của tôi**. Chú ý cấu trúc dữ liệu trả về của mỗi đơn hàng, đặc biệt là mã định danh, và cách một ứng dụng web thường dùng yêu cầu API để lấy dữ liệu của từng đơn hàng riêng lẻ.

## L2

Khi gửi yêu cầu truy vấn dữ liệu của một đơn hàng theo mã định danh gần với dải mã của bạn, máy chủ đang kiểm tra xem đơn đó có thuộc về tài khoản đang đăng nhập không, hay chỉ kiểm tra xem mã đơn đó có tồn tại?

## L3

Tên kỹ thuật: **Insecure Direct Object Reference (IDOR)** — thiếu kiểm tra quyền sở hữu đối tượng ở phía máy chủ. Tham khảo: https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/05-Authorization_Testing/04-Testing_for_Insecure_Direct_Object_References (mục WSTG-ATHZ-04: Testing for Insecure Direct Object References).

## L4

**Bối cảnh:** MiniMart cho phép khách hàng đã đăng nhập xem danh sách đơn hàng của chính mình. Mỗi người học có cơ sở dữ liệu riêng theo tenant với dải mã đơn hàng bắt đầu từ một giá trị ngẫu nhiên và một flag riêng.

**Quan sát ban đầu:** Đăng nhập bằng tài khoản `alice` / `alice123` rồi bấm **Đơn hàng của tôi**. Trong thẻ Network, ứng dụng gọi `GET /api/orders` và trả về một mảng JSON gồm vài đơn hàng của `alice`. Các giá trị `id` trong mảng không liền nhau mà có khoảng trống, cho thấy có các đơn hàng của tài khoản khác nằm xen kẽ trong cùng dải số.

**Suy luận:** Danh sách đơn được phục vụ tại `/api/orders`, nên ứng dụng nhiều khả năng có endpoint đọc từng đơn riêng lẻ theo mẫu `/api/orders/:id`. Endpoint danh sách đã lọc theo tài khoản đang đăng nhập, nhưng cần kiểm chứng xem endpoint chi tiết có áp dụng cùng điều kiện chủ sở hữu hay chỉ tra cứu theo `id`. Nếu máy chủ bỏ qua bước đối chiếu chủ sở hữu, các `id` nằm ở khoảng trống và lân cận dải mã của `alice` sẽ trả về dữ liệu của người dùng khác.

**Khai thác:** Từ dải `id` quan sát được ở `GET /api/orders`, gọi `GET /api/orders/:id` kèm cookie phiên hiện tại cho các mã `id` lân cận xung quanh dải mã của `alice`. Những mã tồn tại thuộc tài khoản khác sẽ trả về mã trạng thái `200` cùng các trường `customer`, `total`, `status` và `note`. Kiểm tra lần lượt cho tới khi gặp đơn có trường `note` chứa chuỗi dạng `FLAG{...}` của phiên bạn rồi nộp trên portal.

**Vì sao lỗ hổng tồn tại:** Ở handler `GET /api/orders/:id`, máy chủ đã kiểm tra phiên tenant và trạng thái đăng nhập (`needTenant`, `needActor`), nhưng câu truy vấn chỉ lọc theo `WHERE o.id = ?` mà không đối chiếu `o.user_id` với `s.actor`. Thiếu kiểm tra quyền sở hữu ở cấp đối tượng cho phép người dùng đã đăng nhập đọc đơn hàng của tài khoản khác trong cùng tenant, dù ranh giới giữa các tenant vẫn được giữ nguyên.

**Cách vá:** Bắt buộc kiểm tra quyền sở hữu ở phía máy chủ trên mọi truy vấn đối tượng, bằng cách thêm điều kiện `AND o.user_id = ?` theo `s.actor` từ phiên đã xác thực (hoặc cho phép ngoại lệ rõ ràng với vai trò quản trị). Khi không đủ quyền, trả mã trạng thái nhất quán và không tiết lộ thông tin của đơn hàng.
