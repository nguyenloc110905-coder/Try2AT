# Token có chữ ký hoạt động thế nào

> Tài liệu nguyên lý mức `L0` thuộc Chương 2 dành cho người học.
>
> Bạn nên đọc bài trước về vòng đời phiên trong Chương 2 trước khi tiếp tục, vì bài này so sánh trực tiếp mô hình phiên lưu trạng thái với mô hình token tự chứa có chữ ký.

---

## 1. Mở đầu từ tấm vé mời có con dấu chống giả

Hãy hình dung bạn nhận một tấm vé mời dự hội thảo có in rõ họ tên, khu vực ngồi và khung giờ vào cửa. Trên góc vé, ban tổ chức đóng một con dấu nổi đặc biệt mà chỉ họ mới có khuôn dập.

Bất kỳ ai cầm tấm vé đều đọc được toàn bộ dòng chữ in trên mặt giấy. Tuy nhiên, nếu ai đó tự sửa số ghế hay tẩy xoá giờ kết thúc, con dấu chống giả sẽ bị phá vỡ hoặc không còn khớp với nội dung trên vé.

Khi bạn tới cổng, nhân viên soát vé không cần gọi điện về bàn đăng ký trung tâm để tra danh sách từng khách. Họ chỉ cần kiểm tra con dấu hợp lệ, đọc thông tin trên vé và xem sự kiện còn trong khung giờ hay không. Trên ứng dụng web, **token có chữ ký** vận hành theo đúng nguyên lý này.

---

## 2. Khác nhau giữa phiên lưu trạng thái và token có chữ ký

Ở bài trước, bạn đã thấy mô hình **phiên lưu trạng thái (stateful session)** giữ toàn bộ thông tin đăng nhập trong kho phiên ở máy chủ. Trình duyệt chỉ giữ một mã phiên vô nghĩa đóng vai trò con trỏ để máy chủ tra cứu lại trên mỗi yêu cầu.

Cách này giúp máy chủ thu hồi quyền truy cập ngay lập tức bằng cách xoá bản ghi phiên. Tuy nhiên, khi một hệ thống tách thành nhiều máy chủ ứng dụng hoặc nhiều dịch vụ độc lập, việc mọi nơi đều phải truy vấn về một kho phiên tập trung có thể tạo thêm độ trễ và độ phức tạp vận hành.

**Token có chữ ký (signed token)** đi theo hướng ngược lại: thay vì lưu trạng thái đăng nhập tập trung, máy chủ đặt trực tiếp các thông tin cần thiết vào bên trong token rồi gắn thêm một chữ ký mật mã. Nhờ vậy, dịch vụ tiếp nhận yêu cầu chỉ cần xác minh chữ ký và các điều kiện hiệu lực ngay tại chỗ mà không cần tra cứu kho phiên.

Đánh đổi lớn nhất của mô hình tự chứa là khó thu hồi trước khi token hết hạn. Bảng dưới đây tóm tắt các điểm khác biệt chính giữa hai cách tiếp cận:

| Tiêu chí                   | Phiên lưu trạng thái                             | Token có chữ ký (tự chứa)                              |
| -------------------------- | ------------------------------------------------ | ------------------------------------------------------ |
| Nơi lưu thông tin phiên    | Trong kho phiên ở máy chủ                        | Nằm trực tiếp trong chuỗi token gửi từ trình duyệt     |
| Cách máy chủ xác minh      | Tra cứu mã phiên trong kho phiên                 | Xác minh chữ ký mật mã và các trường điều kiện         |
| Chia sẻ giữa nhiều dịch vụ | Các dịch vụ cần dùng chung kho phiên hoặc gọi về | Mỗi dịch vụ tự xác minh bằng khoá phù hợp              |
| Thu hồi trước hạn          | Ngay lập tức khi xoá bản ghi trong kho phiên     | Khó hơn, cần thời hạn ngắn hoặc cơ chế thu hồi bổ sung |
| Kích thước mỗi yêu cầu     | Nhỏ (chỉ gửi mã phiên ngắn)                      | Lớn hơn (mang theo phần đầu, dữ liệu và chữ ký)        |

