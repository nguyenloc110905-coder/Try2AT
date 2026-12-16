# Gán thuộc tính hàng loạt là gì

> Tài liệu nguyên lý mức `L0` thuộc Chương 1 dành cho người học mới bắt đầu.
>
> Bài này giải thích cơ chế hình thành lỗ hổng gán thuộc tính hàng loạt (Mass Assignment), lý do các khung làm việc hiện đại dễ khiến lập trình viên vô tình mắc phải và cách phân tách rõ ranh giới giữa dữ liệu người dùng được phép sửa với dữ liệu do hệ thống quản lý.

---

## 1. Gán thuộc tính hàng loạt là gì

Trong ứng dụng web, mỗi khi người dùng gửi một biểu mẫu hoặc gọi một chức năng cập nhật thông tin, trình duyệt gửi lên máy chủ một tập hợp các cặp tên trường và giá trị. Máy chủ cần đọc dữ liệu đó rồi cập nhật vào bản ghi tương ứng trong cơ sở dữ liệu.

**Gán thuộc tính hàng loạt** (tiếng Anh gọi là _Mass Assignment_, đôi khi gọi là _Over-posting_ hay _Auto-binding_) xảy ra khi máy chủ lấy toàn bộ tập dữ liệu nhận được từ yêu cầu HTTP và gán thẳng vào các thuộc tính của đối tượng dữ liệu mà không lọc trước. Thay vì chỉ chọn đích danh những trường thuộc quyền chỉnh sửa của người gọi, mã nguồn để máy chủ tự động khớp mọi tên trường trùng với mô hình lưu trữ.

Vấn đề phát sinh khi yêu cầu HTTP chứa thêm những tên trường không hề xuất hiện trên biểu mẫu hiển thị. Nếu các trường bổ sung đó trùng tên với thuộc tính nhạy cảm trong mô hình dữ liệu, máy chủ sẽ vô tình ghi đè chúng trong cùng một thao tác lưu.

Nói cách khác, lỗ hổng này không bắt nguồn từ việc thiếu đăng nhập. Nó bắt nguồn từ việc máy chủ tin rằng dữ liệu gửi lên chỉ chứa đúng những ô nhập liệu mà giao diện đã vẽ ra.

---

## 2. Vì sao khung làm việc và ORM hiện đại dễ dính lỗi này

Gán thuộc tính hàng loạt xuất hiện rất phổ biến trong các ứng dụng web hiện đại không phải vì lập trình viên cố ý mở quyền. Nguyên nhân sâu xa nằm ở sự đánh đổi giữa tốc độ phát triển và mức độ kiểm soát dữ liệu trong thiết kế của nhiều khung làm việc (framework) và công cụ ánh xạ dữ liệu (ORM).

### Cơ chế tự động liên kết dữ liệu để giảm mã lặp

Một biểu mẫu thông thường có thể chứa mười hay hai mươi trường thông tin như họ tên, địa chỉ, số điện thoại và tuỳ chọn liên hệ. Nếu phải viết tay từng dòng gán từng trường một từ yêu cầu HTTP sang đối tượng dữ liệu, mã nguồn sẽ dài dòng và tốn công bảo trì.

Để giúp lập trình viên viết gọn hơn, nhiều khung làm việc web và ORM cung cấp sẵn cơ chế tự động liên kết dữ liệu (auto-binding) hoặc thao tác trải đối tượng (object spread). Chỉ với một dòng mã, toàn bộ khối `req.body` có thể được nạp thẳng vào hàm tạo mới hoặc hàm cập nhật của mô hình dữ liệu.

Cách viết ngắn gọn đó thường xuất hiện ngay trong tài liệu hướng dẫn nhanh hoặc mã mẫu khởi tạo dự án. Khi sao chép mẫu này vào ứng dụng thực tế mà không bổ sung bước lọc trường, lập trình viên đã vô tình mở cánh cửa cho việc ghi đè mọi thuộc tính có trong mô hình.

