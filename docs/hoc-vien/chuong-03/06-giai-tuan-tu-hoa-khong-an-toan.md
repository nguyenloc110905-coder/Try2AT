# Giải tuần tự hoá không an toàn

> Tài liệu nguyên lý mức `L0` thuộc Chương 3 dành cho người học.
>
> Bài viết này giải thích bản chất của tuần tự hoá và giải tuần tự hoá, phân biệt định dạng chỉ dữ liệu thuần với định dạng đối tượng có kiểu và hành vi, trình bày nguyên lý chuỗi tiện ích (gadget chain) và lý giải vì sao định dạng chỉ dữ liệu kết hợp kiểm tra tính toàn vẹn xử lý vấn đề tận gốc.

---

## 1. Tuần tự hoá và giải tuần tự hoá là gì

### Chuyển đổi giữa bộ nhớ và luồng dữ liệu

Khi một ứng dụng đang chạy, dữ liệu nghiệp vụ tồn tại trong bộ nhớ dưới dạng các **đối tượng** có thuộc tính, kiểu dữ liệu và liên kết tham chiếu tới những đối tượng khác. Cấu trúc trong bộ nhớ này chỉ có ý nghĩa trong tiến trình hiện tại và không thể gửi thẳng qua kết nối mạng hay ghi nguyên vẹn lên ổ đĩa.

Để lưu trạng thái phiên, đưa thông điệp vào hàng đợi, lưu bộ nhớ đệm hoặc truyền dữ liệu giữa hai dịch vụ, ứng dụng cần chuyển đối tượng thành một định dạng phẳng có thể vận chuyển được. Quá trình chuyển đổi đối tượng trong bộ nhớ thành chuỗi văn bản hoặc luồng byte gọi là **tuần tự hoá (serialization)**.

Ở chiều ngược lại, quá trình đọc chuỗi văn bản hoặc luồng byte đó để dựng lại cấu trúc dữ liệu hay đối tượng trong bộ nhớ gọi là **giải tuần tự hoá (deserialization)**. Hai thao tác này đóng vai trò nền tảng trong hầu hết ứng dụng web hiện đại.

### Phép so sánh kiện đồ nội thất tháo rời

Bạn có thể hình dung tuần tự hoá giống như việc một xưởng mộc tháo rời một bộ bàn ghế thành từng tấm gỗ phẳng, ốc vít và danh mục linh kiện rồi đóng gọn vào thùng giấy để gửi đi. Nhờ ở dạng phẳng, kiện hàng dễ dàng đi qua nhiều chặng vận chuyển hoặc xếp gọn trong kho lưu trữ.

Khi thùng hàng tới nơi, nhân viên kho mở thùng và ghép lại thành bộ bàn ghế hoàn chỉnh để đưa vào sử dụng. Bước lắp ráp lại từ thùng linh kiện thành đồ dùng sẵn sàng hoạt động chính là giải tuần tự hoá.

Quá trình này hoàn toàn bình thường khi thùng hàng chỉ đi lại trong nội bộ xưởng tin cậy. Rủi ro bảo mật chỉ bắt đầu xuất hiện khi thùng hàng đi ra bên ngoài tầm kiểm soát rồi quay lại kho mà nhân viên không kiểm tra nguồn gửi lẫn nội dung bên trong.

---

## 2. Phân biệt định dạng chỉ dữ liệu thuần và định dạng đối tượng có kiểu, hành vi

Không phải mọi thao tác giải tuần tự hoá đều mang cùng một mức rủi ro. Điểm mấu chốt nằm ở chỗ định dạng dữ liệu chỉ mô tả **giá trị thụ động** hay mang theo cả **kiểu đối tượng và hành vi thực thi**.

### Định dạng chỉ dữ liệu thuần

**Định dạng chỉ dữ liệu thuần (data-only format)**, điển hình như JSON kết hợp kiểm tra lược đồ chặt (schema validation), chỉ biểu diễn các kiểu giá trị cơ bản gồm chuỗi, số, giá trị đúng sai, mảng và bản đồ khoá-giá trị. Luồng dữ liệu không chứa tên lớp lập trình và không ra lệnh cho runtime phải khởi tạo một kiểu đối tượng đặc biệt nào.

Khi phân tích một tài liệu JSON, trình đọc chỉ tạo ra cấu trúc dữ liệu thụ động trong bộ nhớ rồi giao lại cho mã nghiệp vụ tự kiểm tra từng trường. Xét ví dụ một phiếu giao nhận đồ nội thất ở định dạng chỉ dữ liệu thuần:

```json
{
  "parcelId": "PKG-2048",
  "itemName": "ban-lam-viec-go-soi",
  "quantity": 2,
  "priority": "standard"
}
```

Trong ví dụ này, ứng dụng đối chiếu dữ liệu với một lược đồ cố định để xác nhận `parcelId` là chuỗi đúng mẫu, `quantity` là số nguyên dương và `priority` thuộc tập giá trị cho phép. Trình phân tích không tự suy ra kiểu lớp mới và không tự chạy bất kỳ phương thức hành vi nào ngoài việc đọc giá trị.

### Định dạng tuần tự hoá đối tượng có kiểu và hành vi

Ngược lại, nhiều ngôn ngữ lập trình và nền tảng hỗ trợ **định dạng tuần tự hoá đối tượng gốc** để lưu nguyên trạng một đồ thị đối tượng phức tạp rồi khôi phục nhanh. Ngoài giá trị dữ liệu, luồng tuần tự hoá loại này thường ghi kèm ba nhóm thông tin nhạy cảm:

- **Tên lớp và siêu dữ liệu kiểu:** chỉ rõ đối tượng cần được dựng lại thuộc lớp nào trong toàn bộ không gian lớp mà ứng dụng đang nạp.
- **Trạng thái nội bộ đầy đủ:** bao gồm cả những thuộc tính riêng tư, cờ kiểm soát nội bộ và liên kết tham chiếu giữa nhiều đối tượng lồng nhau.
- **Khả năng kích hoạt hàm vòng đời:** trong quá trình tái tạo hoặc giải phóng đối tượng, runtime tự động gọi các phương thức vòng đời như hàm khởi tạo, hàm phục hồi trạng thái, hàm tính giá trị băm khi chèn vào tập hợp hoặc hàm dọn dẹp khi thu gom bộ nhớ.

Quay lại ví dụ kho đồ nội thất, định dạng đối tượng giống như việc thùng hàng không chỉ chứa danh mục linh kiện mà còn kẹp sẵn tên một thiết bị bất kỳ kèm tờ hướng dẫn thao tác. Nguy hiểm nằm ở chỗ nhân viên kho **tự động thực hiện từng bước trong tờ hướng dẫn ngay khi mở thùng**, trước cả khi kiểm tra xem thùng hàng có đúng loại được phép nhập kho hay không.

### So sánh hai nhóm định dạng

| Tiêu chí                           | Định dạng chỉ dữ liệu thuần (như JSON theo lược đồ chặt) | Định dạng đối tượng có kiểu và hành vi                               |
| ---------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------- |
| Thông tin mang trong luồng         | Chỉ gồm chuỗi, số, giá trị đúng sai, mảng, bản đồ        | Giá trị trường kèm tên lớp, thuộc tính riêng tư và đối tượng lồng    |
| Quyền quyết định kiểu trong bộ nhớ | Mã nguồn ứng dụng quyết định cố định                     | Luồng dữ liệu đầu vào chỉ định trực tiếp tên lớp cần khởi tạo        |
| Hành vi tự động khi đọc luồng      | Không tự gọi phương thức nghiệp vụ hay hàm vòng đời      | Tự động kích hoạt hàm phục hồi, hàm băm, so sánh hoặc hàm dọn dẹp    |
| Mức rủi ro với đầu vào bên ngoài   | Thấp khi kết hợp xác thực lược đồ và kiểm soát nghiệp vụ | Rất cao, có thể lệch trạng thái hoặc kích hoạt chuỗi hành vi ngoài ý |

---

## 3. Điểm gãy bảo mật và nguyên lý chuỗi tiện ích

### Khi dữ liệu không tin cậy điều khiển quá trình tái tạo đối tượng

Lỗ hổng **giải tuần tự hoá không an toàn (Insecure Deserialization)** xảy ra khi ứng dụng nhận một luồng dữ liệu đã tuần tự hoá từ nguồn không tin cậy rồi đưa thẳng vào bộ giải tuần tự hoá đối tượng. Nguồn không tin cậy có thể là cookie trên trình duyệt, trường ẩn trong biểu mẫu, tham số yêu cầu HTTP hoặc thông điệp đến từ kênh bên ngoài mà người dùng can thiệp được.

