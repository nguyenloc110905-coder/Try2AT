# Kịch bản chéo trang (XSS) và các biến thể

> Tài liệu nguyên lý mức `L0` thuộc Chương 4 dành cho người học.
>
> Bài viết này nối tiếp trực tiếp từ mô hình nguồn gốc (`origin`) ở bài `01` để giải thích bản chất của kịch bản chéo trang, phân biệt ba biến thể cốt lõi và làm rõ vai trò của ngữ cảnh đầu ra trong trình duyệt.

---

## 1. Khi ranh giới nguồn gốc bị vượt qua từ bên trong

Ở bài `01`, bạn đã thấy trình duyệt dùng chính sách cùng nguồn gốc (Same-Origin Policy — SOP) để cô lập dữ liệu giữa các trang web khác nhau. Một trang lạ mở ở thẻ bên cạnh không thể tự ý đọc cây DOM, bộ nhớ cục bộ hay phản hồi API của trang bạn đang đăng nhập.

Tuy nhiên, rào chắn của SOP chỉ đứng giữa hai nguồn gốc khác nhau. Nếu dữ liệu không tin cậy từ bên ngoài bị trình duyệt hiểu nhầm là mã JavaScript và chạy ngay trong tài liệu của trang đích, đoạn mã đó thực thi dưới **cùng nguồn gốc (`same-origin`)** với nạn nhân.

Vì mã chạy ngay bên trong nguồn gốc hợp lệ, SOP không coi đây là hành vi truy cập chéo nguồn và không chặn lại. Khi đó, đoạn mã kế thừa đầy đủ quyền hạn mà trình duyệt cấp cho chính trang web:

- **Đọc và thay đổi cây DOM:** đọc nội dung hiển thị trên trang, sửa giao diện hoặc gắn thêm biểu mẫu giả để thu thập thông tin người dùng nhập.
- **Gọi API dưới cùng phiên đăng nhập:** phát yêu cầu bằng `fetch` hoặc `XMLHttpRequest` tới cùng nguồn gốc, khiến trình duyệt tự đính kèm cookie phiên và trả lại nguyên vẹn nội dung phản hồi cho mã gọi.
- **Đọc dữ liệu lưu trên trình duyệt không có cờ `HttpOnly`:** truy xuất `localStorage`, `sessionStorage`, `IndexedDB` và các cookie mà máy chủ không đặt thuộc tính `HttpOnly` thông qua `document.cookie`.

```text
Trang lạ (nguồn gốc B)                    Trang nạn nhân (nguồn gốc A)
┌─────────────────────────┐               ┌──────────────────────────────────────────┐
│ Mã ngoài nguồn gốc A    │ ── bị SOP ──X │ Cây DOM, localStorage, API nguồn gốc A   │
└─────────────────────────┘    chặn đọc   │                                          │
                                          │ ┌──────────────────────────────────────┐ │
                                          │ │ Mã chèn qua XSS (chạy ở nguồn gốc A) │ │
                                          │ │ -> kế thừa quyền đọc DOM, gọi API    │ │
                                          │ │ -> đọc dữ liệu không có HttpOnly     │ │
                                          │ └──────────────────────────────────────┘ │
                                          └──────────────────────────────────────────┘
```

---

## 2. Bản chất của kịch bản chéo trang (XSS)

**Kịch bản chéo trang (Cross-Site Scripting — XSS)** xảy ra khi ứng dụng web trộn lẫn **dữ liệu không tin cậy** với **mã đánh dấu HTML hoặc mã JavaScript** mà không tách biệt ranh giới giữa hai phần. Đây là biểu hiện ngay trên trình duyệt của cùng nguyên lý tiêm dữ liệu bạn đã gặp ở tầng máy chủ.

Khi trình duyệt nhận một tài liệu HTML hoặc cập nhật cấu trúc DOM, các bộ phân tích cú pháp của nó chỉ nhìn thấy một dòng văn bản thống nhất. Trình duyệt không có cách nào tự phân biệt phần nào do lập trình viên viết sẵn và phần nào đến từ đầu vào bên ngoài.

Nếu dữ liệu chưa được xử lý đúng ngữ cảnh chứa ký tự cú pháp đặc biệt như dấu mở thẻ HTML, dấu nháy đóng thuộc tính hoặc lược đồ URL có thể thực thi mã, bộ phân tích sẽ chuyển từ chế độ đọc dữ liệu sang chế độ diễn giải cấu trúc hoặc chạy kịch bản. Ranh giới giữa dữ liệu bị động và mã thực thi bị phá vỡ tại đúng điểm đó.

