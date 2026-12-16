# Tiêm vào truy vấn dữ liệu

> Tài liệu nguyên lý mức `L0` thuộc Chương 3 dành cho người học.
>
> Bài viết này áp dụng khung nguyên lý ở bài `01` cho cả hai nhóm cơ sở dữ liệu phổ biến là kho quan hệ và kho phi quan hệ, đồng thời chỉ ra các điểm mù thường gặp khi xử lý truy vấn.

---

## 1. Từ nguyên lý chung đến lớp truy vấn dữ liệu

Ở bài `01`, bạn đã thấy mọi lỗi tiêm dữ liệu đều bắt nguồn từ cùng một điểm gãy: ứng dụng trộn **dữ liệu không tin cậy** vào chung kênh với **mã hoặc chỉ thị** trước khi gửi tới trình thông dịch. Với lớp lưu trữ dữ liệu, trình thông dịch chính là bộ xử lý truy vấn của cơ sở dữ liệu.

Mỗi truy vấn đều gồm hai phần riêng biệt về vai trò. Khung truy vấn do lập trình viên định sẵn quy định thao tác cần thực hiện, nguồn dữ liệu và cấu trúc điều kiện lọc. Giá trị đến từ người dùng như mã tra cứu, từ khoá tìm kiếm hay tiêu chí lọc chỉ được phép đóng vai trò dữ liệu bị động.

Khi ranh giới này bị phá vỡ, cơ sở dữ liệu diễn giải một phần đầu vào thành mệnh đề hoặc toán tử điều kiện mới. Biểu hiện cụ thể khác nhau giữa kho quan hệ dùng chuỗi cú pháp SQL và kho phi quan hệ dùng cấu trúc đối tượng, nhưng nguyên lý gốc hoàn toàn giống nhau.

---

## 2. Tiêm vào truy vấn kho quan hệ (SQL)

### Cách trình phân tích SQL dựng cây cú pháp truy vấn

Cơ sở dữ liệu quan hệ tiếp nhận câu lệnh SQL dưới dạng chuỗi văn bản có cấu trúc chặt chẽ. Trước khi đọc hoặc ghi bản ghi, **trình phân tích SQL (SQL parser)** tách chuỗi đó thành các thành phần cú pháp như từ khoá lệnh, tên bảng, tên cột, toán tử logic và giá trị hằng.

Từ các thành phần này, trình phân tích dựng nên một **cây cú pháp truy vấn (query parse tree)**. Cây cú pháp quyết định chính xác câu lệnh sẽ kiểm tra điều kiện nào, lấy dữ liệu từ bảng nào và trả về phạm vi bản ghi nào.

### Điểm gãy khi nối chuỗi làm biến dạng cây cú pháp

Xét một ví dụ trung lập là **hệ thống tra cứu lịch tàu chạy theo mã tuyến**. Ứng dụng cần tìm các chuyến tàu khớp với mã tuyến mà người dùng nhập vào ô tìm kiếm.

Nếu ứng dụng ghép thẳng chuỗi đầu vào vào câu lệnh SQL, trình phân tích chỉ nhận về một chuỗi văn bản duy nhất đã bị trộn lẫn. Trong bước phân tích cú pháp, hệ quản trị cơ sở dữ liệu không biết đoạn nào do lập trình viên viết sẵn và đoạn nào vừa được chèn từ yêu cầu bên ngoài.

Nếu đầu vào chứa các ký tự đóng mở ngữ cảnh văn bản hoặc thành phần cú pháp SQL, dữ liệu bị động lập tức thoát khỏi vị trí giá trị hằng. Hậu quả là **cây cú pháp truy vấn bị biến dạng**: nhánh điều kiện lọc `WHERE` bị viết lại cấu trúc, bị mở rộng phạm vi hoặc nối thêm nhánh truy vấn ngoài ý định thiết kế ban đầu.

```text
Nối chuỗi trực tiếp (cây cú pháp bị biến dạng):

Khung SQL cố định:   SELECT ... FROM lich_tau WHERE ma_tuyen = '<đầu_vào>'
                                                                    ▲
                     [Đầu vào chứa ký tự cú pháp đi thẳng vào chuỗi]
                                          │
                                          ▼
         Trình phân tích SQL đọc toàn bộ chuỗi đã trộn
                                          │
                                          ▼
    Cây cú pháp bị thay đổi nhánh điều kiện so với thiết kế gốc
```