---

## 3. Cấu trúc ba phần của JWT

Định dạng phổ biến nhất cho token có chữ ký trên web hiện nay là **JWT (JSON Web Token)**. Một JWT luôn gồm ba phần nối với nhau bằng hai dấu chấm: **Header** (phần đầu), **Payload** (phần dữ liệu) và **Signature** (phần chữ ký).

```text
<Base64URL(Header)>.<Base64URL(Payload)>.<Base64URL(Signature)>
```

Để dễ hình dung, hãy xét một ví dụ trung lập là **dịch vụ đặt phòng họp nội bộ**. Sau khi đăng nhập tại cổng định danh nội bộ, người dùng nhận một JWT có hiệu lực 15 phút để gọi API xem lịch và đặt phòng họp.

### 3.1 Header (phần đầu)

Header là một đối tượng JSON ngắn mô tả siêu dữ liệu của token. Hai trường quen thuộc nhất là `typ` (loại token, thường ghi `JWT`) và `alg` (tên thuật toán ký như `HS256`, `RS256` hoặc `ES256`), đôi khi kèm `kid` (mã định danh khoá để chọn đúng khoá khi hệ thống xoay khoá).

```json
{
  "alg": "ES256",
  "typ": "JWT",
  "kid": "meeting-key-2026-01"
}
```

Khi chuyển sang định dạng truyền tải bằng Base64URL, đoạn JSON trên trở thành chuỗi văn bản gọn một dòng:

```text
eyJhbGciOiJFUzI1NiIsInR5cCI6IkpXVCIsImtpZCI6Im1lZXRpbmcta2V5LTIwMjYtMDEifQ
```

Điểm cần nhớ là Header đi cùng yêu cầu từ phía bên ngoài máy chủ. Máy chủ không bao giờ được tin mù quáng vào giá trị `alg` hay `kid` do Header khai báo mà phải đối chiếu với cấu hình cố định của chính mình.

### 3.2 Payload (phần dữ liệu)

Payload là đối tượng JSON chứa các **khẳng định (claims)** về chủ thể và ngữ cảnh sử dụng token. Trong ví dụ dịch vụ đặt phòng họp nội bộ, Payload có thể mang các trường chuẩn kèm hai thuộc tính nghiệp vụ cơ bản là đơn vị và phạm vi quyền:

```json
{
  "iss": "https://auth.noibo.example",
  "sub": "nv-1042",
  "aud": "room-booking-api",
  "iat": 1760000000,
  "exp": 1760000900,
  "jti": "tok-8f3c2a91-4b7e",
  "dept": "ky-thuat",
  "scope": "rooms:read rooms:book"
}
```

Sau khi mã hoá Base64URL, phần Payload trở thành đoạn thứ hai của token:

```text
eyJpc3MiOiJodHRwczovL2F1dGgubm9pYm8uZXhhbXBsZSIsInN1YiI6Im52LTEwNDIiLCJhdWQiOiJyb29tLWJvb2tpbmctYXBpIiwiaWF0IjoxNzYwMDAwMDAwLCJleHAiOjE3NjAwMDA5MDAsImp0aSI6InRvay04ZjNjMmE5MS00YjdlIiwiZGVwdCI6Imt5LXRodWF0Iiwic2NvcGUiOiJyb29tczpyZWFkIHJvb21zOmJvb2sifQ
```

Trên thực tế, ứng dụng khách thường gửi toàn bộ chuỗi ba phần trong tiêu đề `Authorization: Bearer <token>` hoặc trong cookie có thuộc tính bảo vệ phù hợp.

### 3.3 Signature (phần chữ ký)

Chữ ký được tính trên chính chuỗi ghép từ Header và Payload đã mã hoá Base64URL, ngăn cách bởi một dấu chấm. Máy chủ phát hành đưa chuỗi đầu vào đó cùng khoá mật mã vào thuật toán ký, rồi biểu diễn kết quả đầu ra bằng Base64URL làm phần thứ ba.