---

## 3. Ba biến thể cốt lõi của XSS

Dựa trên nơi dữ liệu bắt đầu, có đi qua kho lưu trữ của máy chủ hay không và thành phần nào ghép dữ liệu vào tài liệu, XSS được chia thành ba biến thể chính: **phản xạ (Reflected)**, **lưu trữ (Stored)** và **trong DOM (DOM-based)**.

### 3.1 XSS phản xạ (Reflected XSS)

Ở biến thể phản xạ, dữ liệu không tin cậy nằm ngay trong một yêu cầu HTTP đơn lẻ, thường ở tham số chuỗi truy vấn của URL hoặc trường biểu mẫu. Máy chủ đọc dữ liệu đó rồi ghép trực tiếp vào thân phản hồi HTTP trả về ngay lập tức mà không lưu lại ở cơ sở dữ liệu.

Hãy xét một trang tra cứu từ điển trực tuyến tại `https://tudien.example.org/tra-cuu?tu=may-tinh`. Khi không tìm thấy mục từ, máy chủ trả về dòng thông báo lặp lại chính giá trị của tham số `tu` ngay trong tài liệu HTML.

Nếu máy chủ nối thẳng chuỗi tham số vào HTML mà không mã hoá ký tự đặc biệt, một liên kết chứa dữ liệu mang cấu trúc thẻ HTML sẽ làm trình duyệt của người bấm vào liên kết đó phân tích và chạy mã ngay trong nguồn gốc `https://tudien.example.org`.

```text
1. Người dùng mở URL có tham số chứa dữ liệu ngoài ý muốn
        │
        ▼
2. Máy chủ (tudien.example.org) nhận yêu cầu, KHÔNG lưu vào cơ sở dữ liệu
        │
        ▼
3. Máy chủ ghép thẳng tham số vào phản hồi HTML và gửi lại
        │
        ▼
4. Trình duyệt người dùng phân tích HTML phản hồi và thực thi mã trong nguồn gốc đích
```

Đặc điểm nhận diện của XSS phản xạ là dữ liệu chỉ sống trong đúng một vòng yêu cầu và phản hồi. Vì vậy, mỗi người bị ảnh hưởng đều phải trực tiếp mở đường dẫn hoặc gửi yêu cầu đã chuẩn bị sẵn.

### 3.2 XSS lưu trữ (Stored XSS)

Ở biến thể lưu trữ, dữ liệu không tin cậy được gửi lên máy chủ trước và ghi bền vững vào một kho lưu trữ như cơ sở dữ liệu, tệp tin hoặc bảng ghi nhận xét. Sau đó, mỗi khi có người dùng truy cập trang hiển thị bản ghi đó, máy chủ truy vấn dữ liệu cũ ra và ghép trực tiếp vào phản hồi HTML.

Hãy xét một sổ lưu bút trực tuyến tại `https://soluubut.example.org` cho phép khách ghé thăm gửi lời nhắn công khai. Máy chủ lưu nội dung lời nhắn vào cơ sở dữ liệu rồi hiển thị danh sách lời nhắn cho mọi người mở trang chủ.

Nếu ứng dụng không xử lý an toàn nội dung lời nhắn trước khi đưa vào HTML, chỉ cần một lần gửi dữ liệu chứa cú pháp kịch bản, mã sẽ tự động chạy trên trình duyệt của từng người đọc mở sổ lưu bút sau đó.

```text
1. Người gửi đăng lời nhắn -> Máy chủ lưu bản ghi vào cơ sở dữ liệu
                                            │
                                            ▼
2. Nhiều người đọc khác mở trang chủ sổ lưu bút (soluubut.example.org)
                                            │
                                            ▼
3. Máy chủ đọc bản ghi đã lưu và ghép thẳng vào phản hồi HTML trả cho từng người
                                            │
                                            ▼
4. Trình duyệt của mọi người xem đều thực thi mã trong nguồn gốc đích
```

Khác với dạng phản xạ, XSS lưu trữ không cần dẫn dụ từng nạn nhân bấm vào một URL đặc biệt. Chỉ cần người dùng truy cập một trang bình thường có hiển thị dữ liệu đã lưu là đủ kích hoạt mã.

### 3.3 XSS trong DOM (DOM-based XSS)

Ở biến thể trong DOM, lỗi phát sinh hoàn toàn ở mã JavaScript chạy phía trình duyệt. Phản hồi HTML gốc mà máy chủ gửi về có thể là tệp tĩnh hoàn toàn sạch và không hề chứa dữ liệu không tin cậy.