Ví dụ ở mức khái niệm cho thấy thao tác nối chuỗi đẩy dữ liệu và cú pháp vào chung một kênh:

```text
// Cách viết trộn kênh (dễ biến dạng cây cú pháp)
cauLenh = "SELECT gio_khoi_hanh, ga_den FROM lich_tau WHERE ma_tuyen = '" + maTuyen + "'"
```

Chỉ cần giá trị `maTuyen` làm thay đổi cấu trúc chuỗi truy vấn, trình phân tích SQL sẽ dựng ra một cây cú pháp khác hẳn câu lệnh mà lập trình viên dự định. Khi đó, ứng dụng có thể trả về dữ liệu ngoài phạm vi cho phép hoặc thực thi thao tác sai lệch trên bảng dữ liệu.

### Truy vấn tham số hoá và câu lệnh chuẩn bị sẵn

Để giữ nguyên ranh giới giữa mã và dữ liệu trong kho quan hệ, ứng dụng dùng **truy vấn tham số hoá (parameterized query)** hoặc **câu lệnh chuẩn bị sẵn (prepared statement)**. Cơ chế này tách quá trình xử lý truy vấn thành hai giai đoạn độc lập.

Ở giai đoạn thứ nhất, ứng dụng gửi khung câu lệnh SQL cố định với các **vị trí đặt chỗ (placeholder)** thay cho giá trị biến thiên. Trình phân tích SQL phân tích khung này và chốt cứng cây cú pháp truy vấn trước khi nhìn thấy bất kỳ dữ liệu nào từ người dùng.

Ở giai đoạn thứ hai, ứng dụng gửi giá trị đầu vào qua một kênh tham số riêng biệt. Cơ sở dữ liệu gắn giá trị đó trực tiếp vào đúng nút giá trị bị động trên cây cú pháp đã chốt và không bao giờ phân tích lại nội dung tham số như cú pháp SQL.

```text
Truy vấn tham số hoá (cây cú pháp được chốt cứng):

Giai đoạn 1 — Kênh cấu trúc (mã):
SELECT gio_khoi_hanh, ga_den FROM lich_tau WHERE ma_tuyen = ?
                       │
                       ▼
     Trình phân tích dựng và khoá cố định cây cú pháp

Giai đoạn 2 — Kênh tham số (dữ liệu):
[Giá trị maTuyen] ──▶ Gắn vào nút giá trị của vị trí đặt chỗ ?
                       │
                       ▼
  Cây cú pháp giữ nguyên; đầu vào luôn được so khớp như chuỗi thuần tuý
```

```text
// Cách viết tách kênh (giữ cố định cây cú pháp)
cauLenh = "SELECT gio_khoi_hanh, ga_den FROM lich_tau WHERE ma_tuyen = ?"
thucThi(cauLenh, [maTuyen])
```

Với cách viết tách kênh, dù đầu vào mang bất kỳ ký tự đặc biệt nào, hệ quản trị cơ sở dữ liệu vẫn chỉ so khớp nó như một chuỗi giá trị bình thường với cột `ma_tuyen`. Cây cú pháp không thể bị biến dạng vì bước phân tích cấu trúc đã khép lại từ trước.

---

## 3. Tiêm vào truy vấn kho phi quan hệ (NoSQL / kho tài liệu)

### Khi truy vấn là cấu trúc đối tượng thay vì chuỗi văn bản

Nhiều kho dữ liệu phi quan hệ, đặc biệt là nhóm **kho tài liệu (document store)**, không yêu cầu ứng dụng nối chuỗi văn bản như SQL. Thay vào đó, ứng dụng xây dựng bộ lọc truy vấn dưới dạng cấu trúc đối tượng giống tài liệu JSON để gửi tới bộ xử lý truy vấn.

Một đối tượng lọc hợp lệ thường ánh xạ tên trường sang giá trị cần so khớp, chẳng hạn tìm sách theo mã danh mục hoặc tên tác giả. Ngoài so khớp bằng thông thường, bộ xử lý truy vấn còn hỗ trợ các **toán tử điều kiện** lồng bên trong đối tượng để biểu diễn phép so sánh, phủ định hoặc kết hợp điều kiện.

Chính tại đây, ranh giới giữa mã và dữ liệu của bài `01` xuất hiện trở lại dưới một hình thức khác. Trong bộ lọc đối tượng, **tên trường** và **toán tử truy vấn** đóng vai trò chỉ thị điều khiển, còn **giá trị vô hướng** như chuỗi, số hoặc giá trị đúng sai mới là dữ liệu đối chiếu.