```text
dau_vao_ky = Base64URL(Header) + "." + Base64URL(Payload)
Signature  = Base64URL(Ky_Mat_Ma(dau_vao_ky, khoa_ky))
```

Chỉ cần bất kỳ một ký tự nào trong Header hoặc Payload bị thay đổi, chẳng hạn sửa `dept` hay kéo dài `exp`, chữ ký đi kèm sẽ lập tức mất khớp. Khi máy chủ xác minh lại trên phần đầu và phần dữ liệu vừa nhận, phép kiểm tra sẽ thất bại và yêu cầu bị từ chối.

---

## 4. Phân biệt mã hoá Base64URL với chữ ký mật mã

Khi lần đầu thấy một JWT gồm hàng trăm ký tự chữ và số liền nhau, nhiều người nhầm rằng nội dung bên trong đã được giấu kín. Thực tế, hai phần đầu của JWT chỉ đi qua bước **mã hoá hiển thị (encoding)** bằng **Base64URL**, hoàn toàn không phải **mã hoá bí mật (encryption)**.

Base64URL chỉ chuyển dữ liệu JSON sang tập ký tự an toàn cho tiêu đề HTTP và đường dẫn URL (chữ cái, chữ số, dấu `-` và `_`, lược bỏ ký tự đệm `=`). Quá trình này không sử dụng bất kỳ khoá bí mật nào, nên ai cầm được chuỗi token cũng giải mã ngược về nguyên văn JSON trong tích tắc.

Ngược lại, **chữ ký mật mã (cryptographic signature)** bảo đảm **tính toàn vẹn (integrity)** và **nguồn gốc phát hành (authenticity)**. Giống con dấu nổi trên tấm vé mời, chữ ký không che dòng chữ in trên vé mà bảo đảm chưa có ai sửa đổi dòng chữ đó kể từ khi ban tổ chức phát hành.

Bảng dưới đây phân biệt ba khái niệm thường bị trộn lẫn khi làm việc với token:

| Cơ chế                           | Mục đích chính                               | Có cần khoá mật mã không | Ai cầm token cũng đọc được nội dung |
| -------------------------------- | -------------------------------------------- | ------------------------ | ----------------------------------- |
| Mã hoá hiển thị (`Base64URL`)    | Biểu diễn dữ liệu an toàn khi truyền tải     | Không                    | Có                                  |
| Chữ ký mật mã (JWT ký số / JWS)  | Chống sửa đổi và xác nhận đúng bên phát hành | Có                       | Có (Header và Payload vẫn đọc được) |
| Mã hoá bí mật (Encryption / JWE) | Giấu kín nội dung trước bên không có khoá    | Có                       | Không                               |

Nếu ứng dụng thật sự cần giữ bí mật nội dung bên trong token trước trình duyệt hoặc các bên trung gian, bạn phải dùng chuẩn mã hoá riêng (như JWE) hoặc giữ dữ liệu đó ở phía máy chủ. Một JWT chỉ có chữ ký không bao giờ bảo vệ tính bí mật của phần Payload.

---

## 5. Vai trò các trường chuẩn trong Payload

Chuẩn JWT định nghĩa sẵn một nhóm trường đăng ký (registered claims) có tên ngắn ba ký tự để các thư viện xác minh và dịch vụ khác nhau hiểu thống nhất. Bảng dưới đây trình bày sáu trường quan trọng nhất gắn với ví dụ dịch vụ đặt phòng họp nội bộ:

| Trường | Tên đầy đủ      | Vai trò và ý nghĩa kiểm tra                                                                | Ví dụ minh hoạ               |
| ------ | --------------- | ------------------------------------------------------------------------------------------ | ---------------------------- |
| `iss`  | Issuer          | Định danh bên phát hành token; máy chủ nhận phải đối chiếu đúng nguồn tin cậy              | `https://auth.noibo.example` |
| `sub`  | Subject         | Định danh chủ thể mà token đại diện, thường là mã tài khoản ổn định                        | `nv-1042`                    |
| `aud`  | Audience        | Định danh dịch vụ dự kiến tiếp nhận token; giúp tránh dùng nhầm token giữa hai dịch vụ     | `room-booking-api`           |
| `exp`  | Expiration Time | Mốc hết hạn dạng dấu thời gian Unix tính bằng giây; sau mốc này token bắt buộc bị từ chối  | `1760000900`                 |
| `iat`  | Issued At       | Mốc thời điểm phát hành token dạng dấu thời gian Unix; dùng đánh giá tuổi token và thu hồi | `1760000000`                 |
| `jti`  | JWT ID          | Mã định danh duy nhất của riêng token đó; hỗ trợ ghi nhận thu hồi hoặc chống phát lại      | `tok-8f3c2a91-4b7e`          |

Ba trường `iss`, `aud` và `exp` tạo thành ranh giới hiệu lực của token: ai đã phát hành, phát hành cho dịch vụ nào và dùng được tới khi nào. Trong ví dụ trên, hiệu số giữa `exp` (`1760000900`) và `iat` (`1760000000`) là `900` giây, tương ứng thời hạn 15 phút.

Trường `sub` giúp dịch vụ biết chính xác yêu cầu thuộc về tài khoản nào để áp dụng kiểm soát truy cập ở tầng nghiệp vụ. Trong khi đó, `iat` và `jti` đóng vai trò then chốt khi hệ thống cần đối chiếu thời điểm đổi mật khẩu hoặc đánh dấu một token cụ thể đã bị thu hồi trước hạn.

---

## 6. Cơ chế ký và xác minh: khoá đối xứng và khoá bất đối xứng

Khi triển khai chữ ký mật mã cho token, hệ thống thường chọn một trong hai cơ chế: **khoá đối xứng** hoặc **cặp khoá bất đối xứng**. Khác biệt cốt lõi nằm ở việc bên ký và bên xác minh có dùng chung một giá trị bí mật hay không.

### 6.1 Chữ ký đối xứng (HMAC — ví dụ `HS256`)

Với cơ chế đối xứng, máy chủ phát hành và máy chủ xác minh dùng chung **một khoá bí mật duy nhất**. Bên phát hành tính mã xác thực thông điệp bằng hàm băm có khoá (chẳng hạn HMAC kết hợp SHA-256), còn bên nhận tính lại theo đúng công thức bằng chính khoá bí mật đó rồi đối chiếu.

```text
[Dịch vụ phát hành] --(khoá bí mật)--> Ký token
                                           |
                                        JWT gửi qua HTTP
                                           |
[Dịch vụ xác minh]  --(cùng khoá bí mật)--> Tính lại & so sánh chữ ký
```

Cách này gọn nhẹ và xử lý nhanh khi cùng một ứng dụng vừa phát hành vừa tự xác minh token của mình. Tuy nhiên, nếu chia sẻ cùng khoá bí mật cho nhiều dịch vụ khác nhau để xác minh, bất kỳ dịch vụ nào để lộ khoá đều khiến kẻ giữ khoá tự ký được token hợp lệ cho toàn hệ thống.

### 6.2 Chữ ký bất đối xứng (RSA, ECDSA — ví dụ `RS256`, `ES256`)

Cơ chế bất đối xứng tách quyền ký và quyền xác minh bằng **một cặp khoá liên kết toán học**. Máy chủ định danh giữ kín **khoá riêng (private key)** để tạo chữ ký, còn các dịch vụ tiếp nhận chỉ cần **khoá công khai (public key)** tương ứng để kiểm tra chữ ký.

```text
[Máy chủ định danh] --(khoá riêng, giữ kín)--> Ký token
                                                  |
                                               JWT gửi qua HTTP
                                                  |
[Dịch vụ đặt phòng] --(khoá công khai)--> Xác minh chữ ký (không thể tự ký mới)
```

