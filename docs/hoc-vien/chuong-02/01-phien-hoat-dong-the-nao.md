# Phiên hoạt động thế nào

> Tài liệu nguyên lý mức `L0` thuộc Chương 2 dành cho người học.
>
> Bạn cần nắm cơ chế yêu cầu và phản hồi HTTP cùng phần phân biệt xác thực, phiên và phân quyền ở Chương 1 trước khi đọc bài này.

---

## 1. Mở đầu từ quầy gửi hành lý

Hãy hình dung bạn gửi một chiếc ba lô tại quầy giữ đồ ở nhà ga. Nhân viên cất ba lô vào ngăn tủ riêng trong kho, ghi số ngăn vào sổ quản lý và đưa cho bạn một chiếc thẻ mang mã số ngẫu nhiên.

Khi quay lại lấy đồ, bạn chỉ cần đưa chiếc thẻ thay vì phải khai báo lại giấy tờ tuỳ thân từ đầu. Nếu bạn đổi sang gói gửi dài ngày hoặc bàn giao quyền nhận đồ cho người khác, quầy sẽ cấp một thẻ mang mã mới và gạch bỏ mã cũ khỏi sổ.

Khi bạn đã nhận lại hành lý và rời đi, nhân viên thu hồi chiếc thẻ và đánh dấu mã đó hết hiệu lực để không ai dùng lại được nữa. Trên ứng dụng web, **phiên (session)** vận hành theo đúng nguyên lý này.

---

## 2. Vì sao HTTP không trạng thái cần phiên

Giao thức HTTP vốn **không lưu trạng thái (stateless)**, nghĩa là máy chủ xử lý từng yêu cầu một cách độc lập với nhau. Máy chủ không tự nhớ yêu cầu vừa tới có đến từ cùng một trình duyệt hay cùng một tài khoản với yêu cầu cách đó vài giây hay không.

Nếu không có cơ chế bổ sung, bạn sẽ phải nhập lại tên tài khoản và mật khẩu mỗi khi mở một trang mới hoặc bấm một nút bất kỳ. Trải nghiệm như vậy không thể dùng được cho ứng dụng web thực tế.

**Phiên** giải quyết bài toán này bằng cách lưu trạng thái đăng nhập ở phía máy chủ và cấp cho phía trình duyệt một **mã phiên (session ID)** tạm thời. Ở các yêu cầu tiếp theo, trình duyệt gửi kèm mã phiên để máy chủ tra cứu lại đúng bản ghi phiên trong kho lưu trữ của mình.

Điểm cần nắm chắc là mã phiên chỉ đóng vai trò một con trỏ tham chiếu, giống mã số trên thẻ gửi đồ. Danh tính tài khoản, vai trò và thời hạn hợp lệ thực sự phải nằm trong bản ghi phiên do máy chủ quản lý, không nằm trong chuỗi do trình duyệt tự diễn giải.

---

## 3. Vòng đời đầy đủ của một phiên

Một phiên đăng nhập an toàn không dừng ở thao tác tạo ra sau khi đăng nhập mà đi qua sáu giai đoạn nối tiếp nhau. Nếu bất kỳ giai đoạn nào bị bỏ sót hoặc cài đặt lỏng lẻo, toàn bộ lớp bảo vệ phiên có thể suy yếu.

```text
Đăng nhập hợp lệ
  -> Khởi tạo bản ghi phiên ở máy chủ
  -> Cấp mã phiên ngẫu nhiên đủ entropy
  -> Gửi kèm qua cookie/header & đối chiếu ở máy chủ
  -> Gia hạn thời gian rảnh & xoay mã khi đổi đặc quyền
  -> Hết hạn theo thời gian rảnh hoặc thời gian tuyệt đối
  -> Thu hồi hoàn toàn khi đăng xuất hoặc đổi mật khẩu
```

### 3.1 Khởi tạo khi đăng nhập

