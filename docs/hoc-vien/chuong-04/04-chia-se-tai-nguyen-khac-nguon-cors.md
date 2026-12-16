# Chia sẻ tài nguyên khác nguồn (CORS)

> Tài liệu nguyên lý mức `L0` thuộc Chương 4 dành cho người học.
>
> Bài viết này kế thừa trực tiếp mô hình nguồn gốc (`origin`) và chính sách cùng nguồn gốc (SOP) từ bài `01`. Trọng tâm của bài là giải thích cơ chế hoạt động của CORS, cấu hình đúng theo danh sách trắng và các kiểu cấu hình sai thường gây rò rỉ dữ liệu.

---

## 1. Vì sao ứng dụng hiện đại cần CORS

Ở bài `01`, bạn đã biết chính sách cùng nguồn gốc (Same-Origin Policy — SOP) ngăn mã JavaScript ở một nguồn gốc đọc phản hồi HTTP từ nguồn gốc khác. Quy tắc này bảo vệ người dùng khỏi các trang web lạ, nhưng cũng cản trở những kiến trúc ứng dụng hoàn toàn hợp lệ.

Trong thực tế, nhiều hệ thống tách giao diện web và máy chủ API sang hai nguồn gốc riêng biệt. Hãy xét dịch vụ dự báo thời tiết giả định đặt giao diện tại `https://app.thoitiet.example.com` và máy chủ dữ liệu tại `https://api.thoitiet.example.com`.

Hai địa chỉ này có tên miền phụ khác nhau nên bị trình duyệt xếp vào diện khác nguồn gốc (`cross-origin`). Nếu không có cơ chế mở ngoại lệ, mã JavaScript chạy trên giao diện dự báo thời tiết sẽ không thể đọc dữ liệu trả về từ chính máy chủ API của nó.

**CORS (Cross-Origin Resource Sharing)** ra đời để giải quyết bài toán đó. Đây là cơ chế dựa trên các tiêu đề HTTP giúp máy chủ ra tín hiệu cho trình duyệt biết nguồn gốc nào được phép đọc phản hồi một cách có kiểm soát.

---

## 2. Ai là bên thực thi CORS

Một hiểu nhầm rất phổ biến là cho rằng máy chủ bật CORS để chặn yêu cầu HTTP đến từ các trang web lạ. Thực tế diễn ra ngược lại: **trình duyệt** mới là bên đọc chính sách CORS và thực thi việc cho phép hay chặn đọc dữ liệu.

Khi trang web gọi `fetch` tới một nguồn gốc khác, trình duyệt tự động gắn tiêu đề `Origin` cho biết yêu cầu xuất phát từ đâu. Máy chủ xem xét giá trị này và trả về các tiêu đề phản hồi `Access-Control-Allow-*` tương ứng.

Sau khi nhận phản hồi, trình duyệt đối chiếu tiêu đề máy chủ trả về với nguồn gốc hiện tại của trang web. Nếu không khớp, trình duyệt giấu nội dung phản hồi khỏi mã JavaScript và báo lỗi CORS ngay trong bảng điều khiển.

```text
Trang web (https://app.thoitiet.example.com)
   |
   |  1. Gửi yêu cầu kèm tiêu đề: Origin: https://app.thoitiet.example.com
   v
Máy chủ API (https://api.thoitiet.example.com)
   |
   |  2. Trả phản hồi kèm: Access-Control-Allow-Origin: https://app.thoitiet.example.com
   v
Trình duyệt kiểm tra sự khớp nhau
   |-- Khớp       --> Cho mã JavaScript đọc thân phản hồi
   |-- Không khớp --> Chặn mã JavaScript đọc thân phản hồi
```

Vì CORS là quy tắc của trình duyệt, các công cụ dòng lệnh hoặc kịch bản chạy phía máy chủ không bị ràng buộc bởi các tiêu đề này. Chúng có thể tự đặt tiêu đề `Origin` tuỳ ý và đọc toàn bộ phản hồi nếu máy chủ không có lớp kiểm tra xác thực riêng.

---

## 3. Các tiêu đề HTTP cốt lõi của CORS

Toàn bộ cuộc trao đổi CORS dựa trên một nhóm nhỏ các tiêu đề HTTP ở cả chiều yêu cầu và chiều phản hồi. Bảng dưới đây tổng hợp ý nghĩa và vai trò của từng tiêu đề quan trọng nhất.

