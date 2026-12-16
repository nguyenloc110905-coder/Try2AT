# Phân quyền dọc và ngang khác nhau thế nào

> Tài liệu nguyên lý mức `L0` thuộc Chương 1 dành cho người học mới bắt đầu.
>
> Bài này tiếp nối khái niệm kiểm soát truy cập ở bài trước để giúp bạn phân loại rõ hai chiều bảo vệ cốt lõi trong ứng dụng web.

---

## 1. Hai chiều của bài toán phân quyền

Ở bài trước, bạn đã biết sau khi xác thực danh tính từ phiên, máy chủ phải quyết định một chủ thể có được thực hiện hành động mong muốn trên tài nguyên cụ thể hay không. Trong thực tế, quyết định này thường tách thành hai câu hỏi riêng biệt tương ứng với hai chiều kiểm soát truy cập.

Chiều thứ nhất là **phân quyền dọc**, tách biệt chức năng giữa những vai trò có cấp bậc quyền hạn khác nhau. Chiều thứ hai là **phân quyền ngang**, tách biệt phạm vi dữ liệu giữa những tài khoản có cùng vai trò.

```text
                [ Phân quyền dọc: khác vai trò / cấp bậc ]

                     Thủ thư (vai trò cấp cao)
               Quản lý đầu sách, khoá thẻ, xem báo cáo
                                 ^
                                 |  Ranh giới dọc
                                 v
        Độc giả A  <--- Ranh giới ngang --->  Độc giả B
     (phiếu của A)                          (phiếu của B)

            [ Phân quyền ngang: cùng vai trò, khác chủ sở hữu ]
```

Hiểu rõ hai chiều này giúp bạn xác định đúng nguyên nhân khi xảy ra sự cố truy cập trái phép. Nó cũng giúp người phát triển đặt đủ lớp kiểm tra ở máy chủ thay vì chỉ chặn một phía rồi bỏ hở phía còn lại.

---

## 2. Phân quyền dọc (Vertical Access Control)

**Phân quyền dọc** là cơ chế giới hạn chức năng và quyền thao tác theo **vai trò** hoặc **cấp bậc** của tài khoản trong hệ thống. Mỗi vai trò chỉ được phép truy cập tập tính năng tương ứng với trách nhiệm được giao.

Cơ chế này bảo vệ ranh giới giữa người dùng thông thường và các vai trò có đặc quyền cao hơn như điều phối, kiểm duyệt hay vận hành hệ thống. Khi nhận yêu cầu gọi một chức năng nhạy cảm, máy chủ phải đọc vai trò từ phiên đã xác thực và đối chiếu với danh sách vai trò được phép.

### Ví dụ minh hoạ: hệ thống thư viện trực tuyến

Giả sử một thư viện trực tuyến chia tài khoản thành hai vai trò là **độc giả** và **thủ thư**. Mỗi vai trò có nhóm chức năng hoàn toàn tách biệt:

- **Độc giả** chỉ được tra cứu danh mục, đặt mượn sách và gia hạn phiếu mượn của chính mình.
- **Thủ thư** có thêm quyền thêm đầu sách mới, xoá đầu sách bị hỏng, xác nhận trả sách và khoá thẻ mượn quá hạn.

Khi một tài khoản mang vai trò độc giả gửi yêu cầu tới chức năng xoá đầu sách hoặc khoá thẻ mượn, chốt phân quyền dọc ở máy chủ phải từ chối ngay. Quyết định từ chối dựa trên vai trò gắn với phiên ở máy chủ, không phụ thuộc vào việc nút chức năng có hiển thị trên màn hình hay không.

### Leo thang đặc quyền dọc (Vertical Privilege Escalation)

**Leo thang đặc quyền dọc** xảy ra khi một tài khoản ở vai trò thấp thực hiện thành công hành động hoặc mở được chức năng vốn chỉ dành cho vai trò cao hơn. Trong ví dụ thư viện, nếu một độc giả có thể gọi trực tiếp chức năng xoá đầu sách của thủ thư thì hệ thống đang mắc lỗi leo thang đặc quyền dọc.

