# Nhận tệp từ người dùng

> Tài liệu nguyên lý mức `L0` thuộc Chương 5 dành cho người học.
>
> Bài này giải thích vì sao chức năng tiếp nhận tệp từ người dùng là bề mặt rủi ro cao, vì sao các bước kiểm tra đơn lẻ dễ bị vượt qua và đầy đủ các lớp phòng vệ theo chiều sâu cần có trong suốt vòng đời của một tệp.

---

## 1. Vì sao nhận tệp từ người dùng là bề mặt rủi ro cao

Ở bài trước, bạn đã thấy chỉ riêng một chuỗi tên tệp do người dùng gửi lên cũng có thể khiến máy chủ mở nhầm dữ liệu ngoài thư mục cho phép. Khi ứng dụng có thêm chức năng tải tệp lên, bề mặt rủi ro mở rộng hơn nhiều vì người gửi cung cấp đồng thời cả siêu dữ liệu yêu cầu, tên tệp và toàn bộ nội dung nhị phân để máy chủ lưu trữ.

Tệp tải lên thường đi qua nhiều thành phần khác nhau như máy chủ web, thư viện giải mã, hệ thống tệp trên đĩa và trình duyệt của người xem lại sau đó. Chỉ cần một mắt xích tin nhầm vào dữ liệu đầu vào, tệp người dùng gửi lên có thể gây hậu quả nghiêm trọng theo bốn nhóm rủi ro chính.

### 1.1. Chèn mã thực thi phía máy chủ

Nếu tệp người dùng tải lên được lưu trong thư mục mà máy chủ web có cấu hình diễn giải mã lệnh, một yêu cầu HTTP gọi tới đường dẫn tệp đó có thể kích hoạt thực thi mã ngay trên máy chủ. Rủi ro này cũng xảy ra khi người gửi tải lên các tệp cấu hình dịch vụ hoặc mẫu giao diện mà hạ tầng phía sau tự động nạp và xử lý.

### 1.2. Chèn nội dung nguy hại trên trình duyệt

Một số định dạng tệp tưởng như chỉ dùng để hiển thị tài liệu hoặc hình ảnh, chẳng hạn `HTML` hay ảnh vector `SVG`, thực chất có thể chứa mã kịch bản chạy trực tiếp trên trình duyệt. Nếu ứng dụng phục vụ các tệp này trên cùng nguồn gốc (origin) với trang web chính, mã kịch bản bên trong sẽ chạy trong ngữ cảnh tin cậy của ứng dụng. Đây là điểm giao nhau trực tiếp với mô hình nguồn gốc trình duyệt mà bạn đã học ở Chương 4.

### 1.3. Cạn kiệt dung lượng và tài nguyên

Không cần chứa mã độc, một tệp tải lên vẫn có thể làm gián đoạn dịch vụ nếu vượt quá khả năng chịu tải của hạ tầng. Người gửi có thể đẩy lên tệp dung lượng quá lớn, gửi lặp lại nhiều tệp liên tiếp để làm đầy đĩa, hoặc gửi tệp nén và ảnh nén có dung lượng lưu trữ nhỏ nhưng phình lên rất lớn khi bộ giải mã bung dữ liệu vào bộ nhớ.

### 1.4. Ghi đè đường dẫn và tệp hiện có

Nếu máy chủ ghép trực tiếp tên tệp gốc do người dùng gửi vào đường dẫn lưu trên đĩa, thao tác ghi tệp có thể bị kéo lệch ra ngoài thư mục chứa tệp tải lên. Ngay cả khi nằm trong cùng thư mục, việc giữ nguyên tên gốc có thể làm ghi đè tệp cấu hình, tệp ứng dụng hoặc dữ liệu đã lưu của người dùng khác.