Trong kiến trúc nhiều dịch vụ, khoá công khai thường được cấu hình sẵn hoặc phân phối qua một điểm cung cấp khoá công khai đáng tin cậy (thường gọi là JWKS). Dù nhiều dịch vụ cùng giữ khoá công khai, không dịch vụ nào dùng khoá đó để tạo ra chữ ký giả hợp lệ được.

Bảng dưới đây tóm tắt sự khác biệt giữa hai cơ chế:

| Tiêu chí                | Khoá đối xứng (HMAC: `HS256`)            | Cặp khoá bất đối xứng (RSA `RS256`, ECDSA `ES256`)    |
| ----------------------- | ---------------------------------------- | ----------------------------------------------------- |
| Số lượng khoá           | 1 khoá bí mật dùng chung                 | 2 khoá: khoá riêng để ký, khoá công khai để kiểm      |
| Ai có thể ký token mới  | Bất kỳ dịch vụ nào giữ khoá bí mật       | Chỉ máy chủ định danh giữ khoá riêng                  |
| Phân phối khoá xác minh | Phải chia sẻ bí mật qua kênh bảo vệ chặt | Có thể chia sẻ rộng rãi khoá công khai                |
| Bối cảnh phù hợp        | 1 dịch vụ tự cấp và tự xác minh          | Nhiều dịch vụ tách biệt hoặc hệ thống định danh riêng |

---

## 7. Các chỗ hay cấu hình sai phổ biến

Bản thân chuẩn token có chữ ký đã được kiểm chứng rộng rãi, nhưng lỗ hổng thực tế lại thường xuất hiện từ cách máy chủ cấu hình bước xác minh. Dưới đây là sáu điểm hay cấu hình sai nhất ở mức nguyên lý.

### 7.1 Tin thuật toán do Header khai báo và cho phép thuật toán không ký

Header là dữ liệu đến từ bên ngoài ranh giới tin cậy, nên bên gửi có thể sửa giá trị trường `alg` tuỳ ý. Nếu máy chủ đọc `alg` trong Header rồi tự động chạy thuật toán tương ứng mà không cố định danh sách cho phép, quyền chọn cơ chế bảo mật sẽ rơi vào tay bên gửi.

Một hệ quả điển hình trong các cài đặt lỏng lẻo là chấp nhận thuật toán biểu thị không ký (như giá trị `none` từng tồn tại cho mục đích thử nghiệm trong chuẩn cũ). Khi máy chủ chấp nhận token không có chữ ký, toàn bộ lớp kiểm tra toàn vẹn coi như bị tắt bỏ.

### 7.2 Nhầm lẫn giữa khoá công khai và khoá bí mật

Một sai sót cấu hình tinh vi hơn cũng bắt nguồn từ việc để Header tự chọn thuật toán trên hệ thống dùng cặp khoá bất đối xứng. Giả sử máy chủ đặt phòng được cấu hình bằng khoá công khai RSA để xác minh chữ ký `RS256`, nhưng lại không chặn thuật toán đối xứng `HS256`.

Nếu một yêu cầu gửi tới kèm Header khai báo `HS256`, bộ xác minh cấu hình sai có thể đem chính **khoá công khai** đang nạp sẵn làm **khoá bí mật** cho phép tính HMAC. Vì khoá công khai không phải dữ liệu bí mật, bất kỳ ai đọc được khoá công khai đều có thể tính ra chữ ký HMAC vượt qua phép kiểm tra nhầm lẫn này.

### 7.3 Khoá bí mật yếu, ngắn hoặc dễ đoán

Với chữ ký đối xứng như `HS256`, sức mạnh bảo vệ phụ thuộc hoàn toàn vào độ bí mật và độ ngẫu nhiên của khoá. Khi khoá được đặt bằng một chuỗi ngắn, từ ngữ quen thuộc, giá trị mẫu còn sót lại từ tài liệu cấu hình hoặc ghi cứng trong mã nguồn, hệ thống mất an toàn ngay từ gốc.