### Điểm gãy khi bỏ qua kiểm tra kiểu dữ liệu đầu vào

Xét ví dụ trung lập thứ hai là **hệ thống danh bạ thư viện tra cứu đầu sách bằng đối tượng lọc JSON**. Máy chủ tiếp nhận yêu cầu tìm sách theo mã danh mục từ thân yêu cầu JSON hoặc tham số truy vấn HTTP.

Nhiều khung ứng dụng web tự động giải mã thân JSON hoặc tham số truy vấn lồng nhau thành đối tượng gốc của ngôn ngữ lập trình. Lập trình viên thường giả định giá trị lấy từ trường đầu vào luôn là một chuỗi đơn như `"lich-su"` hoặc `"khoa-hoc"`.

Điểm gãy xảy ra khi ứng dụng đưa thẳng giá trị chưa kiểm tra kiểu dữ liệu đó vào bộ lọc của kho tài liệu. Nếu phía gửi không truyền chuỗi đơn mà gửi một **đối tượng JSON lồng toán tử truy vấn**, bộ xử lý truy vấn nhận đối tượng đó vào đúng vị trí điều kiện lọc và diễn giải nó như một chỉ thị logic mới thay vì một giá trị để so khớp bằng.

```text
Truyền thẳng đầu vào chưa kiểm tra kiểu (mất ranh giới trong đối tượng lọc):

Dữ liệu kỳ vọng (chuỗi đơn):
  { "ma_danh_muc": "khoa-hoc" }
         │
         ▼  So khớp bằng giá trị chuỗi thuần tuý

Dữ liệu thực tế không kiểm tra kiểu (đối tượng lồng toán tử):
  { "ma_danh_muc": { "<toan_tu_dieu_kien>": "<gia_tri>" } }
         │
         ▼  Bộ xử lý truy vấn diễn giải thành điều kiện logic mới
            thay vì so khớp giá trị đơn ban đầu
```

Luồng xử lý bị trộn kênh ở kho phi quan hệ nằm ngay ở bước bỏ qua xác thực kiểu:

```text
// Cách viết thiếu kiểm tra kiểu (đầu vào có thể là đối tượng lồng toán tử)
boLoc = { ma_danh_muc: req.body.maDanhMuc }
ketQua = khoSach.tim(boLoc)
```

Để khôi phục ranh giới giữa dữ liệu và chỉ thị điều kiện, ứng dụng phải **kiểm tra lược đồ và kiểu dữ liệu đầu vào** trước khi dựng bộ lọc. Khi ứng dụng khẳng định rõ `maDanhMuc` bắt buộc là kiểu chuỗi vô hướng (không phải đối tượng hay mảng) và từ chối mọi kiểu dữ liệu khác, đầu vào không thể đưa toán tử truy vấn lồng nhau vào bộ lọc.

```text
// Cách viết tách kênh bằng kiểm tra kiểu vô hướng
nếu (kiểu dữ liệu của req.body.maDanhMuc là chuỗi đơn):
  boLoc = { ma_danh_muc: req.body.maDanhMuc }
  ketQua = khoSach.tim(boLoc)
ngược lại:
  từ chối yêu cầu do sai kiểu dữ liệu
```

Lưu ý rằng việc bỏ qua bước kiểm tra kiểu trong kho phi quan hệ có bản chất y hệt việc nối chuỗi trong kho quan hệ. Cả hai đều để dữ liệu không tin cậy tự quyết định cấu trúc điều kiện thực thi của bộ xử lý truy vấn.

---

## 4. So sánh tiêm vào truy vấn kho quan hệ và kho phi quan hệ

Dù cú pháp và định dạng trao đổi hoàn toàn khác nhau, tiêm vào truy vấn SQL và tiêm vào truy vấn NoSQL đều là hai biểu hiện của cùng một nguyên lý gốc ở bài `01`. Bảng dưới đây đối chiếu hai nhóm kho dữ liệu theo năm tiêu chí cốt lõi.