| Nhóm rủi ro                   | Nguyên nhân cốt lõi                                                              | Tác động chính                                                       |
| ----------------------------- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Chèn mã thực thi              | Lưu tệp trong vùng máy chủ web diễn giải mã hoặc nạp cấu hình                    | Thực thi lệnh trái phép trên máy chủ ứng dụng                        |
| Nội dung nguy hại trình duyệt | Phục vụ tệp chứa mã kịch bản (`HTML`, `SVG`) trên cùng origin của ứng dụng       | Đánh cắp phiên hoặc thao tác trái phép dưới danh nghĩa người xem tệp |
| Cạn kiệt dung lượng, bộ nhớ   | Thiếu giới hạn kích thước luồng, số lượng tệp và ngưỡng bung dữ liệu khi giải mã | Đầy ổ đĩa, cạn RAM hoặc treo tiến trình xử lý của dịch vụ            |
| Ghi đè đường dẫn và tệp       | Dùng trực tiếp tên tệp do người gửi cung cấp để tạo đường dẫn lưu trên đĩa       | Ghi thoát thư mục cho phép hoặc ghi đè dữ liệu hệ thống, người khác  |

---

## 2. Vì sao kiểm tra đuôi tệp hoặc `Content-Type` là không đủ

Một sai lầm phổ biến khi xây dựng tính năng tải tệp là chỉ kiểm tra phần mở rộng ở cuối tên tệp hoặc đọc tiêu đề `Content-Type` trong yêu cầu HTTP. Cả hai cách làm này đều thất bại vì chúng chỉ kiểm tra nhãn tự khai báo của người gửi thay vì kiểm chứng bản chất nội dung thực sự.

### 2.1. Phần mở rộng tệp chỉ là một chuỗi văn bản

Phần mở rộng ở cuối tên tệp không hề ràng buộc định dạng của các byte dữ liệu bên trong. Một tệp chứa mã lệnh hoặc tài liệu `HTML` hoàn toàn có thể được đặt tên kết thúc bằng phần mở rộng của ảnh tĩnh để đi qua lớp kiểm tra chuỗi đơn giản.

Ngoài ra, nếu ứng dụng dùng **danh sách đen** (blocklist) để chặn một vài phần mở rộng nguy hiểm quen thuộc, danh sách đó rất dễ bỏ sót các biến thể chữ hoa thường hoặc những phần mở rộng thay thế khác mà máy chủ web vẫn hỗ trợ diễn giải. Việc phụ thuộc vào tên tệp cũng không ngăn được xung đột đường dẫn khi lưu xuống đĩa.

### 2.2. Tiêu đề `Content-Type` hoàn toàn do phía gửi tự khai

Khi trình duyệt gửi biểu mẫu tải tệp, nó gắn thêm tiêu đề `Content-Type` (kiểu MIME) dựa trên phỏng đoán từ hệ điều hành hoặc phần mở rộng tên tệp. Tuy nhiên, bất kỳ chương trình gửi yêu cầu HTTP nào cũng có thể đặt tuỳ ý chuỗi kiểu MIME cho phần thân tải lên mà không cần thay đổi một byte nội dung nào bên trong.

Vì vậy, giá trị `Content-Type` trong yêu cầu đến không có giá trị chứng thực về mặt bảo mật. Máy chủ chỉ nên coi đó là một gợi ý thô từ phía người gọi và tuyệt đối không dùng nó để quyết định định dạng tệp hay sao chép sang phản hồi khi phục vụ lại tệp.

### 2.3. Một lớp kiểm tra đơn lẻ không bao giờ đủ

Ngay cả khi máy chủ đọc đúng định dạng thực tế của tệp, một lớp kiểm tra duy nhất vẫn không thể bảo vệ toàn bộ vòng đời lưu trữ và hiển thị. Một tệp ảnh đúng chuẩn vẫn có thể mang kích thước điểm ảnh khổng lồ gây tràn bộ nhớ khi giải mã, mang siêu dữ liệu nhạy cảm đính kèm, hoặc bị phục vụ thiếu tiêu đề bảo vệ trên cùng origin.

Do đó, tiếp nhận tệp an toàn bắt buộc phải đi theo tư duy **phòng vệ theo chiều sâu** (defense in depth), kết hợp nhiều lớp kiểm soát độc lập để lớp sau vẫn chặn được rủi ro nếu lớp trước gặp trường hợp biên.

---

## 3. Các lớp kiểm phòng vệ theo chiều sâu

Để thu hẹp triệt để bề mặt rủi ro, bạn cần bố trí sáu lớp kiểm soát nối tiếp nhau từ lúc máy chủ mở luồng nhận tệp cho tới lúc trả tệp về trình duyệt và dọn dẹp tài nguyên định kỳ.

