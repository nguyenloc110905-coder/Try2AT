# Yếu tố thứ hai và các cách bị bỏ qua

> Tài liệu nguyên lý mức `L0` thuộc Chương 2 dành cho người học.
>
> Bạn nên đọc trước bài về vòng đời phiên trong Chương 2 để nắm cách máy chủ lưu và đối chiếu trạng thái đăng nhập của từng yêu cầu.

---

## 1. Mở đầu từ kho lưu trữ hồ sơ

Hãy hình dung một kho lưu trữ hồ sơ quan trọng áp dụng hai lớp kiểm soát cửa độc lập. Để vào phòng hồ sơ, nhân viên phải quẹt thẻ ra vào cá nhân và nhập thêm một mã số thay đổi theo từng phút trên thiết bị cầm tay.

Nếu ai đó nhặt được thẻ ra vào bị đánh rơi, chiếc thẻ đơn lẻ vẫn không mở được cửa vì thiếu mã số đổi liên tục. Ngược lại, nếu nhân viên trực cửa vừa thấy thẻ hợp lệ đã trao ngay chìa khoá phòng hồ sơ mà quên chờ nhập mã số, lớp kiểm soát thứ hai trở nên vô tác dụng.

Trên ứng dụng web, **xác thực đa yếu tố (MFA — Multi-Factor Authentication)** và dạng phổ biến nhất là **xác thực hai yếu tố (2FA — Two-Factor Authentication)** vận hành theo đúng nguyên lý này. Bài viết giúp bạn nắm bản chất của các yếu tố xác thực, so sánh các phương thức phổ biến và hiểu vì sao nhiều sai sót thiết kế khiến bước thứ hai bị bỏ qua.

---

## 2. Nguyên lý xác thực đa yếu tố và ba nhóm yếu tố

Mật khẩu là lớp xác thực quen thuộc nhất nhưng mang nhiều điểm yếu cố hữu khi đứng một mình. Người dùng thường tái sử dụng cùng một mật khẩu ở nhiều dịch vụ, dễ bị lộ từ sự cố rò rỉ dữ liệu ở nơi khác hoặc bị đánh lừa nhập vào trang giả mạo (phishing).

Xác thực đa yếu tố giảm rủi ro phụ thuộc vào một bí mật duy nhất bằng cách yêu cầu thêm ít nhất một bằng chứng độc lập nữa trước khi công nhận phiên đăng nhập. Nhờ đó, ngay cả khi mật khẩu bị lộ, kẻ không có bằng chứng còn lại vẫn không thể đăng nhập hoàn chỉnh.

Trong bảo mật thông tin, mọi bằng chứng xác thực đều thuộc một trong ba nhóm yếu tố cơ bản sau:

| Nhóm yếu tố      | Bản chất                  | Ví dụ tiêu biểu                                      | Rủi ro đặc trưng                                                     |
| ---------------- | ------------------------- | ---------------------------------------------------- | -------------------------------------------------------------------- |
| Thứ bạn biết     | Bí mật lưu trong trí nhớ  | Mật khẩu, mã PIN, cụm từ khôi phục                   | Dễ bị đoán, bị tái sử dụng giữa nhiều dịch vụ hoặc lộ qua phishing   |
| Thứ bạn có       | Vật thể hoặc thiết bị giữ | Ứng dụng tạo mã trên điện thoại, khoá bảo mật vật lý | Có thể bị mất, hỏng hoặc bị lừa chuyển tiếp mã nếu thiếu ràng buộc   |
| Đặc điểm của bạn | Thuộc tính sinh trắc học  | Vân tay, nhận diện khuôn mặt, mống mắt               | Không thể thay mới nếu lộ mẫu gốc nên cần xử lý cục bộ trên thiết bị |

Điều kiện bắt buộc của xác thực đa yếu tố đúng nghĩa là kết hợp yếu tố từ **ít nhất hai nhóm khác nhau**. Nếu ứng dụng yêu cầu nhập mật khẩu rồi hỏi thêm câu hỏi bảo mật hoặc mã PIN tự đặt, cả hai bước vẫn nằm trong cùng nhóm "thứ bạn biết". Khi đó hệ thống chỉ tăng thêm bước thao tác chứ chưa tạo ra hai lớp bảo vệ độc lập.