Nguyên nhân phổ biến của lỗi này là máy chủ chỉ kiểm tra người gọi đã đăng nhập mà quên kiểm tra vai trò, hoặc bỏ sót bước kiểm tra ở một số đường dẫn mới thêm. Một nguyên nhân khác là ứng dụng tin vào giá trị vai trò do phía trình duyệt tự gửi lên thay vì lấy từ phiên ở máy chủ.

---

## 3. Phân quyền ngang (Horizontal Access Control)

**Phân quyền ngang** là cơ chế phân tách quyền truy cập dữ liệu giữa các tài khoản có **cùng vai trò**. Thay vì chỉ hỏi người gọi giữ chức vụ gì, máy chủ phải kiểm tra dữ liệu được yêu cầu có thuộc quyền sở hữu hoặc đúng ngữ cảnh làm việc của tài khoản đó hay không.

Ngữ cảnh ở đây có thể là chủ sở hữu trực tiếp của bản ghi, nhóm làm việc, phòng ban hoặc phạm vi tổ chức tách biệt (**tenant**). Hai tài khoản ngang hàng về vai trò vẫn không được phép đọc hay chỉnh sửa dữ liệu riêng tư của nhau.

### Ví dụ minh hoạ: hai độc giả trong cùng thư viện

Quay lại hệ thống thư viện trực tuyến với hai độc giả là Lan (mã `DG-104`) và Minh (mã `DG-208`). Cả hai đều có cùng vai trò độc giả và đều có quyền mở màn hình xem lịch sử mượn hoặc cập nhật số điện thoại nhận thông báo.

Tuy nhiên, Lan chỉ được xem và thao tác trên các phiếu mượn gắn với mã `DG-104`, không được xem lịch sử mượn hay đổi thông tin liên hệ của `DG-208`. Ở mỗi yêu cầu tải hoặc sửa một phiếu mượn, máy chủ phải đối chiếu mã chủ sở hữu của phiếu đó với mã tài khoản trong phiên hiện tại.

Nếu máy chủ chỉ kiểm tra "tài khoản này đã đăng nhập và có vai trò độc giả" rồi trả thẳng dữ liệu theo mã phiếu được yêu cầu, ranh giới ngang đã bị vỡ. Khi đó, Lan có thể đọc toàn bộ lịch sử mượn sách hoặc tự ý gia hạn, huỷ đặt chỗ trên tài khoản của Minh.

### Leo thang đặc quyền ngang (Horizontal Privilege Escalation)

**Leo thang đặc quyền ngang** xảy ra khi một tài khoản truy cập, chỉnh sửa hoặc xoá dữ liệu thuộc về tài khoản khác có cùng vai trò với mình. Dạng lỗi này không làm tăng cấp bậc vai trò của người gọi, nhưng phá vỡ tính riêng tư và toàn vẹn dữ liệu giữa các tài khoản ngang hàng.

Lỗi leo thang ngang thường khó phát hiện hơn khi kiểm thử giao diện thông thường vì bản thân chức năng đó vốn hợp lệ với vai trò của người gọi. Nếu lập trình viên quên gắn điều kiện chủ sở hữu hoặc phạm vi tổ chức vào truy vấn ở máy chủ, lỗ hổng sẽ tồn tại âm thầm trên toàn bộ tập dữ liệu.

---

## 4. So sánh phân quyền dọc và phân quyền ngang

Bảng dưới đây đối chiếu hai chiều phân quyền theo các tiêu chí cốt lõi để bạn dễ phân loại trong mọi tình huống thực tế.

