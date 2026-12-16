# Đối chiếu chỉnh sửa gợi ý Chương 1 và quy tắc viết lại cho Lab 2–4

- **Mã task:** `L01-058`
- **Nguồn đầu vào:** Báo cáo tổng hợp `L01-056` (`docs/pilot/ch01-l3-notes-summary.md`)
- **Quy ước tham chiếu:** `CONVENTIONS.md` §6.3 (thang gợi ý), §6.4 (khung writeup), §7 (giọng và thuật ngữ), `docs/HINTS-SYSTEM.md`
- **Phạm vi áp dụng trực tiếp:** `labs/ch01-orders-idor/hints.md` (Lab 1) và bộ quy tắc chuẩn hoá cho Lab 2–4 Chương 1

## 1. Bảng đối chiếu thay đổi `L0`–`L4` của Lab 1 (`ch01-orders-idor`)

| Mức  | Hành động (`L01-056`) | Hiện trạng cũ và lý do cần viết lại                                                                                                           | Thay đổi đã áp dụng trong `labs/ch01-orders-idor/hints.md`                                                                                                                                 | Kiểm tra theo `CONVENTIONS.md` §6.3 / §6.4                                                                              |
| ---- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `L0` | `A58-01`              | Gọi thẳng tên `IDOR (Insecure Direct Object Reference)` và mô tả đúng hành vi của Lab 1 trong khi `L0` mở sẵn từ đầu, gây lộ hướng quá sớm.   | Viết lại hoàn toàn theo nguyên lý chung của lớp lỗi kiểm soát truy cập (phân biệt xác thực và phân quyền ở phía máy chủ); bỏ tên `IDOR` và bỏ mọi chi tiết riêng của Lab 1.                | Đạt: chỉ nêu nguyên lý chung, không nhắc bất cứ gì về lab này.                                                          |
| `L1` | `A58-02`              | Nhắc "luồng xem chi tiết đơn hàng" trong khi giao diện MiniMart chỉ có nút **Đơn hàng của tôi** (`GET /api/orders`), khiến người mới tìm sai. | Hướng người học mở thẻ Network khi bấm **Đơn hàng của tôi**, quan sát cấu trúc dữ liệu trả về (mã định danh) và cách ứng dụng web dùng API để truy xuất từng đơn hàng riêng lẻ.            | Đạt: chỉ đúng vùng chức năng thật trên MiniMart; không nêu tên lỗ hổng; không bịa nút giao diện; không nêu endpoint.    |
| `L2` | `A58-03`              | Câu hỏi đúng chuẩn nhưng bị đứt nhịp vì `L1` trước đó không nối tới thao tác truy vấn đơn theo mã định danh.                                  | Giữ dạng một câu hỏi dẫn duy nhất, nối trực tiếp từ `L1` bằng ngữ cảnh truy vấn đơn hàng theo mã định danh gần dải mã của người học.                                                       | Đạt: một câu hỏi dẫn, không trả lời câu hỏi đó.                                                                         |
| `L3` | `A58-04`              | Liên kết trỏ về trang chủ chung của OWASP WSTG nên người mới khó tìm đúng mục kiểm thử liên quan.                                             | Nêu rõ tên kỹ thuật **Insecure Direct Object Reference (IDOR)** (thiếu kiểm tra quyền sở hữu đối tượng) và thay link bằng đường dẫn trực tiếp tới mục `WSTG-ATHZ-04` trên OWASP.           | Đạt: có tên kỹ thuật và link ngoài chính xác; không chứa payload, tham số cụ thể, đường dẫn `/api/orders/:id` hay bước. |
| `L4` | Đồng bộ §6.4          | Chỉ dài hai câu, thiếu cấu trúc suy luận và phân tích nguyên nhân gốc.                                                                        | Viết lại đủ sáu phần chuẩn (**Bối cảnh**, **Quan sát ban đầu**, **Suy luận**, **Khai thác**, **Vì sao lỗ hổng tồn tại**, **Cách vá**), đặt trọng tâm vào lập luận, không ghi flag cố định. | Đạt: đầy đủ khung writeup §6.4, tôn trọng tính động theo tenant và không chứa flag tĩnh.                                |