### Mô hình dữ liệu gom chung nhiều loại thuộc tính

Trong nhiều ứng dụng, một bảng dữ liệu duy nhất lưu đồng thời hai nhóm thông tin khác nhau trên cùng một bản ghi. Nhóm thứ nhất là thông tin hồ sơ cá nhân mà chủ tài khoản cần tự sửa thường xuyên. Nhóm thứ hai là các thuộc tính điều khiển nghiệp vụ và quyền hạn do hệ thống quản lý như trạng thái xác minh, hạn mức sử dụng hoặc cấp bậc truy cập.

Khi cả hai nhóm cùng nằm trong một mô hình và không có lớp trung gian tách biệt đầu vào gọi là **DTO** (_Data Transfer Object_, đối tượng truyền dữ liệu), hàm cập nhật không tự biết trường nào thuộc nhóm nào. Bất kỳ thuộc tính nào tồn tại trong mô hình đều có khả năng bị ghi đè nếu máy chủ không áp dụng một **danh sách trắng** (allowlist) rõ ràng.

### Lệch pha giữa mô hình dữ liệu và mã xử lý theo thời gian

Nhiều lỗ hổng gán thuộc tính hàng loạt không tồn tại ngay từ ngày đầu viết chức năng. Ở phiên bản đầu tiên, mô hình dữ liệu có thể chỉ gồm ba trường cơ bản và cả ba trường đều được phép chỉnh sửa, nên việc truyền thẳng dữ liệu đầu vào trông có vẻ vô hại.

Vài tháng sau, đội phát triển bổ sung thêm các cột mới vào cùng mô hình đó, chẳng hạn cột đánh dấu đã xác minh danh tính hoặc cột giới hạn hạn mức hàng tháng. Nếu không ai quay lại kiểm tra hàm cập nhật cũ vốn đang gán thẳng toàn bộ `req.body`, các cột nhạy cảm mới thêm sẽ lập tức trở thành mục tiêu có thể bị ghi đè.

```text
Tiện lợi của khung làm việc / ORM:
  Truyền thẳng req.body vào hàm cập nhật mô hình (ít mã lặp)
        +
Mô hình dữ liệu gom chung trường cá nhân và trường nội bộ
        +
Thiếu lớp DTO hoặc danh sách trắng trường được phép ghi
        =
Mọi thuộc tính nhạy cảm trong mô hình đều có nguy cơ bị ghi đè
```

---

## 3. Phân biệt trường người dùng được sửa và trường hệ thống quản lý

Để ngăn chặn gán thuộc tính hàng loạt từ bước thiết kế, bạn cần tập thói quen phân loại mọi thuộc tính của một thực thể thành hai nhóm tách biệt trước khi viết chức năng cập nhật.

| Tiêu chí            | Trường người dùng được phép sửa                                 | Trường do hệ thống quản lý                                                |
| ------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Nguồn gốc thay đổi  | Chủ tài khoản tự nhập trực tiếp qua biểu mẫu hoặc API công khai | Chỉ thay đổi qua quy trình nghiệp vụ nội bộ hoặc thao tác có đặc quyền    |
| Mục đích sử dụng    | Phản ánh thông tin cá nhân và tuỳ chọn hiển thị                 | Quyết định quyền truy cập, trạng thái duyệt, hạn mức hoặc dữ liệu kế toán |
| Ví dụ điển hình     | Tên hiển thị, tiểu sử ngắn, ảnh đại diện, thành phố sinh sống   | Trạng thái xác minh, hạn mức sử dụng, cấp bậc quyền hạn, ngày kích hoạt   |
| Mức tin cậy đầu vào | Cho phép nhận từ yêu cầu HTTP sau khi kiểm tra định dạng        | Không bao giờ nhận trực tiếp từ biểu mẫu hồ sơ thông thường               |