Trong các bài từ `01` đến `04` của Chương 3, lỗi phát sinh khi ứng dụng trộn dữ liệu với mã hoặc lệnh ở trình thông dịch. Ở lớp lỗi này, ranh giới tin cậy cũng bị phá vỡ theo cách tương tự: dữ liệu đến từ bên ngoài không còn thụ động mà trực tiếp điều khiển máy chủ phải dựng đối tượng lớp nào, gán trạng thái nội bộ ra sao và gọi hàm vòng đời nào.

### Hai nhóm hệ quả từ nhẹ đến nghiêm trọng

Ngay cả khi hệ thống không tồn tại đường dẫn để chạy mã tuỳ ý, việc giải tuần tự hoá đối tượng từ nguồn không tin cậy vẫn mở ra hai nhóm hệ quả đáng ngại:

- **Làm lệch trạng thái và luồng nghiệp vụ:** bộ giải tuần tự hoá thường khôi phục trực tiếp các thuộc tính nội bộ của đối tượng mà không đi qua bước kiểm tra hợp lệ trong hàm khởi tạo thông thường. Nếu luồng dữ liệu bị chỉnh sửa, một đối tượng vốn đại diện cho phiếu giao hàng tiêu chuẩn có thể biến thành phiếu ưu tiên miễn kiểm duyệt hoặc mang vai trò quản lý kho.
- **Kích hoạt hành vi tự động qua chuỗi tiện ích:** khi luồng dữ liệu được quyền chọn bất kỳ lớp nào đang có mặt trong môi trường chạy, kẻ tấn công có thể sắp đặt một cấu trúc đối tượng lồng nhau để ép máy chủ tự chạy liên tiếp các phương thức có sẵn ngay trong quá trình khôi phục.

### Nguyên lý chuỗi tiện ích (gadget chain)

Điểm khiến nhiều người học bất ngờ là kẻ tấn công **không cần gửi mã nguồn mới** lên máy chủ để gây ra hành vi ngoài ý muốn. Thay vào đó, họ tận dụng chính những lớp và phương thức hợp lệ vốn đã tồn tại sẵn trong mã ứng dụng hoặc trong các thư viện phụ thuộc đang nạp trên **classpath hoặc runtime** của máy chủ.

Mỗi lớp có sẵn tham gia vào đường đi này được gọi là một **tiện ích (gadget)**. Đứng riêng lẻ, từng tiện ích chỉ là mã lập trình hoàn toàn bình thường phục vụ các tác vụ hợp lệ như quản lý tập hợp, đọc cấu hình hoặc dọn dẹp tài nguyên tạm.

Tuy nhiên, khi bộ giải tuần tự hoá đọc một đồ thị đối tượng được sắp đặt sẵn từ đầu vào không tin cậy, các tiện ích này có thể bị nối lại thành một **chuỗi tiện ích (gadget chain)** gồm ba chặng:

1. **Điểm kích hoạt (entry):** bộ giải tuần tự hoá dựng đối tượng đầu tiên và tự động gọi một phương thức vòng đời có sẵn, chẳng hạn hàm phục hồi trạng thái, hàm tính băm khi đưa phần tử vào bảng băm hoặc hàm dọn dẹp khi đối tượng bị huỷ.
2. **Các mắt xích trung gian:** phương thức ở chặng đầu đọc một thuộc tính tham chiếu bên trong đối tượng và gọi tiếp phương thức trên đối tượng lồng ở chặng kế tiếp. Do đầu vào đã chọn trước lớp và gán sẵn thuộc tính của từng đối tượng con, luồng thực thi được dẫn nối tiếp qua nhiều lớp hợp lệ khác nhau.
3. **Điểm tác động (sink):** mắt xích cuối cùng gọi tới một thao tác nhạy cảm có sẵn trong thư viện, chẳng hạn ghi hoặc xoá tệp, mở kết nối mạng, thay đổi trạng thái hệ thống hoặc kích hoạt thực thi lệnh với tham số lấy từ thuộc tính đã bị chi phối.

