# Ô nhiễm nguyên mẫu (Prototype Pollution)

> Tài liệu nguyên lý mức `L0` thuộc Chương 4 dành cho người học.
>
> Bài viết này giải thích nguyên nhân gốc của ô nhiễm nguyên mẫu từ mô hình đối tượng và chuỗi nguyên mẫu trong ngôn ngữ JavaScript, thay vì chỉ mô tả triệu chứng bên ngoài.

---

## 1. Vì sao ô nhiễm nguyên mẫu là vấn đề ở tầng ngôn ngữ

Ở bài `02`, bạn đã thấy kịch bản chéo trang xảy ra khi dữ liệu không tin cậy phá vỡ ranh giới cú pháp của bộ phân tích HTML hoặc JavaScript. **Ô nhiễm nguyên mẫu (Prototype Pollution)** đi theo một cơ chế khác: dữ liệu không chèn trực tiếp thẻ kịch bản mà làm biến đổi chính nền tảng kế thừa đối tượng của JavaScript.

Nếu chỉ ghi nhớ triệu chứng rằng một thuộc tính lạ tự xuất hiện trên đối tượng, bạn sẽ khó phát hiện lỗi khi đọc mã nguồn thực tế. Để nhìn rõ bản chất vấn đề, bạn cần đi từ cách động cơ JavaScript tổ chức đối tượng và tra cứu thuộc tính trong bộ nhớ.

---

## 2. Nguyên lý chuỗi nguyên mẫu trong JavaScript

### 2.1 Thuộc tính riêng và liên kết `[[Prototype]]`

Khác với nhiều ngôn ngữ hướng đối tượng sao chép cấu trúc từ lớp định nghĩa sẵn, JavaScript dùng cơ chế kế thừa trực tiếp giữa các đối tượng. Mỗi đối tượng thông thường mang hai thành phần: tập **thuộc tính riêng (`own properties`)** được gán trực tiếp trên nó và một liên kết nội bộ ẩn ký hiệu là `[[Prototype]]`.

Liên kết `[[Prototype]]` trỏ tới một đối tượng khác đóng vai trò làm nguyên mẫu cho đối tượng hiện tại. Khi bạn khởi tạo một đối tượng bằng cặp ngoặc nhọn `{}` trong JavaScript, động cơ tự động gắn `[[Prototype]]` của đối tượng đó tới một đối tượng gốc dùng chung là `Object.prototype`.

Hãy xét ví dụ một trình đọc sách trực tuyến tại `https://docsach.example.com`. Ứng dụng quản lý hai đối tượng độc lập là `cauHinhMacDinh` (lưu cỡ chữ, màu nền, khoảng cách dòng) và `trangThaiDoc` (lưu tên chương, số trang hiện tại); cả hai đều có liên kết `[[Prototype]]` trỏ về cùng một thực thể `Object.prototype`.

### 2.2 Quy trình tra cứu thuộc tính dọc chuỗi nguyên mẫu

Khi mã nguồn đọc một thuộc tính như `cauHinhMacDinh.mauNen` hoặc gọi `cauHinhMacDinh.toString()`, động cơ JavaScript không dừng lại ngay nếu đối tượng không có thuộc tính riêng trùng tên. Thay vào đó, động cơ lần ngược dọc theo chuỗi liên kết `[[Prototype]]` gọi là **chuỗi nguyên mẫu (`prototype chain`)**.

Quy trình tra cứu diễn ra tuần tự qua ba bước sau:

1. Kiểm tra tên thuộc tính có tồn tại như thuộc tính riêng trên chính đối tượng đang xét hay không; nếu có, trả về ngay giá trị đó và dừng tra cứu.
2. Nếu không thấy trên đối tượng hiện tại, đi theo liên kết `[[Prototype]]` sang đối tượng nguyên mẫu kế tiếp và tìm tại đó.
3. Lặp lại bước leo chuỗi cho đến khi tìm thấy khoá khớp hoặc gặp điểm kết thúc là `null`; nếu đi hết chuỗi vẫn không thấy, phép đọc trả về `undefined`.