Một lưu ý quan trọng khác là đặc điểm sinh trắc học trong ứng dụng web hiện đại thường đóng vai trò mở khoá phần cứng cục bộ trên thiết bị của bạn. Dữ liệu vân tay hay khuôn mặt nằm yên trong chip bảo mật của máy, không gửi trực tiếp qua mạng tới máy chủ ứng dụng.

---

## 3. So sánh các phương thức yếu tố thứ hai phổ biến

Mỗi phương thức xác thực thứ hai đánh đổi khác nhau giữa độ an toàn, khả năng kháng trang giả mạo và sự tiện lợi cho người dùng. Bảng dưới đây tóm tắt bốn nhóm phương thức bạn gặp nhiều nhất trong thực tế:

| Phương thức        | Cơ chế cốt lõi                                       | Kháng phishing | Ưu điểm chính                                         | Hạn chế chính                                                      |
| ------------------ | ---------------------------------------------------- | -------------- | ----------------------------------------------------- | ------------------------------------------------------------------ |
| TOTP               | Mã sáu chữ số sinh từ khoá chung và đồng hồ 30 giây  | Không          | Hoạt động ngoại tuyến, không lệ thuộc nhà mạng        | Người dùng vẫn có thể bị lừa nhập mã vào trang giả mạo             |
| WebAuthn / Passkey | Chữ ký số khoá công khai gắn chặt nguồn gốc tên miền | Có             | Chống trang giả mạo mạnh, không truyền bí mật ra mạng | Cần thiết bị hoặc trình duyệt hỗ trợ, cần phương án dự phòng       |
| Mã dự phòng        | Tập mã ngẫu nhiên độ entropy cao dùng một lần        | Không          | Cứu quyền truy cập khi mất điện thoại hoặc khoá cứng  | Rủi ro cao nếu người dùng lưu lỏng lẻo hoặc hệ thống không huỷ mã  |
| SMS / Email OTP    | Mã ngắn hạn gửi qua tin nhắn di động hoặc hộp thư    | Không          | Dễ triển khai, người dùng không cần cài ứng dụng mới  | Lệ thuộc nhà mạng hoặc bảo mật hộp thư, dễ bị chặn xem và phishing |

### 3.1 Mã dùng một lần theo thời gian (TOTP)

**TOTP (Time-based One-Time Password)** là phương thức rất phổ biến thông qua các ứng dụng tạo mã trên điện thoại. Khi bạn bật TOTP, máy chủ sinh một khoá bí mật ngẫu nhiên rồi chia sẻ một lần duy nhất cho ứng dụng tạo mã, thường mã hoá dưới dạng mã QR để quét nhanh.

Khi đăng nhập, cả điện thoại và máy chủ cùng lấy thời điểm hiện tại chia thành các khung cố định (phổ biến là 30 giây), sau đó đưa số khung thời gian cùng khoá bí mật vào hàm băm có khoá (HMAC) để tạo ra chuỗi sáu chữ số. Hai bên tính toán hoàn toàn độc lập dựa trên đồng hồ nên ứng dụng tạo mã không cần kết nối mạng vẫn sinh được mã đúng.

Vì TOTP phụ thuộc vào đồng hồ của hai máy, máy chủ thường chấp nhận sai lệch nhẹ một khung thời gian liền trước hoặc liền sau. Tuy tiện lợi và an toàn hơn tin nhắn, TOTP **không tự kháng phishing** vì mã sáu chữ số không gắn với tên miền của trang web. Nếu bạn lỡ nhập mật khẩu và mã TOTP vào một trang giả mạo, bên trung gian có thể chuyển tiếp ngay hai giá trị đó sang trang thật trước khi khung 30 giây kết thúc.

### 3.2 Khoá xác thực WebAuthn và Passkey (kháng phishing)