| Tiêu chí                               | Kho quan hệ (SQL)                                                               | Kho phi quan hệ (NoSQL / kho tài liệu)                                                               |
| -------------------------------------- | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Định dạng khung truy vấn               | Chuỗi văn bản theo cú pháp SQL                                                  | Cấu trúc đối tượng hoặc tài liệu JSON                                                                |
| Trình thông dịch đích                  | Trình phân tích cú pháp SQL dựng cây cú pháp truy vấn                           | Bộ xử lý bộ lọc truy vấn của kho tài liệu                                                            |
| Điểm mất ranh giới dữ liệu với chỉ thị | Nối thẳng chuỗi đầu vào vào câu SQL khiến dữ liệu làm biến dạng cây cú pháp     | Truyền thẳng đối tượng đầu vào chứa toán tử truy vấn vào bộ lọc mà không kiểm tra kiểu dữ liệu       |
| Hệ quả thường gặp đối với dữ liệu      | Đọc bản ghi ngoài phạm vi, bỏ qua điều kiện lọc, sửa hoặc xoá dữ liệu trái phép | Bỏ qua điều kiện đối chiếu, truy xuất tài liệu ngoài phạm vi quyền hạn hoặc làm sai lệch kết quả lọc |
| Cơ chế giữ ranh giới                   | Truy vấn tham số hoá hoặc câu lệnh chuẩn bị sẵn                                 | Kiểm tra lược đồ và kiểu dữ liệu chặt, chỉ đưa giá trị vô hướng vào vị trí đối chiếu                 |

Điểm giống nhau quan trọng nhất là cả hai đều không thể bảo vệ bền vững bằng cách đoán từng mẫu chuỗi xấu. Điểm khác biệt nằm ở cách tách kênh: kho quan hệ cần khoá cố định cây cú pháp qua tham số hoá, còn kho phi quan hệ cần khoá chặt kiểu dữ liệu vô hướng để chặn đối tượng chứa toán tử xâm nhập vào bộ lọc.

---

## 5. Các điểm mù thường gặp khi xử lý truy vấn

Ngay cả khi đã nắm vững truy vấn tham số hoá và kiểm tra kiểu dữ liệu, nhiều ứng dụng vẫn để lọt lỗ hổng ở ba điểm mù phổ biến dưới đây.

### Thành phần cấu trúc không thể tham số hoá

Vị trí đặt chỗ trong truy vấn tham số hoá chỉ dùng cho **giá trị dữ liệu**, không áp dụng được cho **định danh cấu trúc** của câu lệnh SQL. Các thành phần như cột sắp xếp trong mệnh đề `ORDER BY`, hướng sắp xếp tăng hay giảm, tên bảng hoặc tên cột động đều thuộc cấu trúc của cây cú pháp.

Nếu bạn đặt dấu hỏi tham số vào sau `ORDER BY`, hệ quản trị cơ sở dữ liệu sẽ hiểu đó là một giá trị hằng thay vì tên cột cần sắp xếp. Trước trở ngại này, nhiều lập trình viên quay lại nối chuỗi trực tiếp cho phần tên cột hoặc hướng sắp xếp, vô tình mở lại đúng điểm gãy tiêm dữ liệu.

Cách xử lý đúng cho mọi thành phần cấu trúc động là ánh xạ đầu vào qua một **danh sách trắng (allowlist)** cố định khai báo sẵn trong mã nguồn máy chủ. Quay lại ví dụ hệ thống lịch tàu chạy, người dùng chỉ gửi một khoá lựa chọn ngắn, còn máy chủ tự ánh xạ sang tên cột và hướng sắp xếp cố định tương ứng:

```text
// Ánh xạ cấu trúc động bằng danh sách trắng cố định
bangCotHopLe = {
  "gio": "gio_khoi_hanh",
  "ga": "ga_den"
}
bangHuongHopLe = {
  "tang": "ASC",
  "giam": "DESC"
}

cotSapXep = bangCotHopLe[yeuCau.sapXepTheo] ?? "gio_khoi_hanh"
huongSapXep = bangHuongHopLe[yeuCau.thuTu] ?? "ASC"
// Chỉ ghép giá trị lấy từ bảng ánh xạ cố định, không bao giờ ghép trực tiếp chuỗi từ yêu cầu
```

Với danh sách trắng, mọi giá trị không nằm trong tập khoá định sẵn đều bị từ chối hoặc quay về giá trị mặc định an toàn. Không một ký tự nào từ yêu cầu bên ngoài có thể đi thẳng vào cấu trúc câu lệnh SQL.

### Lạm dụng biểu thức thô trong công cụ ánh xạ dữ liệu

Các thư viện ORM hoặc trình dựng truy vấn hiện đại thường dùng truy vấn tham số hoá theo mặc định cho các thao tác lọc cơ bản. Tuy nhiên, hầu hết thư viện vẫn cung cấp hàm viết biểu thức thô để phục vụ các truy vấn phức tạp.