```text
cauHinhMacDinh                            trangThaiDoc
┌─────────────────────────┐               ┌─────────────────────────┐
│ coChu: 16               │               │ chuong: 3               │
│ mauNen: "sang"          │               │ soTrang: 42             │
│ khoangCachDong: 1.5     │               │                         │
│ [[Prototype]] ──────────┼───────┐ ┌─────┼── [[Prototype]]         │
└─────────────────────────┘       │ │     └─────────────────────────┘
                                  ▼ ▼
                         ┌───────────────────────┐
                         │   Object.prototype    │
                         │ toString: [Function]  │
                         │ valueOf:  [Function]  │
                         │ hasOwnProperty: [Fn]  │
                         │ [[Prototype]] ────────┼──> null
                         └───────────────────────┘
```

Nhờ quy trình leo chuỗi này, phép đọc `cauHinhMacDinh.coChu` dừng ngay ở bước một và trả về `16`. Trong khi đó, phép đọc `cauHinhMacDinh.toString` không thấy thuộc tính riêng nên leo lên `Object.prototype` ở bước hai và tìm thấy hàm dựng sẵn, còn `cauHinhMacDinh.tenTacGia` đi tới `null` nên trả về `undefined`.

### 2.3 Điều gì xảy ra khi `Object.prototype` bị thay đổi

Mọi đối tượng tạo bằng cú pháp thông thường trong cùng một ngữ cảnh thực thi JavaScript đều chia sẻ chung duy nhất một đối tượng `Object.prototype`. Đây là nguyên lý trung tâm tạo ra phạm vi ảnh hưởng rộng của ô nhiễm nguyên mẫu.

Cần phân biệt rõ phép đọc và phép ghi thông thường trên một đối tượng. Khi bạn thực hiện `cauHinhMacDinh.cheDoBanDem = true`, JavaScript chỉ tạo thêm thuộc tính riêng `cheDoBanDem` ngay trên `cauHinhMacDinh` chứ không đụng vào `Object.prototype`.

Tuy nhiên, nếu một đoạn mã lấy được tham chiếu trỏ thẳng tới `Object.prototype` rồi ghi thuộc tính lên tham chiếu đó, thuộc tính mới sẽ nằm ngay trên nguyên mẫu dùng chung. Từ thời điểm ấy, mọi đối tượng khác không có thuộc tính riêng trùng tên — kể cả đối tượng đã tạo từ trước lẫn đối tượng mới tạo sau này — đều nhận về giá trị bị ghi đè khi đọc thuộc tính đó.

```text
TRƯỚC KHI NGUYÊN MẪU BỊ THAY ĐỔI:
  trangThaiDoc.hienChuThich
    -> tìm trên trangThaiDoc (không có)
    -> leo lên Object.prototype (không có)
    -> chạm null -> trả về undefined

SAU KHI Object.prototype BỊ GHI THÊM hienChuThich = "luon-mo":
  trangThaiDoc.hienChuThich
    -> tìm trên trangThaiDoc (không có)
    -> leo lên Object.prototype (tìm thấy: "luon-mo")
    -> trả về "luon-mo" dù trangThaiDoc chưa từng được gán thuộc tính này
```

Bạn cần ghi nhớ quy tắc ưu tiên của ngôn ngữ: **thuộc tính riêng luôn thắng thuộc tính kế thừa**. Nếu một đối tượng đã gán rõ thuộc tính riêng `hienChuThich: "an"`, bước một tìm thấy ngay và kết thúc trước khi chạm tới `Object.prototype`.

---

## 3. Vì sao các hàm gộp sâu và gán đường dẫn động ghi được vào nguyên mẫu

Trong ứng dụng thực tế, lập trình viên gần như không bao giờ cố ý viết thẳng `Object.prototype.tenThuocTinh = giaTri`. Sự cố phát sinh gián tiếp khi mã nguồn cho phép tên khoá đến từ dữ liệu bên ngoài điều hướng qua nhiều tầng thuộc tính trước khi ghi giá trị.

