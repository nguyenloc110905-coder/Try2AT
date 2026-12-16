# Tham chiếu đối tượng trực tiếp là gì

> Tài liệu nguyên lý mức `L0` thuộc Chương 1 dành cho người học mới bắt đầu.
>
> Bài này nối tiếp khái niệm phân quyền ngang ở bài trước để giải thích cơ chế hình thành lỗ hổng tham chiếu đối tượng trực tiếp (IDOR) và lý do mã định danh khó đoán không thay thế được bước kiểm tra quyền ở máy chủ.

---

## 1. Tham chiếu đối tượng trực tiếp là gì

Trong ứng dụng web, **đối tượng** là một đơn vị dữ liệu hoặc tài nguyên cụ thể do máy chủ lưu trữ. Đó có thể là một phiếu mượn sách, một hồ sơ bệnh án, một ghi chú cá nhân hoặc một tệp kết quả đính kèm.

**Tham chiếu đối tượng trực tiếp** là cách ứng dụng đặt mã định danh của đối tượng ngay trong yêu cầu HTTP gửi từ trình duyệt tới máy chủ. Nhờ mã định danh đó, máy chủ biết chính xác cần tra cứu bản ghi hoặc tệp nào trong cơ sở dữ liệu.

Trong thực tế, mã định danh thường xuất hiện ở ba vị trí quen thuộc của yêu cầu HTTP:

- **Trong đường dẫn URL:** ví dụ `/loans/501` để trỏ tới phiếu mượn có mã `501`.
- **Trong tham số truy vấn:** ví dụ `/records?recordId=714` để yêu cầu hồ sơ bệnh án có mã `714`.
- **Trong thân yêu cầu:** ví dụ một trường `documentId` nằm trong dữ liệu gửi lên khi cập nhật hoặc tải tệp.

Bản thân tham chiếu đối tượng trực tiếp là một cách thiết kế bình thường và rất phổ biến. Nó không tự động tạo ra lỗ hổng nếu máy chủ luôn kiểm tra quyền truy cập của phiên hiện tại trước khi xử lý đối tượng được gọi.

---

## 2. Khi nào tham chiếu trực tiếp trở thành lỗ hổng (IDOR)

**IDOR** (viết tắt của _Insecure Direct Object Reference_, nghĩa là tham chiếu đối tượng trực tiếp không an toàn) xảy ra khi máy chủ dùng thẳng mã định danh từ yêu cầu để truy xuất hoặc chỉnh sửa đối tượng mà không kiểm tra người gọi có quyền trên đối tượng đó hay không.

Điểm gãy cốt lõi nằm ở sự nhầm lẫn giữa ba bước kiểm tra khác nhau ở phía máy chủ:

1. **Kiểm tra đăng nhập (xác thực):** yêu cầu có đi kèm một phiên hợp lệ hay không.
2. **Kiểm tra tồn tại:** đối tượng mang mã định danh đó có nằm trong cơ sở dữ liệu hay không.
3. **Kiểm tra quyền sở hữu (phân quyền):** tài khoản gắn với phiên hiện tại có được phép thực hiện hành động này trên đúng đối tượng đó hay không.

Khi máy chủ chỉ làm bước một và bước hai rồi bỏ quên bước ba, lỗ hổng IDOR hình thành. Hệ thống biết người gọi là ai và biết bản ghi có tồn tại, nhưng lại không hỏi liệu bản ghi đó có thuộc về người gọi hay không.

```text
Yêu cầu HTTP từ trình duyệt (vùng không tin cậy)
  ├── Phiên đăng nhập  ──> Máy chủ xác thực ra danh tính thực (vùng tin cậy)
  └── Mã đối tượng     ──> Chỉ là dữ liệu đầu vào cần được kiểm chứng

Thiếu bước đối chiếu giữa [Danh tính từ phiên] và [Chủ sở hữu của đối tượng]
  => Ranh giới phân quyền bị phá vỡ (IDOR)
```

Trong hầu hết trường hợp, IDOR là biểu hiện trực tiếp của lỗi thiếu **phân quyền ngang** giữa những tài khoản có cùng vai trò. Tuy nhiên, nếu một đối tượng thuộc về tài khoản có vai trò cao hơn hoặc thuộc tổ chức khác, lỗ hổng này còn có thể kéo theo rò rỉ dữ liệu vượt phạm vi tổ chức hoặc mở đường cho vượt quyền sâu hơn.

---

## 3. Ví dụ minh hoạ trên hai bối cảnh trung lập

Để thấy rõ sự khác nhau giữa luồng xử lý thiếu kiểm tra và luồng xử lý an toàn, bạn hãy xét hai tình huống tách biệt dưới đây.

### Ví dụ một: phiếu mượn sách trong thư viện trực tuyến

Giả sử hệ thống thư viện trực tuyến lưu phiếu mượn sách của từng độc giả. Độc giả Lan đã đăng nhập và phiên của Lan ở máy chủ gắn với mã độc giả `DG-102`.

