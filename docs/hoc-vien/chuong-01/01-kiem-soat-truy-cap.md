# Kiểm soát truy cập là gì

> Tài liệu nguyên lý mức `L0` thuộc Chương 1 dành cho người học mới bắt đầu.
>
> Bạn không cần kinh nghiệm bảo mật web trước khi đọc bài này, chỉ cần biết trình duyệt gửi yêu cầu HTTP tới máy chủ và nhận phản hồi về.

---

## 1. Mở đầu từ thẻ ra vào toà nhà

Hãy hình dung bạn làm việc tại một toà nhà văn phòng có hệ thống cửa dùng thẻ từ. Khi tới sảnh chính, bạn quẹt thẻ để cổng xác nhận bạn đúng là nhân viên của toà nhà và mở lối đi vào.

Bước vào bên trong, chiếc thẻ đó không mở được mọi căn phòng. Thẻ cho phép bạn mở phòng làm việc của nhóm mình và khu vực sinh hoạt chung, nhưng sẽ từ chối khi bạn quẹt vào phòng máy chủ hay kho lưu hồ sơ tài chính.

Trên ứng dụng web, **kiểm soát truy cập (access control)** đóng đúng vai trò của hệ thống khoá cửa đó. Nó quyết định một tài khoản cụ thể có được phép xem, tạo, sửa hay xoá một dữ liệu hoặc sử dụng một chức năng hay không.

---

## 2. Phân biệt xác thực, phiên và phân quyền

Người mới thường gộp chung việc đăng nhập và việc kiểm tra quyền thành một bước duy nhất. Trong thực tế, một ứng dụng web phải giải quyết ba câu hỏi tách biệt: **xác thực**, **duy trì phiên** và **phân quyền**.

### Xác thực (Authentication)

Xác thực trả lời câu hỏi **"Bạn là ai"**. Bạn cung cấp bằng chứng về danh tính, chẳng hạn tên tài khoản kèm mật khẩu hoặc mã xác minh một lần, để máy chủ đối chiếu với dữ liệu đã đăng ký.

Xác thực chỉ dừng ở việc khẳng định đúng người đang giao tiếp với hệ thống. Sau bước này, máy chủ biết bạn là ai nhưng chưa kết luận bạn được chạm vào dữ liệu nào.

### Phiên (Session)

Giao thức HTTP vốn không tự ghi nhớ trạng thái giữa hai lần gửi yêu cầu liên tiếp. Nếu không có cơ chế bổ sung, bạn sẽ phải nhập lại mật khẩu mỗi khi mở một trang mới hoặc bấm một nút bất kỳ.

**Phiên** giải quyết việc này bằng cách để máy chủ cấp một mã phiên sau khi bạn đăng nhập thành công, thường lưu trong cookie của trình duyệt. Ở các yêu cầu tiếp theo, trình duyệt tự động gửi kèm mã phiên để máy chủ nhận ra danh tính đã xác thực của bạn.

### Phân quyền / Kiểm soát truy cập (Authorization / Access Control)

Phân quyền trả lời câu hỏi **"Với danh tính này, bạn có được phép thực hiện hành động này trên tài nguyên này không"**. Trong nhiều tài liệu, thuật ngữ **phân quyền** và **kiểm soát truy cập** được dùng thay thế cho nhau ở bước ra quyết định này.

Điểm mấu chốt cần nhớ là **đã đăng nhập không đồng nghĩa với được phép làm mọi thứ**. Hai tài khoản cùng đăng nhập hợp lệ vào cùng một hệ thống vẫn có quyền hoàn toàn khác nhau trên từng chức năng và từng bản ghi dữ liệu.

### Bảng so sánh ba khái niệm

| Khái niệm              | Câu hỏi trả lời                              | Ví dụ thẻ toà nhà                                        | Ví dụ trên cổng hồ sơ bệnh án trực tuyến                           |
| ---------------------- | -------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------ |
| Xác thực               | Bạn là ai?                                   | Quẹt thẻ lần đầu ở sảnh để xác nhận đúng nhân viên.      | Nhập số hồ sơ và mật khẩu để đăng nhập thành công.                 |
| Phiên                  | Làm sao hệ thống nhớ bạn ở lần yêu cầu sau?  | Mang thẻ trên người khi di chuyển giữa các tầng.         | Trình duyệt gửi kèm cookie phiên trong các yêu cầu HTTP tiếp theo. |
| Phân quyền / Kiểm soát | Bạn có được làm việc này trên mục này không? | Đầu đọc kiểm tra thẻ có mở được phòng máy chủ hay không. | Máy chủ kiểm tra tài khoản có được xem hồ sơ `HS-102` hay không.   |

---

## 3. Bốn thành phần của một quyết định truy cập

Mỗi khi máy chủ nhận một yêu cầu cần bảo vệ, chốt kiểm soát truy cập sẽ cân nhắc bốn yếu tố rõ ràng trước khi trả dữ liệu hoặc thực thi thay đổi. Cách tách thành bốn thành phần giúp bạn đọc hiểu thiết kế của bất kỳ ứng dụng web nào một cách có hệ thống.

