# Bề mặt tấn công của API

> Tài liệu nguyên lý mức `L0` thuộc Chương 5 dành cho người học.
>
> Bài viết giải thích vì sao giao diện lập trình ứng dụng (API) thường phơi bày bề mặt tấn công rộng hơn nhiều so với những gì hiển thị trên màn hình trình duyệt.

---

## 1. Giao diện người dùng và API là hai lớp khác nhau

Khi mở một trang web hiện đại, bạn tương tác với **lớp giao diện** chạy trên trình duyệt hoặc ứng dụng di động. Lớp này chỉ quyết định bố cục màn hình, chọn nút nào được vẽ ra và quyết định trường dữ liệu nào được in lên mắt người xem.

Phía sau màn hình đó là **lớp API** chạy trên máy chủ. Lớp API mới là nơi thực sự tiếp nhận yêu cầu HTTP, kiểm tra quyền hạn, đọc ghi cơ sở dữ liệu và trả về dữ liệu có cấu trúc (phổ biến nhất là JSON).

Điểm quan trọng cần phân biệt là trình duyệt không phải kênh duy nhất để nói chuyện với máy chủ. Bất kỳ chương trình gửi yêu cầu HTTP nào cũng có thể gọi thẳng tới API mà không cần mở giao diện, nên mọi giới hạn chỉ đặt trên màn hình đều không thu hẹp bề mặt tấn công thực tế.

---

## 2. So sánh trực diện: màn hình hiển thị và phản hồi API

Hãy xét một ví dụ trung lập là **ứng dụng tra cứu lịch tàu hoả công cộng**. Khi hành khách mở trang tra cứu chuyến tàu `SE-04`, giao diện trình duyệt chỉ vẽ một thẻ thông tin gọn gàng với bốn nội dung công khai:

- Mã chuyến: `SE-04`
- Chặng: Hà Nội - Đà Nẵng
- Giờ khởi hành: `19:25`
- Số toa còn vé: `6`

Tuy nhiên, để vẽ thẻ thông tin đó, trình duyệt đã gửi một yêu cầu `GET /api/v2/trains/SE-04` tới máy chủ. Nếu API lấy nguyên bản ghi chuyến tàu trong cơ sở dữ liệu rồi trả thẳng ra ngoài, phản hồi JSON thực tế có thể chứa nhiều thông tin hơn hẳn:

```json
{
  "trainCode": "SE-04",
  "route": "Hà Nội - Đà Nẵng",
  "departureTime": "19:25",
  "availableCoaches": 6,
  "dispatchNote": "Đổi đầu máy dự phòng tại ga Vinh do cảm biến áp suất báo lỗi",
  "updatedByStaffId": "NV-0418",
  "technicalSealCode": "SEAL-8841",
  "internalLoadFactor": 0.42
}
```

Trên trình duyệt, mã giao diện chỉ đọc bốn trường đầu tiên để hiển thị cho hành khách và bỏ qua bốn trường còn lại. Dù màn hình trông hoàn toàn sạch sẽ, toàn bộ dữ liệu điều độ nội bộ đã rời khỏi máy chủ và nằm gọn trong phản hồi HTTP gửi tới thiết bị của người gọi.

Chưa dừng ở đó, nếu hệ thống từng có phiên bản cũ ở đường dẫn `/api/v1/trains/SE-04` dành cho ứng dụng di động đời đầu và chưa tắt hẳn, đường dẫn cũ đó vẫn tiếp tục lắng nghe trên mạng. Hai bề mặt khác nhau cùng tồn tại sau một giao diện tưởng như đơn giản.

---

## 3. Năm nguyên nhân khiến API lộ nhiều hơn giao diện

Khoảng cách giữa điều người dùng nhìn thấy và điều máy chủ thực sự chấp nhận bắt nguồn từ năm nguyên nhân thiết kế và vận hành phổ biến.

### 3.1. Phụ thuộc lọc dữ liệu phía client và lộ thuộc tính thừa

Nhiều đội ngũ xây dựng API bằng cách trả nguyên đối tượng từ cơ sở dữ liệu rồi giao cho nhóm làm giao diện tự chọn trường cần hiển thị. Cách làm này giúp tái dùng một endpoint cho nhiều màn hình khác nhau, nhưng đẩy trách nhiệm che giấu dữ liệu sang phía trình duyệt.

Rủi ro phát sinh từ cách làm này được gọi là **lộ dữ liệu quá mức (Excessive Data Exposure)** và thuộc nhóm **phân quyền sai ở tầng thuộc tính đối tượng (BOPLA — Broken Object Property Level Authorization)**. Dữ liệu không xuất hiện trên màn hình không đồng nghĩa với việc dữ liệu đã được bảo vệ, vì người gọi API vẫn đọc trực tiếp toàn bộ JSON trả về.