Để hiểu rõ cơ chế này, bạn cần nắm hai khái niệm gắn liền với luồng dữ liệu trong trình duyệt:

- **Nguồn dữ liệu (`source`):** nơi mã JavaScript phía trình duyệt đọc vào dữ liệu có thể chịu tác động từ bên ngoài. Các nguồn thường gặp gồm `location.search` (chuỗi truy vấn sau dấu `?`), `location.hash` (phần mảnh sau dấu `#`), `document.referrer` và `window.name`.
- **Điểm ghi (`sink`):** thuộc tính DOM hoặc hàm JavaScript nhận dữ liệu đầu vào rồi diễn giải nó thành cấu trúc HTML, URL điều hướng hoặc mã thực thi. Những điểm ghi nguy hiểm tiêu biểu là `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write` và các hàm biên dịch chuỗi thành mã JavaScript.

Quay lại trang tra cứu từ điển `https://tudien.example.org`, giả sử giao diện dùng mã JavaScript trên trình duyệt đọc phần sau dấu `#` trong URL (`location.hash`) để hiển thị nhanh tên mục từ đang chọn. Nếu mã đó gán thẳng giá trị vừa đọc vào `innerHTML` thay vì thuộc tính chỉ nhận văn bản thuần như `textContent`, trình duyệt sẽ tự phân tích chuỗi đó như HTML mới và thực thi kịch bản ngay trong DOM.

```text
1. Người dùng mở URL có phần mảnh sau dấu # (ví dụ: https://tudien.example.org/tra-cuu#...)
        │
        ▼
2. Trình duyệt tải trang HTML tĩnh từ máy chủ (phần sau # KHÔNG được gửi lên máy chủ)
        │
        ▼
3. Mã JavaScript phía trình duyệt đọc source (location.hash)
        │
        ▼
4. Mã gán thẳng dữ liệu vào sink nguy hiểm (ví dụ: innerHTML) -> DOM phân tích và chạy mã
```

Một điểm rất đáng chú ý của XSS trong DOM khi nguồn là `location.hash` là trình duyệt không gửi phần sau dấu `#` trong yêu cầu HTTP. Vì dữ liệu không hề đi qua máy chủ, nhật ký truy cập hay bộ lọc ở tầng máy chủ không thể nhìn thấy dữ liệu đó.

---

## 4. Bảng so sánh ba biến thể XSS

Bảng dưới đây đối chiếu trực tiếp ba biến thể trên bốn tiêu chí cốt lõi giúp bạn phân định rành mạch ngay khi đọc một luồng xử lý.

| Tiêu chí so sánh           | XSS phản xạ (Reflected)                                                              | XSS lưu trữ (Stored)                                                     | XSS trong DOM (DOM-based)                                                            |
| -------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| **Nguồn dữ liệu**          | Yêu cầu HTTP hiện tại (tham số URL, trường biểu mẫu hoặc tiêu đề được phản ánh lại). | Dữ liệu người dùng gửi lên trước đó và đã được ứng dụng ghi lại.         | Nguồn phía trình duyệt (`source`) như `location.hash`, `location.search`, `window`.  |
| **Nơi ghép hoặc chèn mã**  | Máy chủ ghép dữ liệu trực tiếp vào phản hồi HTTP trả về ngay lập tức.                | Máy chủ đọc dữ liệu cũ và ghép vào phản hồi HTTP khi có người truy cập.  | Mã JavaScript trên trình duyệt đưa dữ liệu từ `source` vào `sink` ngay trong DOM.    |
| **Có đi qua kho lưu trữ?** | Không. Dữ liệu chỉ tồn tại trong một cặp yêu cầu và phản hồi duy nhất.               | Có. Dữ liệu nằm trong cơ sở dữ liệu, tệp hoặc bộ lưu trữ bền vững.       | Không nhất thiết. Dữ liệu có thể chỉ nằm trên trình duyệt và không tới máy chủ.      |
| **Phạm vi ảnh hưởng**      | Từng người dùng riêng lẻ khi họ mở đường dẫn hoặc gửi yêu cầu đã dàn dựng.           | Mọi người dùng mở trang hiển thị bản ghi đã lưu, không cần liên kết phụ. | Người dùng mở liên kết hoặc ở trạng thái trình duyệt kích hoạt luồng `source->sink`. |