Đặc thù của token có chữ ký là dữ liệu đầu vào và chữ ký đều nằm ngay trong chuỗi gửi ra ngoài. Nhờ đó, ai có một token hợp lệ có thể thử nghiệm nhiều giá trị khoá ứng viên ngay trên máy cá nhân mà không bị chặn bởi giới hạn tần suất của máy chủ. Do vậy, khoá đối xứng phải sinh ngẫu nhiên đạt chuẩn mật mã với độ dài tối thiểu bằng kích thước đầu ra hàm băm (tối thiểu 256 bit cho `HS256`).

### 7.4 Quên kiểm tra `exp`, `iss`, `aud` hoặc đặt thời hạn quá dài

Xác minh chữ ký thành công mới chỉ trả lời câu hỏi token có bị sửa đổi hay không. Nếu máy chủ quên kiểm tra các trường ngữ cảnh trong Payload, một token hợp lệ về mặt chữ ký vẫn có thể bị dùng sai mục đích hoặc sai thời điểm.

- **Thiếu kiểm tra `exp` hoặc đặt thời hạn quá dài:** token cũ không bao giờ hết hiệu lực, hoặc một token bị lộ vẫn cho phép truy cập suốt nhiều ngày hay nhiều tháng.
- **Thiếu kiểm tra `iss`:** máy chủ có thể chấp nhận token phát hành từ một nguồn khác không nằm trong danh sách tin cậy.
- **Thiếu kiểm tra `aud`:** token vốn chỉ cấp cho một dịch vụ phụ hoặc một tác vụ hạn chế có thể bị mang sang dùng chéo ở dịch vụ nhạy cảm hơn nếu hai dịch vụ dùng chung khoá xác minh.

### 7.5 Lưu thông tin nhạy cảm trong Payload

Vì nhầm Base64URL với mã hoá bí mật, một số ứng dụng đặt mật khẩu, số giấy tờ, thông tin thanh toán hoặc dữ liệu cá nhân nhạy cảm trực tiếp vào Payload của JWT. Mọi thành phần từng đi qua hoặc lưu lại chuỗi token — từ trình duyệt, bộ nhớ cục bộ, nhật ký máy chủ trung gian tới mã kịch bản trên trang — đều đọc được nguyên văn các trường đó.

Ngay cả khi kênh truyền có bật HTTPS để bảo vệ trên đường mạng, bản thân chuỗi token vẫn nằm rõ ràng ở hai đầu kết nối và dễ sót lại trong nhật ký sự cố. Nguyên tắc an toàn là chỉ đưa mã định danh tối thiểu vào Payload và coi mọi trường bên trong như thông tin có thể bị đọc công khai.

### 7.6 Khó thu hồi token trước thời hạn

Do máy chủ xác minh độc lập mà không tra kho phiên, một token có chữ ký đã phát hành sẽ tiếp tục hợp lệ cho đến đúng thời điểm `exp`. Khi người dùng bấm đăng xuất, đổi mật khẩu, mất thiết bị hoặc bị thu hồi quyền hạn, chỉ xoá token trên trình duyệt không làm bản sao đã rò rỉ mất tác dụng ở phía máy chủ.

Đây là hạn chế bản chất của thiết kế không lưu trạng thái, nên hệ thống phải giải quyết từ bước kiến trúc thay vì bỏ qua. Cách làm phổ biến gồm giữ thời hạn access token thật ngắn (ví dụ 5 đến 15 phút) đi kèm refresh token có lưu trạng thái để thu hồi được, hoặc duy trì một danh sách thu hồi gọn theo `jti` hay mốc thời gian thu hồi theo tài khoản để đối chiếu với `iat`.

---

## 8. Những hiểu nhầm thường gặp và điều không nên làm

Tránh các thói quen sai dưới đây giúp bạn không tự tạo lỗ hổng khi thiết kế và sử dụng token có chữ ký:

- **Không dùng hàm giải mã thuần tuý thay cho hàm xác minh chữ ký.** Nhiều thư viện tách riêng thao tác đọc JSON (decode) và thao tác xác minh (verify); chỉ giải mã mà không xác minh nghĩa là máy chủ tin mọi nội dung do phía gửi tự tạo.
- **Không để giá trị `alg` trong Header tự quyết định thuật toán kiểm tra.** Máy chủ phải luôn truyền một danh sách thuật toán cho phép cố định, từ chối thuật toán không ký và gắn chặt từng thuật toán với đúng loại khoá của nó.
- **Không lưu dữ liệu bí mật hay thông tin cá nhân nhạy cảm trong Payload của JWT ký số.** Base64URL không mã hoá bí mật dữ liệu; cần che giấu thì phải giữ ở máy chủ hoặc dùng cơ chế mã hoá chuyên dụng.
- **Không dùng khoá bí mật tự gõ bằng chuỗi ngắn hoặc dùng lại khoá mẫu giữa các môi trường.** Khoá đối xứng yếu dễ bị đoán ngoại tuyến, còn dùng chung khoá giữa môi trường thử nghiệm và vận hành khiến sự cố lộ khoá lan rộng.
- **Không tin vào cấu hình tải khoá động lấy trực tiếp từ Header của token mà thiếu kiểm soát danh sách trắng.** Nếu máy chủ tự tải khoá xác minh từ đường dẫn hay khoá nhúng do chính token cung cấp, kẻ gửi có thể tự tạo cặp khoá rồi lừa máy chủ tin vào chữ ký giả.
- **Không cấp access token tự chứa có thời hạn dài nhiều ngày mà không có cơ chế thu hồi.** Khi người dùng đăng xuất hoặc tài khoản bị xâm phạm, hệ thống sẽ mất khả năng chấm dứt quyền truy cập kịp thời.

---

## 9. Tóm tắt và bước tiếp theo

Bạn có thể tóm gọn nguyên lý hoạt động của token có chữ ký trong năm ý chính sau:

1. Khác với phiên lưu trạng thái phải tra kho phiên trên mỗi yêu cầu, **token có chữ ký** mang trực tiếp thông tin định danh kèm chữ ký mật mã để máy chủ tự xác minh, nhưng đánh đổi bằng việc khó thu hồi trước hạn hơn.
2. Một **JWT** gồm ba phần `Header`, `Payload` và `Signature` nối bằng hai dấu chấm; **Base64URL** chỉ là mã hoá hiển thị để truyền tải, ai cầm token cũng đọc được và không phải mã hoá bí mật.
3. **Chữ ký mật mã** bảo vệ tính toàn vẹn và nguồn gốc phát hành bằng khoá đối xứng (HMAC dùng chung một khoá bí mật) hoặc cặp khoá bất đối xứng (khoá riêng để ký, khoá công khai để xác minh).
4. Các trường chuẩn như `iss`, `sub`, `aud`, `exp`, `iat` và `jti` xác định ranh giới hiệu lực của token; xác minh chữ ký đúng vẫn chưa đủ nếu máy chủ bỏ qua bước đối chiếu các trường này.
5. Sáu chỗ hay cấu hình sai nhất là tin thuật toán từ Header, nhầm lẫn khoá công khai với khoá bí mật, dùng khoá bí mật yếu, quên kiểm tra `exp`/`iss`/`aud`, đặt dữ liệu nhạy cảm vào Payload và thiếu phương án thu hồi trước hạn.

Trong thực tế, token có chữ ký không chỉ dùng nội bộ trong một dịch vụ mà còn xuất hiện xuyên suốt khi một ứng dụng xin quyền truy cập hoặc xác nhận danh tính qua dịch vụ khác. Ở bài tiếp theo trong Chương 2, bạn sẽ tìm hiểu cách **uỷ quyền bên thứ ba** hoạt động theo OAuth 2.0 và OpenID Connect cùng những điểm kiểm tra bắt buộc ở mỗi bước chuyển hướng.