**WebAuthn** (chuẩn xác thực web của W3C và FIDO2) cùng **Passkey** giải quyết điểm yếu phishing bằng mật mã khoá công khai. Khi bạn đăng ký khoá bảo mật vật lý hoặc Passkey trên một dịch vụ như ứng dụng nhật ký cá nhân `nhat-ky.example`, thiết bị tự sinh một cặp khoá riêng biệt gắn với đúng tên miền đó.

Khoá riêng không bao giờ rời khỏi phần cứng bảo mật của thiết bị, còn máy chủ chỉ lưu khoá công khai tương ứng. Ở mỗi lần đăng nhập, máy chủ gửi một chuỗi ngẫu nhiên dùng một lần để tránh phát lại, trình duyệt tự ghép thêm nguồn gốc tên miền (`origin`) thực sự đang mở rồi chuyển xuống thiết bị ký bằng khoá riêng sau khi bạn chạm nút hoặc mở khoá sinh trắc.

Máy chủ chỉ cần dùng khoá công khai để xác minh chữ ký và đối chiếu đúng nguồn gốc tên miền `nhat-ky.example`. Nếu bạn vô tình truy cập một trang giả dạng mang tên miền gần giống, trình duyệt sẽ đưa tên miền giả vào dữ liệu ký nên chữ ký tạo ra không thể dùng lại trên trang thật. Cơ chế ràng buộc mật mã theo tên miền này giúp WebAuthn và Passkey trở thành nhóm phương thức **kháng phishing** mạnh nhất hiện nay.

### 3.3 Mã dự phòng (recovery codes)

Thiết bị di động hay khoá vật lý đều có thể bị mất, hỏng hoặc đặt lại cài đặt gốc. Nếu không có cơ chế dự phòng hợp lý, người dùng sẽ bị khoá vĩnh viễn khỏi tài khoản hoặc buộc hệ thống phải dựa vào quy trình mở khoá thủ công dễ bị lợi dụng.

**Mã dự phòng** giải quyết bài toán này bằng cách phát sinh sẵn một tập gồm nhiều mã ngẫu nhiên có độ entropy cao (thường tám đến mười mã) ngay lúc bạn bật yếu tố thứ hai. Hệ thống chỉ hiển thị bộ mã một lần duy nhất để bạn lưu ngoại tuyến ở nơi an toàn.

Ở phía máy chủ, mã dự phòng mang giá trị ngang yếu tố xác thực nên không được lưu dưới dạng văn bản thuần mà phải lưu giá trị băm. Mỗi mã chỉ được phép dùng đúng một lần duy nhất và phải bị vô hiệu hoá ngay tại thời điểm xác minh thành công.

### 3.4 SMS OTP và Email OTP cùng các hạn chế

Với **SMS OTP** hoặc **Email OTP**, máy chủ tạo một mã ngắn hạn rồi gửi tới số điện thoại hoặc địa chỉ email đã gắn với tài khoản. Phương thức này quen thuộc với hầu hết người dùng và không đòi hỏi cài thêm phần mềm tạo mã.

Dù vậy, cả hai cách truyền mã này đều tồn tại những hạn chế cấu trúc rõ rệt:

- **Rủi ro từ hạ tầng viễn thông ở SMS:** tin nhắn SMS đi qua nhà mạng ngoài tầm kiểm soát của ứng dụng và chịu rủi ro hoán đổi SIM (SIM swapping), chuyển tiếp tin nhắn hoặc bị đọc lướt trên màn hình khoá điện thoại.
- **Điểm lỗi chung ở Email OTP:** nếu hộp thư của bạn đang đăng nhập sẵn trên máy dùng chung hoặc dùng mật khẩu yếu giống dịch vụ khác, kẻ chiếm được hộp thư đồng thời kiểm soát cả bước đặt lại mật khẩu lẫn bước nhận mã OTP.
- **Không kháng phishing:** giống TOTP, người dùng tự đọc mã rồi nhập vào biểu mẫu nên một trang giả mạo đứng giữa vẫn có thể thu thập và chuyển tiếp mã trong thời gian ngắn.