## 2. Quy tắc viết lại gợi ý áp dụng cho Lab 2–4 (`A58-05`)

Ba lab còn lại của Chương 1 (Lab 2, Lab 3, Lab 4) chưa có thư mục chính thức trong `labs/`. Khi biên soạn và duyệt `hints.md` cho các lab này, mọi mức gợi ý phải tuân thủ khung năm mức dưới đây và bảng ánh xạ từng lab.

### 2.1 Khung chuẩn từng mức cho toàn Chương 1

- **`L0` (Nguyên lý lớp lỗi chung):** Giải thích cơ chế kiểm soát truy cập ở mức khái niệm (phân quyền vai trò, kiểm tra quyền phía máy chủ, bảo vệ quy trình nghiệp vụ). Không gọi đích danh lỗ hổng cụ thể của lab và không nhắc tên ứng dụng hay nghiệp vụ của bài.
- **`L1` (Vùng chức năng cần nhìn):** Chỉ đúng màn hình, nút bấm hoặc nhóm yêu cầu HTTP **thật sự tồn tại** trên giao diện lab. Không nêu tên kỹ thuật hay tên lỗ hổng; không tiết lộ đường dẫn API ẩn.
- **`L2` (Một câu hỏi dẫn):** Đúng một câu hỏi đóng mở tự nhiên tiếp nối thao tác ở `L1`, ép người học kiểm chứng giả thuyết về cách máy chủ xử lý dữ liệu hoặc quyền. Không kèm câu trả lời hay gợi ý payload.
- **`L3` (Tên kỹ thuật + một đường dẫn tài liệu ngoài):** Nêu tên kỹ thuật chuẩn và trỏ thẳng tới đúng mục của OWASP WSTG (không trỏ trang chủ). **Cấm tuyệt đối** payload, tên trường JSON, tham số truy vấn, đường dẫn endpoint cụ thể và danh sách bước khai thác.
- **`L4` (Lời giải đầy đủ):** Bắt buộc đủ sáu phần theo `CONVENTIONS.md` §6.4 (**Bối cảnh**, **Quan sát ban đầu**, **Suy luận**, **Khai thác**, **Vì sao lỗ hổng tồn tại**, **Cách vá**). Không ghi giá trị phụ thuộc tenant như ID cố định, đường dẫn suy theo `uid` hay chuỗi `FLAG{...}` cố định.

### 2.2 Ma trận áp dụng cho Lab 2, Lab 3 và Lab 4

