# Nhắn tin giữa khung và bộ nhớ đệm web

> Tài liệu nguyên lý mức `L0` thuộc Chương 4 dành cho người học.
>
> Bài viết này tiếp nối mô hình nguồn gốc (`origin`) và chính sách cùng nguồn gốc (SOP) từ bài `01` cùng cấu hình tiêu đề phản hồi ở bài `04`. Trọng tâm của bài là giải thích nguyên lý vận hành và điểm gãy bảo mật của hai cơ chế phổ biến trên web hiện đại: nhắn tin giữa các khung qua `window.postMessage` và bộ nhớ đệm web (Web Cache).

---

## 1. Hai cơ chế nằm sát ranh giới tin cậy

Sau khi hiểu cách trình duyệt cô lập tài nguyên theo nguồn gốc ở bài `01` và cách CORS mở ngoại lệ cho yêu cầu mạng ở bài `04`, bạn cần quan sát thêm hai cơ chế trung gian khác. Thứ nhất là kênh trao đổi dữ liệu trực tiếp giữa các cửa sổ hoặc khung nhúng ngay trong trình duyệt. Thứ hai là lớp bộ nhớ đệm web đứng giữa trình duyệt và máy chủ ứng dụng để tái sử dụng phản hồi HTTP.

Cả hai cơ chế đều giải quyết những bài toán kỹ thuật chính đáng: kết nối các thành phần độc lập trên trình duyệt và tăng tốc độ tải trang cho hệ thống. Tuy nhiên, mỗi cơ chế lại tạo ra một đường ranh giới tin cậy riêng. Khi quy tắc kiểm tra ở ranh giới đó bị bỏ sót hoặc lệch pha giữa hai phía, dữ liệu nhạy cảm có thể bị rò rỉ hoặc nội dung trang web có thể bị sai lệch ngoài ý muốn.

---

## 2. Nguyên lý nhắn tin giữa khung và cửa sổ (`window.postMessage`)

### Bài toán giao tiếp vượt ranh giới SOP

Theo chính sách cùng nguồn gốc (SOP), hai tài liệu có `origin` khác nhau không được phép đọc hay sửa trực tiếp cây DOM và biến JavaScript của nhau. Quy tắc này vẫn giữ nguyên ngay cả khi một trang web nhúng trang khác bằng thẻ `<iframe>` hoặc mở cửa sổ phụ qua `window.open`.

Trong thực tế, nhiều hệ thống vẫn cần hai trang khác nguồn gốc phối hợp hành động. Hãy xét ví dụ một trang báo điện tử đặt tại `https://bao.example.com` nhúng khung trình phát âm thanh của dịch vụ riêng tại `https://amthanh.example.net`. Trang báo cần báo cho khung trình phát biết khi độc giả bấm nút tạm dừng hoặc chuyển sang bản tin tiếp theo, còn khung trình phát cần gửi ngược lại trạng thái thời lượng đang phát.

**`window.postMessage`** là giao diện lập trình tiêu chuẩn do trình duyệt cung cấp để hai cửa sổ hoặc khung khác nguồn gốc gửi thông điệp cho nhau một cách bất đồng bộ. Cơ chế này mở ra đúng một kênh truyền dữ liệu có kiểm soát mà không phá vỡ toàn bộ hàng rào cô lập của SOP.

### Cách trình duyệt thực thi quá trình gửi và nhận

Cuộc giao tiếp qua `window.postMessage` gồm hai vai trò tách biệt là bên gửi và bên nhận. Mỗi phía nắm giữ một nửa trách nhiệm bảo vệ kênh truyền.

Ở phía gửi, mã JavaScript gọi phương thức `targetWindow.postMessage(message, targetOrigin)` trên tham chiếu cửa sổ đích. Tham số `message` là dữ liệu cần truyền, được trình duyệt sao chép qua thuật toán sao chép có cấu trúc (structured clone) thay vì dùng chung vùng nhớ. Tham số `targetOrigin` chỉ định chính xác nguồn gốc đích gồm giao thức, tên miền và cổng mà cửa sổ nhận bắt buộc phải khớp thì trình duyệt mới chuyển thông điệp tới.

