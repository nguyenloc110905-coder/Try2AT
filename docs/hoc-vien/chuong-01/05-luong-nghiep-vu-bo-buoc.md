# Luồng nghiệp vụ và chỗ bỏ bước

> Tài liệu nguyên lý mức `L0` thuộc Chương 1 dành cho người học mới bắt đầu.
>
> Bài này giải thích khái niệm máy trạng thái và trạng thái hợp lệ trong ứng dụng nhiều bước, phân biệt lỗi kỹ thuật với lỗi logic nghiệp vụ, đồng thời làm rõ vì sao việc kiểm soát thứ tự ở giao diện không thể ngăn được lỗi bỏ bước.

---

## 1. Luồng nghiệp vụ nhiều bước và máy trạng thái

Nhiều chức năng trong ứng dụng web không hoàn tất trong một thao tác đơn lẻ mà diễn ra qua một chuỗi bước có thứ tự chặt chẽ. Kết quả đã xác nhận ở bước trước là điều kiện bắt buộc để hệ thống cho phép thực hiện bước sau. Tập hợp các bước liên kết nhau theo quy tắc đó gọi là **luồng nghiệp vụ** (_business workflow_).

Để kiểm soát chặt chẽ một luồng nghiệp vụ, kỹ sư phần mềm mô hình hoá vòng đời của đối tượng bằng **máy trạng thái** (_state machine_). Máy trạng thái là một mô hình mô tả toàn bộ các tình trạng mà một bản ghi có thể đi qua cùng với các đường chuyển được phép giữa chúng.

Một máy trạng thái rõ ràng luôn xác định đủ bốn thành phần sau:

- **Trạng thái (state):** tình trạng hiện tại của đối tượng nghiệp vụ tại một thời điểm cụ thể, được lưu cố định trong cơ sở dữ liệu ở máy chủ.
- **Trạng thái ban đầu (initial state):** điểm xuất phát duy nhất khi một bản ghi nghiệp vụ mới được khởi tạo.
- **Chuyển trạng thái hợp lệ (valid transition):** quy tắc chỉ rõ từ trạng thái hiện tại nào, với hành động và điều kiện tiên quyết nào, bản ghi mới được chuyển sang trạng thái tiếp theo.
- **Trạng thái kết thúc (terminal state):** trạng thái hoàn tất hoặc đóng quy trình, từ đó bản ghi không còn được chuyển sang các nhánh xử lý thông thường khác.

Từ mô hình này, khái niệm **trạng thái hợp lệ** mang hai ý nghĩa gắn liền nhau. Thứ nhất, giá trị trạng thái phải nằm trong tập trạng thái được thiết kế trước của hệ thống. Thứ hai, quan trọng hơn, bản ghi chỉ thực sự ở trạng thái hợp lệ khi nó đi tới đó thông qua chuỗi chuyển trạng thái đúng quy định và thoả mãn mọi điều kiện tiên quyết tại máy chủ.

---

## 2. Vì sao ứng dụng nhiều bước dễ bị bỏ bước

Lỗi **bỏ bước** (_step skipping_ hay _workflow bypass_) xảy ra khi một người gọi thực hiện được bước sau của quy trình dù chưa hoàn tất các bước bắt buộc đứng trước. Lỗi này xuất hiện rất phổ biến trong ứng dụng web nhiều bước vì ba nguyên nhân kỹ thuật gắn liền nhau.

### Giao diện chỉ định hướng hiển thị, không tạo ràng buộc thứ tự

Để người dùng thao tác dễ dàng, giao diện trình duyệt thường chia quy trình thành từng màn hình nối tiếp nhau. Ứng dụng có thể ẩn màn hình bước sau, làm mờ nút chuyển tiếp hoặc chỉ mở khoá bước kế tiếp sau khi người dùng bấm hoàn tất bước hiện tại.

Cách bố trí đó chỉ giúp người dùng thông thường không đi nhầm thứ tự. Vì toàn bộ mã giao diện chạy trên thiết bị của người gọi — tức vùng không tin cậy — trình duyệt không thể tạo ra hàng rào bắt buộc đối với những yêu cầu gửi tới máy chủ.

### Giao thức HTTP xử lý từng yêu cầu một cách độc lập

Ở phía máy chủ, mỗi bước trong quy trình thường được gắn với một điểm tiếp nhận yêu cầu riêng. Giao thức HTTP về bản chất là phi trạng thái, nghĩa là máy chủ tiếp nhận từng yêu cầu rời rạc chứ không tự nhớ trình duyệt vừa mở màn hình nào trước đó.

Khi có yêu cầu gọi thẳng tới điểm tiếp nhận của bước cuối, máy chủ nhìn thấy một yêu cầu HTTP độc lập như mọi yêu cầu khác. Nếu mã xử lý của bước cuối không tự truy vấn cơ sở dữ liệu để kiểm tra bước trước đã xong hay chưa, yêu cầu nhảy bước đó vẫn được thực thi bình thường.