Sự phân tách này không phải là một danh sách cố định dùng chung cho cả hệ thống mà phải gắn với từng chức năng cụ thể. Một trường như trạng thái xác minh hoàn toàn bị khoá ở chức năng tự sửa hồ sơ cá nhân, nhưng lại có thể nằm trong danh sách trắng của một chức năng xét duyệt riêng dành cho người phụ trách có quyền phù hợp.

Nguyên tắc cốt lõi cần nhớ luôn nhất quán với các bài trước trong Chương 1: giao diện chỉ là nơi gợi ý cấu trúc biểu mẫu, còn máy chủ mới là nơi quyết định chính xác những trường nào được phép đi vào cơ sở dữ liệu.

---

## 4. Ví dụ minh hoạ: biểu mẫu hồ sơ thành viên câu lạc bộ

Để hình dung rõ sự chênh lệch giữa giao diện hiển thị và mô hình dữ liệu ở máy chủ, bạn hãy xét một ứng dụng quản lý câu lạc bộ đọc sách trực tuyến.

Trên màn hình **Chỉnh sửa hồ sơ cá nhân**, câu lạc bộ chỉ hiển thị ba ô nhập liệu cho thành viên:

- Tên hiển thị.
- Thể loại sách yêu thích.
- Thành phố sinh sống.

Tuy nhiên, trong cơ sở dữ liệu ở máy chủ, bảng lưu hồ sơ thành viên chứa nhiều thuộc tính hơn những gì hiển thị trên màn hình. Ngoài ba trường cá nhân kể trên, bản ghi thành viên còn lưu thêm ba trường do hệ thống quản lý:

- Trạng thái xác minh thành viên (chỉ bật sau khi ban điều hành đối chiếu thẻ thư viện).
- Hạn mức mượn tài liệu tối đa mỗi tháng (mặc định là ba cuốn cho thành viên mới).
- Cấp bậc trong câu lạc bộ (thành viên thường hay thành viên ban điều hành).

Hãy so sánh hai cách máy chủ xử lý cùng một yêu cầu cập nhật hồ sơ từ tài khoản đã đăng nhập.

```text
[ Luồng dính lỗi: gán thẳng khối dữ liệu đầu vào ]

  Yêu cầu cập nhật hồ sơ từ trình duyệt (vùng không tin cậy)
    │
    ▼
  Hàm xử lý ở máy chủ nhận nguyên khối req.body
    │
    ▼
  Truyền thẳng req.body vào lệnh cập nhật bản ghi thành viên của ORM
    │
    ▼
  ORM tự khớp mọi tên trường tồn tại trong bảng dữ liệu
    => Nếu dữ liệu gửi lên chứa thêm tên trường trạng thái xác minh,
       hạn mức mượn hoặc cấp bậc, bản ghi bị ghi đè ngoài ý muốn
```

```text
[ Luồng an toàn: lọc qua lớp DTO và danh sách trắng ]

  Yêu cầu cập nhật hồ sơ từ trình duyệt (vùng không tin cậy)
    │
    ▼
  Lớp kiểm tra đầu vào chỉ trích xuất đúng ba trường thuộc danh sách trắng:
  [tên hiển thị, thể loại sách yêu thích, thành phố sinh sống]
    │
    ▼
  Mọi trường nằm ngoài danh sách trắng bị loại bỏ hoặc từ chối ngay
    │
    ▼
  Chỉ đối tượng DTO sạch mới được đưa vào lệnh cập nhật của ORM
    => Các trường do hệ thống quản lý luôn giữ nguyên giá trị cũ
```

Điểm mấu chốt trong ví dụ này nằm ở ranh giới giữa lớp tiếp nhận yêu cầu và lớp lưu trữ. Thành viên đã đăng nhập hợp lệ và thực sự có quyền sửa hồ sơ của chính mình, nên bước xác thực và kiểm tra chủ sở hữu đều đạt. Lỗ hổng chỉ phát sinh vì máy chủ không giới hạn tập thuộc tính được phép thay đổi trong thao tác cập nhật đó.