### 3.1. Giới hạn kích thước, số lượng và hạn mức ngay từ lớp nhận luồng

Máy chủ phải đặt giới hạn tường minh cho kích thước tối đa của từng tệp, tổng dung lượng của một yêu cầu HTTP và số lượng tệp tối đa trong một lượt gửi. Các giới hạn này cần được thực thi ngay trong quá trình đọc luồng dữ liệu (stream), lập tức ngắt và từ chối yêu cầu ngay khi số byte chạm ngưỡng thay vì đợi nhận hết tệp vào RAM hay ổ đĩa rồi mới kiểm tra.

Bên cạnh giới hạn trên từng yêu cầu, hệ thống cần áp dụng giới hạn tần suất tải lên và hạn mức tổng dung lượng cho mỗi tài khoản. Cách kiểm soát kép này giúp ngăn hành vi gửi liên tục hàng nghìn tệp nhỏ hợp lệ để làm cạn dung lượng lưu trữ chung.

### 3.2. Kiểm tra danh sách trắng định dạng bằng magic bytes và tái mã hoá nội dung

Thay vì liệt kê những định dạng bị cấm, máy chủ phải định nghĩa một **danh sách trắng** (allowlist) hẹp nhất có thể, chỉ gồm đúng những định dạng nghiệp vụ thực sự cần. Nếu ứng dụng chỉ cần ảnh tĩnh, danh sách trắng chỉ nên cho phép các định dạng ảnh tĩnh cơ bản và từ chối mặc định mọi định dạng khác, bao gồm cả `SVG`.

Để xác minh nội dung thực sự, máy chủ cần đọc các byte nhận dạng ở phần đầu luồng nhị phân, gọi là **chữ ký đầu tệp** (**magic bytes**), rồi đối chiếu với bảng chữ ký của từng định dạng trong danh sách trắng. Ví dụ, tệp ảnh `PNG` và `JPEG` đều có chuỗi byte mở đầu cố định theo chuẩn định dạng, giúp máy chủ phân biệt dữ liệu thực với phần mở rộng hay `Content-Type` giả mạo.

Với tệp ảnh và các định dạng có thể chuyển mã an toàn, bước bảo vệ mạnh nhất là giải mã tệp nguồn bằng thư viện xử lý uy tín rồi **tái mã hoá** (re-encode) sang một tệp mới hoàn toàn. Trước khi giải mã toàn bộ ảnh vào bộ nhớ, máy chủ cần đọc phần đầu tệp để kiểm tra giới hạn chiều rộng và chiều cao điểm ảnh nhằm tránh ảnh nén bung kích thước quá lớn. Tệp xuất ra sau tái mã hoá vừa đảm bảo cấu trúc hợp lệ, vừa loại bỏ siêu dữ liệu không cần thiết (như toạ độ chụp ảnh) lẫn mọi dữ liệu thừa gắn kèm ở cuối tệp.

Đối với các định dạng tài liệu không thể tái mã hoá đơn giản như `PDF` hoặc tệp văn phòng, máy chủ cần kiểm tra tính hợp lệ của cấu trúc tệp, giới hạn tỷ lệ giải nén nếu định dạng có nén bên trong và đưa tệp vào hàng đợi kiểm tra hoặc quét mã độc bất đồng bộ trước khi cho phép người khác truy cập.

### 3.3. Tạo tên tệp ngẫu nhiên phía máy chủ

Máy chủ không bao giờ dùng tên tệp gốc từ người dùng để cấu thành đường dẫn lưu trên đĩa hoặc khoá lưu trữ vật lý. Sau khi xác minh định dạng thành công, hệ thống tự sinh một mã định danh ngẫu nhiên vô nghĩa (như UUID) rồi ghép với phần mở rộng chuẩn lấy từ bảng danh sách trắng nội bộ.

Cách làm này cắt đứt hoàn toàn đường truyền từ đầu vào người dùng vào hệ thống tệp, loại bỏ đồng thời rủi ro duyệt đường dẫn, ký tự điều khiển ẩn và ghi đè tệp trùng tên. Nếu giao diện cần hiển thị lại tên tệp thân thiện cho người dùng, ứng dụng chỉ lưu tên gốc đã làm sạch dưới dạng một trường văn bản bình thường trong cơ sở dữ liệu.