### Điểm gãy khi máy chủ bỏ quên điều kiện tiên quyết

Nhiều hệ thống kiểm tra khá đầy đủ ở cấp từng điểm tiếp nhận riêng lẻ nhưng lại thiếu cái nhìn xuyên suốt cả quy trình. Tại điểm tiếp nhận bước cuối, máy chủ có thể kiểm tra tài khoản đã đăng nhập, kiểm tra đúng chủ sở hữu bản ghi và kiểm tra định dạng dữ liệu đầu vào hợp lệ.

Tuy nhiên, nếu máy chủ không đọc cột trạng thái hiện tại trong cơ sở dữ liệu trước khi ghi trạng thái mới, bản ghi có thể nhảy thẳng từ trạng thái ban đầu sang trạng thái kết thúc. Khi đó, toàn bộ chuỗi bước trung gian mà giao diện vẽ ra đã bị vô hiệu hoá hoàn toàn.

---

## 3. Phân biệt lỗi kỹ thuật với lỗi logic nghiệp vụ

Trong bảo mật ứng dụng web, việc phân biệt giữa **lỗi kỹ thuật** và **lỗi logic nghiệp vụ** (_business logic flaw_) giúp bạn nhìn đúng chỗ cần kiểm tra. Lỗi bỏ bước là đại diện tiêu biểu cho nhóm lỗi logic nghiệp vụ.

**Lỗi kỹ thuật** phát sinh từ sai sót trong cơ chế xử lý dữ liệu, cấu hình hoặc lớp bảo vệ kỹ thuật của ứng dụng. Chẳng hạn, ứng dụng quên kiểm tra đăng nhập, quên lọc chủ sở hữu bản ghi hoặc tự động gán toàn bộ dữ liệu đầu vào vào mô hình lưu trữ. Những lỗi này thường mang dấu hiệu chung và có thể nhận diện trên từng điểm tiếp nhận độc lập.

**Lỗi logic nghiệp vụ** phát sinh khi từng yêu cầu đơn lẻ đều chạy đúng quy chuẩn kỹ thuật, không gây lỗi hệ thống và vượt qua đủ các lớp xác thực lẫn phân quyền cơ bản. Sai sót chỉ lộ ra khi đặt hành động đó vào quy tắc vận hành của quy trình, ví dụ hoàn tất một hồ sơ dù bước kiểm duyệt bắt buộc chưa từng diễn ra.

| Tiêu chí                        | Lỗi kỹ thuật                                                                | Lỗi logic nghiệp vụ                                                           |
| ------------------------------- | --------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Bản chất sai sót                | Sai cơ chế xử lý đầu vào, cấu hình hoặc kiểm soát truy cập ở tầng kỹ thuật. | Thiếu ràng buộc quy trình, thứ tự bước hoặc điều kiện tiên quyết nghiệp vụ.   |
| Biểu hiện trên từng yêu cầu lẻ  | Thường có dấu hiệu bất thường rõ rệt ngay tại điểm tiếp nhận đó.            | Từng yêu cầu đều hợp lệ về cú pháp, đăng nhập và quyền sở hữu.                |
| Khả năng quét tự động phát hiện | Nhiều mẫu lỗi phổ biến có thể phát hiện một phần bằng công cụ quét chung.   | Rất khó quét tự động vì công cụ không hiểu quy tắc nghiệp vụ riêng.           |
| Trọng tâm phòng tránh           | Áp dụng lớp kiểm tra kỹ thuật chuẩn như xác thực, phân quyền, lọc đầu vào.  | Mô hình hoá máy trạng thái và kiểm tra điều kiện chuyển trạng thái ở máy chủ. |

Vì từng yêu cầu đơn lẻ trong lỗi logic nghiệp vụ trông hoàn toàn bình thường, bạn không thể chỉ kiểm tra rời rạc từng chức năng. Bạn cần đặt câu hỏi trạng thái nào phải tồn tại trong cơ sở dữ liệu trước khi chức năng này được phép chạy.

---

## 4. Ví dụ minh hoạ: quy trình đăng ký thi chứng chỉ

Xét một hệ thống đăng ký thi chứng chỉ ngoại ngữ gồm ba bước bắt buộc. Bước một, thí sinh tạo hồ sơ và chọn môn thi. Bước hai, hệ thống ghi nhận thí sinh đã hoàn tất lệ phí thi từ cổng thu phí.

Bước ba, hệ thống phát hành phiếu báo danh có số báo danh chính thức. Quy tắc nghiệp vụ đặt ra hai ràng buộc rõ ràng: phiếu báo danh chỉ được phát hành khi hồ sơ đang ở trạng thái đã xác nhận lệ phí, và thí sinh chỉ được huỷ hồ sơ khi phiếu báo danh chưa được cấp.