- **Chủ thể (Subject):** người hoặc hệ thống đang gửi yêu cầu, được máy chủ xác định từ phiên đã xác thực. Ví dụ: bệnh nhân có mã `BN-01` hoặc bác sĩ có mã `BS-07`.
- **Tài nguyên (Resource):** dữ liệu cụ thể hoặc chức năng đang bị tác động. Ví dụ: hồ sơ bệnh án `HS-102` hoặc chức năng cập nhật đơn thuốc.
- **Hành động (Action):** thao tác mà chủ thể muốn thực hiện trên tài nguyên. Ví dụ: đọc, tạo mới, chỉnh sửa hoặc xoá.
- **Quy tắc kiểm tra (Policy / Rule):** điều kiện mà máy chủ đối chiếu để đưa ra quyết định cho phép hay từ chối. Ví dụ: bệnh nhân chỉ được đọc hồ sơ mang mã chủ sở hữu của chính mình; bác sĩ phụ trách mới được ghi kết quả khám.

### Luồng đi của một yêu cầu qua chốt kiểm tra

```text
Trình duyệt (gửi yêu cầu HTTP + mã phiên)
        |
        v
[ 1. Máy chủ kiểm tra phiên ] ---> Không hợp lệ ---> Từ chối (yêu cầu đăng nhập)
        |
        | Hợp lệ (biết rõ chủ thể)
        v
[ 2. Máy chủ kiểm tra phân quyền ]
     Đối chiếu: Chủ thể + Hành động + Tài nguyên + Quy tắc
        |
        +---> Không thoả quy tắc ---> Từ chối (mã lỗi 403 hoặc 404)
        |
        v
[ 3. Thực thi nghiệp vụ và trả kết quả ]
```

Thứ tự hai chốt kiểm tra ở trên rất quan trọng. Máy chủ phải biết rõ chủ thể là ai từ phiên hợp lệ trước, sau đó mới áp dụng quy tắc phân quyền rồi mới chạm vào cơ sở dữ liệu.

### Ví dụ trên cổng hồ sơ bệnh án trực tuyến

Giả sử cổng hồ sơ bệnh án có hai nhóm tài khoản là **bệnh nhân** và **bác sĩ**. Bảng sau minh hoạ cách máy chủ đánh giá ba yêu cầu HTTP khác nhau theo đúng mô hình bốn thành phần.

| Yêu cầu gửi tới máy chủ          | Chủ thể (từ phiên) | Hành động | Tài nguyên     | Quy tắc áp dụng                                         | Quyết định |
| -------------------------------- | ------------------ | --------- | -------------- | ------------------------------------------------------- | ---------- |
| `GET /ho-so/HS-102`              | Bệnh nhân `BN-01`  | Đọc       | Hồ sơ `HS-102` | Chủ sở hữu của `HS-102` đúng là `BN-01`.                | Cho phép   |
| `GET /ho-so/HS-205`              | Bệnh nhân `BN-01`  | Đọc       | Hồ sơ `HS-205` | Hồ sơ `HS-205` thuộc về bệnh nhân khác (`BN-09`).       | Từ chối    |
| `PUT /ho-so/HS-102/ket-qua-kham` | Bệnh nhân `BN-01`  | Chỉnh sửa | Kết quả khám   | Chỉ tài khoản có vai trò bác sĩ phụ trách mới sửa được. | Từ chối    |

Ở dòng thứ hai, bệnh nhân `BN-01` đã đăng nhập hợp lệ nhưng vẫn bị từ chối vì hồ sơ thuộc về người khác. Ở dòng thứ ba, dù đó là hồ sơ của chính mình, bệnh nhân vẫn không có quyền chỉnh sửa kết quả chuyên môn của bác sĩ.

---

## 4. Nguyên tắc mặc định từ chối (Deny by default)

Khi thiết kế quy tắc kiểm soát truy cập, có hai cách tiếp cận trái ngược nhau là **mặc định cho phép** và **mặc định từ chối**. Sự khác biệt giữa hai cách này quyết định mức độ an toàn của ứng dụng khi mã nguồn ngày càng lớn.

Với cách **mặc định cho phép (allow by default)**, hệ thống mở sẵn mọi chức năng rồi lập trình viên tự thêm điều kiện chặn ở những chỗ nhớ ra. Cách này rất dễ phát sinh lỗ hổng mỗi khi thêm tính năng mới hoặc thêm vai trò mới mà quên gắn lớp kiểm tra.

Với nguyên tắc **mặc định từ chối (deny by default)**, mọi yêu cầu đều bị chặn trước theo mặc định. Một hành động chỉ được phép chạy khi tồn tại quy tắc tường minh xác nhận chủ thể đáp ứng đủ điều kiện trên tài nguyên đó.

Hãy liên hệ lại với hệ thống thẻ từ của toà nhà. Cách an toàn là khoá mặc định mọi căn phòng rồi cấp quyền mở cho từng nhóm nhân viên cần thiết, thay vì mở toang tất cả cửa rồi dặn bảo vệ nhớ mặt những người không được vào.