Vì các giới hạn này, SMS và Email OTP vẫn tốt hơn chỉ dùng mật khẩu đơn lẻ nhưng không nên là lựa chọn mặc định cho tài khoản quan trọng hay thao tác nhạy cảm. Khi điều kiện cho phép, ứng dụng nên ưu tiên TOTP và WebAuthn/Passkey.

---

## 4. Mô hình hai trạng thái phiên ở máy chủ

Để yếu tố thứ hai thực sự ngăn được truy cập trái phép, máy chủ không thể chỉ có hai trạng thái đơn giản là "chưa đăng nhập" và "đã đăng nhập". Hệ thống cần tách rõ giai đoạn trung gian khi người dùng mới vượt qua mật khẩu nhưng chưa hoàn tất yếu tố thứ hai.

Xét ví dụ trung lập về một ứng dụng nhật ký cá nhân (`nhat-ky.example`) cho phép người dùng ghi chép riêng tư và đã bật MFA. Khi bạn đăng nhập, bản ghi phiên trên máy chủ phải đi qua hai trạng thái tách biệt là **`pending_mfa`** và **`authenticated`**:

```text
[Chưa đăng nhập]
  |
  | 1. Gửi tên tài khoản + mật khẩu hợp lệ
  v
[Phiên tạm: pending_mfa]
  - Gắn cố định với đúng mã tài khoản trong kho phiên máy chủ
  - Thời hạn ngắn (ví dụ 5 phút)
  - Chỉ được phép gọi điểm cuối xác minh yếu tố thứ hai
  - Mọi yêu cầu đọc, sửa hoặc xuất nhật ký đều bị từ chối ở máy chủ
  |
  | 2. Xác minh TOTP / WebAuthn / mã dự phòng thành công
  v
[Phiên đầy đủ: authenticated]
  - Xoay sang mã phiên mới, huỷ mã phiên tạm cũ
  - Được phép truy cập toàn bộ chức năng nhật ký cá nhân
```

Bảng dưới đây đối chiếu rõ quyền hạn của hai trạng thái phiên trong ứng dụng nhật ký cá nhân:

| Thuộc tính kiểm soát         | Trạng thái `pending_mfa`                                | Trạng thái `authenticated`                         |
| ---------------------------- | ------------------------------------------------------- | -------------------------------------------------- |
| Phạm vi điểm cuối cho phép   | Chỉ bước xác minh yếu tố thứ hai và huỷ đăng nhập       | Toàn bộ chức năng tài khoản theo phân quyền        |
| Gọi API đọc hoặc ghi nhật ký | Bị máy chủ từ chối ngay tại lớp kiểm tra phiên          | Được phép thực thi theo đúng chủ sở hữu tài khoản  |
| Thời hạn sống                | Rất ngắn, vài phút và huỷ ngay khi thử sai quá ngưỡng   | Theo chính sách phiên chuẩn của ứng dụng           |
| Khi hoàn tất bước hai        | Huỷ bản ghi tạm, xoay mã phiên mới sang `authenticated` | Duy trì đến khi hết hạn, đăng xuất hoặc bị thu hồi |

Nguyên tắc cốt lõi ở đây là lớp kiểm tra phiên dùng chung cho toàn bộ tài nguyên chính phải kiểm tra **cả hai điều kiện**: phiên tồn tại hợp lệ và trạng thái phải là `authenticated`. Khi nâng trạng thái sau bước hai, máy chủ cần xoay mã phiên mới giống nguyên lý đổi thẻ khi thay đổi mức đặc quyền ở bài vòng đời phiên.

---

## 5. Nguyên lý của những lỗ hổng khiến yếu tố thứ hai bị bỏ qua

Trong thực tế, hầu hết sự cố bỏ qua MFA không đến từ việc phá vỡ thuật toán HMAC hay mật mã khoá công khai. Nguyên nhân gốc thường nằm ở những lỗi thiết kế trạng thái, liên kết danh tính và kiểm soát luồng ở tầng ứng dụng.