### 3.1 Hai lối đi ở tầng ngôn ngữ tới `Object.prototype`

Một đối tượng JavaScript thông thường cung cấp hai lối đi chuẩn ở tầng ngôn ngữ để từ đối tượng con trỏ ngược về `Object.prototype` chỉ bằng phép truy cập thuộc tính theo chuỗi khoá:

| Lối đi theo khoá                       | Bản chất trong đặc tả JavaScript                                                                                                                           | Kết quả tham chiếu |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| `doiTuong["__proto__"]`                | `__proto__` là thuộc tính truy cập (`accessor property`) định nghĩa sẵn trên `Object.prototype`; khi đọc, hàm getter trả về `[[Prototype]]` của đối tượng. | `Object.prototype` |
| `doiTuong["constructor"]["prototype"]` | Mọi đối tượng thường kế thừa `constructor` từ `Object.prototype` trỏ tới hàm khởi tạo `Object`; thuộc tính `prototype` của hàm đó là nguyên mẫu gốc.       | `Object.prototype` |

Điểm quan trọng nằm ở hành vi hai bước: **đọc trước để lấy đối tượng đích, rồi ghi lên chính đối tượng đích vừa lấy được**. Khi bước đọc nhận một khoá đặc biệt như `__proto__`, hoặc đi nối tiếp qua `constructor` rồi `prototype`, biến trỏ đích lặng lẽ chuyển từ một đối tượng con cục bộ sang `Object.prototype`.

### 3.2 Ba nhóm hàm phổ biến dễ dẫn tới ô nhiễm nguyên mẫu

Bất kỳ tiện ích nào duyệt qua khoá động từ dữ liệu đầu vào để ghi lồng nhiều cấp vào đối tượng thường đều có nguy cơ gặp lỗi này nếu thiếu bước kiểm lọc khoá. Ba nhóm hàm hay gặp nhất gồm:

- **Hàm gộp sâu (`merge` / `deep merge`):** duyệt đệ quy từng cặp khoá và giá trị của đối tượng nguồn để hợp nhất vào đối tượng đích. Khi giá trị ở nguồn là một đối tượng con, hàm đọc `dich[khoa]` làm đích cho lượt gọi đệ quy tiếp theo; nếu `khoa` mang tên đặc biệt không bị chặn, lượt đệ quy kế tiếp sẽ ghi thẳng các khoá con vào `Object.prototype`.
- **Hàm sao chép đệ quy (`clone`):** xây dựng bản sao sâu từ một đối tượng đã giải mã (chẳng hạn dữ liệu từ JSON) sang đối tượng mới theo từng cấp. Nếu hàm duyệt cả các khoá đặc biệt và dùng chung quy tắc đọc rồi ghi đệ quy như hàm gộp sâu, quá trình sao chép sẽ làm biến đổi nguyên mẫu gốc.
- **Bộ phân tích chuỗi truy vấn và hàm gán đường dẫn động (`query parser`, `setByPath`):** tách chuỗi khoá nhiều tầng (dạng ngăn cách bởi dấu chấm hoặc ngoặc vuông lồng nhau) thành danh sách từng đoạn khoá, đi lần lượt qua từng cấp đối tượng rồi gán giá trị ở đoạn cuối. Nếu hàm không kiểm tra từng đoạn trên đường dẫn, một đoạn trung gian có thể dẫn con trỏ vào `Object.prototype` trước khi lệnh gán cuối cùng chạy.

### 3.3 Minh hoạ cơ chế trên trình đọc sách trực tuyến

Hãy quay lại trình đọc sách trực tuyến và xem xét một hàm gộp cấu hình đơn giản hợp nhất `cauHinhMacDinh` với tuỳ chọn giao diện người đọc gửi lên. Đoạn mã JavaScript ngắn dưới đây minh hoạ chính xác cơ chế đọc rồi ghi ở tầng ngôn ngữ mà không gắn với bất kỳ ứng dụng cụ thể nào.