Nếu lập trình viên ghép chuỗi đầu vào trực tiếp vào hàm biểu thức thô đó, toàn bộ lớp bảo vệ mặc định của thư viện bị vô hiệu hoá ngay tại dòng gọi hàm. Vì vậy, bạn luôn cần rà soát riêng các đoạn dùng truy vấn thô và đảm bảo mọi giá trị động vẫn đi qua tham số hoá.

### Hiểu nhầm rằng kho phi quan hệ tự động an toàn

Một quan niệm sai lầm rất phổ biến là cho rằng chuyển từ cơ sở dữ liệu SQL sang kho tài liệu NoSQL sẽ tự động loại bỏ lỗ hổng tiêm truy vấn. Thực tế, kho phi quan hệ chỉ thay đổi định dạng truyền tải từ chuỗi văn bản sang đối tượng cấu trúc.

Nếu bộ phân tích JSON hoặc bộ phân tích tham số đường dẫn cho phép biến đầu vào thành đối tượng lồng nhau mà ứng dụng không xác thực kiểu dữ liệu, lỗ hổng tiêm truy vấn vẫn hình thành trọn vẹn. Cú pháp truy vấn mới không bao giờ thay thế được nguyên tắc kiểm soát kiểu và tách bạch ranh giới dữ liệu.

---

## 6. Những điều không nên làm

Nhận diện sớm các cách xử lý sai giúp bạn tránh tạo ra những lớp kiểm tra rườm rà nhưng không chặn được nguyên nhân gốc.

- **Không nối chuỗi đầu vào vào câu SQL ở bất kỳ vị trí nào, kể cả mệnh đề `ORDER BY`, tên bảng hoặc tên cột.** Khi một phần cấu trúc không thể tham số hoá, hãy dùng danh sách trắng ánh xạ sang định danh cố định trong mã nguồn.
- **Không đưa thẳng trường lấy từ thân yêu cầu JSON hay tham số đường dẫn vào bộ lọc kho phi quan hệ khi chưa kiểm tra kiểu.** Luôn xác thực đầu vào đúng kiểu vô hướng mong đợi theo lược đồ trước khi xây dựng truy vấn.
- **Không dùng danh sách đen từ khoá hay tự viết hàm thay thế ký tự làm biện pháp phòng thủ chính.** Cách làm này vẫn giữ nguyên kênh trộn lẫn, dễ bỏ sót biến thể cú pháp và dễ làm hỏng dữ liệu hợp lệ của người dùng.
- **Không mặc định rằng dùng ORM hoặc chuyển sang kho phi quan hệ là tự động miễn nhiễm tiêm dữ liệu.** Điểm gãy vẫn xuất hiện ngay khi mã nguồn dùng truy vấn thô nối chuỗi hoặc bỏ qua bước kiểm tra kiểu đối tượng đầu vào.

---

## 7. Tóm tắt và bước tiếp theo

Bạn có thể tóm gọn nội dung bài học này trong bốn điểm chính sau:

1. Ở **kho quan hệ (SQL)**, nối chuỗi đầu vào làm biến dạng cây cú pháp truy vấn; **truy vấn tham số hoá** khắc phục tận gốc bằng cách chốt cứng cây cú pháp trước khi gắn giá trị dữ liệu.
2. Ở **kho phi quan hệ (NoSQL)**, đưa thẳng đầu vào JSON hoặc đối tượng chưa kiểm tra kiểu vào bộ lọc cho phép lồng toán tử truy vấn; cách phòng đúng là xác thực chặt kiểu dữ liệu vô hướng theo lược đồ.
3. Những thành phần thuộc cấu trúc câu lệnh như cột trong `ORDER BY`, hướng sắp xếp, tên bảng hoặc tên cột **không thể tham số hoá**, nên bắt buộc phải kiểm soát bằng **danh sách trắng** cố định.
4. Cả hai nhóm cơ sở dữ liệu đều quy về đúng nguyên lý chung ở bài `01`: luôn tách biệt kênh cấu trúc truy vấn khỏi kênh dữ liệu đầu vào.

Ở hai bài tiếp theo, bạn sẽ tiếp tục áp dụng cùng nguyên lý đó cho hai trình thông dịch phía máy chủ khác là template engine ở bài `03` và shell hệ điều hành ở bài `04`, trước khi xem các đoạn mã phòng tránh hoàn chỉnh ở bài `07`.