Sau khi người dùng xác thực thành công bằng mật khẩu hoặc phương thức xác thực hợp lệ khác, máy chủ tạo một bản ghi phiên mới. Bản ghi này được lưu trong kho phiên phía máy chủ, chẳng hạn bộ nhớ chia sẻ, cơ sở dữ liệu hoặc kho khoá–giá trị.

Một bản ghi phiên chuẩn thường chứa mã định danh tài khoản, thời điểm khởi tạo, thời điểm hoạt động gần nhất và các thuộc tính trạng thái cần thiết. Dữ liệu nhạy cảm như mật khẩu gốc không bao giờ được lưu trong bản ghi phiên.

### 3.2 Cấp mã phiên ngẫu nhiên đủ entropy

Để liên kết trình duyệt với bản ghi phiên vừa tạo, máy chủ sinh một mã phiên mới bằng bộ sinh số ngẫu nhiên an toàn mật mã. Độ dài khuyến nghị phổ biến là tối thiểu 128 bit ngẫu nhiên (tương đương 16 byte trở lên) trước khi biểu diễn sang chuỗi ký tự.

Độ ngẫu nhiên này gọi là **entropy**, giúp không gian giá trị lớn đến mức không thể đoán trúng bằng thử sai. Mã phiên cũng phải hoàn toàn vô nghĩa, không chứa tên tài khoản, mã số người dùng hay dấu thời gian tạo phiên.

### 3.3 Gửi kèm qua cookie hoặc header và đối chiếu ở máy chủ

Với ứng dụng web chạy trên trình duyệt, máy chủ thường gửi mã phiên trong tiêu đề phản hồi `Set-Cookie`. Trình duyệt lưu cookie này lại và tự động đính kèm trong tiêu đề `Cookie` ở những yêu cầu HTTP phù hợp gửi tới cùng ứng dụng.

Với ứng dụng di động hoặc ứng dụng gọi API tách biệt khỏi luồng cookie trình duyệt, mã phiên có thể được gửi qua tiêu đề yêu cầu như `Authorization`. Dù đi qua kênh nào, máy chủ vẫn phải lấy mã phiên nhận được, tra cứu bản ghi tương ứng trong kho phiên và xác minh bản ghi còn hợp lệ trước khi xử lý yêu cầu.

### 3.4 Gia hạn và xoay mã phiên khi đổi đặc quyền

Trong quá trình người dùng thao tác bình thường, máy chủ có thể cập nhật mốc hoạt động gần nhất của bản ghi phiên để gia hạn thời gian rảnh. Cách làm này giúp người dùng đang làm việc liên tục không bị gián đoạn giữa chừng.

Tuy nhiên, mỗi khi mức đặc quyền của phiên thay đổi, máy chủ bắt buộc phải **xoay mã phiên (session rotation)**. Các thời điểm cần xoay mã gồm chuyển từ trạng thái chưa đăng nhập sang đã đăng nhập, hoàn tất bước xác thực bổ sung, thay đổi vai trò hoặc vừa đổi mật khẩu.

Xoay mã phiên nghĩa là máy chủ tạo một mã phiên ngẫu nhiên mới gắn với trạng thái mới, đồng thời huỷ hiệu lực của mã phiên cũ trong kho lưu trữ. Thao tác này cắt đứt hoàn toàn khả năng tiếp tục sử dụng một mã phiên cũ từng bị biết trước.

### 3.5 Hết hạn theo thời gian rảnh và thời gian tuyệt đối

Một phiên không được tồn tại vô thời hạn mà cần áp dụng đồng thời hai giới hạn thời gian do máy chủ trực tiếp kiểm tra:

- **Thời gian rảnh (idle timeout):** phiên tự hết hạn nếu không nhận được yêu cầu nào sau một khoảng nhất định, chẳng hạn 30 phút. Giới hạn này giảm rủi ro khi người dùng rời máy mà quên đóng phiên.
- **Thời gian tuyệt đối (absolute timeout):** phiên bắt buộc chấm dứt sau một tổng thời lượng cố định kể từ lúc khởi tạo, chẳng hạn 12 giờ hoặc 24 giờ, kể cả khi người dùng vẫn thao tác đều đặn. Giới hạn này chặn kịch bản một mã phiên bị lộ được giữ sống mãi bằng cách gửi yêu cầu định kỳ.