```js
function gopCauHinh(dich, nguon) {
  for (const khoa of Object.keys(nguon)) {
    const giaTriNguon = nguon[khoa];
    const laDoiTuong = typeof giaTriNguon === 'object' && giaTriNguon !== null;

    if (laDoiTuong) {
      // Lỗi nằm ở đây: không lọc khoá đặc biệt và không kiểm tra thuộc tính riêng.
      // Khi khoa là "__proto__", dich[khoa] đọc qua getter và trả về Object.prototype.
      if (typeof dich[khoa] !== 'object' || dich[khoa] === null) {
        dich[khoa] = {};
      }
      gopCauHinh(dich[khoa], giaTriNguon);
    } else {
      dich[khoa] = giaTriNguon;
    }
  }
  return dich;
}
```

Hãy lần theo từng bước thực thi của đoạn mã trên với hai tình huống:

1. **Tình huống hợp lệ:** đối tượng `nguon` chứa khoá thông thường như `giaoDien` với giá trị con `{ coChu: 18 }`. Vì `dich["giaoDien"]` là một đối tượng cấu hình con bình thường, lượt gọi đệ quy chỉ ghi `coChu = 18` vào đúng đối tượng con đó.
2. **Tình huống đi qua khoá đặc biệt:** đối tượng `nguon` được giải mã từ chuỗi văn bản có chứa một khoá riêng trùng tên đặc biệt như `__proto__` (hoặc cấu trúc lồng hai tầng qua `constructor` và `prototype`) mang giá trị là một đối tượng con. Khi `gopCauHinh` thực thi biểu thức `dich[khoa]`, động cơ JavaScript không tạo một đối tượng con mới mà trả về trực tiếp `Object.prototype`; ở lượt đệ quy kế tiếp, câu lệnh `dich[khoaCon] = giaTriCon` ghi thẳng thuộc tính mới lên `Object.prototype`.

Cũng cần lưu ý một đặc điểm nhỏ của cú pháp JavaScript khi thử nghiệm: nếu bạn viết trực tiếp đối tượng bằng cú pháp chữ trong mã nguồn, tên khoá `__proto__` thường đổi nguyên mẫu của chính đối tượng đó thay vì tạo thuộc tính riêng. Ngược lại, khi dữ liệu đi qua `JSON.parse` hoặc bộ phân tích chuỗi truy vấn, `__proto__` được giữ lại như một thuộc tính riêng thông thường, nên `Object.keys(nguon)` trả về nó và đưa thẳng vào vòng lặp gộp sâu.

---

## 4. Ba mảnh ghép của một sự cố ô nhiễm nguyên mẫu

Một nhầm lẫn phổ biến khi mới học là cho rằng chỉ cần ghi được một thuộc tính lên `Object.prototype` là ứng dụng lập tức bị chiếm quyền. Thực tế, một sự cố ô nhiễm nguyên mẫu hoàn chỉnh luôn cần đủ **ba mảnh ghép** phối hợp với nhau.

```text
┌─────────────────────────┐     ┌───────────────────────────────┐     ┌─────────────────────────────┐
│ 1. Nguồn ô nhiễm        │     │ 2. Thuộc tính bị ô nhiễm      │     │ 3. Điểm kích hoạt (gadget)  │
│ (pollution source)      │ ──> │ trên Object.prototype         │ ──> │ đọc thuộc tính dự phòng     │
│                         │     │                               │     │ chưa khởi tạo trên đối tượng│
│ merge / clone /         │     │ lan sang mọi đối tượng không  │     │ rồi rẽ nhánh hoặc đưa vào   │
│ query parser / setByPath│     │ có thuộc tính riêng trùng tên │     │ thao tác nhạy cảm           │
└─────────────────────────┘     └───────────────────────────────┘     └─────────────────────────────┘
```

### Vai trò của từng mảnh ghép

