# Yêu cầu phía máy chủ (SSRF) và vì sao bộ lọc hay thất bại

> Tài liệu nguyên lý mức `L0` thuộc Chương 3 dành cho người học.
>
> Bài viết này giải thích bản chất lỗ hổng yêu cầu phía máy chủ (SSRF), làm rõ lợi thế vị trí mạng của máy chủ và phân tích ở mức nguyên lý vì sao các bộ lọc dựa trên danh sách đen URL thường thất bại.

---

## 1. Khi máy chủ gửi yêu cầu thay mặt người dùng

Từ bài `01` đến bài `04`, bạn đã xem xét một nguyên lý gốc cho bốn dạng tiêm dữ liệu: trộn dữ liệu với mã hoặc chỉ thị trong cùng kênh gửi tới trình thông dịch. Bài viết này mở rộng sang một lớp lỗ hổng phía máy chủ mang bản chất khác là **yêu cầu phía máy chủ (Server-Side Request Forgery — SSRF)**.

Nhiều ứng dụng web cần chủ động kết nối tới máy chủ khác để hoàn thành nghiệp vụ. Hãy xét một ví dụ trung lập là **trình đọc tin RSS**, nơi người dùng nhập địa chỉ một nguồn tin công khai để máy chủ tải nội dung về, lọc lấy tiêu đề và tạo bản tóm tắt.

Ở thiết kế bình thường, trình đọc tin RSS chỉ kết nối ra các trang tin công khai trên internet. Lỗ hổng **SSRF** xảy ra khi đầu vào từ bên ngoài điều khiển được đích đến của yêu cầu mạng do máy chủ phát đi mà không có ranh giới kiểm soát tin cậy.

Khi đó, máy chủ ứng dụng vô tình trở thành một **điểm trung chuyển** đứng bên trong hạ tầng mạng. Người gửi yêu cầu từ bên ngoài có thể mượn danh nghĩa và vị trí mạng của chính máy chủ để tiếp cận những tài nguyên vốn không hề mở ra internet.

---

## 2. Vì sao vị trí mạng của máy chủ nhạy cảm hơn trình duyệt

Trình duyệt của người dùng nằm ngoài internet công cộng và luôn gặp hàng rào ngăn cách của tường lửa biên cùng các quy tắc định tuyến. Trình duyệt chỉ có thể gửi gói tin tới những dịch vụ được cố ý công bố ra bên ngoài.

Ngược lại, máy chủ ứng dụng lại vận hành **bên trong mạng nội bộ**. Nhiều thành phần hạ tầng đặt niềm tin ngầm vào vị trí mạng, nên một kết nối xuất phát từ máy chủ ứng dụng thường đi qua những lớp ngăn chặn mà trình duyệt không bao giờ vượt qua được.

```text
Internet công cộng                   │  Vùng mạng nội bộ (sau tường lửa biên)
                                     │
 [Trình duyệt] ── X (bị tường lửa chặn) ──▶ [Dịch vụ nội bộ trên mạng riêng]
       │                             │
       │ Gửi địa chỉ nguồn tin RSS   │
       ▼                             │
 [Cổng vào] ─────────────────────────┼──▶ [Máy chủ trình đọc tin RSS]
                                     │           │
                                     │           ├──▶ Giao diện cục bộ (loopback)
                                     │           ├──▶ Dịch vụ thuộc dải mạng riêng
                                     │           └──▶ Dịch vụ metadata đám mây
```

Nhờ vị trí đặt bên trong hàng rào mạng, một yêu cầu phát đi từ máy chủ có thể chạm tới bốn nhóm tài nguyên mà trình duyệt bên ngoài không nhìn thấy:

- **Dịch vụ nội bộ trên mạng riêng:** các kho lưu trữ, bộ nhớ đệm, hàng đợi thông điệp hoặc giao diện vận hành nội bộ chỉ mở cho những máy chủ cùng hệ thống trao đổi với nhau. Vì giả định chỉ thành phần tin cậy mới tiếp cận được, nhiều dịch vụ trong nhóm này có lớp xác thực rất mỏng hoặc không bật xác thực.
- **Giao diện cục bộ (loopback) trên chính máy chủ:** các tiến trình chỉ lắng nghe kết nối phát sinh từ bên trong cùng một máy, chẳng hạn dịch vụ giám sát cục bộ hoặc cổng chẩn đoán hệ thống. Trình duyệt từ bên ngoài hoàn toàn không thể chạm tới giao diện này, nhưng tiến trình ứng dụng đang chạy ngay trên máy lại nối tới được.
- **Các nút thuộc dải mạng riêng không định tuyến công khai:** những máy chủ phụ trợ hoặc thiết bị nội bộ nằm trong phân vùng mạng tách biệt khỏi internet. Tường lửa biên ngăn mọi kết nối trực tiếp từ bên ngoài, nhưng máy chủ ứng dụng nằm trong cùng vùng mạng vẫn có tuyến đường đi tới chúng.
- **Dịch vụ metadata của hạ tầng đám mây:** điểm cuối đặc biệt do nền tảng đám mây cung cấp ngay trên máy ảo, trả về thông tin cấu hình phiên bản và thông tin xác thực tạm thời. Dịch vụ này chỉ phản hồi yêu cầu xuất phát từ chính máy ảo đó, nên nếu máy chủ bị dẫn hướng gửi yêu cầu vào đây, thông tin nhạy cảm của hạ tầng có nguy cơ bị lộ.

Mức độ tác động phụ thuộc vào cách ứng dụng xử lý kết quả tải về. Nếu trình đọc tin RSS hiển thị lại nội dung tải được từ địa chỉ đích, dữ liệu nội bộ có thể bị đọc trực tiếp qua phản hồi trả về cho người dùng.

Ngay cả khi ứng dụng không trả nội dung phản hồi ra ngoài — trường hợp thường gọi là **SSRF mù** — rủi ro vẫn hiện hữu. Yêu cầu phát đi từ máy chủ vẫn có thể kích hoạt thao tác làm thay đổi trạng thái trên dịch vụ nội bộ, hoặc để lộ dấu hiệu về cổng đang mở và dịch vụ đang chạy thông qua sự khác biệt ở mã lỗi cùng thời gian phản hồi.

---

## 3. Vì sao bộ lọc chuỗi và danh sách đen URL hay thất bại

Khi nhận ra rủi ro của trình đọc tin RSS, phản xạ phổ biến của nhiều lập trình viên là thêm một bước lọc theo **danh sách đen** trên chuỗi URL người dùng nhập. Bộ lọc kiểu này thường tìm cách cấm một vài tên máy chủ cục bộ hoặc một số tiền tố địa chỉ nội bộ quen thuộc trước khi gọi hàm tải mạng.

Cách tiếp cận đó thường xuyên thất bại vì nó kiểm tra ở **sai tầng**. Bộ lọc chỉ đọc chuỗi văn bản đầu vào ở tầng ứng dụng, trong khi đích đến thực sự của kết nối lại được quyết định sau hàng loạt bước xử lý ở tầng phân tích URL, tầng phân giải tên miền DNS, tầng giao thức HTTP và tầng mở kết nối mạng.

```text
Chuỗi URL đầu vào
       │
       ▼
[Bước 1: Kiểm tra chuỗi / danh sách đen]  ◀── Chỉ nhìn thấy văn bản tĩnh
       │
       │  (Khoảng hở: cú pháp khác biệt, DNS đổi câu trả lời, chuyển hướng HTTP)
       ▼
[Bước 2: Thư viện HTTP phân tích URL, phân giải DNS, theo chuyển hướng]
       │
       ▼
[Bước 3: Mở kết nối tới địa chỉ IP đích thực tế]  ◀── Đích cuối có thể đã đổi
```

Có bốn nguyên nhân gốc ở mức nguyên lý khiến bộ lọc dựa trên chuỗi hoặc danh sách đen rất khó bảo vệ trọn vẹn.

### Nhiều cách biểu diễn hợp lệ cho cùng một đích mạng

Một đích đến trên mạng không gắn cố định với duy nhất một dạng chữ viết. Trong chuẩn mạng và cách cài đặt của hệ điều hành, cùng một địa chỉ đích có thể được biểu diễn bằng nhiều định dạng số học hoặc cấu trúc địa chỉ tương đương nhau nhưng mang chuỗi ký tự hoàn toàn khác biệt.

Bên cạnh đó, một tên miền công khai trông hoàn toàn bình thường trong chuỗi URL vẫn có thể được chủ sở hữu cấu hình bản ghi DNS trỏ thẳng về một địa chỉ nội bộ. Danh sách đen chỉ đối chiếu văn bản trên chuỗi đầu vào nên không thể đoán trước tên miền lạ kia thực sự phân giải ra đâu, cũng không thể liệt kê hết mọi cách biểu diễn hợp lệ của một địa chỉ đích.