Nguyên tắc này cũng áp dụng khi xảy ra sự cố kỹ thuật. Nếu máy chủ không đọc được phiên, thiếu quy tắc cấu hình hoặc gặp lỗi khi tra cứu quyền, hành vi an toàn luôn là từ chối yêu cầu thay vì bỏ qua bước kiểm tra.

---

## 5. Ranh giới tin cậy: vì sao kiểm tra phải đặt ở máy chủ

Một ứng dụng web luôn có hai phía tách biệt là **phía trình duyệt (client)** chạy trên thiết bị của người dùng và **phía máy chủ (server)** chạy trên hạ tầng do đội ngũ phát triển kiểm soát. Đường phân chia giữa hai nơi này gọi là **ranh giới tin cậy (trust boundary)**.

Mọi thứ nằm ở phía trình duyệt đều do thiết bị của người gọi thực thi và hoàn toàn có thể bị thay đổi hoặc bỏ qua. Trình duyệt chỉ là một giao diện tiện lợi để tạo và gửi các yêu cầu HTTP tới máy chủ, chứ không phải là chốt bảo vệ dữ liệu.

Ví dụ, trong một hệ thống mượn sách trực tuyến, giao diện của độc giả thường ẩn nút "Xoá đầu sách" và chỉ hiển thị nút đó trên màn hình của thủ thư. Tuy nhiên, việc ẩn nút chỉ giúp màn hình gọn gàng hơn cho người dùng thông thường.

Nếu máy chủ không kiểm tra vai trò từ phiên khi nhận yêu cầu xoá đầu sách, bất kỳ ai cũng có thể gửi thẳng một yêu cầu HTTP tới đúng địa chỉ chức năng đó mà không cần nhìn thấy nút bấm trên màn hình. Tương tự, máy chủ không bao giờ được tin trường vai trò hay mã chủ sở hữu do phía trình duyệt tự điền vào yêu cầu để quyết định quyền hạn.

Quy tắc cốt lõi rất đơn giản: **giao diện phía trình duyệt phục vụ trải nghiệm sử dụng, còn máy chủ là nơi duy nhất đưa ra quyết định kiểm soát truy cập**.

---

## 6. Những hiểu nhầm thường gặp và điều không nên làm

Biết rõ những cách làm sai phổ biến giúp bạn tránh lặp lại các lỗi thiết kế cơ bản ngay từ đầu.

- **Không chỉ ẩn nút, ẩn menu hoặc làm mờ ô nhập để thay cho phân quyền.** Các thao tác trên giao diện nằm ở phía trình duyệt và không ngăn được yêu cầu gửi trực tiếp tới máy chủ.
- **Không coi việc đã xác thực đăng nhập là đủ cho mọi đường dẫn bên trong.** Xác thực chỉ trả lời người gọi là ai, chưa kiểm tra người đó có được phép thực hiện hành động trên tài nguyên cụ thể hay không.
- **Không lấy danh tính hay vai trò từ dữ liệu trình duyệt tự gửi lên.** Máy chủ phải suy ra chủ thể và vai trò từ phiên đã được xác thực ở phía máy chủ.
- **Không xây hệ thống theo kiểu mặc định cho phép rồi chặn dần từng ngoại lệ.** Khi ứng dụng thêm chức năng mới, chỉ một điểm bị quên chặn cũng đủ tạo ra lỗ hổng kiểm soát truy cập.
- **Không dựa vào việc đặt tên đường dẫn khó đoán để thay thế kiểm tra quyền.** Đường dẫn có thể lộ qua lịch sử trình duyệt, nhật ký hoặc mã giao diện, nên mọi đường dẫn nhạy cảm vẫn phải kiểm tra quyền ở máy chủ.

---

## 7. Tóm tắt và bước tiếp theo

Bạn có thể gói gọn nền tảng kiểm soát truy cập trong bốn ý chính sau:

1. **Xác thực**, **phiên** và **phân quyền** là ba cơ chế khác nhau; đã đăng nhập không có nghĩa là có mọi quyền.
2. Mỗi quyết định truy cập ở máy chủ luôn dựa trên bốn thành phần: **chủ thể**, **tài nguyên**, **hành động** và **quy tắc kiểm tra**.
3. Thiết kế an toàn luôn đi theo nguyên tắc **mặc định từ chối**, chỉ mở khi có quy tắc rõ ràng xác nhận hợp lệ.
4. Giao diện trình duyệt nằm ngoài vùng tin cậy của máy chủ, nên mọi bước kiểm tra quyền bắt buộc phải thực thi ở phía máy chủ.

Ở bài tiếp theo trong Chương 1, bạn sẽ đi sâu hơn vào hai chiều cơ bản của kiểm soát truy cập là **phân quyền dọc** và **phân quyền ngang**, để phân biệt rõ sai sót theo vai trò và sai sót theo phạm vi dữ liệu.