Ở phía nhận, trang đích đăng ký trình lắng nghe cho sự kiện `message` trên đối tượng `window`. Khi trình duyệt giao thông điệp hợp lệ, trình lắng nghe nhận được một đối tượng `MessageEvent` mang ba thuộc tính cốt lõi:

| Thuộc tính     | Bên tạo ra  | Ý nghĩa cốt lõi                                                                                                                         |
| -------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `event.origin` | Trình duyệt | Chứa đúng bộ ba `scheme`, `host` và `port` của cửa sổ đã gọi `postMessage`. Mã nguồn bên gửi không thể tự sửa hay giả mạo giá trị này.  |
| `event.source` | Trình duyệt | Tham chiếu tới đối tượng `Window` của cửa sổ gửi, cho phép bên nhận gửi thông điệp phản hồi ngược lại đúng nguồn phát.                  |
| `event.data`   | Bên gửi     | Bản sao dữ liệu đã truyền trong tham số `message`. Đây là đầu vào đến từ một ngữ cảnh khác nên luôn cần được kiểm tra cấu trúc và kiểu. |

Sơ đồ dưới đây mô tả luồng trao đổi đúng giữa trang báo điện tử và khung trình phát âm thanh nhúng:

```text
Trang báo (https://bao.example.com)
   |
   |  1. Gọi iframe.contentWindow.postMessage(
   |       { action: "pause" },
   |       "https://amthanh.example.net"
   |     )
   v
Trình duyệt kiểm tra nguồn gốc hiện tại của iframe
   |-- Khớp "https://amthanh.example.net" --> Chuyển sự kiện message kèm event.origin
   |-- Không khớp                         --> Huỷ bỏ, không giao thông điệp
   v
Khung âm thanh (https://amthanh.example.net)
   |  2. Kiểm tra event.origin khớp chính xác "https://bao.example.com"
   |  3. Xác thực cấu trúc event.data hợp lệ rồi mới cập nhật trạng thái phát
```

Điểm quan trọng cần nhớ là trình duyệt chỉ đảm bảo tính trung thực của `event.origin` và việc đối chiếu `targetOrigin`. Trình duyệt không tự động quyết định bên nhận nên tin tưởng nguồn nào hay nên chấp nhận định dạng dữ liệu nào.

---

## 3. Hai phía dễ sai trong `window.postMessage`

Lỗi bảo mật với `window.postMessage` không xuất hiện do trình duyệt thực thi sai chuẩn, mà xuất phát từ việc lập trình viên bỏ lỏng bước xác minh ở phía nhận hoặc phía gửi.

### Phía bên nhận: kiểm tra lỏng lẻo `event.origin` và tin tưởng mù quáng `event.data`

Bất kỳ trang web lạ nào trên Internet cũng có thể nhúng một khung công khai hoặc mở một cửa sổ phụ rồi gọi `postMessage` tới trang mục tiêu. Vì vậy, trình lắng nghe sự kiện `message` luôn phải coi mọi thông điệp đến là không đáng tin cho tới khi xác minh xong nguồn gửi và nội dung.

Ba sai lầm phổ biến nhất ở phía nhận gồm:

1. **Quên kiểm tra `event.origin`:** trình lắng nghe đọc ngay `event.data` và thực thi hành động mà không đối chiếu nguồn phát. Lúc này, bất kỳ nguồn gốc lạ nào cũng có thể gửi lệnh điều khiển tới ứng dụng của bạn.
2. **Kiểm tra `event.origin` bằng phép so khớp lỏng lẻo:** một số ứng dụng kiểm tra nguồn bằng tìm chuỗi con (`includes`, `indexOf`), kiểm tra tiền tố (`startsWith`), kiểm tra hậu tố (`endsWith`) hoặc biểu thức chính quy thiếu ký tự neo đầu và cuối. Tương tự lỗi cấu hình CORS ở bài `04`, các phép kiểm tra này dễ bị tên miền giả dạng như `https://bao.example.com.trangla.example.net` hoặc `https://gia-bao.example.com` vượt qua.
3. **Xử lý `event.data` như dữ liệu an toàn sẵn:** khi trình lắng nghe không kiểm tra kiểu dữ liệu, trường hợp lệ hoặc giá trị cho phép trong `event.data`, dữ liệu bên ngoài có thể đi thẳng vào điểm ghi DOM nguy hiểm (khái niệm `source` và `sink` đã học ở bài `02`) hoặc kích hoạt thay đổi trạng thái ứng dụng ngoài dự kiến. Ngay cả khi `event.origin` đã khớp, việc xác thực cấu trúc `event.data` vẫn cần thiết để chặn dữ liệu sai định dạng gây lỗi logic.

### Phía bên gửi: dùng `targetOrigin = '*'` làm rò rỉ dữ liệu

Ký tự đại diện `*` trong tham số `targetOrigin` báo cho trình duyệt bỏ qua hoàn toàn bước kiểm tra nguồn gốc của cửa sổ nhận. Bất kể trang nào đang thực sự hiển thị bên trong khung nhúng hoặc cửa sổ phụ tại thời điểm gọi hàm, trình duyệt đều giao nguyên vẹn nội dung `message`.

Rủi ro phát sinh ngay khi ngữ cảnh bên trong cửa sổ đích thay đổi ngoài tầm kiểm soát của trang gửi. Ví dụ, một liên kết bên trong khung con điều hướng khung đó sang `https://trangla.example.net`, hoặc trang cha bị nhúng trong một trang lạ khác rồi gửi thông điệp lên `window.parent` bằng `targetOrigin = '*'`. Nếu thông điệp chứa dữ liệu nhạy cảm như mã phiên tạm, thông tin tài khoản hay khoá truy cập ngắn hạn, toàn bộ dữ liệu đó sẽ rơi thẳng vào tay nguồn gốc lạ.

Ký tự `*` chỉ chấp nhận được khi thông điệp mang nội dung hoàn toàn công khai, không ảnh hưởng tới quyền riêng tư và không có ý nghĩa nếu rơi vào trang bất kỳ. Với mọi thông điệp chứa thông tin cá nhân hoặc dữ liệu phiên, bên gửi luôn phải truyền chuỗi nguồn gốc đích chính xác.

### Bảng đối chiếu cách dùng đúng và lỗi thường gặp của `postMessage`

| Phía giao tiếp | Cách viết / thiết lập                                                      | Hành vi thực tế                                                                                | Đánh giá bảo mật                                                                    |
| -------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| **Bên gửi**    | Truyền đúng `targetOrigin` là `https://amthanh.example.net`                | Trình duyệt chỉ giao thông điệp khi khung đích đang ở đúng nguồn gốc đó.                       | An toàn: chặn rò rỉ dữ liệu nếu khung bị chuyển hướng sang trang lạ.                |
| **Bên gửi**    | Đặt `targetOrigin` là `*` cho thông điệp chứa dữ liệu cá nhân              | Trình duyệt giao thông điệp cho bất kỳ nguồn gốc nào đang nằm ở cửa sổ đích.                   | Nguy hiểm: dữ liệu nhạy cảm lộ sang nguồn gốc ngoài hệ thống.                       |
| **Bên nhận**   | So sánh bằng chính xác `event.origin` với danh sách trắng và kiểm cấu trúc | Chỉ xử lý thông điệp đến từ đúng nguồn tin cậy và đúng định dạng dữ liệu mong đợi.             | An toàn: giữ vững ranh giới tin cậy giữa các nguồn gốc.                             |
| **Bên nhận**   | Không kiểm tra `event.origin` hoặc dùng `includes` / `startsWith`          | Chấp nhận thông điệp từ trang lạ hoặc tên miền giả dạng có chứa chuỗi con giống tên miền thật. | Nguy hiểm: nguồn không tin cậy điều khiển được hành vi hoặc đưa dữ liệu vào `sink`. |