```text
Luồng an toàn (chỉ dữ liệu thuần + lược đồ chặt):

[Đầu vào JSON] ──▶ [Trình đọc dữ liệu thuần] ──▶ [Kiểm tra lược đồ] ──▶ [Dữ liệu thụ động]
                   (không tạo lớp tuỳ ý, không gọi hàm vòng đời)

Luồng mất an toàn (giải tuần tự hoá đối tượng không tin cậy):

[Luồng đối tượng bị sửa]
          │
          ▼
[Bộ giải tuần tự hoá đọc tên lớp & trạng thái nội bộ]
          │
          ▼
[Tiện ích 1: hàm vòng đời tự kích hoạt]
          │  (gọi tiếp qua thuộc tính đối tượng lồng nhau)
          ▼
[Tiện ích 2: phương thức hợp lệ có sẵn trong thư viện]
          │  (truyền tham số lấy từ luồng đầu vào)
          ▼
[Tiện ích cuối: thực hiện thao tác nhạy cảm ngoài ý muốn]
```

Điểm quan trọng cần nhớ là toàn bộ chuỗi này có thể chạy xong **ngay bên trong lời gọi giải tuần tự hoá**, trước cả khi ứng dụng nhận lại đối tượng kết quả để kiểm tra kiểu hay kiểm tra quyền. Vì vậy, việc kiểm tra đối tượng sau khi giải tuần tự hoá đã là quá muộn.

---

## 4. Vì sao định dạng chỉ dữ liệu và kiểm tra tính toàn vẹn giải quyết tận gốc

Muốn xử lý lỗ hổng giải tuần tự hoá tận gốc, ứng dụng phải cắt đứt quyền chi phối kiểu đối tượng của đầu vào không tin cậy và bảo đảm mọi trạng thái đi ra ngoài đều không thể bị sửa đổi âm thầm.

### Chuyển sang định dạng chỉ dữ liệu thuần kèm xác thực lược đồ

Khi bạn thay định dạng tuần tự hoá đối tượng bằng một định dạng chỉ dữ liệu thuần như JSON kèm kiểm tra lược đồ nghiêm ngặt, bề mặt tấn công theo cơ chế chuỗi tiện ích bị loại bỏ ngay từ gốc. Luồng dữ liệu không mang tên lớp, trình đọc không tự dựng đối tượng tuỳ ý và các hàm vòng đời trên runtime không bao giờ bị kích hoạt bởi cấu trúc đầu vào.

Lược đồ chặt còn đóng thêm lớp bảo vệ cho nghiệp vụ bằng cách giới hạn chính xác tập trường được phép, kiểu dữ liệu vô hướng, độ dài và miền giá trị hợp lệ. Mọi trường thừa hoặc kiểu sai đều bị từ chối trước khi đi vào logic xử lý.

### Bảo vệ tính toàn vẹn bằng chữ ký mật mã và lưu trạng thái phía máy chủ

Cách thiết kế an toàn nhất là **giữ trạng thái nghiệp vụ ở kho lưu trữ phía máy chủ** và chỉ gửi cho phía trình duyệt một mã định danh phiên ngẫu nhiên, không mang nghĩa nội bộ. Khi trạng thái không rời khỏi máy chủ, bên ngoài hoàn toàn không có luồng dữ liệu nào để chỉnh sửa.

Trong trường hợp kiến trúc buộc phải lưu tạm trạng thái ở phía trình duyệt hoặc gửi qua kênh trung gian rồi nhận lại, máy chủ cần gắn **chữ ký xác thực tính toàn vẹn** (như mã xác thực thông điệp có khoá HMAC hoặc chữ ký số) bằng khoá bí mật chỉ máy chủ nắm giữ. Nguyên lý chữ ký xác thực này nối trực tiếp với cơ chế token có chữ ký bạn đã học ở Chương 2.

Thứ tự kiểm tra là yếu tố sống còn: ứng dụng phải **xác minh chữ ký trước khi phân tích hoặc giải tuần tự hoá**. Nếu luồng dữ liệu bị sửa dù chỉ một bit, bước kiểm tra chữ ký sẽ từ chối ngay ở lớp ngoài cùng, nên dữ liệu giả mạo không bao giờ chạm được tới trình đọc bên trong.

### Hạn chế rủi ro khi bắt buộc làm việc với hệ thống kế thừa

Một số hệ thống cũ chưa thể loại bỏ ngay lập tức định dạng tuần tự hoá đối tượng do ràng buộc tương thích. Trong giai đoạn chuyển tiếp đó, ứng dụng cần kết hợp ba biện pháp tạm thời thay vì tin cậy mặc định luồng đầu vào:

- Áp dụng **danh sách trắng kiểu dữ liệu được phép (type allowlist)** ngay trong bộ lọc đọc luồng trước khi đối tượng được khởi tạo, chỉ cho phép một vài lớp dữ liệu thuần tối giản.
- Xác thực tính toàn vẹn của luồng bằng chữ ký mật mã trước khi đọc và không nhận luồng đối tượng từ nguồn công cộng.
- Chạy tiến trình xử lý với quyền hạn hệ điều hành tối thiểu, đồng thời lên lộ trình chuyển đổi hoàn toàn sang định dạng chỉ dữ liệu thuần.

---

## 5. Những điều không nên làm

Hiểu rõ các cách vá sai giúp bạn không rơi vào cảm giác an toàn giả tạo khi xử lý dữ liệu tuần tự hoá.

- **Không coi Base64, nén dữ liệu hay đổi tên trường là biện pháp bảo mật.** Base64 chỉ là cách biểu diễn luồng byte sang ký tự văn bản để truyền tải thuận tiện, không có khoá bí mật và bất kỳ ai cũng có thể giải mã, sửa nội dung rồi mã hoá lại.
- **Không dùng danh sách đen tên lớp để chặn giải tuần tự hoá.** Một ứng dụng thực tế thường nạp hàng trăm thư viện phụ thuộc; chặn một vài lớp quen thuộc vẫn bỏ sót nhiều lớp hợp lệ khác có thể ghép thành chuỗi tiện ích mới.
- **Không kiểm tra chữ ký hoặc ép kiểu đối tượng sau khi đã gọi hàm giải tuần tự hoá.** Nhiều chuỗi tiện ích kích hoạt ngay trong lúc đọc luồng hoặc khi dọn dẹp đối tượng, nên hành vi ngoài ý muốn đã xảy ra trước khi dòng mã kiểm tra phía sau kịp chạy.
- **Không mặc định dữ liệu từ bộ nhớ đệm dùng chung hay hàng đợi thông điệp luôn an toàn tuyệt đối.** Nếu một thành phần khác có thể ghi dữ liệu chưa kiểm soát vào cùng kênh đó, việc giải tuần tự hoá đối tượng không xác thực vẫn mở ra rủi ro tương đương đầu vào từ mạng công cộng.
- **Không chỉ dùng mã hoá giữ bí mật mà bỏ qua kiểm tra tính toàn vẹn.** Một số chế độ mã hoá không có bước xác thực vẫn cho phép sửa đổi từng khối dữ liệu trên đường truyền; luồng dữ liệu đi qua kênh không tin cậy luôn cần cơ chế bảo vệ tính toàn vẹn có xác thực.

---

## 6. Tóm tắt và bước tiếp theo

Bạn có thể ghi nhớ nguyên lý giải tuần tự hoá không an toàn qua năm điểm cốt lõi sau:

1. **Tuần tự hoá** chuyển đối tượng trong bộ nhớ thành chuỗi văn bản hoặc luồng byte để lưu trữ và truyền đi, còn **giải tuần tự hoá** dựng lại cấu trúc đó trong bộ nhớ.
2. **Định dạng chỉ dữ liệu thuần** (như JSON kèm lược đồ chặt) chỉ mang giá trị thụ động, khác hẳn **định dạng tuần tự hoá đối tượng** vốn mang theo tên lớp, thuộc tính nội bộ và có thể tự kích hoạt hàm vòng đời khi khôi phục.
3. **Giải tuần tự hoá không an toàn** phát sinh khi ứng dụng đưa luồng đối tượng từ nguồn không tin cậy vào bộ khôi phục mà thiếu kiểm tra tính toàn vẹn và không giới hạn kiểu dữ liệu.
4. **Chuỗi tiện ích (gadget chain)** nối tiếp các phương thức hợp lệ có sẵn trong ứng dụng và thư viện trên classpath hoặc runtime thông qua trạng thái đối tượng bị chi phối, cho phép gây ra hành vi ngoài ý muốn mà không cần gửi mã nguồn mới.
5. **Cách giải quyết tận gốc** là lưu trạng thái ở máy chủ, dùng định dạng chỉ dữ liệu thuần kèm xác thực lược đồ chặt và luôn kiểm tra chữ ký toàn vẹn trước khi phân tích dữ liệu rời khỏi ranh giới tin cậy.

Ở bài `07`, bạn sẽ tổng hợp toàn bộ biện pháp phòng tránh cho cả sáu nhóm lỗ hổng của Chương 3 kèm các đoạn mã phòng thủ chuẩn và danh sách lỗi vá sai cần tránh.
