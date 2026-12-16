# Nguyên lý chung của tiêm dữ liệu

> Tài liệu nguyên lý mức `L0` thuộc Chương 3 dành cho người học.
>
> Bài viết này chốt một nguyên lý gốc duy nhất cho toàn bộ nhóm lỗ hổng tiêm dữ liệu, làm khung tư duy chung trước khi bạn đi vào từng biểu hiện cụ thể trong chương.

---

## 1. Mở đầu từ phiếu yêu cầu gửi nhà kho

Hãy hình dung một doanh nghiệp dùng phiếu yêu cầu bằng văn bản để bộ phận bán hàng gửi xuống nhà kho. Trên phiếu có sẵn dòng chỉ thị cố định là "Xuất kho mặt hàng có tên sau:" kèm một ô trống để điền tên sản phẩm.

Khi người điền phiếu chỉ ghi một tên hàng bình thường, nhân viên kho đọc đúng ý định và xuất đúng một món hàng. Nhưng nếu người điền viết xen thêm câu chỉ thị mới ngay trong ô tên hàng, chẳng hạn yêu cầu mở thêm khu lưu trữ khác, nhân viên kho đọc liền mạch cả phiếu có thể hiểu phần chữ điền thêm là mệnh lệnh hợp lệ và làm theo.

Vấn đề không nằm ở việc nhân viên kho tự ý phá vỡ quy trình. Vấn đề nằm ở chỗ phiếu yêu cầu đã đặt **mệnh lệnh** và **dữ liệu điền thêm** trên cùng một dòng văn bản mà không có ranh giới tách biệt.

---

## 2. Ranh giới giữa dữ liệu và mã hoặc chỉ thị

Trong ứng dụng web, máy chủ hiếm khi tự xử lý mọi tác vụ một mình mà thường gửi yêu cầu tới một thành phần thông dịch phía sau. Thành phần này có thể là hệ quản trị cơ sở dữ liệu, bộ dựng giao diện template hoặc trình diễn giải lệnh của hệ điều hành.

Mọi thông điệp gửi tới trình thông dịch đều gồm hai thành phần mang bản chất khác nhau:

- **Mã hoặc chỉ thị (code/control):** khung cấu trúc do lập trình viên định sẵn, quy định hành động nào được thực thi, phạm vi tác động và thứ tự xử lý.
- **Dữ liệu (data):** giá trị biến thiên đến từ bên ngoài như nội dung người dùng nhập, tham số đường dẫn hoặc trường trong biểu mẫu, chỉ đóng vai trò giá trị bị động để khung lệnh xử lý.

Lỗ hổng **tiêm dữ liệu (injection)** xuất hiện khi ứng dụng ghép trực tiếp dữ liệu không tin cậy vào chung một kênh với mã hoặc chỉ thị trước khi chuyển cho trình thông dịch.

Ở thời điểm nhận thông điệp, trình thông dịch chỉ nhìn thấy một chuỗi hoặc một cấu trúc duy nhất đã gộp lại. Nó không có cơ chế nào để tự đoán phần nào do lập trình viên viết sẵn và phần nào vừa được chèn thêm từ yêu cầu bên ngoài.

Nếu đầu vào chứa ký tự cú pháp hoặc cấu trúc mà trình thông dịch hiểu là lệnh hay toán tử, ranh giới giữa hai phần lập tức bị phá vỡ. Khi đó, dữ liệu bị động biến thành mã hoặc chỉ thị thực thi và làm thay đổi hành vi dự kiến của máy chủ.

---

## 3. Mô hình bốn mắt xích của một điểm tiêm

Dù ứng dụng viết bằng ngôn ngữ nào và kết nối tới hệ thống nào phía sau, một điểm tiêm dữ liệu luôn hình thành qua bốn mắt xích nối tiếp nhau.

1. **Nguồn đầu vào bên ngoài:** giá trị đi vào từ vùng không tin cậy như tham số đường dẫn, thân yêu cầu HTTP, tiêu đề HTTP hoặc dữ liệu người dùng gửi lên.
2. **Thao tác trộn kênh:** ứng dụng nối thẳng chuỗi đầu vào vào khung lệnh hoặc đưa trực tiếp cấu trúc đối tượng từ yêu cầu vào bộ lọc mà không tách biệt vai trò dữ liệu.
3. **Trình thông dịch đích:** thành phần phía máy chủ tiếp nhận thông điệp đã trộn, phân tích cú pháp theo ngôn ngữ riêng của nó và thực thi toàn bộ cấu trúc vừa phân tích được.
4. **Hệ quả thực thi ngoài ý định:** cấu trúc lệnh bị biến đổi so với thiết kế ban đầu, dẫn tới đọc dữ liệu ngoài phạm vi, sửa đổi trạng thái trái phép hoặc thực thi mã dưới quyền của tiến trình máy chủ.