| Tiêu đề                            | Chiều truyền | Ý nghĩa cốt lõi                                                                                                                                 |
| ---------------------------------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `Origin`                           | Yêu cầu      | Do trình duyệt tự động gắn, chứa đúng bộ ba `scheme`, `host` và `port` của trang khởi phát yêu cầu. Mã JavaScript trên trang không tự sửa được. |
| `Access-Control-Allow-Origin`      | Phản hồi     | Khai báo đúng một nguồn gốc được phép đọc phản hồi, hoặc giá trị `*` cho tài nguyên hoàn toàn công khai không kèm thông tin xác thực.           |
| `Access-Control-Allow-Credentials` | Phản hồi     | Khi đặt là `true`, cho phép trình duyệt chia sẻ phản hồi cho mã JavaScript ngay cả khi yêu cầu có gửi kèm cookie hoặc tiêu đề xác thực.         |
| `Access-Control-Allow-Methods`     | Phản hồi     | Liệt kê các phương thức HTTP (như `GET`, `POST`, `PUT`, `DELETE`) được chấp nhận trong phản hồi cho yêu cầu thăm dò trước (`preflight`).        |
| `Access-Control-Allow-Headers`     | Phản hồi     | Liệt kê các tiêu đề tuỳ biến (như `Content-Type`, `Authorization`) mà trang khác nguồn được phép gửi trong yêu cầu chính.                       |
| `Vary: Origin`                     | Phản hồi     | Báo cho trình duyệt và bộ nhớ đệm trung gian biết phản hồi thay đổi theo tiêu đề `Origin`, tránh phát nhầm bản lưu đệm giữa các nguồn gốc.      |

Có hai quy tắc kỹ thuật bắt buộc trong đặc tả trình duyệt mà bạn cần nắm rõ ngay từ đầu.

- **Không kết hợp `*` với thông tin xác thực:** nếu yêu cầu bật chế độ gửi thông tin xác thực (`credentials: "include"`), trình duyệt sẽ từ chối phản hồi mang `Access-Control-Allow-Origin: *` kể cả khi máy chủ đặt `Access-Control-Allow-Credentials: true`. Máy chủ bắt buộc phải ghi rõ một nguồn gốc cụ thể.
- **Mỗi phản hồi chỉ ghi một nguồn gốc:** tiêu đề `Access-Control-Allow-Origin` không chấp nhận danh sách nhiều tên miền cách nhau bằng dấu phẩy. Khi hỗ trợ nhiều nguồn gốc tin cậy, máy chủ phải đối chiếu `Origin` đầu vào với danh sách trắng rồi trả về đúng một giá trị khớp kèm `Vary: Origin`.

---

## 4. Yêu cầu đơn giản và yêu cầu tiền kiểm (`OPTIONS` preflight)

Trình duyệt không xử lý mọi yêu cầu khác nguồn theo cùng một quy trình. Tuỳ vào mức độ rủi ro của phương thức và tiêu đề đi kèm, trình duyệt phân loại yêu cầu thành hai nhóm là **yêu cầu đơn giản** và **yêu cầu tiền kiểm**.

### Yêu cầu đơn giản (`Simple Request`)

Một yêu cầu khác nguồn được xếp vào nhóm đơn giản khi thoả mãn đồng thời ba điều kiện chính sau:

- Phương thức thuộc một trong ba loại: `GET`, `HEAD` hoặc `POST`.
- Chỉ chứa các tiêu đề an toàn theo mặc định của trình duyệt (như `Accept`, `Accept-Language`, `Content-Language`, `Content-Type`).
- Nếu có `Content-Type`, giá trị chỉ nằm trong ba dạng: `application/x-www-form-urlencoded`, `multipart/form-data` hoặc `text/plain`.

Với nhóm này, trình duyệt gửi thẳng yêu cầu chính tới máy chủ kèm tiêu đề `Origin` mà không hỏi trước. Sau khi nhận phản hồi, trình duyệt mới kiểm tra `Access-Control-Allow-Origin` để quyết định có giao dữ liệu cho JavaScript hay không.

Điểm cần đặc biệt chú ý là máy chủ đã nhận và xử lý xong yêu cầu đơn giản trước khi trình duyệt ẩn phản hồi. Nếu đó là một yêu cầu thay đổi dữ liệu và máy chủ không kiểm tra phía máy chủ, tác động phụ vẫn đã xảy ra.