### 3.4. Lưu ngoài thư mục mã thực thi và tách biệt hạ tầng lưu trữ

Tệp do người dùng tải lên phải được lưu trong một thư mục hoàn toàn tách biệt khỏi thư mục mã nguồn ứng dụng và nằm ngoài thư mục gốc mà máy chủ web phục vụ trực tiếp. Trên hệ thống tệp, thư mục lưu trữ chỉ nên cấp quyền đọc ghi tối thiểu cho tiến trình dịch vụ và tắt hoàn toàn quyền thực thi (execute permission).

Ở môi trường vận hành thực tế, giải pháp tiêu chuẩn là lưu tệp vào một **kho lưu trữ đối tượng độc lập** (object storage) không có trình thông dịch mã kịch bản phía máy chủ. Khi cần trả tệp cho trình duyệt, hệ thống phục vụ tệp qua một tên miền hoặc origin riêng tách biệt với ứng dụng chính. Nhờ chính sách cùng nguồn gốc của trình duyệt, ngay cả khi có nội dung bất thường lọt vào kho lưu trữ, nội dung đó cũng bị cô lập khỏi cookie phiên và dữ liệu của trang chính.

### 3.5. Phục vụ tệp với tiêu đề HTTP an toàn

Lớp phòng vệ ở bước phục vụ nằm ở các tiêu đề HTTP mà máy chủ gửi kèm khi trả tệp cho người dùng. Máy chủ phải tự gán tiêu đề `Content-Type` cố định dựa trên định dạng đã xác minh và lưu trong siêu dữ liệu nội bộ, không dùng lại giá trị client từng gửi lúc tải lên.

Đồng thời, phản hồi trả tệp cần đính kèm hai tiêu đề bảo vệ quan trọng sau:

- **`X-Content-Type-Options: nosniff`:** yêu cầu trình duyệt tuân thủ tuyệt đối kiểu `Content-Type` mà máy chủ khai báo, ngăn trình duyệt tự dò đoán (MIME sniffing) từ nội dung byte rồi mở tệp như `HTML` hay kịch bản.
- **`Content-Disposition: attachment`:** chỉ thị cho trình duyệt tải tệp xuống thiết bị thay vì mở và kết xuất trực tiếp trong khung trang web, đặc biệt cần thiết với mọi tệp không phải ảnh tĩnh thuần tuý.

Một phản hồi tải tệp an toàn từ tên miền lưu trữ tĩnh riêng thường mang bộ tiêu đề gọn và tường minh như sau:

```http
HTTP/1.1 200 OK
Content-Type: image/jpeg
X-Content-Type-Options: nosniff
Content-Disposition: attachment; filename="anh-du-thi.jpg"
```

Khi ứng dụng cần hiển thị ảnh tĩnh trực tiếp trong trang trên tên miền tách biệt, máy chủ vẫn giữ nguyên `X-Content-Type-Options: nosniff` và chỉ trả các định dạng ảnh tĩnh đã qua tái mã hoá với `Content-Type` chính xác.

### 3.6. Hạn mức và cơ chế dọn tệp định kỳ

Vòng đời của tệp tải lên không kết thúc ở bước ghi thành công xuống đĩa. Mọi tệp tạm tạo ra trong lúc nhận luồng hoặc tái mã hoá phải được xoá ngay trong nhánh xử lý lỗi nếu tệp bị từ chối ở bất kỳ lớp kiểm tra nào.

Ngoài ra, hệ thống nên có tác vụ định kỳ dọn dẹp các tệp mồ côi (tệp đã tải lên nhưng thao tác lưu biểu mẫu bị huỷ giữa chừng) và tệp đã hết thời hạn lưu trữ. Quy trình này giữ cho đĩa lưu trữ luôn ổn định và tránh phình dung lượng âm thầm theo thời gian.

---

## 4. Ví dụ minh hoạ: cổng nộp ảnh dự thi phong cảnh