Hai sơ đồ dưới đây đối chiếu luồng bị trộn kênh với luồng giữ tách biệt ranh giới giữa mã và dữ liệu:

```text
Luồng ghép chung một kênh (mất ranh giới):

[Khung lệnh cố định] + [Dữ liệu không tin cậy]
                   │
                   ▼  (nối chuỗi hoặc gộp thẳng cấu trúc)
       [Thông điệp đã bị trộn lẫn]
                   │
                   ▼
         [Trình thông dịch đích]
                   │
                   ▼
Dữ liệu có thể bị diễn giải thành lệnh hoặc toán tử mới
```

```text
Luồng tách riêng kênh mã và kênh dữ liệu (giữ ranh giới):

[Khung lệnh cố định]            [Tham số riêng biệt]
     (kênh mã)                      (kênh dữ liệu)
         │                                │
         └──────────────┐  ┌──────────────┘
                        ▼  ▼
               [Trình thông dịch đích]
                          │
                          ▼
   Thực thi đúng khung lệnh; dữ liệu luôn là giá trị bị động
```

Ở luồng đầu tiên, trình thông dịch phải phân tích một thông điệp hợp nhất nên đầu vào có thể viết lại cấu trúc lệnh ngay trong bước phân tích. Ở luồng thứ hai, khung lệnh được cố định trước khi gắn giá trị tham số, nên dữ liệu chỉ được dùng làm giá trị so khớp hoặc hiển thị thuần tuý.

---

## 4. Một nguyên lý, bốn biểu hiện trong Chương 3

Bạn không cần học thuộc bốn lỗ hổng tiêm dữ liệu trong Chương 3 như bốn lỗi độc lập. Cả bốn biểu hiện đều lặp lại đúng một nguyên lý trộn dữ liệu với mã hoặc chỉ thị, chỉ khác ở trình thông dịch đích và định dạng khung lệnh.

### Tiêm vào truy vấn SQL (kho quan hệ)

Khi làm việc với cơ sở dữ liệu quan hệ, ứng dụng gửi câu truy vấn dưới dạng chuỗi cú pháp SQL tới trình phân tích SQL. Khung lệnh quy định hành động truy xuất cùng các mệnh đề điều kiện, còn dữ liệu chỉ là giá trị dùng để đối chiếu.

Nếu ứng dụng nối trực tiếp chuỗi đầu vào vào câu lệnh SQL, trình phân tích nhận về một chuỗi duy nhất đã bị trộn. Đầu vào lúc này có thể thay đổi điều kiện lọc hoặc cấu trúc truy vấn để đọc hay sửa dữ liệu ngoài phạm vi cho phép.

### Tiêm vào truy vấn NoSQL (kho phi quan hệ)

Nhiều kho dữ liệu phi quan hệ không dùng chuỗi SQL mà biểu diễn truy vấn bằng cấu trúc đối tượng như tài liệu JSON. Không ít lập trình viên lầm tưởng tránh nối chuỗi văn bản là hết rủi ro tiêm dữ liệu, nhưng ranh giới giữa dữ liệu và chỉ thị vẫn tồn tại bên trong cấu trúc đối tượng.

Trong bộ lọc của kho phi quan hệ, các toán tử điều kiện đóng vai trò chỉ thị, còn giá trị đối chiếu mới là dữ liệu. Khi ứng dụng truyền thẳng đối tượng nhận từ yêu cầu HTTP vào bộ lọc mà không kiểm tra kiểu giá trị đơn, đầu vào mang cấu trúc toán tử sẽ bị trình xử lý truy vấn thực thi như một điều kiện logic mới.

### Tiêm vào template phía máy chủ (SSTI)

Template engine phía máy chủ kết hợp khung giao diện hoặc tài liệu cố định với dữ liệu động trước khi trả kết quả về trình duyệt. Trong cách dùng đúng, khung mẫu chứa cấu trúc hiển thị là mã, còn thông tin như tên người nhận là dữ liệu truyền vào biến đặt chỗ cố định.

Điểm gãy xảy ra khi ứng dụng ghép trực tiếp đầu vào từ bên ngoài vào chuỗi mã nguồn template trước khi biên dịch. Khi đó, template engine hiểu đầu vào là mã mẫu cần đánh giá, có thể dẫn tới lộ thông tin nội bộ hoặc thực thi mã ngay trên máy chủ.

### Tiêm vào lệnh hệ thống (OS Command Injection)