### Yêu cầu tiền kiểm (`Preflight Request` với `OPTIONS`)

Khi yêu cầu vượt khỏi giới hạn của nhóm đơn giản, trình duyệt tự động tách thành hai bước. Các tình huống phổ biến kích hoạt bước tiền kiểm gồm dùng phương thức `PUT`, `DELETE`, `PATCH`, gửi `Content-Type: application/json`, hoặc gắn tiêu đề tuỳ biến như `Authorization` và `X-Request-Id`.

```text
Bước 1 (Tiền kiểm - Preflight):
Trình duyệt --[ OPTIONS /cai-dat-canh-bao
                Origin: https://app.thoitiet.example.com
                Access-Control-Request-Method: PUT
                Access-Control-Request-Headers: Content-Type, Authorization ]--> Máy chủ API

Máy chủ API --[ HTTP 204 No Content
                Access-Control-Allow-Origin: https://app.thoitiet.example.com
                Access-Control-Allow-Methods: GET, PUT
                Access-Control-Allow-Headers: Content-Type, Authorization
                Access-Control-Allow-Credentials: true
                Vary: Origin ]-------------------------------------------------> Trình duyệt

Bước 2 (Yêu cầu chính - chỉ chạy khi Bước 1 hợp lệ):
Trình duyệt --[ PUT /cai-dat-canh-bao (kèm thân JSON và cookie) ]--------------> Máy chủ API
```

Yêu cầu `OPTIONS` đóng vai trò hỏi phép máy chủ trước khi gửi yêu cầu có khả năng thay đổi dữ liệu. Nếu máy chủ không cho phép phương thức hoặc tiêu đề khai báo ở bước một, trình duyệt dừng hẳn và không gửi yêu cầu chính ở bước hai.

### So sánh nhanh hai loại yêu cầu

| Tiêu chí                           | Yêu cầu đơn giản (`Simple`)                      | Yêu cầu tiền kiểm (`Preflight`)                                     |
| ---------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------- |
| Số lượt gọi mạng                   | Một lượt gửi thẳng yêu cầu chính                 | Hai lượt (`OPTIONS` hỏi phép trước, rồi mới gửi yêu cầu chính)      |
| Phương thức thường gặp             | `GET`, `HEAD`, `POST`                            | `PUT`, `DELETE`, `PATCH` hoặc `POST` có tiêu đề ngoài danh sách     |
| Kiểu dữ liệu `Content-Type`        | Biểu mẫu chuẩn hoặc văn bản thuần (`text/plain`) | Thường là `application/json` hoặc định dạng tuỳ biến                |
| Tiêu đề tuỳ biến (`Authorization`) | Không có                                         | Có thể gửi nếu máy chủ liệt kê trong `Access-Control-Allow-Headers` |
| Thời điểm chặn trên trình duyệt    | Sau khi nhận phản hồi (chặn đọc nội dung)        | Trước khi gửi yêu cầu chính nếu bước `OPTIONS` không đạt            |

---

## 5. Cấu hình CORS đúng

Một cấu hình CORS an toàn bắt đầu từ việc phân loại rõ tài nguyên nào thực sự công khai và tài nguyên nào gắn với quyền hạn của người dùng. Nguyên tắc chung là chỉ mở đúng những nguồn gốc, phương thức và tiêu đề cần thiết.

### Trường hợp tài nguyên công khai không cần xác thực

Với API chỉ trả dữ liệu mở cho mọi người như bảng nhiệt độ hiện tại của các tỉnh thành, không chứa thông tin riêng tư và không phụ thuộc cookie, máy chủ có thể trả về:

```http
Access-Control-Allow-Origin: *
```

Trong trường hợp này, máy chủ không đặt `Access-Control-Allow-Credentials: true`. Cách làm này đơn giản, dễ lưu đệm và không mở rộng bề mặt rủi ro cho dữ liệu cá nhân.

### Trường hợp API riêng tư hoặc chia sẻ có kiểm soát

Khi giao diện `https://app.thoitiet.example.com` cần đọc danh sách địa điểm cá nhân hoá từ `https://api.thoitiet.example.com` kèm phiên đăng nhập, máy chủ phải áp dụng bốn nguyên tắc sau:

1. **Duy trì danh sách trắng cố định:** lưu sẵn tập các nguồn gốc tin cậy dạng chuỗi đầy đủ gồm đủ giao thức, tên miền và cổng (nếu khác mặc định), ví dụ `https://app.thoitiet.example.com`.
2. **So khớp chính xác tuyệt đối:** chỉ khi tiêu đề `Origin` đến trùng khớp từng ký tự với một phần tử trong danh sách trắng, máy chủ mới trả về chính phần tử đó trong `Access-Control-Allow-Origin`.
3. **Chỉ bật `Access-Control-Allow-Credentials: true` khi thực sự cần:** nếu API hoạt động bằng dữ liệu công khai hoặc không cần trình duyệt gắn cookie phiên, không bật tiêu đề này.
4. **Luôn kèm `Vary: Origin`:** vì giá trị `Access-Control-Allow-Origin` thay đổi theo từng nguồn gốc yêu cầu, `Vary: Origin` bảo đảm các lớp đệm trung gian không trộn lẫn phản hồi giữa nguồn gốc được phép và nguồn gốc bị từ chối.

Khi nhận yêu cầu từ một nguồn gốc không nằm trong danh sách trắng, máy chủ chỉ cần không gửi tiêu đề `Access-Control-Allow-Origin` (thay vì cố trả về một giá trị mặc định tuỳ tiện).

---

## 6. Các cách cấu hình sai nguy hiểm

Vì nhiều lập trình viên muốn nhanh chóng khắc phục lỗi CORS hiện trên trình duyệt, các thiết lập nới lỏng quá mức rất hay xuất hiện trong thực tế. Những lỗi dưới đây đều làm sụp đổ hàng rào bảo vệ đọc dữ liệu của SOP.

### 1. Phản xạ mù quáng `Origin` kèm `Access-Control-Allow-Credentials: true`

Do đặc tả trình duyệt cấm kết hợp `Access-Control-Allow-Origin: *` với `Access-Control-Allow-Credentials: true`, một số máy chủ tự động sao chép nguyên giá trị của tiêu đề `Origin` trong yêu cầu vào `Access-Control-Allow-Origin` của phản hồi.

Cách làm này còn nguy hiểm hơn cả dấu `*`, vì nó cho phép **mọi trang web trên Internet** gửi yêu cầu kèm thông tin xác thực của người dùng (khi cookie cho phép đi chéo nguồn) rồi đọc trọn vẹn dữ liệu riêng tư trả về. Một trang lạ tại `https://trangla.example.net` lúc này có quyền đọc API tương đương với chính giao diện hợp lệ `https://app.thoitiet.example.com`.

### 2. Tin tưởng nguồn gốc `Origin: null`

Như đã nêu ở bài `01`, một số ngữ cảnh đặc biệt như khung `<iframe>` bật thuộc tính `sandbox`, tài liệu mở từ tệp cục bộ hoặc chuỗi `data:` gửi yêu cầu với tiêu đề `Origin: null`.

Đôi khi người phát triển thêm `null` vào danh sách trắng để tiện thử nghiệm tệp HTML trực tiếp từ máy cá nhân rồi quên gỡ bỏ. Nếu máy chủ chấp nhận `Access-Control-Allow-Origin: null` kèm `Access-Control-Allow-Credentials: true`, bất kỳ trang web không tin cậy nào cũng có thể tạo một khung bị cô lập có nguồn gốc mờ `null` để gửi yêu cầu và đọc dữ liệu nhạy cảm.

### 3. So khớp tên miền lỏng lẻo bằng tiền tố, hậu tố, chuỗi con hoặc biểu thức chính quy thiếu chặt chẽ

Khi muốn cho phép nhiều tên miền phụ, nhiều máy chủ tự viết logic kiểm tra chuỗi thay vì đối chiếu danh sách trắng chính xác. Dưới đây là bốn dạng lỗi so khớp phổ biến trên ví dụ tên miền `thoitiet.example.com`:

- **Kiểm tra tiền tố (`startsWith`):** quy tắc chỉ kiểm tra chuỗi bắt đầu bằng `https://thoitiet.example.com` sẽ nhận nhầm cả địa chỉ do người ngoài đăng ký như `https://thoitiet.example.com.trangla.example.net`.
- **Kiểm tra hậu tố (`endsWith`):** quy tắc chỉ kiểm tra chuỗi kết thúc bằng `thoitiet.example.com` sẽ nhận nhầm tên miền khác như `https://giathoitiet.example.com`, đồng thời bỏ lọt cả giao thức không mã hoá `http://thoitiet.example.com`.
- **Kiểm tra chuỗi con (`includes`):** quy tắc kiểm tra xem chuỗi có chứa `thoitiet.example.com` hay không cho lọt cả hai trường hợp sai phía trên.
- **Biểu thức chính quy thiếu neo hoặc quên thoát dấu chấm:** biểu thức thiếu dấu neo đầu `^` và neo cuối `$` hoạt động tương tự kiểm tra chuỗi con. Ngoài ra, nếu quên thoát dấu chấm thành `\.`, ký tự `.` sẽ khớp mọi ký tự bất kỳ, khiến `https://thoitietXexample.com` cũng vượt qua bộ lọc.

Ngay cả khi biểu thức chính quy khớp đúng toàn bộ tên miền phụ (`*.thoitiet.example.com`), việc mở cửa cho mọi tên miền phụ vẫn mang rủi ro dây chuyền. Nếu một tên miền phụ cũ hoặc ít được bảo trì bị chèn mã độc, nó có thể dựa vào chính sách CORS rộng này để đọc dữ liệu từ API chính.

### 4. Bỏ quên `Vary: Origin` khi phản hồi động

Giả sử máy chủ kiểm tra danh sách trắng đúng nhưng quên gắn tiêu đề `Vary: Origin`. Khi có máy chủ đệm trung gian (CDN hoặc reverse proxy) đứng phía trước, lớp đệm có thể lưu lại phản hồi dành cho `https://app.thoitiet.example.com` rồi phát lại cho yêu cầu từ nguồn gốc khác, hoặc ngược lại.

Hậu quả nhẹ nhất là ứng dụng hợp lệ gặp lỗi CORS chập chờn rất khó gỡ lỗi. Trong các cấu hình đệm phức tạp hơn, sai lệch khoá đệm còn mở ra rủi ro đầu độc bộ nhớ đệm web, chủ đề mà bạn sẽ phân tích kỹ hơn ở bài `05`.

### 5. Nhầm lẫn CORS với chống giả mạo yêu cầu (CSRF) hoặc xác thực

Một sai lầm kiến trúc nghiêm trọng là tin rằng chỉ cần cấu hình CORS chặt là đủ để chống CSRF hoặc bảo vệ API khỏi truy cập trái phép.

- **CORS không thay thế phòng chống CSRF:** trình duyệt vẫn gửi thẳng các yêu cầu đơn giản (như biểu mẫu HTML `POST`) sang máy chủ khác nguồn mà không cần bước `OPTIONS`. Dù trình duyệt chặn đọc phản hồi, hành động thay đổi trạng thái trên máy chủ vẫn có thể đã hoàn tất nếu thiếu mã chống CSRF hoặc cấu hình cookie `SameSite` phù hợp.
- **CORS không thay thế xác thực và phân quyền:** bất kỳ công cụ nào nằm ngoài trình duyệt đều có thể gọi trực tiếp API và bỏ qua hoàn toàn các tiêu đề CORS. Máy chủ luôn phải kiểm tra danh tính phiên đăng nhập và quyền hạn trên từng yêu cầu.

---

## 7. Bảng đối chiếu ví dụ: dịch vụ dự báo thời tiết

Xét máy chủ API `https://api.thoitiet.example.com/v1/ho-so-ca-nhan` chỉ được phép chia sẻ dữ liệu cho giao diện `https://app.thoitiet.example.com`. Bảng dưới đây so sánh phản hồi tiêu đề HTTP giữa cấu hình đúng và các cấu hình sai khi nhận yêu cầu từ những nguồn gốc khác nhau.