Khi một trong hai mốc thời gian bị vượt quá, máy chủ từ chối yêu cầu, huỷ bản ghi phiên và yêu cầu người dùng xác thực lại.

### 3.6 Thu hồi hoàn toàn khi đăng xuất hoặc đổi mật khẩu

Khi người dùng bấm đăng xuất, máy chủ phải xoá hoặc đánh dấu vô hiệu bản ghi phiên trong kho phía máy chủ ngay lập tức. Sau đó, máy chủ mới gửi tiêu đề yêu cầu trình duyệt xoá cookie tương ứng.

Khi người dùng đổi mật khẩu, đặt lại mật khẩu hoặc báo nghi ngờ tài khoản bị truy cập trái phép, máy chủ cần thu hồi toàn bộ các phiên đang hoạt động khác của tài khoản đó. Cách làm này bảo đảm các thiết bị khác từng đăng nhập trước đó không còn tiếp tục truy cập được nữa.

### Minh hoạ vòng đời phiên trên ứng dụng quản lý lịch học trực tuyến

Bảng dưới đây mô tả đầy đủ sáu giai đoạn trên một ứng dụng quản lý lịch học trực tuyến giả định tại tên miền `lichhoc.example.edu`, dùng tên cookie trung lập là `lichhoc_sid`.

| Giai đoạn                    | Sự kiện trên ứng dụng lịch học                 | Hành động ở phía máy chủ                                                                      | Trạng thái ở trình duyệt                                          |
| ---------------------------- | ---------------------------------------------- | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| 1. Khởi tạo & cấp mã         | Người học đăng nhập thành công bằng mật khẩu.  | Tạo bản ghi phiên cho tài khoản, sinh mã ngẫu nhiên mới `S1`, lưu mốc tạo và mốc hoạt động.   | Nhận tiêu đề `Set-Cookie: lichhoc_sid=S1` kèm thuộc tính bảo vệ.  |
| 2. Gửi kèm & đối chiếu       | Người học mở trang xem lịch tuần này.          | Đọc `S1` từ tiêu đề `Cookie`, tra kho phiên, xác minh còn hạn rồi trả dữ liệu lịch học.       | Tự động gửi `Cookie: lichhoc_sid=S1` theo yêu cầu HTTP.           |
| 3. Gia hạn thời gian rảnh    | Người học ghi chú lịch sau 10 phút.            | Xác minh `S1` hợp lệ, cập nhật mốc hoạt động gần nhất nhưng giữ nguyên mốc hết hạn tuyệt đối. | Tiếp tục giữ và gửi cookie `S1`.                                  |
| 4. Xoay mã khi đổi đặc quyền | Tài khoản mở phiên làm việc ở vai trò mới.     | Tạo mã ngẫu nhiên mới `S2` gắn trạng thái mới, huỷ ngay bản ghi `S1` trong kho phiên.         | Nhận `Set-Cookie: lichhoc_sid=S2` ghi đè mã cũ.                   |
| 5. Hết hạn theo thời gian    | Rời máy quá 30 phút hoặc dùng liên tục 12 giờ. | Kiểm tra mốc rảnh và mốc tuyệt đối thấy quá hạn, xoá `S2`, trả phản hồi yêu cầu đăng nhập.    | Phải đăng nhập lại để nhận phiên mới.                             |
| 6. Thu hồi hoàn toàn         | Người học bấm đăng xuất hoặc đổi mật khẩu.     | Xoá ngay bản ghi phiên hiện tại (và các phiên khác nếu đổi mật khẩu) trong kho phía máy chủ.  | Nhận lệnh xoá cookie `lichhoc_sid` và quay về màn hình đăng nhập. |

---

## 4. Vai trò của các thuộc tính cookie