Trong thực tế, ranh giới giữa nơi lưu trữ và nơi chèn đôi khi kết hợp với nhau. Ví dụ, một ứng dụng có thể lưu dữ liệu vào cơ sở dữ liệu, trả về dưới dạng JSON qua API rồi để mã JavaScript phía trình duyệt gán thẳng vào `innerHTML`; khi phân tích, bạn nên luôn lần theo đủ hai câu hỏi là dữ liệu có được lưu trữ hay không và mã được ghép ở máy chủ hay ở DOM.

---

## 5. Tầm quan trọng của ngữ cảnh đầu ra

Nhiều người mới học cho rằng chỉ cần thay thế một vài ký tự như `<` và `>` là đủ chặn mọi dạng XSS. Cách nhìn đó sai vì trình duyệt không dùng duy nhất một bộ phân tích cho toàn bộ trang web.

Khi đọc một tài liệu web, trình duyệt liên tục chuyển đổi giữa nhiều bộ phân tích khác nhau tuỳ vị trí đặt dữ liệu: bộ phân tích HTML, bộ phân tích thuộc tính, bộ phân tích URL và bộ phân tích JavaScript. Một phép biến đổi đủ an toàn ở vị trí này có thể hoàn toàn vô tác dụng ở vị trí khác.

### Bốn ngữ cảnh đầu ra phổ biến

- **Nội dung thân thẻ HTML (HTML body):** dữ liệu nằm giữa thẻ mở và thẻ đóng của một phần tử hiển thị văn bản thông thường, chẳng hạn đoạn văn hoặc tiêu đề. Ở vị trí này, bộ phân tích HTML theo dõi các ký tự phân tách thẻ như `<`, `>` và `&`; nếu không chuyển chúng thành thực thể HTML, dữ liệu có thể mở ra thẻ mới trong tài liệu.
- **Giá trị thuộc tính HTML (HTML attribute):** dữ liệu nằm bên trong thuộc tính của một thẻ, ví dụ thuộc tính chứa giá trị ô nhập liệu hoặc chú thích. Nếu giá trị nằm trong dấu nháy kép hoặc dấu nháy đơn, ký tự nháy tương ứng có thể đóng sớm thuộc tính để chèn thêm thuộc tính xử lý sự kiện; nếu thuộc tính không bọc dấu nháy, ngay cả khoảng trắng cũng đủ tách sang thuộc tính mới.
- **Ngữ cảnh đường dẫn URL (URL context):** dữ liệu được đặt vào thuộc tính nhận địa chỉ như `href` hoặc `src`. Dù mọi dấu ngoặc nhọn và dấu nháy đều đã được mã hoá đúng chuẩn HTML, trình duyệt vẫn giải mã thực thể rồi chuyển chuỗi cho bộ phân tích URL; nếu đầu vào dùng lược đồ có khả năng chạy mã thay vì chỉ cho phép `http:` hoặc `https:`, kịch bản vẫn có thể kích hoạt khi người dùng tương tác.
- **Khối mã JavaScript (JavaScript block):** dữ liệu được máy chủ ghép trực tiếp vào bên trong thẻ kịch bản hoặc chuỗi văn bản của mã JavaScript. Bộ phân tích JavaScript không hiểu các thực thể HTML theo cách giống nội dung thẻ thông thường, nên ký tự đóng chuỗi, ký tự xuống dòng hoặc chuỗi đóng khối kịch bản có thể phá vỡ cấu trúc lệnh và chèn câu lệnh mới.

| Ngữ cảnh đầu ra     | Bộ phân tích trình duyệt áp dụng       | Vì sao thoát ký tự chung không đủ                                                 | Hướng xử lý đúng nguyên lý                                                    |
| ------------------- | -------------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| **Thân thẻ HTML**   | Bộ phân tích đánh dấu HTML             | Ký tự `<`, `>` và `&` có thể tạo thẻ mới hoặc làm lệch cấu trúc tài liệu.         | Mã hoá thực thể HTML hoặc gán qua API văn bản thuần như `textContent`.        |
| **Thuộc tính HTML** | Bộ phân tích thuộc tính HTML           | Dấu nháy hoặc khoảng trắng (nếu thiếu nháy) giúp thoát khỏi thuộc tính đang mở.   | Luôn bọc giá trị bằng dấu nháy và mã hoá cả dấu nháy cùng ký tự đặc biệt.     |
| **Đường dẫn URL**   | Bộ phân tích HTML rồi bộ phân tích URL | Mã hoá HTML không chặn được các lược đồ URL có thể thực thi mã.                   | Kiểm tra lược đồ theo danh sách trắng (`http:`, `https:`) kết hợp mã hoá URL. |
| **Khối JavaScript** | Bộ phân tích kịch bản JavaScript       | Thực thể HTML không ngăn việc thoát khỏi chuỗi JavaScript hoặc đóng thẻ kịch bản. | Tránh ghép chuỗi vào mã; truyền dữ liệu có cấu trúc riêng (như JSON an toàn). |