Trong cơ sở dữ liệu có hai bản ghi: phiếu mượn `PM-501` thuộc về `DG-102` (Lan) và phiếu mượn `PM-502` thuộc về `DG-108` (Minh). Giả sử máy chủ nhận được một yêu cầu xem chi tiết phiếu `PM-502` gắn kèm phiên đăng nhập của Lan.

```text
[ Luồng thiếu kiểm tra sở hữu — Mắc lỗ hổng IDOR ]
Phiên: DG-102 (Lan)  +  Mã yêu cầu: PM-502
  1. Phiên hợp lệ?                 -> Có
  2. Phiếu PM-502 có tồn tại?      -> Có (chủ sở hữu: DG-108)
  3. Kiểm tra chủ sở hữu?          -> BỎ QUA
  => Kết quả: trả nhầm phiếu mượn của Minh về cho phiên của Lan

[ Luồng kiểm tra đúng — An toàn ]
Phiên: DG-102 (Lan)  +  Mã yêu cầu: PM-502
  1. Phiên hợp lệ?                 -> Có (chủ thể là DG-102)
  2. Tra cứu PM-502 kèm điều kiện chủ sở hữu là DG-102
  3. Có bản ghi khớp cả mã lẫn chủ sở hữu? -> Không
  => Kết quả: từ chối yêu cầu, không trả dữ liệu của người khác
```

Ở luồng đầu tiên, máy chủ đã tin rằng chỉ cần tài khoản đăng nhập hợp lệ và mã `PM-502` tồn tại là đủ để trả dữ liệu. Ở luồng thứ hai, danh tính `DG-102` lấy từ phiên đã xác thực được dùng làm điều kiện bắt buộc khi truy xuất bản ghi, nên ranh giới dữ liệu giữa Lan và Minh luôn được giữ nguyên.

### Ví dụ hai: hồ sơ bệnh án trong hệ thống phòng khám

Lỗi IDOR không chỉ giới hạn ở thao tác đọc văn bản mà còn xuất hiện ở mọi hành động gắn với mã đối tượng như tải tệp đính kèm, cập nhật thông tin hoặc huỷ lịch hẹn. Giả sử một phòng khám quản lý hồ sơ bệnh án và tệp kết quả xét nghiệm theo mã hồ sơ như `BA-714` và `BA-715`.

Bệnh nhân An chỉ có quyền xem và tải kết quả thuộc hồ sơ `BA-714` của chính mình. Nếu chức năng tải tệp xét nghiệm chỉ kiểm tra người gọi đã đăng nhập rồi mở tệp theo mã hồ sơ trong yêu cầu, máy chủ sẽ trả nhầm dữ liệu y tế của bệnh nhân khác khi nhận mã `BA-715`.

Để ngăn rủi ro này, máy chủ phải đối chiếu mã bệnh nhân từ phiên hiện tại với chủ sở hữu của hồ sơ `BA-715`, hoặc đối chiếu bác sĩ phụ trách trong đúng phạm vi cơ sở y tế nếu người gọi mang vai trò bác sĩ. Ngoài ra, khi từ chối một yêu cầu không hợp lệ, máy chủ nên trả phản hồi nhất quán thay vì tách biệt rõ giữa "hồ sơ không tồn tại" và "hồ sơ có tồn tại nhưng không thuộc về bạn", nhằm tránh vô tình tiết lộ thông tin về bản ghi của người khác.

---

## 4. Định danh tuần tự và định danh ngẫu nhiên (UUID)

Khi lần đầu gặp lỗ hổng IDOR, nhiều người cho rằng nguyên nhân nằm ở việc mã định danh quá dễ đoán như `101`, `102`, `103` và chỉ cần đổi sang chuỗi ngẫu nhiên dài như UUID là xong. Cách nhìn này nhầm lẫn giữa **tính khó đoán của mã định danh** và **cơ chế kiểm soát quyền truy cập**.

**Định danh tuần tự** là mã tăng dần theo thứ tự tạo bản ghi, ví dụ `501`, `502`, `503` hoặc `BA-714`, `BA-715`. Dạng mã này ngắn gọn, dễ đọc nhưng mang quy luật rõ ràng nên rất dễ đoán ra các mã lân cận.

**Định danh ngẫu nhiên dài (UUID)** là chuỗi gồm 128 bit sinh ngẫu nhiên, ví dụ `550e8400-e29b-41d4-a716-446655440000`. Dạng mã này không theo thứ tự tăng dần nên gần như không thể đoán đúng một mã khác bằng cách thử ngẫu nhiên.

| Tiêu chí                                     | Định danh tuần tự (`501`, `502`)        | Định danh ngẫu nhiên dài (UUID)         |
| -------------------------------------------- | --------------------------------------- | --------------------------------------- |
| Cấu trúc giá trị                             | Tăng dần hoặc theo quy luật rõ ràng     | Chuỗi ngẫu nhiên, không có quy luật     |
| Khả năng đoán ra mã của đối tượng khác       | Cao, vì các mã nằm kế tiếp nhau         | Rất thấp trong điều kiện chỉ đoán mù    |
| Khi một mã bị lộ qua kênh trung gian         | Truy cập được ngay nếu thiếu phân quyền | Truy cập được ngay nếu thiếu phân quyền |
| Thay thế được kiểm tra quyền ở máy chủ không | Không                                   | Không                                   |