---

## 4. Nguyên lý hoạt động của bộ nhớ đệm web (Web Cache)

### Vai trò của lớp đệm trung gian và khoá đệm (`cache key`)

Trong kiến trúc web thực tế, trước máy chủ ứng dụng gốc thường có một hoặc nhiều lớp trung gian như mạng phân phối nội dung (CDN) hoặc máy chủ uỷ nhiệm ngược (reverse proxy). Nhiệm vụ của lớp bộ nhớ đệm web là lưu tạm bản sao các phản hồi HTTP ít thay đổi — như bài viết công khai, ảnh hoặc tệp giao diện — để phục vụ lại cho nhiều người dùng mà không cần gọi lại máy chủ gốc.

Để biết hai yêu cầu HTTP có thể dùng chung một bản phản hồi hay không, lớp đệm không so sánh toàn bộ từng byte của yêu cầu. Thay vào đó, nó trích ra một tập nhỏ các thành phần cố định để ghép thành **khoá đệm (`cache key`)**. Thông thường, khoá đệm gồm phương thức HTTP, tên miền trong tiêu đề `Host`, đường dẫn yêu cầu và tuỳ cấu hình có thể kèm chuỗi truy vấn.

Mọi thành phần còn lại của yêu cầu không được đưa vào khoá đệm gọi là **đầu vào ngoài khoá đệm (`unkeyed input`)**. Nhóm này thường bao gồm các tiêu đề HTTP phụ trợ (như tiêu đề mô tả ngôn ngữ, giao thức chuyển tiếp hoặc ghi đè địa chỉ), một số cookie không dùng để phân tách đệm hoặc các tham số truy vấn bị proxy cấu hình bỏ qua.

### Luồng `MISS` và `HIT` của bộ nhớ đệm dùng chung

Khi có yêu cầu đi tới lớp đệm, proxy tính khoá đệm rồi tra cứu trong kho lưu trữ tạm của nó. Hai trạng thái cơ bản xảy ra là `MISS` (chưa có bản lưu hợp lệ) và `HIT` (đã có bản lưu còn hạn).

```text
Người dùng A --> Gửi GET /tin-moi
                    |
                    v
            Proxy tính khoá đệm: (GET, tintuc.example.com, /tin-moi)
                    |-- Chưa có bản lưu (MISS)
                    |      |
                    |      v
                    |   Chuyển yêu cầu tới Máy chủ gốc
                    |   Nhận phản hồi HTML --> Lưu vào đệm dưới khoá trên
                    |   Trả phản hồi cho Người dùng A
                    v
Người dùng B --> Gửi GET /tin-moi
                    |
                    v
            Proxy tính khoá đệm: (GET, tintuc.example.com, /tin-moi)
                    |-- Đã có bản lưu còn hạn (HIT)
                    |      |
                    |      v
                    |   Trả thẳng bản phản hồi đã lưu (không gọi Máy chủ gốc)
```

Mô hình phục vụ chung một bản phản hồi cho nhiều người dùng khác nhau giúp hệ thống chịu tải tốt hơn rất nhiều. Tuy nhiên, chính tính chất dùng chung đó khiến mọi sai lệch trong cách tạo khoá đệm hoặc chọn nội dung lưu đệm đều có thể ảnh hưởng dây chuyền sang những người dùng khác.

---

## 5. Hai rủi ro nguyên lý ở bộ nhớ đệm web

Các sự cố bảo mật liên quan tới lớp đệm trung gian thường rơi vào hai nhóm nguyên lý khác hẳn nhau về cơ chế phát sinh và hướng tác động: **đầu độc bộ nhớ đệm** và **đánh lừa bộ nhớ đệm**.