| Cấu hình trên máy chủ API                  | Tiêu đề `Origin` gửi đến                                 | Phản hồi `Access-Control-Allow-*` của máy chủ                                                                                 | Kết quả đánh giá                                                                          |
| ------------------------------------------ | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| **Đúng:** danh sách trắng khớp chính xác   | `https://app.thoitiet.example.com`                       | `Access-Control-Allow-Origin: https://app.thoitiet.example.com`, `Access-Control-Allow-Credentials: true`, `Vary: Origin`     | An toàn: chỉ đúng nguồn gốc tin cậy đọc được phản hồi và bộ nhớ đệm phân tách theo nguồn. |
| **Đúng:** danh sách trắng khớp chính xác   | `https://trangla.example.net`                            | Không trả `Access-Control-Allow-Origin`, vẫn giữ `Vary: Origin`                                                               | An toàn: trình duyệt chặn trang lạ đọc dữ liệu trả về.                                    |
| **Sai 1:** phản xạ mù quáng `Origin`       | `https://trangla.example.net`                            | `Access-Control-Allow-Origin: https://trangla.example.net`, `Access-Control-Allow-Credentials: true`                          | Nguy hiểm: mọi trang web bất kỳ đều đọc được hồ sơ cá nhân khi phiên cho phép gửi chéo.   |
| **Sai 2:** tin tưởng `Origin: null`        | `null`                                                   | `Access-Control-Allow-Origin: null`, `Access-Control-Allow-Credentials: true`                                                 | Nguy hiểm: trang lạ có thể tạo khung `sandbox` mang nguồn gốc `null` để đọc dữ liệu.      |
| **Sai 3:** kiểm tra tiền tố (`startsWith`) | `https://app.thoitiet.example.com.trangla.example.net`   | `Access-Control-Allow-Origin: https://app.thoitiet.example.com.trangla.example.net`, `Access-Control-Allow-Credentials: true` | Nguy hiểm: tên miền ngoài hệ thống vượt qua bộ lọc tiền tố để đọc dữ liệu nhạy cảm.       |
| **Sai 4:** kiểm tra hậu tố (`endsWith`)    | `https://gia-app.thoitiet.example.com` hoặc `http://...` | Trả lại nguyên `Origin` kèm `Access-Control-Allow-Credentials: true`                                                          | Nguy hiểm: lọt tên miền giả mạo hoặc kênh `http` không mã hoá.                            |

---

## 8. Phạm vi tài liệu này không đề cập

Tài liệu này thuộc mức nguyên lý chung (`L0`) của Chương 4 nên giữ nguyên tắc trung lập về bối cảnh. Bài viết không đề cập tới tên miền, đường dẫn API hay cấu trúc định tuyến của bất kỳ lab nào trong nền tảng.

Bài viết cũng không cung cấp đoạn mã khai thác đọc dữ liệu chéo nguồn hay hướng dẫn từng bước để vượt qua một hệ thống cụ thể. Những phần mã cài đặt cấu hình CORS an toàn ở tầng ứng dụng sẽ được tổng hợp cùng biện pháp phòng vệ cho toàn chương ở bài `06`.

---

## 9. Tóm tắt và bước tiếp theo

Bạn có thể tóm gọn toàn bộ nguyên lý về CORS trong năm điểm chính sau:

1. **Bản chất của CORS:** máy chủ phát tín hiệu qua tiêu đề HTTP để trình duyệt nới lỏng có kiểm soát chính sách cùng nguồn gốc (SOP); trình duyệt là bên thực thi, không phải máy chủ chặn yêu cầu.
2. **Hai luồng yêu cầu:** yêu cầu đơn giản đi thẳng tới máy chủ rồi mới bị kiểm tra ở chiều đọc phản hồi, còn yêu cầu phức tạp hơn phải qua bước tiền kiểm `OPTIONS` trước khi gửi yêu cầu chính.
3. **Cấu hình đúng:** chỉ dùng `*` cho tài nguyên hoàn toàn công khai không kèm xác thực; với API riêng tư, dùng danh sách trắng khớp chính xác từng nguồn gốc, chỉ bật `Access-Control-Allow-Credentials: true` khi cần thiết và luôn gắn `Vary: Origin`.
4. **Cấu hình sai cần tránh:** phản xạ mù quáng mọi giá trị `Origin` kèm thông tin xác thực, tin tưởng `Origin: null`, so khớp bằng tiền tố, hậu tố, chuỗi con hay biểu thức chính quy thiếu neo đầu-cuối, và bỏ quên `Vary: Origin`.
5. **Giới hạn của CORS:** CORS không thay thế phòng chống CSRF và không thay thế xác thực hay phân quyền ở phía máy chủ.

Ở bài tiếp theo trong Chương 4, bạn sẽ tìm hiểu hai cơ chế quan trọng khác nằm xung quanh ranh giới nguồn gốc: **nhắn tin giữa khung (`postMessage`)** và **bộ nhớ đệm web (Web Cache)**.