Một số tính năng cần gọi chương trình tiện ích của hệ điều hành để thực hiện tác vụ hạ tầng như kiểm tra kết nối mạng hay xử lý tệp. Khi ứng dụng nối đầu vào vào dòng lệnh rồi chuyển qua shell, tên chương trình và tham số đi chung trên một kênh chuỗi duy nhất.

Shell chịu trách nhiệm tách lệnh, mở rộng biến và điều hướng luồng vào ra trên toàn bộ chuỗi nhận được. Vì shell không phân biệt đâu là phần cố định và đâu là dữ liệu người dùng gửi lên, đầu vào có thể bị diễn giải thành tham số phụ hoặc lệnh hệ thống mới chạy dưới quyền của máy chủ.

### Bảng ánh xạ thống nhất cho bốn loại tiêm

| Loại tiêm             | Trình thông dịch              | Cấu trúc lệnh (mã / chỉ thị)                    | Dữ liệu đầu vào                                  | Hậu quả khi mất ranh giới                                                | Cơ chế tách kênh dữ liệu và mã                                                     |
| --------------------- | ----------------------------- | ----------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| Truy vấn SQL          | Trình phân tích SQL           | Chuỗi câu lệnh truy vấn và mệnh đề điều kiện    | Giá trị tìm kiếm, mã định danh, từ khoá lọc      | Đọc dữ liệu ngoài phạm vi, sửa hoặc xoá bản ghi trái phép                | Dùng truy vấn tham số hoá hoặc câu lệnh chuẩn bị sẵn                               |
| Truy vấn NoSQL        | Bộ xử lý truy vấn phi quan hệ | Cấu trúc đối tượng lọc và các toán tử điều kiện | Giá trị vô hướng (chuỗi, số, boolean) để so khớp | Bỏ qua điều kiện kiểm tra, truy xuất bản ghi ngoài quyền hạn             | Kiểm tra lược đồ kiểu dữ liệu chặt, chỉ nhận giá trị đơn vào trường đối chiếu      |
| Template phía máy chủ | Template engine               | Chuỗi mã mẫu và biểu thức dựng giao diện        | Nội dung động như tên hiển thị, tiêu đề, mô tả   | Đọc dữ liệu ngữ cảnh máy chủ, có thể leo thang thành thực thi mã         | Giữ mã mẫu cố định trong nguồn tin cậy, chỉ truyền đầu vào qua biến đặt chỗ        |
| Lệnh hệ thống         | Shell hệ điều hành            | Dòng lệnh gọi chương trình và các cờ điều khiển | Đối số nghiệp vụ như tên miền, tên tệp cần xử lý | Chạy thêm tham số ngoài ý muốn hoặc thực thi lệnh hệ điều hành trái phép | Ưu tiên thư viện gốc; nếu phải gọi ngoài thì tắt shell và truyền mảng đối số riêng |

---

## 5. Vì sao danh sách đen thường thất bại so với tách kênh

Khi phát hiện rủi ro tiêm dữ liệu, phản xạ phổ biến là tạo một **danh sách đen (blocklist)** liệt kê các ký tự hoặc từ khoá bị coi là nguy hiểm rồi chặn hoặc xoá trước khi ghép lệnh. Cách làm này thường thất bại vì nó không giải quyết nguyên nhân gốc của lỗ hổng.

Danh sách đen vẫn để mã và dữ liệu đi chung một kênh tới trình thông dịch. Độ an toàn của hệ thống lúc đó phụ thuộc hoàn toàn vào việc lập trình viên có liệt kê hết mọi cách trình thông dịch diễn giải cú pháp hay không.

Có bốn lý do ở mức nguyên lý khiến danh sách đen khó đứng vững trong thực tế:

- **Ngữ pháp trình thông dịch rất phong phú:** cùng một tác động có thể diễn đạt qua nhiều dạng cú pháp, phép mã hoá hoặc cấu trúc đối tượng khác nhau, nên danh sách cấm luôn có nguy cơ bỏ sót.
- **Rủi ro phụ thuộc ngữ cảnh đặt dữ liệu:** cùng một chuỗi ký tự khi nằm trong dấu nháy văn bản, nằm ở vị trí giá trị số, nằm trong bộ lọc đối tượng hay trong dòng lệnh shell sẽ chịu các quy tắc phân tích khác nhau.
- **Dễ cản trở dữ liệu hợp lệ:** việc cấm rộng tay các ký tự hoặc từ thông dụng dễ làm hỏng tên riêng, đoạn mô tả hay dữ liệu nghiệp vụ hoàn toàn bình thường của người dùng.
- **Lệch nhịp khi nâng cấp hệ thống:** khi cập nhật phiên bản cơ sở dữ liệu, thư viện hay môi trường chạy, trình thông dịch có thể bổ sung cú pháp mới mà danh sách đen cũ chưa tính tới.