### 1. Đầu độc bộ nhớ đệm (Web Cache Poisoning)

Đầu độc bộ nhớ đệm xảy ra khi có sự lệch pha giữa **những gì proxy dùng làm khoá đệm** và **những gì máy chủ ứng dụng đọc để dựng phản hồi**. Cụ thể, máy chủ ứng dụng đọc một **đầu vào ngoài khoá đệm** (`unkeyed input`) và để giá trị của đầu vào đó làm thay đổi nội dung hoặc tiêu đề của phản hồi được phép lưu đệm.

Hãy xét một ví dụ trung lập trên hệ thống trang tin tức `https://tintuc.example.com`. Proxy đứng trước chỉ dùng cặp tên miền `Host` và đường dẫn `/tin-moi` làm khoá đệm. Trong khi đó, máy chủ ứng dụng lại đọc thêm một tiêu đề phụ trợ gửi kèm yêu cầu để tự động ghép đường dẫn gốc cho tệp giao diện trong mã HTML trả về.

Khi một yêu cầu tới `/tin-moi` mang giá trị bất thường trong tiêu đề phụ trợ đó đi qua lớp đệm vào lúc bản lưu cũ vừa hết hạn (`MISS`), máy chủ gốc sinh ra trang HTML chứa đường dẫn bị biến đổi. Vì tiêu đề phụ trợ không nằm trong khoá đệm, proxy vẫn coi phản hồi này là bản đại diện hợp lệ cho khoá `(GET, tintuc.example.com, /tin-moi)` và lưu lại. Sau đó, mọi độc giả bình thường truy cập `/tin-moi` đều nhận trạng thái `HIT` kèm bản trang HTML đã bị đầu độc.

Điểm cốt lõi của đầu độc bộ nhớ đệm là biến một đầu vào bất thường chỉ xuất hiện trong một yêu cầu đơn lẻ thành nội dung bị phân phát rộng rãi cho tất cả người dùng khác dùng chung khoá đệm.

### 2. Đánh lừa bộ nhớ đệm (Web Cache Deception)

Đánh lừa bộ nhớ đệm bắt nguồn từ một điểm gãy khác: sự bất đồng giữa **quy tắc định tuyến của máy chủ ứng dụng** và **quy tắc quyết định lưu đệm theo đường dẫn hoặc đuôi tệp của proxy**. Trong tình huống này, không có đầu vào ngoài khoá đệm nào làm biến đổi trang công khai, mà chính phản hồi chứa dữ liệu riêng tư của một người dùng lại bị lưu nhầm vào bộ nhớ đệm công khai.

Nhiều CDN và reverse proxy được cấu hình quy tắc mặc định dựa vào hình thức đường dẫn: hễ đường dẫn kết thúc bằng phần mở rộng của tài nguyên tĩnh như tệp ảnh, bảng kiểu hoặc phông chữ thì mặc định coi là nội dung công khai và lưu vào bộ nhớ đệm dùng chung. Trong khi đó, một số máy chủ ứng dụng hoặc bộ định tuyến web lại xử lý đường dẫn lỏng lẻo hơn, chẳng hạn bỏ qua phần hậu tố thừa phía sau hoặc giải mã dấu phân cách khác với proxy.

Xét lại trang tin tức `https://tintuc.example.com`, nơi đường dẫn `/ho-so` trả về thông tin tài khoản và lịch sử đọc riêng tư của độc giả đang đăng nhập. Giả sử máy chủ ứng dụng vẫn định tuyến đường dẫn mở rộng `/ho-so/khong-ton-tai.css` về trang `/ho-so` thay vì trả mã lỗi `404`, trong khi proxy nhìn thấy đuôi `.css` nên quyết định lưu bản phản hồi đó làm tệp tĩnh công khai.