| Tiêu chí             | Phân quyền dọc                                                                   | Phân quyền ngang                                                                   |
| -------------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Cơ sở phân tách      | Vai trò hoặc cấp bậc quyền hạn của tài khoản.                                    | Quyền sở hữu dữ liệu hoặc phạm vi ngữ cảnh giữa các tài khoản cùng vai trò.        |
| Câu hỏi ở máy chủ    | Vai trò này có được dùng chức năng này không?                                    | Tài khoản này có sở hữu hoặc thuộc phạm vi của bản ghi này không?                  |
| Đối tượng tách biệt  | Tài khoản cấp thấp và tài khoản cấp cao hơn.                                     | Hai hay nhiều tài khoản có cùng vai trò.                                           |
| Lỗi tương ứng        | Leo thang đặc quyền dọc (Vertical Privilege Escalation).                         | Leo thang đặc quyền ngang (Horizontal Privilege Escalation).                       |
| Nguyên nhân hay gặp  | Quên kiểm tra vai trò ở đường dẫn nhạy cảm hoặc tin nhãn vai trò từ trình duyệt. | Chỉ kiểm tra đăng nhập và vai trò, quên đối chiếu chủ sở hữu hoặc mã tổ chức.      |
| Ví dụ trên thư viện  | Độc giả gọi được chức năng xoá đầu sách vốn chỉ dành cho thủ thư.                | Độc giả `DG-104` xem hoặc sửa được phiếu mượn của độc giả `DG-208`.                |
| Tác động thường thấy | Chiếm quyền điều khiển chức năng hệ thống, ảnh hưởng diện rộng tới mọi người.    | Lộ hoặc bị thay đổi dữ liệu cá nhân, phá vỡ cách ly giữa các tài khoản và tổ chức. |

Khi phân tích một sự cố truy cập, bạn có thể áp dụng hai câu hỏi nhanh theo đúng thứ tự. Trước hết, kiểm tra xem vai trò của tài khoản gọi yêu cầu có được phép dùng chức năng đó không; nếu không, đó là vấn đề **chiều dọc**. Nếu vai trò hoàn toàn hợp lệ nhưng tài nguyên lại thuộc về người khác hoặc đơn vị khác, đó là vấn đề **chiều ngang**.

---

## 5. Khi hệ thống cần kết hợp cả hai chiều

Trong ứng dụng thực tế, phần lớn chức năng không chỉ dựa vào một chiều kiểm tra đơn lẻ. Máy chủ thường phải kiểm tra đồng thời cả **phân quyền dọc** (đúng vai trò) lẫn **phân quyền ngang** (đúng quyền sở hữu hoặc đúng phạm vi tổ chức).

### Ví dụ minh hoạ: hệ thống quản lý phòng khám nhiều cơ sở

Hãy xét một nền tảng quản lý hồ sơ bệnh án phục vụ đồng thời nhiều cơ sở y tế độc lập, trong đó mỗi cơ sở là một **tenant** tách biệt dữ liệu. Hệ thống có ba vai trò là **bệnh nhân**, **bác sĩ** và **giám đốc chuyên môn**.

Giả sử một bác sĩ thuộc Cơ sở A gửi yêu cầu cập nhật chẩn đoán cho hồ sơ bệnh án `BA-412`. Để xử lý yêu cầu này an toàn, máy chủ phải kiểm tra đủ hai lớp liên tiếp:

1. **Kiểm tra chiều dọc (vai trò):** phiên hiện tại phải mang vai trò bác sĩ mới được phép gọi chức năng cập nhật chẩn đoán. Bước này ngăn bệnh nhân tự sửa kết quả khám của mình, đồng thời tách biệt với các chức năng cấu hình quy trình chỉ dành cho giám đốc chuyên môn.
2. **Kiểm tra chiều ngang (ngữ cảnh và sở hữu):** hồ sơ `BA-412` phải thuộc Cơ sở A và nằm trong phạm vi bệnh nhân do bác sĩ này phụ trách. Bước này ngăn bác sĩ ở Cơ sở A đọc hoặc chỉnh sửa hồ sơ của Cơ sở B, cũng như ngăn bác sĩ xem hồ sơ không thuộc ca điều trị của mình.

