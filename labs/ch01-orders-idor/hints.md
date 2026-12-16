## L0

IDOR (Insecure Direct Object Reference): máy chủ nhận một định danh từ client và trả đối tượng tương ứng mà không kiểm người gọi có quyền với đối tượng đó. Đọc: tài liệu OWASP về Broken Access Control.

## L1

Chú ý luồng xem chi tiết đơn hàng: xem cách client chỉ tới một đơn cụ thể.

## L2

Máy chủ đang kiểm điều gì khi bạn yêu cầu một đơn: bạn là ai, hay chỉ là đơn đó có tồn tại?

## L3

Kỹ thuật: liệt kê định danh đối tượng lân cận. Tham khảo: https://owasp.org/www-project-web-security-testing-guide/ (mục kiểm thử tham chiếu đối tượng trực tiếp không an toàn).

## L4

Đăng nhập alice, gọi GET /api/orders để thấy dải id của mình, rồi gọi GET /api/orders/:id với các id lân cận. Một đơn của người khác chứa flag trong trường note. Cách vá: kiểm order.user_id bằng người dùng đang đăng nhập (hoặc vai trò admin) ở mọi truy cập đối tượng.