```text
Độc giả A (đã đăng nhập) --> Truy cập /ho-so/khong-ton-tai.css
                                 |
                                 v
                  Máy chủ ứng dụng bỏ qua phần đuôi lạ
                  --> Trả trang hồ sơ riêng tư của Độc giả A
                                 |
                                 v
                  Proxy thấy đuôi .css hợp quy tắc tệp tĩnh
                  --> Lưu bản phản hồi riêng tư vào bộ nhớ đệm công khai
                                 |
Người truy cập B (ẩn danh) --> Truy cập đúng /ho-so/khong-ton-tai.css
                                 |
                                 v
                  Proxy trả bản lưu đệm (HIT) chứa dữ liệu của Độc giả A
```

Như vậy, sự khác biệt trong cách hai tầng phần mềm diễn giải cùng một URL đã vô tình biến kho lưu trữ tạm công khai thành nơi làm lộ dữ liệu cá nhân.

### So sánh đầu độc bộ nhớ đệm và đánh lừa bộ nhớ đệm

Để tránh nhầm lẫn giữa hai lớp rủi ro cùng xảy ra ở tầng proxy, bạn có thể đối chiếu bốn tiêu chí dưới đây:

| Tiêu chí                          | Đầu độc bộ nhớ đệm (Web Cache Poisoning)                                                      | Đánh lừa bộ nhớ đệm (Web Cache Deception)                                                           |
| --------------------------------- | --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| **Nguyên nhân kỹ thuật cốt lõi**  | Đầu vào ngoài khoá đệm (`unkeyed input`) vẫn tác động tới nội dung phản hồi được lưu đệm.     | Bất đồng giữa quy tắc định tuyến của máy chủ ứng dụng với quy tắc lưu đệm theo đường dẫn của proxy. |
| **Loại tài nguyên bị ảnh hưởng**  | Thường là trang hoặc tài nguyên công khai vốn được phép lưu đệm chung.                        | Trang hoặc phản hồi chứa dữ liệu riêng tư vốn không bao giờ được phép lưu đệm công khai.            |
| **Cơ chế ảnh hưởng tới nạn nhân** | Nạn nhân chỉ cần truy cập đường dẫn công khai bình thường và nhận phải bản phản hồi đã nhiễm. | Nạn nhân đang đăng nhập vô tình truy cập đường dẫn lạ khiến dữ liệu của chính họ bị lưu vào đệm.    |
| **Hậu quả bảo mật chính**         | Phát tán nội dung hoặc hành vi bị biến đổi tới nhiều người dùng cùng lúc.                     | Rò rỉ dữ liệu riêng tư của một người dùng cụ thể cho người truy cập cùng đường dẫn sau đó.          |

---

## 6. Vai trò của `Cache-Control: private, no-store` và `Vary`

Để lớp đệm trung gian vận hành đúng ý định thiết kế, máy chủ ứng dụng cần truyền đạt rõ hai thông tin qua tiêu đề phản hồi HTTP: **ai được phép lưu bản phản hồi** và **những tiêu đề yêu cầu nào làm thay đổi nội dung phản hồi**.

### Kiểm soát quyền lưu đệm bằng `Cache-Control`

Tiêu đề `Cache-Control` quy định liệu phản hồi có được lưu lại hay không, lưu ở tầng nào và giữ trong bao lâu. Nếu máy chủ không gửi `Cache-Control` rõ ràng, mỗi proxy hoặc trình duyệt có thể tự áp dụng quy tắc mặc định khác nhau, làm tăng nguy cơ lưu nhầm dữ liệu cá nhân.