Dùng UUID chỉ làm giảm khả năng đoán mã chứ **không thay thế được bước kiểm tra quyền sở hữu**. Có ba lý do cốt lõi giải thích vì sao bảo mật không thể đặt vào sự khó đoán của mã định danh:

- **Mã định danh không phải bí mật xác thực:** khác với mật khẩu hay khoá bí mật, mã đối tượng thường xuất hiện trong đường dẫn URL, lịch sử trình duyệt, nhật ký máy chủ, tiêu đề chuyển hướng hoặc báo cáo nội bộ.
- **Mã có thể rò rỉ ngoài dự tính:** một liên kết gửi nhầm nhóm, một ảnh chụp màn hình hoặc một máy tính dùng chung đều đủ làm lộ chuỗi UUID của một bản ghi nhạy cảm.
- **Quyền truy cập có thể thay đổi theo thời gian:** một người trước đây từng có quyền xem một hồ sơ bệnh án có thể đã lưu sẵn chuỗi UUID đó, nhưng sau khi bị thu hồi quyền, họ không được phép mở lại hồ sơ nữa.

Nói ngắn gọn, UUID là một lớp bổ trợ tốt để hạn chế việc lộ quy mô dữ liệu và giảm khả năng đoán mã. Lớp bảo vệ quyết định và bắt buộc luôn là bước kiểm tra quyền sở hữu theo phiên đã xác thực ở phía máy chủ.

---

## 5. Những hiểu nhầm thường gặp và điều không nên làm

Hiểu rõ các quan niệm sai giúp bạn tránh đặt niềm tin vào những biện pháp chỉ tạo cảm giác an toàn giả tạo.

- **Không chỉ đổi mã định danh sang UUID rồi bỏ qua kiểm tra quyền sở hữu.** UUID chỉ làm khó việc đoán mã ngẫu nhiên, không ngăn được truy cập trái phép ngay khi một mã hợp lệ bị lộ hoặc khi quyền của tài khoản đã bị thu hồi.
- **Không lấy mã chủ sở hữu từ dữ liệu trình duyệt gửi kèm để đối chiếu.** Nếu máy chủ so sánh chủ sở hữu của hồ sơ với một trường `patientId` hay `readerId` đọc từ yêu cầu HTTP thay vì từ phiên ở máy chủ, cả hai đầu vào đều nằm ngoài ranh giới tin cậy.
- **Không cho rằng chuyển mã định danh từ URL vào thân yêu cầu là đã xử lý được IDOR.** Dù mã nằm trên thanh địa chỉ, trong tham số truy vấn hay ẩn trong thân yêu cầu, nó vẫn do phía trình duyệt gửi lên và có thể bị thay đổi trước khi tới máy chủ.
- **Không chỉ lọc chủ sở hữu ở màn hình danh sách rồi quên kiểm tra ở chức năng chi tiết, sửa hoặc xoá.** Mỗi chức năng nhận trực tiếp mã đối tượng đều phải tự xác minh quyền sở hữu một cách độc lập, không giả định người gọi chỉ gửi những mã từng thấy trong danh sách.
- **Không nghĩ rằng IDOR chỉ ảnh hưởng tới hành động xem dữ liệu.** Khi thao tác cập nhật, tải lên hoặc huỷ bản ghi thiếu kiểm tra chủ sở hữu, dữ liệu của người khác có thể bị thay đổi hoặc phá hỏng trực tiếp.

---

## 6. Tóm tắt và bước tiếp theo

Bạn có thể ghi nhớ nguyên lý của tham chiếu đối tượng trực tiếp qua bốn điểm cốt lõi sau:

1. **Tham chiếu đối tượng trực tiếp** là việc yêu cầu HTTP chứa mã định danh để trỏ thẳng tới một bản ghi hoặc tệp ở máy chủ; thiết kế này chỉ an toàn khi đi kèm bước kiểm tra phân quyền.
2. **Lỗ hổng IDOR** xảy ra khi máy chủ chỉ kiểm tra đăng nhập và sự tồn tại của bản ghi theo mã định danh nhận được, nhưng quên đối chiếu quyền sở hữu của bản ghi với danh tính lấy từ phiên đã xác thực.
3. **UUID không thay thế kiểm tra quyền:** định danh ngẫu nhiên dài chỉ giảm khả năng đoán mã, còn kiểm tra chủ sở hữu ở phía máy chủ mới là chốt chặn bắt buộc.
4. **Kiểm tra phải có mặt trên mọi thao tác:** cả xem, tải tệp, chỉnh sửa lẫn xoá đều cần gắn điều kiện quyền sở hữu từ phiên và trả phản hồi nhất quán khi từ chối.

Ở bài tiếp theo trong Chương 1, bạn sẽ tìm hiểu **gán thuộc tính hàng loạt (Mass Assignment)** — một dạng lỗ hổng khác cũng nảy sinh khi máy chủ tin thẳng dữ liệu đầu vào từ trình duyệt lúc cập nhật đối tượng.