### Sai lệch giữa bộ phân tích cú pháp URL và bộ gửi mạng

Nhiều ứng dụng dùng một thư viện hoặc biểu thức chính quy để tách phần tên máy chủ ra kiểm tra, sau đó lại truyền nguyên chuỗi URL ban đầu cho một thư viện HTTP khác thực hiện việc tải tài nguyên. Hai thành phần này hiếm khi chia sẻ cùng một bộ máy phân tích cú pháp.

Cấu trúc URL gồm nhiều phần có quy tắc xử lý phức tạp như giao thức, phần thông tin xác thực, tên máy chủ, số cổng, đường dẫn và các ký tự đã mã hoá. Khi hai bộ phân tích diễn giải một chuỗi không chuẩn theo hai cách lệch nhau, bộ lọc ở bước kiểm tra nhìn thấy một tên miền công khai hợp lệ, còn thư viện gửi mạng lại mở kết nối sang một máy chủ hoàn toàn khác.

### Cơ chế chuyển hướng HTTP đổi đích giữa chừng

Giả sử chuỗi URL đầu vào không hề có mẹo cú pháp và thật sự trỏ tới một trang web công khai hợp lệ. Khi đi qua vòng kiểm tra ban đầu, địa chỉ này đáp ứng mọi điều kiện và được phép kết nối.

Tuy nhiên, giao thức HTTP cho phép máy chủ công khai đó trả về mã phản hồi chuyển hướng kèm một địa chỉ đích mới. Nhiều thư viện gửi yêu cầu mặc định tự động đi theo phản hồi chuyển hướng mà không báo lại cho lớp kiểm tra ban đầu, khiến chặng kết nối kế tiếp đi thẳng vào dịch vụ nội bộ.

### Tách rời thời điểm phân giải DNS và thời điểm kết nối

Để khắc phục điểm yếu của việc lọc chuỗi thuần tuý, một số ứng dụng gọi hệ thống phân giải tên miền DNS trước để kiểm tra xem địa chỉ IP trả về có phải địa chỉ công khai hay không. Sau khi thấy hợp lệ, ứng dụng mới gọi thư viện HTTP tải chuỗi URL gốc, dẫn tới việc thư viện HTTP tự thực hiện một lượt phân giải DNS thứ hai lúc mở kết nối.

Giữa hai thời điểm này — **thời điểm kiểm tra** và **thời điểm sử dụng** — tồn tại một khoảng hở kinh điển gọi là **TOCTOU (Time-of-Check to Time-of-Use)**, trong ngữ cảnh mạng thường gọi là **tái gắn kết DNS (DNS rebinding)**. Nếu máy chủ DNS của tên miền ngoài thiết lập thời gian lưu đệm rất ngắn và đổi câu trả lời giữa hai lần hỏi, lần kiểm tra đầu nhận địa chỉ công khai hợp lệ còn lần kết nối ngay sau đó lại trỏ sang địa chỉ nội bộ.

### Đối chiếu giả định của bộ lọc với thực tế tầng mạng

| Nguyên nhân gốc                           | Bộ lọc danh sách đen giả định gì                      | Thực tế ở tầng phân giải và kết nối mạng                            |
| ----------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------- |
| Nhiều cách biểu diễn địa chỉ              | Mỗi địa chỉ đích chỉ có vài chuỗi đại diện cố định    | Chuẩn mạng chấp nhận nhiều dạng viết và tên miền có thể trỏ nội bộ  |
| Sai lệch bộ phân tích URL                 | Mọi thư viện đều tách tên máy chủ giống hệt nhau      | Hai bộ phân tích có thể chọn hai phần khác nhau làm máy chủ đích    |
| Chuyển hướng HTTP                         | Đích đến cuối cùng luôn trùng với URL ở yêu cầu đầu   | Máy chủ công khai có thể chuyển hướng sang địa chỉ mới giữa chừng   |
| Tách rời kiểm tra DNS và kết nối (TOCTOU) | Kết quả phân giải DNS giữ nguyên ở cả hai lần tra cứu | Máy chủ DNS bên ngoài có thể trả về hai địa chỉ khác nhau liên tiếp |

---

## 4. Tư duy phòng vệ đúng cho yêu cầu phía máy chủ