### 5.1 Cấp phiên đầy đủ ngay sau bước mật khẩu rồi mới chuyển trang nhập mã

Lỗi này hay xuất hiện khi một ứng dụng vốn chỉ có đăng nhập một bước được gắn thêm MFA về sau. Sau khi kiểm tra đúng mật khẩu, máy chủ lập tức tạo phiên ở trạng thái đăng nhập hoàn chỉnh rồi trả phản hồi chuyển hướng trình duyệt sang màn hình nhập mã xác thực.

Với người dùng thông thường, giao diện hiện ra ô nhập mã nên có vẻ như bước hai đang chắn trước cửa vào tài khoản. Tuy nhiên, vì bản ghi phiên ở máy chủ đã mang đủ quyền ngay từ bước một và các điểm cuối dữ liệu chính không kiểm tra cờ hoàn tất bước hai, mọi rào cản thực chất chỉ tồn tại trên giao diện trình duyệt.

Một lớp bảo vệ chỉ chạy ở màn hình chuyển hướng không bao giờ là rào cản bảo mật thực sự. Máy chủ bắt buộc phải giữ phiên ở trạng thái `pending_mfa` và từ chối mọi yêu cầu tới tài nguyên chính cho đến khi bước hai được xác minh thành công.

### 5.2 Không gắn mã OTP với đúng danh tính hoặc phiên đang xác thực

Một quy trình đăng nhập hai bước chỉ an toàn khi yếu tố thứ nhất và yếu tố thứ hai được máy chủ trói chặt vào **cùng một tài khoản** trong **cùng một lượt xác thực**. Lỗi thiết kế phát sinh khi hai bước bị tách rời ngữ cảnh lưu trữ ở máy chủ.

Sai sót thường gặp là máy chủ xác minh bước hai nhưng lại đọc tên tài khoản hoặc mã người dùng từ trường dữ liệu do trình duyệt gửi lên, thay vì lấy cố định từ bản ghi phiên tạm `pending_mfa`. Một biến thể khác là máy chủ kiểm tra mã OTP có hợp lệ hay không đối với một danh tính tách biệt rồi vẫn nâng trạng thái cho phiên hiện tại.

Khi mối ràng buộc đó bị đứt, kẻ đã biết mật khẩu của tài khoản mục tiêu nhưng chỉ kiểm soát ứng dụng tạo mã của một tài khoản khác vẫn có thể hoàn tất bước hai một cách hợp lệ trong mắt máy chủ. Danh tính cần xác minh ở bước hai phải luôn lấy duy nhất từ phiên tạm do máy chủ quản lý.

### 5.3 Không giới hạn số lần thử mã sáu chữ số hoặc cho phép dùng lại mã

Mã TOTP sáu chữ số chỉ có 1.000.000 tổ hợp khả dĩ, từ `000000` đến `999999`. Nếu máy chủ cho phép lệch đồng hồ cộng trừ một khung thời gian 30 giây, tại một thời điểm có tới ba mã khác nhau đều được chấp nhận trong khoảng 90 giây.

Không gian giá trị đó không đủ lớn để tự bảo vệ nếu máy chủ không giới hạn nghiêm số lần thử sai trên từng phiên tạm và từng tài khoản. Khi thiếu cơ chế khoá tạm, thiếu tăng thời gian chờ hoặc cho phép đặt lại bộ đếm bằng cách khởi tạo lại bước gửi mã, mã sáu chữ số dễ bị dò trúng bằng cách thử liên tiếp.

Hai sai sót khác cùng nhóm làm giảm mạnh hiệu lực của mã dùng một lần gồm:

- **Cho phép dùng lại mã (replay):** máy chủ không ghi nhận khung thời gian TOTP vừa xác minh thành công hoặc không huỷ ngay mã dự phòng vừa dùng, khiến cùng một mã còn hiệu lực có thể được gửi lại nhiều lần để mở thêm phiên mới.
- **Để lộ mã qua phản hồi phụ:** ứng dụng vô tình đưa khoá bí mật thiết lập, mã OTP hoặc dấu hiệu phân biệt từng phần mã vào phản hồi phụ, tiêu đề trả về hay nhật ký có thể truy cập được.