### Bảng chuyển trạng thái hợp lệ

Để máy chủ kiểm soát đúng quy trình, toàn bộ các chuyển đổi hợp lệ của một hồ sơ dự thi được định nghĩa thành bảng sau:

| Trạng thái hiện tại                     | Hành động yêu cầu        | Điều kiện tiên quyết ở máy chủ                                             | Trạng thái kế tiếp      |
| --------------------------------------- | ------------------------ | -------------------------------------------------------------------------- | ----------------------- |
| `(Chưa có hồ sơ)`                       | Tạo hồ sơ và chọn môn    | Thí sinh đã đăng nhập và kỳ thi đang trong thời gian mở đăng ký.           | `Đã chọn môn`           |
| `Đã chọn môn`                           | Xác nhận hoàn tất lệ phí | Hồ sơ thuộc thí sinh và có xác nhận thu phí hợp lệ từ hệ thống thanh toán. | `Đã xác nhận lệ phí`    |
| `Đã xác nhận lệ phí`                    | Phát hành phiếu báo danh | Hồ sơ thuộc thí sinh và cột trạng thái trong cơ sở dữ liệu khớp đúng.      | `Đã cấp phiếu báo danh` |
| `Đã chọn môn` hoặc `Đã xác nhận lệ phí` | Huỷ đăng ký thi          | Hồ sơ thuộc thí sinh và chưa chuyển sang trạng thái đã cấp phiếu.          | `Đã huỷ`                |

Mọi cặp chuyển trạng thái không có tên trong bảng trên đều mặc định bị máy chủ từ chối.

### Sơ đồ trạng thái hợp lệ và đường bỏ bước

Sơ đồ dưới đây cho thấy ranh giới giữa các đường chuyển được thiết kế và đường nhảy bước bất hợp lệ khi máy chủ quên kiểm tra trạng thái hiện tại:

```text
[ Máy trạng thái hồ sơ đăng ký thi chứng chỉ ]

  (Khởi tạo)
      │
      ▼
  [ Đã chọn môn ] ──────────────────────────┐
      │                                     │ (Huỷ trước khi cấp phiếu)
      │ (Xác nhận thu phí hợp lệ)           ▼
      ▼                                 [ Đã huỷ ]
  [ Đã xác nhận lệ phí ] ───────────────────┘
      │
      │ (Phát hành phiếu báo danh)
      ▼
  [ Đã cấp phiếu báo danh ]  (Trạng thái kết thúc)


  Đường bỏ bước bất hợp lệ nếu máy chủ không kiểm tra trạng thái hiện tại:

  [ Đã chọn môn ] - - - - - - - - - - - - -> [ Đã cấp phiếu báo danh ]
                  (Nhảy thẳng qua bước xác nhận lệ phí)
```

### So sánh luồng thiếu kiểm tra và luồng an toàn ở máy chủ

Hai sơ đồ dưới đây đặt cạnh nhau cách máy chủ xử lý yêu cầu phát hành phiếu báo danh khi bỏ quên máy trạng thái và khi kiểm tra đầy đủ ở cơ sở dữ liệu:

```text
[ Luồng mắc lỗi bỏ bước: chỉ kiểm tra cục bộ, tin vào thứ tự giao diện ]

  Yêu cầu phát hành phiếu báo danh từ trình duyệt
    │
    ▼
  Máy chủ kiểm tra đăng nhập và xác nhận hồ sơ thuộc đúng thí sinh
    │
    ▼
  Máy chủ KHÔNG đọc cột trạng thái hiện tại trong cơ sở dữ liệu
    │
    ▼
  Cập nhật thẳng hồ sơ sang "Đã cấp phiếu báo danh" và sinh số báo danh
    => Thí sinh có phiếu báo danh dù hồ sơ mới chỉ ở trạng thái "Đã chọn môn"
```

```text
[ Luồng an toàn: kiểm tra trạng thái hiện tại ở cơ sở dữ liệu ]

  Yêu cầu phát hành phiếu báo danh từ trình duyệt
    │
    ▼
  Máy chủ kiểm tra đăng nhập và xác nhận hồ sơ thuộc đúng thí sinh
    │
    ▼
  Máy chủ đọc cột trạng thái hiện tại của hồ sơ từ cơ sở dữ liệu
    │
    ├── Trạng thái hiện tại KHÁC "Đã xác nhận lệ phí"
    │     => Từ chối yêu cầu, giữ nguyên trạng thái cũ của hồ sơ
    │
    └── Trạng thái hiện tại ĐÚNG BẰNG "Đã xác nhận lệ phí"
          => Chuyển trạng thái sang "Đã cấp phiếu báo danh" và cấp số báo danh
```