Để phòng tránh SSRF một cách bền vững, bạn cần rời khỏi tư duy chặn mẫu chuỗi xấu trên văn bản. Thay vào đó, hãy áp dụng phòng thủ nhiều lớp, kiểm soát đích đến ngay tại tầng kết nối và thu hẹp vùng mạng mà máy chủ được phép chạm tới.

### Áp dụng danh sách trắng đích đến và giao thức

Lớp bảo vệ đầu tiên là giới hạn chặt những gì ứng dụng được phép gọi bằng **danh sách trắng**. Chỉ cho phép đúng giao thức cần thiết cho nghiệp vụ — thông thường là `https`, hoặc thêm `http` nếu tính năng bắt buộc — để chặn toàn bộ các giao thức khác vốn có thể bị thư viện mạng hỗ trợ ngầm.

Nếu bài toán không thực sự cần người dùng nhập địa chỉ tuỳ ý mà chỉ làm việc với một tập nguồn tin hoặc đối tác cố định, hãy khoá cứng danh sách tên miền được phép. Tốt hơn nữa, cho phép người dùng chọn theo mã định danh nguồn tin cố định để máy chủ tự tra cứu địa chỉ đã định sẵn trong cấu hình.

### Kiểm tra địa chỉ IP đã phân giải ở ngay tầng kết nối

Với các tính năng bắt buộc phải nhận địa chỉ công khai tuỳ ý như trình đọc tin RSS, danh sách trắng tên miền không thể bao phủ trước mọi trang tin. Khi đó, ứng dụng phải chuyển điểm kiểm tra xuống đúng **tầng địa chỉ IP sau khi phân giải DNS**.

Quy trình an toàn gồm hai bước gắn liền nhau. Trước hết, ứng dụng tự phân giải tên miền và kiểm tra toàn bộ địa chỉ IP nhận được để loại bỏ mọi địa chỉ không thuộc không gian công khai, gồm địa chỉ cục bộ, dải mạng riêng, dải liên kết cục bộ, địa chỉ đa hướng và các dải dành riêng khác.

Tiếp theo, thay vì truyền lại tên miền gốc cho thư viện mạng tự phân giải lần hai, ứng dụng phải **mở kết nối trực tiếp tới đúng địa chỉ IP đã xác minh** và gửi kèm tên máy chủ ban đầu trong tiêu đề định tuyến của giao thức. Cách làm này đóng đồng thời ba kẽ hở: loại bỏ mọi cách viết khác nhau của địa chỉ, ngăn sai lệch giữa hai bộ phân tích URL và triệt tiêu khoảng hở TOCTOU của DNS.

### Tắt tự động chuyển hướng hoặc kiểm tra lại ở từng bước

Cơ chế tự động theo chuyển hướng HTTP cần được tắt mặc định trên mọi yêu cầu xuất phát từ đầu vào bên ngoài. Khi tắt tính năng này, một phản hồi chuyển hướng từ máy chủ công khai sẽ không thể âm thầm kéo kết nối rẽ vào mạng nội bộ.

Nếu nghiệp vụ của trình đọc tin RSS cần hỗ trợ chuyển hướng, ứng dụng phải tự xử lý từng chặng một. Ở mỗi bước chuyển hướng, ứng dụng đặt giới hạn số lần chuyển hướng tối đa và chạy lại toàn bộ quy trình kiểm tra giao thức, tên miền cùng địa chỉ IP đã phân giải trước khi mở kết nối tiếp theo.

### Cô lập mạng chiều ra và áp dụng đặc quyền tối thiểu

Kiểm soát trong mã nguồn luôn cần được củng cố bởi ranh giới ở tầng hạ tầng. Nếu một lỗi lập trình hoặc thư viện ngoài vô tình để lọt kiểm tra ở tầng ứng dụng, lớp mạng bên dưới vẫn phải là chốt chặn cuối cùng.

Hướng thiết kế chuẩn là đặt thành phần thực hiện kết nối ra ngoài vào một phân vùng mạng riêng biệt, chỉ cho phép đi ra internet công cộng thông qua cổng trung gian kiểm soát lưu lượng chiều ra và thiết lập quy tắc tường lửa chặn kết nối tới mọi dịch vụ nội bộ. Trên môi trường đám mây, cần bật cơ chế xác thực theo phiên cho dịch vụ metadata và tuân thủ nguyên tắc đặc quyền tối thiểu cho tài khoản vận hành máy chủ.