Nếu hệ thống chỉ kiểm tra chiều dọc mà bỏ quên chiều ngang, bất kỳ bác sĩ nào ở Cơ sở A cũng có thể đọc nhầm hoặc sửa dữ liệu của Cơ sở B. Ngược lại, nếu chỉ lọc theo mã cơ sở mà quên kiểm tra vai trò, bệnh nhân trong cùng Cơ sở A lại có thể gọi chức năng cập nhật chẩn đoán của bác sĩ.

Trong nhiều sự cố ngoài thực tế, hai chiều lỗi còn có thể nối tiếp nhau. Một tài khoản có thể lợi dụng lỗ hổng ngang để truy cập thông tin khôi phục của một tài khoản khác có vai trò cao hơn, từ đó mở đường cho leo thang đặc quyền dọc.

---

## 6. Những hiểu nhầm thường gặp và điều không nên làm

Nhận diện sớm các quan niệm sai giúp bạn tránh thiết kế thiếu lớp bảo vệ khi xây dựng hoặc đánh giá ứng dụng web.

- **Không cho rằng kiểm tra vai trò là đã đủ an toàn.** Kiểm tra vai trò chỉ bảo vệ chiều dọc. Nếu thiếu bước đối chiếu chủ sở hữu hoặc tenant, những người cùng vai trò vẫn chạm được vào dữ liệu của nhau.
- **Không mặc định hai tài khoản cùng vai trò được xem chung dữ liệu.** Cùng vai trò chỉ có nghĩa là cùng tập chức năng được phép gọi, không có nghĩa là dùng chung hồ sơ, phiếu cá nhân hay dữ liệu của tổ chức khác.
- **Không chỉ ẩn mục chức năng cấp cao trên giao diện để phân quyền dọc.** Trình duyệt nằm ngoài ranh giới tin cậy của máy chủ, nên việc ẩn menu hay nút bấm không ngăn được yêu cầu gửi trực tiếp tới địa chỉ chức năng đó.
- **Không lấy vai trò, mã tài khoản hay mã tổ chức từ dữ liệu trình duyệt tự gửi lên.** Mọi thông tin dùng cho quyết định phân quyền dọc và ngang đều phải lấy từ phiên đã xác thực ở phía máy chủ.
- **Không chẩn đoán nhầm hai chiều khi sửa lỗi.** Nếu một lỗi vượt quyền ngang bị hiểu nhầm thành lỗi thiếu kiểm tra vai trò, việc siết lại danh sách vai trò sẽ không bịt được lỗ hổng rò dữ liệu giữa các tài khoản ngang hàng.

---

## 7. Tóm tắt và bước tiếp theo

Bạn có thể ghi nhớ sự khác nhau giữa phân quyền dọc và ngang qua bốn điểm cốt lõi sau:

1. **Phân quyền dọc** tách biệt chức năng theo vai trò và cấp bậc; thiếu lớp này dẫn tới **leo thang đặc quyền dọc**.
2. **Phân quyền ngang** tách biệt dữ liệu theo chủ sở hữu hoặc ngữ cảnh giữa những tài khoản cùng vai trò; thiếu lớp này dẫn tới **leo thang đặc quyền ngang**.
3. Một chức năng thực tế thường cần **kết hợp đồng thời cả hai chiều**: đúng vai trò được phép thực hiện và đúng phạm vi sở hữu hoặc tenant của tài nguyên.
4. Mọi kiểm tra cho cả hai chiều đều phải đặt ở **phía máy chủ** dựa trên phiên đã xác thực, không phụ thuộc vào giao diện hay dữ liệu tự khai từ trình duyệt.

Ở bài tiếp theo trong Chương 1, bạn sẽ tìm hiểu **tham chiếu đối tượng trực tiếp (IDOR)** — một trong những biểu hiện phổ biến nhất của lỗi thiếu kiểm soát truy cập theo chiều ngang khi ứng dụng dùng mã định danh để truy xuất bản ghi.