Trong luồng mắc lỗi, thí sinh đã đăng nhập hợp lệ và chỉ tác động lên chính hồ sơ của mình nên mọi lớp xác thực và kiểm tra chủ sở hữu đều vượt qua. Lỗ hổng chỉ phát sinh vì máy chủ không kiểm tra xem hồ sơ trong cơ sở dữ liệu có thực sự đang đứng ở trạng thái tiên quyết `Đã xác nhận lệ phí` hay không.

---

## 5. Những hiểu nhầm thường gặp và điều không nên làm

Hiểu rõ các thiết kế sai phổ biến giúp bạn tránh tạo ra lỗ hổng bỏ bước khi xây dựng các quy trình nhiều bước.

- **Không dùng giao diện nhiều bước hoặc ẩn nút để thay cho kiểm tra thứ tự ở máy chủ.** Việc ẩn màn hình bước ba hay vô hiệu hoá nút bấm chỉ tác động lên trình duyệt của người dùng. Máy chủ vẫn có thể nhận trực tiếp yêu cầu của bước ba bất cứ lúc nào nếu không tự kiểm tra trạng thái trong cơ sở dữ liệu.
- **Không tin vào trạng thái hoặc số bước do trình duyệt tự gửi lên.** Nếu máy chủ dựa vào một trường đánh dấu trong yêu cầu HTTP để tin rằng bước hai đã hoàn tất, ranh giới tin cậy đã bị phá vỡ. Trạng thái hiện tại của bản ghi luôn phải được máy chủ đọc lại trực tiếp từ cơ sở dữ liệu phía máy chủ.
- **Không cho rằng kiểm tra đăng nhập và chủ sở hữu là đã đủ an toàn cho quy trình.** Xác thực và phân quyền chỉ xác nhận đúng danh tính người gọi và quyền sở hữu đối tượng. Chúng không thay thế bước đối chiếu điều kiện tiên quyết trong bảng chuyển trạng thái.
- **Không chỉ chặn nhảy cóc xuôi mà bỏ quên chuyển trạng thái ngược hoặc gọi lặp lại.** Một máy trạng thái đầy đủ cần ngăn bản ghi ở trạng thái kết thúc quay ngược về bước sửa đổi trước đó, chẳng hạn hồ sơ đã cấp phiếu báo danh không thể tự đổi môn thi. Bên cạnh đó, mỗi chuyển trạng thái cần được kiểm tra nhất quán để việc gửi lặp lại cùng một yêu cầu không gây ra tác dụng phụ nhiều lần.
- **Không phụ thuộc vào công cụ quét tự động để tìm lỗi bỏ bước.** Công cụ quét có thể phát hiện tốt nhiều lỗi kỹ thuật theo mẫu chung, nhưng không hiểu ý nghĩa các bước nghiệp vụ riêng của từng ứng dụng. Bảng chuyển trạng thái hợp lệ cần được thiết kế rõ ngay từ đầu và kiểm thử trực tiếp cho cả các đường chuyển bị cấm.

---

## 6. Tóm tắt và bước tiếp theo

Bạn có thể ghi nhớ nguyên lý của luồng nghiệp vụ và lỗi bỏ bước qua bốn điểm cốt lõi sau:

1. **Máy trạng thái và trạng thái hợp lệ:** quy trình nhiều bước cần được mô hình hoá bằng tập trạng thái rõ ràng, trạng thái ban đầu, trạng thái kết thúc và bảng chuyển trạng thái hợp lệ kèm điều kiện tiên quyết.
2. **Nguyên nhân lỗi bỏ bước:** lỗ hổng xảy ra khi ứng dụng chỉ kiểm soát thứ tự bằng giao diện trình duyệt mà máy chủ không kiểm tra trạng thái hiện tại ở cơ sở dữ liệu trước khi chuyển sang trạng thái tiếp theo.
3. **Phân biệt với lỗi kỹ thuật:** lỗi bỏ bước thuộc nhóm lỗi logic nghiệp vụ, nơi từng yêu cầu đơn lẻ có thể hợp lệ hoàn toàn về kỹ thuật nhưng tổng thể quy trình lại vi phạm quy tắc nghiệp vụ.
4. **Ranh giới bảo vệ ở máy chủ:** máy chủ phải tự đọc trạng thái hiện tại từ cơ sở dữ liệu và đối chiếu bảng chuyển trạng thái hợp lệ cho mọi thao tác làm thay đổi tiến trình nghiệp vụ.

Ở bài cuối cùng của Chương 1, bạn sẽ tìm hiểu **cách phòng tránh từng loại lỗ hổng** đã học — từ vượt quyền dọc, vượt quyền ngang và IDOR, gán thuộc tính hàng loạt cho tới bỏ bước trong luồng nghiệp vụ — kèm các đoạn mã bảo vệ chuẩn ở phía máy chủ.