BOPLA cũng xuất hiện ở chiều ghi dữ liệu. Nếu API nhận nguyên đối tượng JSON từ yêu cầu gửi lên và cập nhật thẳng vào cơ sở dữ liệu mà không giới hạn danh sách thuộc tính được phép sửa, người gọi có thể chèn thêm các trường không có trên biểu mẫu giao diện để thay đổi trạng thái nội bộ của bản ghi.

### 3.2. Endpoint ẩn và nhiều phiên bản API chạy song song

Giao diện web công khai thường chỉ gọi một tập con trong toàn bộ API của hệ thống. Phần còn lại có thể phục vụ ứng dụng di động, công cụ nội bộ của nhân viên vận hành, bảng thống kê hoặc kênh tích hợp với đối tác.

Bên cạnh đó, khi nâng cấp hệ thống, nhiều nơi mở phiên bản mới (chẳng hạn `/api/v2/...`) nhưng giữ nguyên phiên bản cũ (`/api/v1/...`) chạy song song để không làm gián đoạn các ứng dụng khách chưa cập nhật. Những endpoint không còn hiện diện trên giao diện hoặc thuộc phiên bản cũ thường được gọi là **shadow endpoint** hoặc **zombie endpoint**.

Vấn đề của nhóm endpoint này là chúng rất dễ nằm ngoài tầm kiểm soát khi hệ thống cập nhật chính sách bảo mật. Một quy tắc kiểm tra quyền hoặc bộ lọc trường mới áp dụng cho phiên bản hai có thể hoàn toàn vắng mặt ở phiên bản một đang chạy cạnh đó.

### 3.3. Hỗ trợ nhiều phương thức HTTP và định dạng payload

Trên giao diện tra cứu lịch tàu, hành khách chỉ thấy một nút tìm kiếm tương ứng với phương thức `GET`. Thế nhưng cùng một đường dẫn tài nguyên trên máy chủ đôi khi lại mở sẵn nhiều phương thức khác như `POST`, `PUT`, `PATCH`, `DELETE` hoặc `OPTIONS` do khung ứng dụng tự sinh tuyến đường mặc định.

Ngoài phương thức HTTP, API còn thường hỗ trợ nhiều định dạng dữ liệu đầu vào khác nhau như `application/json`, `application/x-www-form-urlencoded` hay `application/xml`. Cấu trúc JSON cho phép lồng mảng, đối tượng và kiểu dữ liệu phong phú hơn nhiều so với các ô chữ phẳng trên biểu mẫu HTML.

Nếu lớp kiểm tra đầu vào hoặc kiểm tra quyền chỉ viết cho phương thức và định dạng mà giao diện chính đang dùng, các phương thức hoặc định dạng còn lại sẽ trở thành kẽ hở bỏ qua lớp bảo vệ.

### 3.4. Thiếu giới hạn tần suất và phân trang rõ ràng

Khi một người dùng thao tác qua giao diện web, tốc độ gửi yêu cầu bị kìm lại một cách tự nhiên bởi thao tác cuộn trang, bấm nút và chờ trình duyệt hiển thị. Giao diện cũng thường cố định số mục hiển thị trên mỗi trang, chẳng hạn 20 chuyến tàu mỗi lần tải.

Với API, dữ liệu được trả về ở dạng cấu trúc sẵn cho máy đọc nên một chương trình tự động có thể gọi lặp đi lặp lại với tốc độ rất cao. Khi API thiếu **giới hạn tần suất (rate limiting)** phù hợp theo danh tính hoặc theo tài nguyên, hệ thống dễ bị cạn kiệt tài nguyên xử lý hoặc bị quét dữ liệu tự động trên diện rộng.

Tương tự, nếu API cho phép người gọi truyền tham số kích thước trang tuỳ ý mà không chặn mức trần ở máy chủ, hoặc trả thẳng toàn bộ bảng dữ liệu mà không phân trang, một yêu cầu đơn lẻ cũng có thể buộc máy chủ truy xuất lượng bản ghi vượt xa dự tính ban đầu.

### 3.5. Tài liệu đặc tả và thông báo lỗi kỹ thuật quá chi tiết

Giao diện web thường chuyển đổi lỗi từ máy chủ thành một câu ngắn gọn cho người dùng cuối. Ngược lại, nhiều API trả thẳng chi tiết lỗi kỹ thuật trong phản hồi JSON, bao gồm tên trường cơ sở dữ liệu, tên cột, kiểu dữ liệu mong đợi hoặc dấu vết ngăn xếp của mã nguồn.

Ngoài thông báo lỗi, các tệp đặc tả API tự sinh dùng trong giai đoạn phát triển (như OpenAPI hoặc Swagger) đôi khi bị quên tắt khi đưa lên môi trường vận hành. Những nguồn thông tin này vô tình cung cấp bản đồ chi tiết về cấu trúc tài nguyên, đường dẫn nội bộ và tham số mà giao diện vốn không hề nhắc tới.

---

## 4. Đối chiếu bề mặt giao diện và bề mặt API

Bảng dưới đây tóm tắt sự khác biệt giữa những gì hiển thị trên màn hình và những gì API thực sự phơi bày trước người gọi:

| Khía cạnh                | Giao diện web hiển thị                                        | Bề mặt thực tế của API                                                           |
| ------------------------ | ------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Trường dữ liệu           | Chỉ vẽ vài trường công khai cần cho người xem.                | Có thể trả nguyên bản ghi gồm cả trường nội bộ nếu không lọc ở máy chủ.          |
| Danh sách đường dẫn      | Chỉ chứa liên kết và nút tới các chức năng hiện hành.         | Bao gồm cả endpoint cho ứng dụng khác, công cụ nội bộ và phiên bản cũ chưa tắt.  |
| Phương thức và đầu vào   | Cố định theo từng biểu mẫu và nút bấm trên màn hình.          | Có thể chấp nhận nhiều phương thức HTTP, nhiều kiểu nội dung và cấu trúc lồng.   |
| Nhịp độ và lượng dữ liệu | Giới hạn tự nhiên bởi tốc độ thao tác tay và phân trang cứng. | Có thể bị gọi tự động tốc độ cao hoặc yêu cầu kích thước trang lớn bất thường.   |
| Phản hồi khi gặp lỗi     | Hiện câu thông báo ngắn gọn, trung tính.                      | Có nguy cơ trả nguyên lỗi nội bộ, tên trường hoặc cấu trúc lược đồ nếu chưa lọc. |

Tư duy kiểm kê bề mặt tấn công API bắt đầu từ một nguyên tắc đơn giản: **mọi đường dẫn, phiên bản, phương thức và trường dữ liệu còn hoạt động trên mạng đều nằm trong phạm vi cần bảo vệ**. Một chức năng không có nút bấm trên giao diện không hề biến mất khỏi bề mặt tấn công của máy chủ.

---

## 5. Những hiểu nhầm thường gặp và điều không nên làm

Hiểu rõ các cách làm sai phổ biến giúp bạn tránh tạo ra kẽ hở ngay từ khâu thiết kế API:

- **Không dựa vào giao diện để ẩn dữ liệu nhạy cảm hay ẩn nút chức năng.** Giao diện chạy trên thiết bị của người gọi và hoàn toàn có thể bị bỏ qua khi gọi trực tiếp tới API.
- **Không trả thẳng bản ghi cơ sở dữ liệu ra phản hồi API.** Máy chủ cần định nghĩa rõ danh sách trường được phép trả về cho từng vai trò và từng ngữ cảnh, thay vì lọc bỏ vài trường theo cảm tính.
- **Không để phiên bản API cũ hoặc endpoint thử nghiệm chạy song song vô thời hạn.** Mỗi phiên bản cũ còn hoạt động là một lối vào phải bảo trì bảo mật ngang bằng phiên bản mới, nên cần có lịch ngừng phục vụ rõ ràng.
- **Không giả định người gọi chỉ gửi đúng phương thức HTTP và kích thước trang như giao diện web.** Mọi phương thức không dùng cần bị từ chối rõ ràng và mọi tham số phân trang đều phải có giới hạn tối đa ở phía máy chủ.
- **Không coi việc giấu tài liệu API là một lớp bảo vệ.** Đường dẫn và cấu trúc yêu cầu vẫn có thể bị quan sát từ lưu lượng mạng hoặc mã giao diện, nên mọi endpoint đều phải tự đứng vững bằng kiểm tra xác thực và phân quyền ở máy chủ.

---

## 6. Tóm tắt và bước tiếp theo

Bạn có thể nhớ nhanh bốn điểm cốt lõi về bề mặt tấn công của API:

1. Giao diện chỉ quyết định phần hiển thị cho người dùng, còn API mới là biên giới thực sự nơi dữ liệu và hành động được bảo vệ.
2. API thường lộ nhiều hơn giao diện vì năm nguyên nhân: trả thừa thuộc tính rồi để client tự lọc, còn sót endpoint ẩn hoặc phiên bản cũ, mở rộng phương thức HTTP và định dạng payload, thiếu giới hạn tần suất cùng phân trang, và trả thông báo lỗi hoặc đặc tả quá chi tiết.
3. Lộ thuộc tính thừa và cho phép ghi đè thuộc tính ngoài dự tính đều xuất phát từ việc thiếu kiểm soát chặt ở tầng thuộc tính đối tượng (BOPLA).
4. Kiểm kê bề mặt tấn công API phải xuất phát từ những gì máy chủ thực sự lắng nghe và trả về, không dựa vào những gì xuất hiện trên màn hình.

Trong mô hình REST truyền thống, mỗi loại tài nguyên thường gắn với các đường dẫn riêng biệt nên bạn có thể kiểm kê từng endpoint một. Ở bài tiếp theo của Chương 5, bạn sẽ tìm hiểu mô hình **GraphQL** — nơi nhiều loại dữ liệu được truy vấn qua một endpoint duy nhất — và lý do việc phân quyền phải dịch chuyển từ tầng đường dẫn xuống tầng trường và tầng đối tượng.