Cách triển khai quy trình phòng tránh này thành mã TypeScript tự chứa cho trình đọc tin RSS sẽ được trình bày chi tiết ở bài `07`.

---

## 5. Những điều không nên làm

Nhận diện sớm các biện pháp vá sai giúp bạn tránh mất công xây dựng bộ lọc phức tạp nhưng vẫn để hở đường vào mạng nội bộ.

- **Không dùng danh sách đen tên máy chủ hay biểu thức chính quy để chặn địa chỉ nội bộ.** Mọi bộ lọc dựa trên chuỗi văn bản đều dễ sót trước nhiều cách biểu diễn địa chỉ hợp lệ và hoàn toàn bất lực trước tên miền công khai trỏ về địa chỉ nội bộ.
- **Không tách tên máy chủ bằng một bộ phân tích rồi truyền chuỗi URL thô cho thư viện khác tải.** Sự khác biệt nhỏ trong cách hiểu cú pháp giữa hai thư viện đủ để yêu cầu đi sai đích dự kiến.
- **Không kiểm tra kết quả DNS xong rồi để thư viện mạng tự phân giải lại tên miền.** Hai lần phân giải tách rời luôn mở ra khoảng hở TOCTOU cho phép câu trả lời DNS đổi giữa chừng.
- **Không bật tự động theo chuyển hướng HTTP khi địa chỉ đến từ nguồn không tin cậy.** Nếu bỏ qua bước kiểm tra lại ở từng chặng, vòng lọc ban đầu trở nên vô nghĩa ngay sau một phản hồi chuyển hướng.
- **Không cho rằng ẩn nội dung phản hồi là đã hết rủi ro SSRF.** Ngay cả khi không trả dữ liệu về giao diện, yêu cầu phía máy chủ vẫn có thể tác động lên trạng thái dịch vụ nội bộ hoặc rò rỉ thông tin qua thời gian phản hồi và mã lỗi.
- **Không phụ thuộc duy nhất vào lớp kiểm tra trong mã ứng dụng mà bỏ qua tường lửa chiều ra.** Thiếu phân vùng mạng và quy tắc chặn kết nối nội bộ làm mất lớp phòng thủ sâu khi mã nguồn phát sinh sơ suất.

---

## 6. Tóm tắt và bước tiếp theo

Bạn có thể gói gọn nguyên lý SSRF và hướng phòng vệ đúng trong năm ý chính sau:

1. **SSRF** xảy ra khi đầu vào bên ngoài điều khiển được đích đến của yêu cầu mạng do máy chủ gửi đi, biến máy chủ thành điểm trung chuyển bên trong hàng rào mạng.
2. **Vị trí mạng của máy chủ** nhạy cảm hơn trình duyệt vì máy chủ nhìn thấy dịch vụ nội bộ trên mạng riêng, giao diện cục bộ, các nút thuộc dải mạng riêng và dịch vụ metadata đám mây vốn bị chặn từ internet.
3. **Bộ lọc chuỗi và danh sách đen URL hay thất bại** do bốn nguyên nhân gốc: nhiều cách biểu diễn hợp lệ cho cùng một đích, sai lệch giữa bộ phân tích URL và bộ gửi mạng, cơ chế chuyển hướng HTTP đổi đích giữa chừng và khoảng hở TOCTOU khi tách rời bước phân giải DNS với bước kết nối.
4. **Phòng vệ đúng phải kết hợp nhiều lớp:** áp dụng danh sách trắng giao thức và đích đến khi có thể, kiểm tra địa chỉ IP đã phân giải rồi gắn cứng kết nối vào đúng địa chỉ đó, tắt hoặc kiểm tra lại mọi bước chuyển hướng, đồng thời cô lập mạng chiều ra bằng tường lửa và phân vùng hạ tầng.
5. **Không dựa vào một lớp lọc bề mặt duy nhất** và không chủ quan rằng ẩn phản hồi trả về là đủ an toàn.

Ở bài `06` tiếp theo của Chương 3, bạn sẽ tìm hiểu lớp lỗ hổng phía máy chủ cuối cùng trong chương là **giải tuần tự hoá không an toàn**, trước khi tổng hợp biện pháp phòng tránh kèm mã ví dụ cụ thể cho toàn bộ Chương 3 ở bài `07`.