| Chỉ thị `Cache-Control` | Ý nghĩa ở bộ nhớ đệm dùng chung (CDN / Proxy)          | Ý nghĩa ở bộ nhớ đệm trình duyệt cục bộ                 | Ngữ cảnh áp dụng đúng                                        |
| ----------------------- | ------------------------------------------------------ | ------------------------------------------------------- | ------------------------------------------------------------ |
| `public`                | Cho phép lưu để phục vụ chung cho nhiều người dùng.    | Cho phép lưu cục bộ.                                    | Tài nguyên hoàn toàn công khai, giống nhau với mọi người.    |
| `private`               | Cấm lưu trữ ở mọi lớp đệm dùng chung.                  | Vẫn có thể lưu cục bộ trên máy của chính người dùng đó. | Phản hồi gắn với một người dùng nhưng ít nhạy cảm.           |
| `no-store`              | Cấm lưu trữ bất kỳ bản sao nào.                        | Cấm lưu trữ bất kỳ bản sao nào trên đĩa hay bộ nhớ.     | Dữ liệu nhạy cảm như hồ sơ cá nhân, giao dịch, mã xác thực.  |
| `no-cache`              | Có thể lưu bản sao nhưng phải hỏi lại máy chủ trước.   | Có thể lưu nhưng bắt buộc xác thực lại trước khi dùng.  | Dữ liệu cần luôn mới nhất; không đồng nghĩa với cấm lưu trữ. |
| `max-age=<giây>`        | Quy định thời gian tối đa bản lưu còn được coi là mới. | Quy định thời gian tối đa bản lưu còn được coi là mới.  | Kết hợp với `public` cho tệp tĩnh hoặc trang tin công khai.  |

Với mọi phản hồi chứa dữ liệu riêng tư theo phiên đăng nhập, máy chủ nên kết hợp `Cache-Control: private, no-store`. Sự kết hợp này đồng thời khẳng định phản hồi thuộc phạm vi cá nhân và yêu cầu không một lớp đệm nào — từ CDN, reverse proxy tới bộ nhớ đệm cục bộ trên máy dùng chung — được lưu bản sao lại.

```http
HTTP/1.1 200 OK
Content-Type: text/html; charset=utf-8
Cache-Control: private, no-store
```

Một hiểu nhầm hay gặp là dùng `Cache-Control: no-cache` với kỳ vọng ngăn bộ nhớ đệm lưu dữ liệu nhạy cảm. Thực tế, tên gọi `no-cache` dễ gây hiểu sai vì nó vẫn cho phép lưu bản sao và chỉ yêu cầu kiểm tra lại độ mới với máy chủ gốc, khác hẳn lệnh cấm lưu hoàn toàn của `no-store`.

### Phân tách biến thể phản hồi bằng tiêu đề `Vary`

Khi một tài nguyên công khai thay đổi nội dung dựa trên một tiêu đề yêu cầu cụ thể ngoài khoá đệm mặc định, máy chủ dùng tiêu đề **`Vary`** để khai báo danh sách các tiêu đề đó cho lớp đệm. Khi nhận được `Vary`, proxy tự động đưa thêm giá trị của các tiêu đề được liệt kê vào khoá đệm để tách riêng từng bản lưu.

Ví dụ, một trang tin tức công khai trả về bản tiếng Việt hoặc tiếng Anh dựa trên tiêu đề `Accept-Language`, đồng thời hỗ trợ nén dữ liệu dựa trên `Accept-Encoding`. Nếu máy chủ trả kèm tiêu đề sau, lớp đệm sẽ không phục vụ nhầm bản tiếng Anh cho độc giả gửi yêu cầu tiếng Việt:

```http
HTTP/1.1 200 OK
Content-Type: text/html; charset=utf-8
Cache-Control: public, max-age=300
Vary: Accept-Language, Accept-Encoding
```

Tương tự, bạn đã gặp `Vary: Origin` ở bài `04` khi máy chủ tạo tiêu đề `Access-Control-Allow-Origin` động theo nguồn gốc yêu cầu. Thiếu `Vary: Origin` sẽ khiến phản hồi gắn quyền đọc cho một nguồn gốc bị lớp đệm trả nhầm cho nguồn gốc khác.