- **Mảnh ghép thứ nhất — Nguồn ô nhiễm (pollution source):** đường xử lý nhận dữ liệu từ bên ngoài và đưa vào thao tác gộp sâu, sao chép đệ quy hoặc gán đường dẫn động mà không loại trừ khoá đặc biệt. Nếu không có nguồn ô nhiễm, không ai có thể ghi dữ liệu từ bên ngoài lên nguyên mẫu dùng chung.
- **Mảnh ghép thứ hai — Thuộc tính bị ô nhiễm trên nguyên mẫu dùng chung:** cặp tên khoá và giá trị được gắn lên `Object.prototype`. Thuộc tính này đóng vai trò như một giá trị dự phòng vô hình, chỉ xuất hiện khi một đối tượng nào đó không tự định nghĩa thuộc tính riêng trùng tên.
- **Mảnh ghép thứ ba — Đoạn mã đọc thuộc tính dự phòng (`gadget`):** một đoạn mã có sẵn trong ứng dụng hoặc thư viện đọc một thuộc tính không bắt buộc trên đối tượng cấu hình (thường viết theo kiểu lấy giá trị dự phòng khi thuộc tính chưa được gán), rồi dùng giá trị đọc được để quyết định luồng chạy hoặc truyền vào thao tác nhạy cảm. Nếu không có `gadget` nào đọc tới tên thuộc tính đó, giá trị nằm trên `Object.prototype` sẽ im lặng không gây ra hiệu ứng nào.

| Mảnh ghép                      | Điều kiện cần có                                                        | Ví dụ trung lập trên trình đọc sách trực tuyến                                                 |
| ------------------------------ | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| **Nguồn ô nhiễm**              | Hàm gộp, sao chép hoặc gán theo khoá động thiếu lọc khoá đặc biệt.      | Hàm `gopCauHinh` hợp nhất tuỳ chọn giao diện người đọc gửi lên vào cấu hình mặc định.          |
| **Thuộc tính trên nguyên mẫu** | Khoá bị ghi lên `Object.prototype` và đối tượng mục tiêu thiếu khoá đó. | Thuộc tính `duongDanFont` bị ghi trên `Object.prototype` trong khi đối tượng cài đặt bỏ trống. |
| **Điểm kích hoạt (`gadget`)**  | Đoạn mã hợp lệ đọc thuộc tính dự phòng rồi đưa vào hành động thực tế.   | Mô-đun hiển thị kiểm tra `if (caiDat.duongDanFont)` để nạp tệp phông chữ từ địa chỉ đọc được.  |

Tách bạch ba mảnh ghép giúp bạn phân tích mã nguồn có hệ thống hơn. Khi rà soát bảo mật, vá dứt điểm ở mảnh ghép thứ nhất là cách chặn triệt để nhất, vì danh sách `gadget` trong mã nguồn và các thư viện phụ thuộc thường rất lớn và thay đổi theo từng bản cập nhật.

---

## 5. Hậu quả ở phía trình duyệt và phía Node.js

Cùng xuất phát từ một cơ chế của ngôn ngữ JavaScript, nhưng tác động thực tế của ô nhiễm nguyên mẫu khác biệt rõ rệt giữa môi trường trình duyệt và môi trường máy chủ Node.js.

### 5.1 Phía trình duyệt (Client-side)

Trên trình duyệt, mỗi thẻ hoặc tài liệu web chạy trong một ngữ cảnh JavaScript riêng gắn với một **nguồn gốc (`origin`)**. Khi người dùng tải lại trang hoặc đóng thẻ, toàn bộ vùng nhớ cùng đối tượng `Object.prototype` của tài liệu đó bị huỷ và khởi tạo lại sạch sẽ.

Vì phạm vi bộ nhớ gắn với phiên hiển thị của một người dùng, ô nhiễm nguyên mẫu ở phía trình duyệt thường tạo ra hai nhóm hậu quả:

- **Sai lệch logic và cấu hình giao diện:** các tuỳ chọn bật tắt hoặc cấu hình mặc định chưa được khởi tạo tường minh trên đối tượng nhận giá trị ngoài ý muốn, làm thay đổi hành vi hiển thị hoặc bỏ qua bước kiểm tra phía giao diện.
- **Kích hoạt thực thi kịch bản trong DOM:** khi một `gadget` trong ứng dụng hoặc thư viện đọc thuộc tính dự phòng rồi đưa thẳng vào điểm ghi DOM nhạy cảm (`sink`) như chèn HTML, gán đường dẫn tài nguyên hay tạo thẻ kịch bản, ô nhiễm nguyên mẫu sẽ dẫn tới thực thi mã JavaScript ngay trong nguồn gốc của trang — mang lại cùng mức rủi ro vượt ranh giới SOP như XSS trong DOM ở bài `02`.

### 5.2 Phía máy chủ Node.js (Server-side)

Trên máy chủ Node.js, một tiến trình thường phục vụ liên tiếp rất nhiều yêu cầu từ nhiều người dùng khác nhau trong cùng một không gian bộ nhớ toàn cục. Tất cả các yêu cầu đó dùng chung duy nhất một `Object.prototype` cho tới khi tiến trình máy chủ được khởi động lại.

Tính chất chia sẻ vùng nhớ giữa các yêu cầu khiến hậu quả ở phía Node.js nghiêm trọng và kéo dài hơn nhiều:

- **Tác động bền vững xuyên yêu cầu:** một thuộc tính bị ghi lên `Object.prototype` từ yêu cầu của một người có thể tự động ảnh hưởng tới quá trình xử lý yêu cầu của mọi người dùng khác đến sau.
- **Sai lệch kiểm tra trạng thái và tuỳ chọn thư viện:** các hàm xử lý yêu cầu, công cụ dựng mẫu giao diện hoặc hàm khởi tạo tiến trình con thường nhận một đối tượng tuỳ chọn với nhiều trường không bắt buộc; khi một trường bỏ trống kế thừa giá trị từ `Object.prototype`, hành vi máy chủ bị lái lệch khỏi thiết kế ban đầu.
- **Gây lỗi toàn dịch vụ (từ chối dịch vụ):** nếu các thuộc tính nền tảng trên `Object.prototype` như `toString`, `valueOf` hoặc `hasOwnProperty` bị ghi đè bằng giá trị không phải hàm, hàng loạt đoạn mã hợp lệ gọi tới chúng sẽ ném ngoại lệ liên tiếp và làm gián đoạn dịch vụ.

### Bảng so sánh tác động giữa hai môi trường

| Tiêu chí so sánh            | Phía trình duyệt (Client-side)                                                    | Phía máy chủ Node.js (Server-side)                                                         |
| --------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| **Vòng đời ô nhiễm**        | Kết thúc khi tải lại trang hoặc đóng thẻ trình duyệt.                             | Tồn tại xuyên suốt nhiều yêu cầu cho tới khi tiến trình máy chủ khởi động lại.             |
| **Phạm vi ảnh hưởng**       | Chủ yếu trong tài liệu hiện tại của người dùng đang mở trang ở cùng một `origin`. | Toàn bộ tiến trình máy chủ và các yêu cầu của nhiều người dùng khác chạy chung tiến trình. |
| **Kiểu `gadget` gặp nhiều** | Đoạn mã đọc cấu hình giao diện, bộ định tuyến phía trình duyệt, điểm ghi DOM.     | Đoạn mã kiểm tra tuỳ chọn yêu cầu, công cụ dựng mẫu, hàm nhận đối tượng cấu hình hệ thống. |
| **Hậu quả điển hình**       | Sai lệch giao diện, thay đổi luồng phía trình duyệt, hoặc nối sang XSS trong DOM. | Sai lệch logic nghiệp vụ, ảnh hưởng cấu hình thực thi phía máy chủ, hoặc sập dịch vụ.      |

---

## 6. Những hiểu nhầm thường gặp và phạm vi tài liệu không đề cập

### Bốn hiểu nhầm cần tránh