Nguyên tắc cốt lõi bạn cần rút ra là **xử lý dữ liệu đúng tại thời điểm xuất ra và đúng theo ngữ cảnh đầu ra**, thay vì cố làm sạch chung chung một lần lúc nhận đầu vào. Mã nguồn minh hoạ cụ thể cho từng biện pháp phòng tránh sẽ được trình bày đầy đủ ở bài `06`.

---

## 6. Những hiểu nhầm thường gặp và phạm vi tài liệu không đề cập

### Bốn hiểu nhầm cần tránh

- **Không xem cờ `HttpOnly` trên cookie là cách vá XSS.** Cờ `HttpOnly` chỉ ngăn mã JavaScript đọc trực tiếp giá trị cookie qua `document.cookie`, nhưng không chặn đoạn mã chạy cùng nguồn gốc gọi API bằng chính phiên đăng nhập đó hay đọc dữ liệu hiển thị trên DOM.
- **Không áp một quy tắc thoát ký tự duy nhất cho mọi vị trí trên trang.** Dữ liệu an toàn trong thân thẻ HTML vẫn có thể gây lỗi nếu đặt vào thuộc tính thiếu dấu nháy, thuộc tính URL hoặc bên trong khối JavaScript.
- **Không bỏ qua mã phía trình duyệt khi kiểm tra bảo mật.** Một ứng dụng có tầng máy chủ thoát ký tự hoàn chỉnh vẫn có thể mắc XSS trong DOM nếu mã JavaScript ở trình duyệt đưa dữ liệu từ `location.hash` hay `location.search` vào `innerHTML`.
- **Không dùng danh sách đen chặn vài tên thẻ hay từ khoá làm hàng rào chính.** Cú pháp HTML, thuộc tính sự kiện và cách trình duyệt phân tích rất đa dạng nên danh sách đen luôn dễ bị bỏ sót.

### Phạm vi tài liệu này không làm

Tài liệu này thuộc mức nguyên lý chung (`L0`) nhằm giúp bạn hiểu cơ chế gốc và phân biệt chính xác ba biến thể XSS. Tài liệu không nhắc tới bối cảnh, đường dẫn, tên tham số hay chức năng của bất kỳ lab nào trong nền tảng, và không cung cấp chuỗi đầu vào khai thác hay kỹ thuật vượt bộ lọc.

Mọi gợi ý theo từng tình huống thực hành đều nằm riêng trong hệ thống gợi ý của từng lab để bạn chủ động quan sát và suy luận. Các đoạn mã phòng tránh mẫu cũng được tách sang bài `06` để tổng hợp thống nhất cho toàn Chương 4.

---

## 7. Tóm tắt và bước tiếp theo

Bạn có thể gói gọn toàn bộ nội dung bài viết qua bốn điểm cốt lõi sau:

1. **Liên hệ với `origin`:** XSS nguy hiểm vì nó chạy mã không tin cậy ngay trong nguồn gốc của trang nạn nhân, khiến mã kế thừa quyền đọc DOM, gọi API cùng phiên và truy cập dữ liệu không có `HttpOnly` mà SOP không chặn.
2. **Bản chất lỗi:** mọi biến thể XSS đều bắt nguồn từ việc phá vỡ ranh giới giữa dữ liệu và mã trong bộ phân tích của trình duyệt.
3. **Ba biến thể:** XSS phản xạ đi qua một yêu cầu và phản hồi tức thì ở máy chủ; XSS lưu trữ đi qua kho lưu trữ và ảnh hưởng mọi người xem; XSS trong DOM xảy ra ở phía trình duyệt qua luồng từ `source` tới `sink`.
4. **Ngữ cảnh đầu ra:** thân thẻ HTML, thuộc tính HTML, đường dẫn URL và khối JavaScript chịu các bộ phân tích khác nhau nên đòi hỏi quy tắc xử lý tương ứng.

Ở bài tiếp theo (`03`), bạn sẽ tìm hiểu **ô nhiễm nguyên mẫu (Prototype Pollution)** để thấy cách thay đổi chuỗi nguyên mẫu trong ngôn ngữ JavaScript có thể làm sai lệch hành vi ứng dụng ngay trong cùng một nguồn gốc.