Tuy nhiên, `Vary` chỉ phù hợp với một tập nhỏ giá trị biến thiên hợp lệ trên tài nguyên công khai. Bạn không nên dùng `Vary` để thay thế cho việc tắt lưu đệm trên dữ liệu riêng tư; chẳng hạn, đặt `Vary: Cookie` vừa làm giảm hiệu quả lưu đệm vừa dễ để lọt rủi ro nếu lớp đệm cấu hình bỏ qua hoặc chuẩn hoá tiêu đề khác máy chủ gốc. Với dữ liệu riêng tư, nguyên tắc rõ ràng nhất vẫn là gắn `Cache-Control: private, no-store` và không để quy tắc đuôi tệp tĩnh của proxy ghi đè lên chỉ thị này.

---

## 7. Phạm vi tài liệu này không đề cập

Tài liệu này thuộc mức nguyên lý chung (`L0`) của Chương 4 nên giữ bối cảnh hoàn toàn trung lập. Bài viết không đề cập tới cấu trúc khung nhúng, tên sự kiện thông điệp, tên tiêu đề lớp đệm hay thiết lập hạ tầng máy chủ đệm của bất kỳ lab nào trong nền tảng.

Bài viết cũng không cung cấp đoạn mã HTML khai thác `window.postMessage`, không đưa payload mẫu và không nêu chuỗi yêu cầu từng bước để đầu độc hoặc đánh lừa một máy chủ đệm cụ thể. Các đoạn mã mẫu minh hoạ cách cài đặt `postMessage` an toàn, cách thiết lập tiêu đề kiểm soát bộ nhớ đệm chuẩn và danh sách các cách vá sai cần tránh sẽ được trình bày ở bài `06`.

---

## 8. Tóm tắt và bước tiếp theo

Bạn có thể tóm gọn nguyên lý của hai cơ chế trong năm điểm chính sau:

1. **Kênh giao tiếp `window.postMessage`:** cho phép hai khung hoặc cửa sổ khác nguồn gốc trao đổi dữ liệu có kiểm soát vượt ranh giới SOP; trình duyệt đảm bảo tính trung thực của `event.origin` và đối chiếu `targetOrigin`, còn logic kiểm tra nằm ở mã ứng dụng.
2. **Rủi ro hai phía của `postMessage`:** bên nhận dễ mắc lỗi khi quên kiểm tra khớp chính xác `event.origin`, dùng phép so khớp chuỗi con lỏng lẻo hoặc tin tưởng mù quáng `event.data`; bên gửi làm rò dữ liệu nhạy cảm cho khung lạ khi đặt `targetOrigin = '*'`.
3. **Khoá đệm web (`cache key`):** CDN và reverse proxy trích một số thành phần cố định của yêu cầu làm khoá đệm để phục vụ chung phản hồi (`HIT`), bỏ qua các đầu vào ngoài khoá đệm (`unkeyed input`).
4. **Phân biệt hai rủi ro bộ nhớ đệm:** đầu độc bộ nhớ đệm (Web Cache Poisoning) xảy ra khi đầu vào ngoài khoá đệm vẫn ảnh hưởng tới nội dung phản hồi lưu chung; đánh lừa bộ nhớ đệm (Web Cache Deception) xảy ra khi quy tắc định tuyến của máy chủ ứng dụng lệch pha với quy tắc lưu đệm theo đường dẫn của proxy làm lưu công khai dữ liệu riêng tư.
5. **Vai trò của `Cache-Control` và `Vary`:** dùng `Cache-Control: private, no-store` để cấm hoàn toàn việc lưu trữ phản hồi riêng tư, còn `Vary` dùng để đưa thêm tiêu đề yêu cầu vào khoá đệm cho các biến thể hợp lệ của tài nguyên công khai.

Ở bài cuối cùng của Chương 4 — bài `06` (**Cách phòng tránh từng loại**) — bạn sẽ tổng hợp biện pháp phòng vệ cụ thể, đọc các đoạn mã mẫu an toàn và nhận diện những cách vá sai thường gặp cho cả năm nhóm lỗ hổng trong chương.