Cài đặt đúng phải giới hạn chặt số lần thử sai gắn theo phiên tạm và tài khoản, huỷ phiên tạm khi vượt ngưỡng, đồng thời ghi nhận trạng thái đã sử dụng của mã một cách nguyên tử ngay khi xác minh thành công.

### 5.4 Quên bắt buộc lại yếu tố thứ hai ở luồng phụ

Nhiều hệ thống bảo vệ rất chặt màn hình đăng nhập chính nhưng lại quên áp dụng cùng chính sách MFA cho các lối vào phụ của cùng một tài khoản. Bảo mật xác thực tuân theo quy luật mắt xích yếu nhất: chỉ cần một lối đi tắt không kiểm tra bước hai, lớp bảo vệ ở cửa chính sẽ mất tác dụng.

Bốn tình huống hay bị bỏ sót trong thiết kế thực tế gồm:

- **Luồng khôi phục tài khoản và đặt lại mật khẩu:** sau khi người dùng xác nhận liên kết qua email và đặt mật khẩu mới, hệ thống tự động tạo phiên `authenticated` ngay mà không yêu cầu xác minh yếu tố thứ hai.
- **Luồng đổi thiết bị hoặc tắt MFA:** ứng dụng cho phép gỡ bỏ ứng dụng tạo mã cũ, thêm thiết bị mới hoặc tắt hoàn toàn MFA mà không buộc xác thực lại bằng chính yếu tố hiện có.
- **Luồng ghi nhớ thiết bị tin cậy:** cờ "tin cậy thiết bị này" cấp thời hạn quá dài, không gắn với chữ ký mật mã chặt chẽ hoặc không bị thu hồi khi đổi mật khẩu.
- **Điểm cuối đăng nhập thay thế:** một đường dẫn cũ dành cho ứng dụng di động hoặc tích hợp cũ chưa được cập nhật quy trình MFA như trang web chính.

Mọi lối vào có khả năng tạo phiên mới hoặc thay đổi cài đặt bảo mật đều phải đi qua cùng một bộ kiểm tra chính sách MFA thống nhất ở máy chủ.

### 5.5 Tin vào cờ trạng thái phía trình duyệt

Một sai sót phổ biến khác là đẩy trách nhiệm ghi nhớ trạng thái hoàn tất bước hai sang phía trình duyệt. Ví dụ, máy chủ lưu cờ `mfa_done=true` trong một cookie thường không có chữ ký, lưu trong `localStorage` của trình duyệt, hoặc chấp nhận một tham số boolean gửi kèm yêu cầu để quyết định có bỏ qua bước nhập mã hay không.

Một dạng tương tự là giao diện nhận danh sách thuộc tính tài khoản rồi tự quyết định có hiển thị màn hình nhập mã hay không, trong khi máy chủ không tự tra cứu lại trạng thái bật MFA của tài khoản trong cơ sở dữ liệu khi cấp phiên.

Như nguyên lý xuyên suốt Chương 2, mọi dữ liệu nằm ở trình duyệt hoặc đi từ trình duyệt lên đều thuộc vùng không tin cậy. Chính sách có bắt buộc MFA hay không và phiên hiện tại đã qua bước hai hay chưa phải được máy chủ lưu và tự kiểm tra trực tiếp từ kho tin cậy của mình.

---

## 6. Những hiểu nhầm thường gặp và điều không nên làm

Tránh sáu thói quen sai dưới đây giúp bạn không vô tình làm rỗng lớp bảo vệ yếu tố thứ hai khi thiết kế hoặc đánh giá ứng dụng:

- **Không coi hai câu hỏi cùng thuộc nhóm "thứ bạn biết" là xác thực đa yếu tố.** Yêu cầu mật khẩu kèm câu hỏi bảo mật hay mã PIN tự đặt không bổ sung một nhóm yếu tố độc lập, vì cả hai đều có thể bị thu thập qua cùng một kênh rò rỉ hoặc lừa đảo.
- **Không dựa vào chuyển hướng màn hình hay ẩn giao diện để chặn bước hai.** Giao diện chỉ phục vụ trải nghiệm người dùng; quyền truy cập dữ liệu bắt buộc phải được chặn ở lớp kiểm tra trạng thái phiên trên máy chủ.
- **Không mở rộng cửa sổ sai lệch đồng hồ TOTP sang nhiều phút để tránh lỗi đồng bộ.** Nới rộng cửa sổ làm tăng số mã hợp lệ tồn tại cùng lúc và rút ngắn mạnh nỗ lực cần thiết để đoán trúng mã sáu chữ số.
- **Không lưu mã dự phòng dạng văn bản thuần hay cho phép dùng lại nhiều lần.** Mã dự phòng mở thẳng cửa vào tài khoản nên phải được lưu dạng băm và vô hiệu hoá nguyên tử ngay sau một lần sử dụng.
- **Không mặc định tin cậy tuyệt đối SMS OTP cho các tài khoản nhạy cảm khi có thể dùng TOTP hoặc WebAuthn/Passkey.** SMS chịu rủi ro từ hạ tầng viễn thông bên ngoài và không chống được trang giả mạo.
- **Không giữ nguyên mã phiên cũ khi chuyển từ `pending_mfa` sang `authenticated` và không bỏ quên thu hồi phiên cũ khi đổi cấu hình MFA.** Xoay mã phiên khi nâng đặc quyền và thu hồi phiên cũ khi thay đổi thiết bị xác thực giúp cắt đứt mọi phiên từng bị lộ trước đó.

---

## 7. Tóm tắt và bước tiếp theo

Bạn có thể tóm gọn nguyên lý yếu tố thứ hai và các nguyên nhân bị bỏ qua trong năm ý chính sau:

1. **Xác thực đa yếu tố (MFA)** yêu cầu kết hợp ít nhất hai nhóm yếu tố độc lập trong ba nhóm: **thứ bạn biết**, **thứ bạn có** và **đặc điểm của bạn**.
2. Trong các phương thức phổ biến, **WebAuthn/Passkey** chống trang giả mạo mạnh nhất nhờ gắn chặt chữ ký khoá công khai với nguồn gốc tên miền, **TOTP** hoạt động ngoại tuyến nhưng không tự kháng phishing, **mã dự phòng** dùng một lần để khôi phục khi mất thiết bị, còn **SMS/Email OTP** có nhiều hạn chế về kênh truyền và điểm lỗi chung.
3. Máy chủ bắt buộc phải tách rõ hai trạng thái phiên là **`pending_mfa`** và **`authenticated`**, chỉ mở tài nguyên chính khi trạng thái đã chuyển sang `authenticated` kèm xoay mã phiên mới.
4. Năm nguyên nhân gốc hay làm bước hai bị bỏ qua gồm: cấp phiên đầy đủ ngay sau bước mật khẩu rồi mới chuyển trang, không gắn mã OTP với đúng danh tính và phiên tạm, thiếu giới hạn số lần thử hoặc cho phép dùng lại mã, quên bắt buộc lại ở các luồng phụ như khôi phục hay đổi thiết bị, và tin vào cờ trạng thái lưu phía trình duyệt.
5. Mọi quyết định về chính sách MFA, liên kết danh tính và trạng thái hoàn tất bước hai phải nằm hoàn toàn ở phía máy chủ, nhất quán trên mọi lối vào của ứng dụng.

Ở mục 5.3, bạn đã thấy một yêu cầu quan trọng là đánh dấu mã dùng một lần đã tiêu thụ **một cách nguyên tử** ngay khi xác minh thành công. Điều gì xảy ra nếu hai yêu cầu gửi lên cùng một mã hoặc chạm vào cùng một tài nguyên giới hạn vào đúng cùng một khoảnh khắc? Ở bài tiếp theo trong Chương 2, bạn sẽ tìm hiểu nguyên lý **điều kiện tranh chấp (race condition)** và cách phòng tránh ở tầng dữ liệu.
