# Mở rộng lab: trinh sát và thiết kế (22/12/2026)

## 1. Trinh sát

| Nguồn                                                                                            | Điều lấy được                                                                                                                                        |
| ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| [PortSwigger Web Security Academy](https://portswigger.net/web-security/all-topics)              | Chia chủ đề theo server-side, client-side, nâng cao: SQLi, XSS, CSRF, JWT, race condition, XXE, NoSQL, SSTI, deserialization, prototype pollution... |
| [OWASP Juice Shop](https://pwning.owasp-juice.shop/companion-guide/latest/part1/categories.html) | 16 nhóm thử thách, gắn với OWASP, CWE, WASC                                                                                                          |
| [OWASP Top 10](https://owasp.org/www-project-top-ten/)                                           | Bản mới nhất là 2025                                                                                                                                 |

Lưu ý: `apps/web/lib/topics.ts` đã có sẵn 248 kịch bản lộ trình (31 chủ đề x 8). Thiếu là thiếu lab chạy được, không thiếu ý tưởng.

## 2. Lab đã thêm (18 -> 34 lab luyện tập)

| Lab                                      | Chủ đề              | Mức          |
| ---------------------------------------- | ------------------- | ------------ |
| ch03-sqli-filter, ch03-sqli-login        | SQL injection       | Apprentice   |
| ch03-sqli-union                          | SQL injection       | Practitioner |
| ch02-jwt-unverified, ch02-jwt-none-alg   | JWT                 | Apprentice   |
| ch02-jwt-weak-secret                     | JWT                 | Practitioner |
| ch02-race-coupon                         | Race condition      | Apprentice   |
| ch02-rate-limit-header, ch02-reset-logic | Authentication      | Practitioner |
| ch01-negative-quantity                   | Business logic      | Apprentice   |
| ch01-method-override-authz               | Access control      | Practitioner |
| ch03-ssti-basic                          | SSTI                | Apprentice   |
| ch03-cmdi-simple                         | Command injection   | Apprentice   |
| ch03-nosql-auth                          | NoSQL injection     | Apprentice   |
| ch03-xxe-files                           | XXE                 | Apprentice   |
| ch04-proto-merge-basic                   | Prototype pollution | Apprentice   |

## 3. Thiết kế chung

- Mỗi lab có brief, 5 mức hint, writeup, kịch bản chấm đúng và kịch bản chấm sai.
- Người học gửi request qua tab **Workbench** (`apps/lab-shop/workbench.ts`).
- Lỗ hổng nguy hiểm được mô phỏng để lab hub dùng chung không bị ảnh hưởng: command injection và XXE chạy trên shell và filesystem ảo, SSTI không dùng `eval`, prototype pollution không đụng `Object.prototype`, SQLi chạy trên SQLite tạm trong RAM cho từng request.
- Hai lab có id `ch01-*` được đặt ở chương 2, để không đổi điều kiện mở capstone chương 1.
- Thêm hai lộ trình: `injection-frontline` và `identity-abuse`. Bốn lộ trình cũ giữ nguyên.

## 4. Trước khi đưa lên bản thật

1. Cập nhật `LAB_SECRETS_JSON` của `try2at-lab-hub` trên Render bằng giá trị mới (40 lab) trong `.env.production.local`. Hub bỏ qua lab không có secret, nên nếu quên thì 16 lab hiện trong danh sách nhưng không mở được.
2. Commit và push.
3. Mở thử vài lab trên `try2at.online`.

Lab chương 2 trở lên bị khoá tới khi giải capstone chương 1 (hành vi sẵn có, xem báo cáo so sánh).

## 5. Đợt sau

| Ưu tiên | Nhóm                                                        | Cần gì trước                                                  |
| ------- | ----------------------------------------------------------- | ------------------------------------------------------------- |
| 1       | OAuth, file upload, deserialization, information disclosure | Không cần gì thêm                                             |
| 2       | XSS, CSRF, clickjacking, DOM                                | Bot nạn nhân chạy trình duyệt thật (`apps/bot` chưa được nối) |
| 3       | Request smuggling, host header, websockets                  | Lab class B (container riêng)                                 |

## 6. Kết quả test ở local (22/12/2026)

- Bộ chấm: 40/40 lab đạt.
- Qua portal local bằng tài khoản quản trị: 34/34 lab mở, giải và nộp flag được.
- Trên trình duyệt (Edge, giao diện thật): 16/16 lab mới giải được bằng Workbench, nộp flag trên trang lab được; Reset Lab xoá trạng thái ở các lab có lưu trạng thái.
- Đã sửa: Reset Lab không xoá trạng thái của 5 lab mới; lab race condition không giải được bằng giao diện (thêm ô gửi song song).

### Lab miễn phí cho tài khoản Free (đã sửa)

Mọi lab đều mở cho tài khoản Free; gói Pro chỉ còn bán công cụ thêm (Intruder-Lite, chứng chỉ, lịch sử Repeater...). Khoá theo chương/capstone vẫn giữ. Đã kiểm: tài khoản học viên Free giải được 34/34 lab công khai.