Hãy xét một ví dụ trung lập là **cổng nộp ảnh dự thi phong cảnh của câu lạc bộ nhiếp ảnh**. Hệ thống chỉ nhận ảnh tĩnh định dạng `JPEG` hoặc `PNG`, giới hạn tối đa `5 MB` mỗi ảnh, kích thước không vượt quá `4000 x 4000 px` và mỗi thành viên được nộp tối đa ba ảnh.

Thay vì nhận tệp rồi chép thẳng vào thư mục công khai, luồng xử lý an toàn đi qua đầy đủ sáu lớp kiểm tra liên tiếp:

```text
Người dùng gửi ảnh dự thi
        │
        ▼
[Lớp 1 · Nhận luồng & hạn mức]
  Kiểm tra tài khoản chưa vượt quá 3 ảnh;
  đọc luồng dữ liệu và ngắt ngay nếu vượt 5 MB.
        │
        ▼
[Lớp 2 · Danh sách trắng, magic bytes & tái mã hoá]
  Chỉ cho phép JPEG/PNG; đối chiếu chữ ký đầu tệp nhị phân;
  kiểm tra chiều ảnh <= 4000 x 4000 px rồi giải mã và tái mã hoá ảnh mới sạch EXIF.
        │
        ▼
[Lớp 3 · Tạo tên ngẫu nhiên phía máy chủ]
  Bỏ tên tệp gốc khi lưu; sinh mã UUID mới gắn đuôi .jpg hoặc .png chuẩn;
  lưu tiêu đề ảnh đã lọc sạch trong cơ sở dữ liệu.
        │
        ▼
[Lớp 4 · Lưu trữ tách biệt]
  Ghi ảnh đã tái mã hoá vào kho lưu trữ đối tượng không có quyền thực thi,
  tách khỏi thư mục mã nguồn và cấu hình tên miền tĩnh riêng.
        │
        ▼
[Lớp 5 · Phục vụ với tiêu đề an toàn]
  Trả ảnh từ tên miền tĩnh riêng với Content-Type cố định,
  X-Content-Type-Options: nosniff và Content-Disposition phù hợp ngữ cảnh.
        │
        ▼
[Lớp 6 · Dọn tệp tạm & tệp mồ côi]
  Xoá ngay tệp tạm nếu bất kỳ bước nào thất bại;
  chạy lịch dọn định kỳ với các ảnh chưa gắn vào bài dự thi hoàn chỉnh.
```

Bảng dưới đây tóm tắt vai trò cụ thể của từng lớp kiểm tra trong cổng nộp ảnh này:

| Lớp phòng vệ                | Quy tắc áp dụng tại cổng nộp ảnh                                                  | Rủi ro chính được chặn                                         |
| --------------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| 1. Giới hạn luồng           | Tối đa `5 MB` mỗi ảnh, tối đa `3` ảnh cho mỗi thành viên                          | Cạn kiệt băng thông, đầy bộ nhớ và đầy kho lưu trữ             |
| 2. Magic bytes & tái mã hoá | Danh sách trắng `JPEG`/`PNG`, kiểm đầu tệp, ảnh `<= 4000 x 4000 px`, xuất ảnh mới | Giả mạo định dạng, tràn bộ nhớ khi giải mã, rò dữ liệu ẩn EXIF |
| 3. Đổi tên ngẫu nhiên       | Lưu bằng mã UUID kèm đuôi chuẩn do máy chủ tự gán                                 | Duyệt đường dẫn, ghi đè tệp hiện có và lỗi ký tự đặc biệt      |
| 4. Lưu trữ tách biệt        | Kho đối tượng không quyền thực thi, phục vụ ở origin riêng                        | Thực thi mã phía máy chủ và chạy kịch bản trên origin chính    |
| 5. Tiêu đề HTTP an toàn     | Gán `Content-Type` chuẩn, `nosniff`, `attachment` khi tải                         | Trình duyệt tự đoán kiểu tệp và mở nội dung nguy hại trực tiếp |
| 6. Dọn tệp định kỳ          | Xoá tệp tạm khi lỗi và dọn tệp mồ côi theo lịch                                   | Rò rỉ dung lượng đĩa kéo dài sau các lượt tải lên dở dang      |

---