Bản thân mã phiên ngẫu nhiên chỉ giải quyết khả năng chống đoán mã. Để giảm nguy cơ mã phiên bị lộ trên đường truyền, bị đọc bởi mã kịch bản trong trang hoặc bị gửi nhầm từ trang web khác, máy chủ gắn thêm các thuộc tính bảo vệ trong tiêu đề `Set-Cookie`.

```http
Set-Cookie: lichhoc_sid=<mã-ngẫu-nhiên>; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=1800
```

| Thuộc tính            | Vai trò chính                                                                                              | Rủi ro nếu cấu hình thiếu hoặc quá rộng                                                          |
| --------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `HttpOnly`            | Ngăn mã JavaScript trong trang đọc hoặc ghi đè cookie qua `document.cookie`.                               | Nếu trang có lỗi chèn mã kịch bản, mã chạy trong trình duyệt có thể đọc thẳng mã phiên.          |
| `Secure`              | Chỉ cho phép trình duyệt gửi cookie qua kết nối được mã hoá HTTPS.                                         | Trình duyệt có thể gửi mã phiên dạng văn bản rõ qua HTTP trên mạng không tin cậy.                |
| `SameSite`            | Kiểm soát việc trình duyệt có tự gửi cookie trong yêu cầu phát sinh từ trang web khác hay không.           | Tăng nguy cơ tấn công giả mạo yêu cầu liên trang khiến trình duyệt vô tình gửi kèm cookie phiên. |
| `Path`                | Giới hạn nhánh đường dẫn URL mà trình duyệt được phép gửi kèm cookie.                                      | Đặt rộng hơn cần thiết khiến cookie đi kèm cả tới các ứng dụng khác cùng chung tên miền.         |
| `Domain`              | Xác định tên miền được phép nhận cookie; bỏ trống sẽ giới hạn chặt ở đúng tên miền cấp phát.               | Đặt tên miền cha rộng khiến mọi tên miền phụ bên dưới đều nhận được cookie phiên này.            |
| `Max-Age` / `Expires` | Quy định thời điểm trình duyệt tự xoá cookie; bỏ trống tạo cookie phiên chỉ sống tới khi đóng trình duyệt. | Chỉ có tác dụng dọn dẹp phía trình duyệt, không thể thay thế kiểm tra thời hạn ở máy chủ.        |

### Ba mức cấu hình của `SameSite`

Thuộc tính `SameSite` hỗ trợ ba giá trị với mức độ chặt giảm dần:

- **`Strict`:** trình duyệt chỉ gửi cookie khi yêu cầu xuất phát từ chính trang web đó. Ngay cả khi bạn bấm một liên kết bình thường từ email hoặc trang ngoài dẫn vào ứng dụng, cookie cũng không được gửi ở lượt tải đầu tiên.
- **`Lax`:** trình duyệt không gửi cookie trong các yêu cầu liên trang ngầm hoặc yêu cầu thay đổi dữ liệu như `POST`, nhưng vẫn gửi khi người dùng điều hướng trực tiếp bằng liên kết `GET`. Đây là mức cân bằng phổ biến cho hầu hết ứng dụng web.
- **`None`:** trình duyệt luôn gửi cookie trong cả yêu cầu liên trang, bắt buộc phải đi kèm thuộc tính `Secure`. Mức này chỉ nên dùng cho luồng tích hợp thật sự cần chia sẻ ngữ cảnh giữa nhiều tên miền.

### Hiểu đúng phạm vi của `Domain` và `Path`

Khi máy chủ không đặt thuộc tính `Domain`, trình duyệt mặc định áp dụng chế độ chỉ-một-máy-chủ (host-only). Lúc đó cookie cấp bởi `lichhoc.example.edu` chỉ gửi lại cho đúng `lichhoc.example.edu`, không gửi sang `tailieu.example.edu` hay tên miền phụ khác.

Ngược lại, nếu đặt `Domain=example.edu`, cookie sẽ được gửi kèm tới mọi tên miền phụ dưới `example.edu`. Thiết kế an toàn là bỏ trống `Domain` trừ khi bạn có lý do kiến trúc rõ ràng để chia sẻ phiên giữa các tên miền phụ cùng mức tin cậy.

