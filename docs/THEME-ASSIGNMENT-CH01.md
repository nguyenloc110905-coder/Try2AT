# Phân công theme cho các lab Chương 1 (`THM-035`)

Quy tắc: tránh để hai bài lab liền nhau sử dụng cùng một theme, đồng thời phủ đều cả 4 bộ theme đã xây dựng cho `lab-shop`.

## Bảng phân công chính thức

| Thứ tự | Mã lab                     | Chủ đề lỗ hổng                                                | Theme (`lab.yaml`) | Thương hiệu                 | Trạng thái `lab.yaml`                         |
| ------ | -------------------------- | ------------------------------------------------------------- | ------------------ | --------------------------- | --------------------------------------------- |
| Lab 1  | `ch01-orders-idor`         | Truy cập trực tiếp đối tượng không kiểm quyền (IDOR đơn hàng) | `minimart`         | MiniMart (Tạp hóa)          | Đã ghi trong `labs/ch01-orders-idor/lab.yaml` |
| Lab 2  | `ch01-profile-mass-assign` | Gán thuộc tính hàng loạt (Mass Assignment)                    | `fashion`          | Linen & Loom (Thời trang)   | Áp dụng khi khởi tạo `L01-018`                |
| Lab 3  | `ch01-admin-access`        | Thiếu kiểm tra quyền theo chức năng / khu quản trị            | `electronics`      | VoltTech (Điện tử)          | Áp dụng khi khởi tạo `L01-026`                |
| Lab 4  | `ch01-checkout-workflow`   | Bỏ bước trong luồng nghiệp vụ thanh toán                      | `bookstore`        | Hiệu Sách Phố Cổ (Nhà sách) | Áp dụng khi khởi tạo `L01-035`                |

## Kiểm chứng không trùng lặp liền kề

- Chuỗi theme Chương 1: `minimart` → `fashion` → `electronics` → `bookstore`.
- Cả 4 bài lab dùng 4 theme hoàn toàn khác nhau; không có bất kỳ cặp lab liền kề nào trùng theme.
- Nếu bổ sung bài tổng hợp (`capstone`) cuối Chương 1, phân công `minimart` (khác `bookstore` của Lab 4).