## 5. Những hiểu nhầm thường gặp và điều không nên làm

Hiểu rõ các cách vá thiếu sót giúp bạn tránh cảm giác an toàn giả tạo khi thiết kế chức năng tiếp nhận tệp:

- **Không dùng danh sách đen để chặn định dạng nguy hiểm.** Danh sách đen luôn đi sau các biến thể phần mở rộng và cấu hình của máy chủ web; bạn luôn cần danh sách trắng liệt kê đúng những định dạng được phép.
- **Không dựa vào thuộc tính lọc tệp ở trình duyệt hay tiêu đề `Content-Type` trong yêu cầu.** Các ràng buộc ở trình duyệt chỉ giúp người dùng hạn chế chọn nhầm tệp và có thể bị bỏ qua hoàn toàn khi gửi yêu cầu trực tiếp tới API.
- **Không cố lọc ký tự trên tên tệp gốc để lưu trực tiếp xuống đĩa.** Phép lọc chuỗi vẫn dễ gặp trường hợp biên giữa các hệ điều hành hoặc gây trùng tên ghi đè tệp cũ; sinh tên ngẫu nhiên ở máy chủ đơn giản và chắc chắn hơn nhiều.
- **Không lưu tệp tải lên trong thư mục mã nguồn hay thư mục web công khai.** Chỉ một thay đổi nhỏ ở cấu hình máy chủ web cũng có thể khiến tệp tải lên được diễn giải như mã thực thi hoặc phục vụ trực tiếp trên origin chính.
- **Không phục vụ `SVG` hoặc `HTML` do người dùng tải lên trực tiếp trên cùng origin của ứng dụng.** Nếu nghiệp vụ bắt buộc hỗ trợ lưu trữ các định dạng này để tải xuống, hãy tách sang origin riêng kèm `Content-Disposition: attachment` và `X-Content-Type-Options: nosniff`.
- **Không bỏ qua giới hạn kích thước điểm ảnh trước khi giải mã ảnh.** Một tệp ảnh dung lượng nhỏ trên đĩa vẫn có thể bung thành lượng bộ nhớ rất lớn nếu chiều rộng và chiều cao điểm ảnh không bị chặn từ phần đầu tệp.

---

## 6. Tóm tắt và bước tiếp theo

Bạn có thể ghi nhớ năm điểm cốt lõi khi thiết kế tính năng nhận tệp từ người dùng:

1. Tệp tải lên là bề mặt rủi ro cao vì liên quan đồng thời bốn mối đe doạ: thực thi mã phía máy chủ, chạy nội dung nguy hại trên trình duyệt, cạn kiệt tài nguyên và ghi đè đường dẫn.
2. Kiểm tra phần mở rộng tên tệp hoặc tiêu đề `Content-Type` do client gửi chỉ là kiểm tra nhãn bề mặt và không bao giờ đủ để bảo vệ hệ thống.
3. Phòng vệ an toàn phải xếp thành nhiều lớp: giới hạn luồng và hạn mức, danh sách trắng kết hợp kiểm tra magic bytes và tái mã hoá, sinh tên ngẫu nhiên phía máy chủ, lưu trữ ngoài vùng thực thi trên hạ tầng tách biệt, phục vụ với tiêu đề HTTP an toàn và dọn tệp định kỳ.
4. Khi trả tệp về trình duyệt, luôn gán `Content-Type` do máy chủ xác minh, bật `X-Content-Type-Options: nosniff`, dùng `Content-Disposition: attachment` khi phù hợp và ưu tiên tên miền tách origin.
5. Mọi tệp tạm sinh ra trong nhánh lỗi và tệp mồ côi đều cần có cơ chế dọn dẹp rõ ràng để bảo vệ ổn định hạ tầng.

Đến đây, bạn đã hoàn thành phần nguyên lý cho cả bốn nhóm chủ đề của Chương 5: bề mặt tấn công API, phân quyền trong GraphQL, xử lý đường dẫn tệp và tiếp nhận tệp từ người dùng. Ở bài cuối cùng của chương, bạn sẽ tổng hợp các nguyên tắc này thành mẫu thiết kế phòng tránh hoàn chỉnh kèm đoạn mã ví dụ cụ thể cho từng loại.