Thuộc tính `Path` giúp thu hẹp thêm phạm vi gửi cookie theo đường dẫn, chẳng hạn `Path=/lich-hoc` nếu nhiều dịch vụ độc lập cùng chạy trên một tên miền. Tuy vậy, `Path` không phải là hàng rào cách ly mạnh giữa hai trang cùng nguồn gốc, nên các ứng dụng khác mức tin cậy vẫn cần tách riêng tên miền phụ.

---

## 5. Các lỗi vòng đời phiên thường gặp

Phần lớn sự cố về quản lý phiên bắt nguồn từ việc cài đặt thiếu một mắt xích trong sáu giai đoạn ở mục 3. Dưới đây là những nhóm lỗi gốc phổ biến nhất mà bạn cần nhận diện ở mức nguyên lý.

### 5.1 Cố định phiên (Session fixation)

Lỗi cố định phiên xảy ra khi máy chủ cấp mã phiên trước lúc đăng nhập (hoặc chấp nhận mã phiên do trình duyệt tự gửi lên) rồi giữ nguyên mã đó sau khi xác thực thành công. Quá trình đăng nhập chỉ gắn thêm thông tin tài khoản vào bản ghi phiên cũ thay vì sinh mã mới.

Nếu một bên thứ ba biết trước mã phiên ban đầu và khiến người dùng đăng nhập bằng chính mã đó, bản ghi phiên lập tức chuyển thành phiên đã xác thực của nạn nhân. Từ thời điểm đó, bên giữ mã phiên ban đầu có quyền truy cập ngang người dùng hợp lệ.

Nguyên nhân gốc của lỗi này rất rõ ràng: ứng dụng quên xoay mã phiên khi trạng thái chuyển từ chưa đăng nhập sang đã đăng nhập.

### 5.2 Không thu hồi phiên phía máy chủ khi đăng xuất

Nhiều ứng dụng chỉ xử lý đăng xuất bằng cách trả về tiêu đề xoá cookie trên trình duyệt mà không xoá bản ghi phiên khỏi kho lưu trữ ở máy chủ. Trên màn hình, người dùng thấy mình đã quay về trang đăng nhập và tin rằng phiên đã chấm dứt.

Thực tế, bản ghi phiên vẫn đang sống trong kho dữ liệu của máy chủ. Nếu mã phiên cũ từng bị sao chép trước thời điểm đăng xuất, bất kỳ ai sở hữu chuỗi mã đó vẫn có thể gửi lại trong tiêu đề `Cookie` và truy cập tài khoản cho tới khi phiên hết hạn tự nhiên.

Tình huống tương tự cũng xảy ra khi người dùng đổi mật khẩu nhưng các phiên cũ trên thiết bị khác không bị thu hồi theo.

### 5.3 Mã phiên dự đoán được

Một số hệ thống tự tạo mã phiên bằng số thứ tự tăng dần, dấu thời gian hiện tại, hàm băm đơn giản từ tên tài khoản hoặc hàm sinh số ngẫu nhiên thông thường không đạt chuẩn mật mã. Các giá trị này có quy luật hoặc không gian tìm kiếm nhỏ.

Khi mã phiên thiếu entropy, kẻ tấn công có thể quan sát vài mã phiên hợp lệ của chính mình để nhận ra quy luật sinh mã, rồi suy ra mã phiên đang hoạt động của người khác. Lúc đó, việc chiếm phiên không còn cần mật khẩu của tài khoản mục tiêu.

### 5.4 Thiếu giới hạn thời gian hoặc để lộ mã phiên qua URL

Nếu máy chủ không đặt thời gian rảnh và thời gian tuyệt đối, một mã phiên bị rò rỉ sẽ giữ nguyên hiệu lực trong thời gian rất dài. Nguy cơ càng lớn trên máy tính dùng chung hoặc thiết bị thất lạc.