Ngược lại, **truy vấn tham số hoá và cơ chế tách kênh** loại bỏ điểm gãy ngay tại gốc. Cấu trúc lệnh được chốt riêng trước khi gắn dữ liệu, nên mọi giá trị đi vào kênh tham số chỉ được trình thông dịch đọc như dữ liệu thuần tuý bất kể nội dung bên trong ra sao.

Khi cần siết thêm yêu cầu nghiệp vụ ở đầu vào, biện pháp đi kèm hiệu quả là **danh sách trắng (allowlist)** chỉ chấp nhận đúng kiểu dữ liệu, độ dài và định dạng hợp lệ thay vì cố đoán mọi chuỗi xấu cần cấm.

---

## 6. Tư duy nhận diện và những điều không nên làm

### Ba câu hỏi nhận diện theo nguyên lý

Hiểu vững ranh giới giữa dữ liệu và mã giúp bạn nhận ra nguy cơ tiêm dữ liệu ngay cả khi gặp một trình thông dịch hoặc công nghệ mới chưa từng học. Trước bất kỳ tính năng nào xử lý đầu vào phía máy chủ, bạn có thể đặt ba câu hỏi sau:

1. Dữ liệu từ bên ngoài đang đi tới trình thông dịch hay bộ phân tích cú pháp nào phía máy chủ?
2. Ứng dụng đang trộn dữ liệu đó vào chung chuỗi hoặc cấu trúc lệnh, hay truyền riêng qua kênh tham số cố định?
3. Nếu đầu vào mang ký tự cú pháp hoặc kiểu dữ liệu ngoài dự kiến, trình thông dịch có thể thay đổi cấu trúc thực thi hay không?

### Những hiểu nhầm thường gặp và điều không nên làm

Biết rõ các cách vá sai giúp bạn tránh xây dựng hàng rào bảo vệ chỉ tạo cảm giác an toàn giả tạo.

- **Không dùng danh sách đen từ khoá hoặc ký tự làm lớp bảo vệ chính.** Danh sách đen giữ nguyên kênh bị trộn và rất dễ bỏ sót khi trình thông dịch có nhiều biến thể cú pháp.
- **Không tự viết hàm thoát ký tự thủ công thay cho cơ chế tách kênh chuẩn.** Tự xử lý chuỗi dễ sai lệch ngữ cảnh và dễ vỡ khi ứng dụng đổi thư viện hoặc tầng mã hoá.
- **Không coi kho dữ liệu phi quan hệ là tự động miễn nhiễm tiêm dữ liệu.** Nếu ứng dụng bỏ qua kiểm tra kiểu dữ liệu và đưa thẳng đối tượng từ yêu cầu HTTP vào bộ lọc, ranh giới dữ liệu và toán tử vẫn bị phá vỡ.
- **Không chỉ kiểm tra định dạng ở phía trình duyệt rồi tin tưởng hoàn toàn ở máy chủ.** Phía trình duyệt nằm ngoài ranh giới tin cậy, nên mọi dữ liệu đi tới máy chủ đều phải được xử lý như đầu vào không tin cậy.

---

## 7. Tóm tắt và bước tiếp theo

Bạn có thể gói gọn nguyên lý chung của tiêm dữ liệu trong bốn ý chính sau:

1. Mọi lỗ hổng tiêm dữ liệu đều bắt nguồn từ cùng một điểm gãy: trộn **dữ liệu không tin cậy** vào chung kênh với **mã hoặc chỉ thị** trước khi gửi cho trình thông dịch.
2. Một điểm tiêm luôn đi qua bốn mắt xích: nguồn đầu vào bên ngoài, thao tác trộn kênh, trình thông dịch đích và hệ quả thay đổi cấu trúc thực thi.
3. Truy vấn SQL, truy vấn NoSQL, template phía máy chủ và lệnh hệ thống là bốn biểu hiện khác nhau của cùng một nguyên lý trên bốn trình thông dịch khác nhau.
4. Cách phòng tránh bền vững là **tách kênh dữ liệu và mã** kết hợp kiểm tra theo danh sách trắng, thay vì cố chặn từng mẫu xấu bằng danh sách đen.

Ở ba bài tiếp theo trong Chương 3, bạn sẽ áp dụng trực tiếp khung nguyên lý này cho từng nhóm biểu hiện cụ thể: tiêm vào truy vấn dữ liệu ở bài `02`, tiêm vào template phía máy chủ ở bài `03` và tiêm vào lệnh hệ thống ở bài `04`.