- **Không đồng nhất việc ghi được vào `Object.prototype` với thực thi mã tức thì.** Ô nhiễm nguyên mẫu làm thay đổi kết quả tra cứu thuộc tính; hậu quả cuối cùng luôn phụ thuộc vào việc ứng dụng có tồn tại `gadget` đọc thuộc tính đó ở điểm nhạy cảm hay không.
- **Không cho rằng chỉ chặn riêng tên khoá `__proto__` là đủ an toàn.** Dữ liệu đầu vào vẫn có thể đi vòng qua cặp khoá `constructor` và `prototype` để lấy cùng tham chiếu `Object.prototype` nếu hàm duyệt khoá không chặn đầy đủ các khoá đặc biệt.
- **Không nghĩ rằng nguyên mẫu có thể ghi đè một thuộc tính riêng đã tồn tại sẵn.** Chuỗi tra cứu luôn dừng ngay ở đối tượng gốc nếu tìm thấy thuộc tính riêng, nên thuộc tính bị ô nhiễm chỉ hiện ra khi đối tượng mục tiêu thiếu khoá trùng tên.
- **Không chỉ xử lý triệu chứng bề ngoài mà bỏ qua hàm gộp hoặc phân tích đầu vào.** Đổi tên một vài thuộc tính bị ảnh hưởng không giải quyết gốc rễ nếu các hàm `merge`, `clone` hoặc `setByPath` vẫn cho phép khoá động dẫn tới `Object.prototype`.

### Phạm vi tài liệu này không làm

Tài liệu này thuộc mức nguyên lý chung (`L0`) nhằm giải thích gốc rễ của ô nhiễm nguyên mẫu từ cơ chế chuỗi nguyên mẫu trong JavaScript. Tài liệu không đề cập tên thư viện, tên thuộc tính mục tiêu hay điểm kích hoạt của bất kỳ lab nào trong nền tảng, và không cung cấp chuỗi truy vấn hay khối JSON khai thác.

Các gợi ý theo từng ngữ cảnh thực hành nằm riêng trong hệ thống gợi ý của từng lab để bạn tự quan sát và suy luận. Các biện pháp phòng tránh cụ thể kèm mã TypeScript mẫu (như lọc khoá đặc biệt, dùng `Object.create(null)` hoặc `Map`, xác thực lược đồ và tránh các cách vá sai) được trình bày tập trung ở bài `06`.

---

## 7. Tóm tắt và bước tiếp theo

Bạn có thể gói gọn toàn bộ nguyên lý của bài viết qua bốn điểm cốt lõi sau:

1. **Chuỗi nguyên mẫu:** mọi đối tượng thông thường trong JavaScript đều liên kết qua `[[Prototype]]` tới chung một `Object.prototype`, và phép đọc thuộc tính sẽ leo ngược chuỗi khi đối tượng không có thuộc tính riêng trùng tên.
2. **Cơ chế phát sinh:** các hàm gộp sâu (`merge`), sao chép đệ quy (`clone`), phân tích chuỗi truy vấn hoặc gán đường dẫn động (`setByPath`) không kiểm lọc các khoá đặc biệt (`__proto__`, `constructor`, `prototype`) có thể đổi đích ghi từ đối tượng con sang chính `Object.prototype`.
3. **Ba mảnh ghép:** một sự cố hoàn chỉnh gồm nguồn ô nhiễm, thuộc tính bị ô nhiễm trên nguyên mẫu dùng chung và đoạn mã `gadget` đọc thuộc tính dự phòng chưa khởi tạo để đưa vào thao tác nhạy cảm.
4. **Hai môi trường:** trên trình duyệt, ô nhiễm gắn với vòng đời tài liệu trong một nguồn gốc và có thể nối sang chạy mã trong DOM; trên Node.js, ô nhiễm tồn tại qua nhiều yêu cầu trong cùng tiến trình và có thể làm lệch logic, cấu hình hoặc tính sẵn sàng của cả máy chủ.

Ở bài tiếp theo (`04`), bạn sẽ quay lại ranh giới giữa các nguồn gốc trên trình duyệt với cơ chế **chia sẻ tài nguyên khác nguồn (CORS)** để hiểu cách máy chủ nới lỏng chính sách cùng nguồn gốc một cách có kiểm soát và nhận diện các lỗi cấu hình phổ biến.