Một lỗi thiết kế khác là truyền mã phiên qua tham số trên đường dẫn URL thay vì cookie hoặc tiêu đề HTTP. Đường dẫn URL thường tự động xuất hiện trong lịch sử trình duyệt, nhật ký máy chủ trung gian, ảnh chụp màn hình hoặc tiêu đề `Referer` khi người dùng bấm sang trang ngoài.

---

## 6. Những hiểu nhầm thường gặp và điều không nên làm

Nhận rõ các cách làm sai dưới đây giúp bạn tránh tạo ra lỗ hổng ngay từ lúc thiết kế hệ thống xác thực.

- **Không tự tạo mã phiên bằng số tăng dần, dấu thời gian hay hàm ngẫu nhiên thường.** Các cách sinh này thiếu entropy an toàn mật mã và có thể bị đoán lại quy luật.
- **Không chỉ xoá cookie ở trình duyệt rồi coi là đã đăng xuất an toàn.** Xoá cookie chỉ dọn phía trình duyệt; bản ghi phiên ở máy chủ bắt buộc phải bị huỷ ngay khi đăng xuất hoặc đổi mật khẩu.
- **Không giữ nguyên mã phiên cũ qua bước đăng nhập hoặc bước nâng đặc quyền.** Thiếu xoay mã phiên là nguyên nhân trực tiếp gây ra lỗi cố định phiên.
- **Không tin vào `Max-Age` của cookie để kiểm soát hết hạn phiên.** Trình duyệt nằm ngoài ranh giới tin cậy của máy chủ, nên máy chủ phải tự lưu và kiểm tra cả thời gian rảnh lẫn thời gian tuyệt đối.
- **Không đặt mã phiên trên URL hoặc lưu ở kho bộ nhớ JavaScript truy cập được cho luồng web dùng cookie.** Tham số URL dễ bị lưu vết trong nhật ký, còn lưu trong bộ nhớ trình duyệt thông thường làm mất lớp bảo vệ của thuộc tính `HttpOnly`.
- **Không đặt thuộc tính `Domain` rộng sang toàn bộ tên miền cha nếu không có nhu cầu chia sẻ phiên thật sự.** Phạm vi cookie quá rộng khiến các tên miền phụ khác mức tin cậy cũng nhận được mã phiên.

---

## 7. Tóm tắt và bước tiếp theo

Bạn có thể tóm gọn toàn bộ nguyên lý hoạt động của phiên trong năm ý sau:

1. HTTP không lưu trạng thái, nên ứng dụng cần **phiên** để ghi nhớ danh tính giữa các yêu cầu liên tiếp; mã phiên chỉ là con trỏ tham chiếu tới bản ghi phiên ở máy chủ.
2. Vòng đời phiên an toàn gồm đủ sáu giai đoạn: khởi tạo khi đăng nhập, sinh mã ngẫu nhiên đủ entropy, gửi kèm và đối chiếu, gia hạn và xoay mã khi đổi đặc quyền, hết hạn theo thời gian rảnh lẫn tuyệt đối, và thu hồi hoàn toàn khi đăng xuất hoặc đổi mật khẩu.
3. Các thuộc tính `HttpOnly`, `Secure`, `SameSite`, `Path` và `Domain` bảo vệ cookie phiên trên đường truyền, trước mã kịch bản trong trang và trước yêu cầu phát sinh từ trang ngoài.
4. Ba lỗi vòng đời hay gặp nhất là cố định phiên do quên xoay mã, không thu hồi bản ghi phiên phía máy chủ khi đăng xuất và sinh mã phiên dự đoán được.
5. Mọi quyết định về tính hợp lệ, thời hạn và thu hồi phiên đều phải do máy chủ kiểm soát, không giao phó cho phía trình duyệt.

Mô hình phiên ở bài này yêu cầu máy chủ lưu bản ghi phiên và tra cứu kho phiên trên mỗi yêu cầu. Ở bài tiếp theo trong Chương 2, bạn sẽ tìm hiểu cách **token có chữ ký** xác nhận danh tính mà không cần lưu trạng thái phiên tập trung, cùng cấu trúc và những điểm hay cấu hình sai.