---

## 5. Những hiểu nhầm thường gặp và điều không nên làm

Nhận diện đúng các quan niệm sai giúp bạn tránh áp dụng những biện pháp không giải quyết được gốc rễ của gán thuộc tính hàng loạt.

- **Không tin rằng ẩn ô nhập liệu trên giao diện là đã khoá được thuộc tính.** Các thuộc tính HTML như trường ẩn hoặc ô chỉ đọc chỉ mang tính hiển thị trên trình duyệt, không ngăn được việc gửi thêm trường mới trong yêu cầu HTTP tới máy chủ.
- **Không dùng danh sách đen để chặn vài trường nhạy cảm.** Danh sách đen yêu cầu lập trình viên phải nhớ cập nhật mỗi khi bảng dữ liệu có thêm cột nội bộ mới, nên rất dễ bỏ sót theo thời gian. Danh sách trắng an toàn hơn vì mọi trường không được khai báo rõ ràng đều mặc định bị chặn.
- **Không dùng chung một đối tượng mô hình cơ sở dữ liệu làm kiểu dữ liệu đầu vào của API.** Việc tách riêng lớp DTO cho từng chức năng cập nhật giúp nhìn rõ ngay tập thuộc tính nào được phép nhận từ bên ngoài và tránh phụ thuộc vào cấu trúc nội bộ của bảng dữ liệu.
- **Không cho rằng gán thuộc tính hàng loạt chỉ liên quan tới việc nâng cấp quyền hạn.** Nhiều sự cố thực tế tác động vào trạng thái xác minh, hạn mức tài nguyên, thông tin kích hoạt hoặc các dấu hiệu nghiệp vụ quan trọng khác dù vai trò tài khoản không hề thay đổi.
- **Không nhầm lẫn việc kiểm tra định dạng từng trường với việc lọc trường dư thừa.** Nếu bộ kiểm tra đầu vào chỉ xác nhận tên hiển thị hợp lệ nhưng vẫn cho đi qua nguyên vẹn các thuộc tính không nằm trong khai báo, lớp lưu trữ phía sau vẫn có thể bị ghi đè.

---

## 6. Tóm tắt và bước tiếp theo

Bạn có thể ghi nhớ nguyên lý của gán thuộc tính hàng loạt qua bốn điểm cốt lõi sau:

1. **Bản chất của lỗ hổng:** gán thuộc tính hàng loạt xảy ra khi máy chủ tự động ánh xạ toàn bộ dữ liệu từ yêu cầu HTTP vào mô hình lưu trữ mà không lọc theo danh sách trắng các trường được phép sửa.
2. **Vì sao khung làm việc dễ dính:** cơ chế tự động liên kết dữ liệu (auto-binding) và truyền thẳng `req.body` giúp giảm mã lặp, nhưng lại vô tình mở quyền ghi vào các trường nội bộ nằm chung trong mô hình dữ liệu.
3. **Phân tách hai nhóm thuộc tính:** luôn phân biệt rõ trường người dùng tự sửa với trường do hệ thống quản lý, đồng thời thiết lập danh sách trắng riêng theo từng chức năng cụ thể.
4. **Ranh giới bảo vệ ở máy chủ:** ẩn trường trên giao diện hay dùng danh sách đen đều không bền vững; lớp DTO và danh sách trắng tại máy chủ mới là hàng rào tin cậy.

Ở bài tiếp theo trong Chương 1, bạn sẽ tìm hiểu **luồng nghiệp vụ và chỗ bỏ bước** — dạng lỗ hổng phát sinh khi từng yêu cầu đơn lẻ đều có vẻ hợp lệ nhưng máy chủ không kiểm tra trình tự trạng thái giữa các bước.