| Lab   | Trọng tâm nghiệp vụ (theo `L01-056`)                 | Vùng chức năng ở `L1` (phải khớp UI/API thật)                                                              | Hướng câu hỏi ở `L2`                                                                                                              | Mục OWASP WSTG khuyến nghị ở `L3`                                                                                                                                                                                                         | Nội dung **cấm lộ** ở `L3`                                                                      |
| ----- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Lab 2 | Tự nâng vai trò khi cập nhật hồ sơ (nhiều gian hàng) | Luồng xem và cập nhật thông tin hồ sơ người dùng cùng yêu cầu HTTP gửi đi từ biểu mẫu cập nhật đó.         | Khi nhận dữ liệu cập nhật hồ sơ từ client, máy chủ đang chỉ cho phép đổi các trường cố định hay ghi nhận mọi trường gửi lên?      | `WSTG-ATHZ-03` — Testing for Privilege Escalation (`https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/05-Authorization_Testing/03-Testing_for_Privilege_Escalation`)                     | Tên trường JSON (`role`, `isAdmin`, `shopRole`), payload JSON mẫu, đường dẫn endpoint cập nhật. |
| Lab 3 | Vào khu quản trị không qua điều hướng (duyệt đơn)    | Cách giao diện hiển thị điều hướng theo vai trò và các tài nguyên/phản hồi mà ứng dụng tải về trình duyệt. | Việc ẩn một khu vực khỏi thanh điều hướng có đồng nghĩa với việc máy chủ đã chặn truy cập trực tiếp tới khu vực đó không?         | `WSTG-ATHZ-02` — Testing for Bypassing Authorization Schema (`https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/05-Authorization_Testing/02-Testing_for_Bypassing_Authorization_Schema`) | Tiền tố đường dẫn quản trị, cách tính hậu tố theo `uid`, bước truy cập cụ thể.                  |
| Lab 4 | Lấy hàng không qua bước thanh toán (ví nội bộ)       | Chuỗi yêu cầu giữa giỏ hàng, ví nội bộ và bước tạo/xác nhận đơn hàng khi thực hiện một giao dịch mẫu.      | Ở bước hoàn tất đơn hàng, máy chủ có kiểm chứng lại trạng thái thanh toán và số dư ví, hay đang tin vào trạng thái do client gửi? | `WSTG-BUSL-06` — Test for the Circumvention of Work Flows (`https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/10-Business_Logic_Testing/06-Test_for_the_Circumvention_of_Work_Flows`)    | Thứ tự gọi API, tên trường trạng thái/số tiền, payload bỏ qua bước thanh toán.                  |

### 2.3 Checklist kiểm duyệt gợi ý trước khi merge và sau dạy thử

Áp dụng checklist này khi hoàn thiện nội dung Lab 2–4, khi kiểm chứng độc lập (`L01-047`) và khi rà soát lại sau đợt dạy thử (`L01-052`–`L01-055`):

1. **Khớp giao diện thực tế:** Mở ứng dụng lab ở trạng thái vừa seed, xác nhận mọi nút bấm hoặc luồng được nhắc ở `L1` đều hiển thị đúng tên như trong `hints.md`.
2. **Kiểm tra không lộ sớm (`HINT-SPOIL`):** Đọc riêng `L0` + `L1` như người mới — nếu đã đoán ngay ra tên lỗ hổng hoặc payload từ `L0`/`L1`, phải viết lại.
3. **Kiểm tra chặn spoiler ở `L3` (`HINT-L3`):** Rà soát toàn bộ `L3` để bảo đảm không có endpoint, tên tham số, tên trường JSON, chuỗi lệnh hay chuỗi bước thực hiện; kiểm tra đường dẫn OWASP WSTG mở đúng mục cụ thể.
4. **Tương thích bộ phân tích và hiển thị:** Giữ đúng năm tiêu đề `## L0` đến `## L4` để `core/hints.ts` tách đúng; trong văn bản Markdown của `hints.md`, đặt khoảng trắng sau URL trần (không gắn dấu chấm câu ngay sát cuối URL) để `apps/web/components/Markdown.tsx` tách liên kết sạch.
5. **Chạy cổng tự động:** Chạy `npx tsx cli/lab.ts lint` và `npm run verify` sau mỗi lần sửa `hints.md`.

## 3. Phạm vi không làm trong `L01-058`

- **Không sửa `brief.md`:** thuộc phạm vi `L01-057`.
- **Không đổi ngưỡng thời gian hay số lần nộp sai trong `core/hints.ts`:** thuộc `L01-059`, cần dữ liệu định lượng sau dạy thử.
- **Không sửa giao diện hay API trong `apps/portal/` và `apps/web/`:** việc giữ nháp ghi chú L3 hoặc bổ sung giao diện xem chi tiết trên MiniMart là hạng mục kỹ thuật riêng đã ghi nhận ở mục 6.3 của báo cáo `L01-056`.
- **Không tạo trước thư mục Lab 2–4:** các lab này sẽ nhận bộ quy tắc ở mục 2 khi triển khai theo backlog `L01-017`–`L01-042`.
