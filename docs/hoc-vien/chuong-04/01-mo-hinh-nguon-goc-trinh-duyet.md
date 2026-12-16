# Mô hình nguồn gốc của trình duyệt

> Tài liệu nguyên lý mức `L0` thuộc Chương 4 dành cho người học.
>
> Đây là bài nền tảng bắt buộc của cả chương. Nếu chưa nắm vững khái niệm nguồn gốc (`origin`), bạn sẽ khó hiểu cơ chế của các lớp lỗ hổng phía trình duyệt ở những bài tiếp theo.

---

## 1. Vì sao trình duyệt cần một ranh giới cô lập

Hãy hình dung bạn đang mở song song hai thẻ trên cùng một trình duyệt. Thẻ thứ nhất là trang đọc tin tức tại `https://tintuc.example.net`, còn thẻ thứ hai là hộp thư điện tử đã đăng nhập tại `https://hopthu.example.org`.

Cả hai trang đều tải HTML và thực thi mã JavaScript ngay trên máy tính của bạn. Nếu trình duyệt không dựng một ranh giới ngăn cách, mã chạy trên trang tin tức có thể tự ý đọc nội dung thư trong thẻ bên cạnh hoặc lấy dữ liệu đăng nhập đang lưu trên trình duyệt.

Để giải quyết vấn đề này, trình duyệt chia mọi trang web vào các vùng cô lập độc lập gọi là **nguồn gốc (origin)**. Quy tắc kiểm soát sự tương tác giữa các vùng đó được gọi là **chính sách cùng nguồn gốc (Same-Origin Policy — SOP)**.

---

## 2. Nguồn gốc (`origin`) là gì

Trình duyệt xác định nguồn gốc của một trang web dựa trên đúng ba thành phần lấy từ địa chỉ URL: **giao thức (`scheme`)**, **tên miền (`host`)** và **cổng (`port`)**.

- **Giao thức (`scheme`):** cách trình duyệt truyền dữ liệu với máy chủ, phổ biến nhất là `http` và `https`.
- **Tên miền (`host`):** tên máy chủ đầy đủ trong URL, bao gồm cả tên miền phụ (subdomain) như `thoitiet.example.com` hoặc `api.thoitiet.example.com`, hoặc địa chỉ IP.
- **Cổng (`port`):** số cổng mạng mà dịch vụ lắng nghe. Khi URL không ghi cổng tường minh, trình duyệt tự ngầm hiểu cổng mặc định của giao thức là `80` cho `http` và `443` cho `https`.

Các thành phần đứng phía sau cổng như đường dẫn (`path`), chuỗi truy vấn (`query` sau dấu `?`) và mảnh (`fragment` sau dấu `#`) không nằm trong định nghĩa nguồn gốc. Sơ đồ dưới đây tách rõ ranh giới đó trên một URL mẫu.

```text
https://thoitiet.example.com:443/du-bao/ha-noi?ngay=3#chi-tiet
\___/   \__________________/ \_/ \___________________________/
scheme          host         port  không thuộc origin (path, query, fragment)
\______________________________/
             origin
```

Hai URL chỉ được xem là **cùng nguồn gốc (`same-origin`)** khi cả ba thành phần giao thức, tên miền và cổng trùng khớp hoàn toàn. Chỉ cần một trong ba thành phần sai khác, trình duyệt lập tức xếp hai URL vào diện **khác nguồn gốc (`cross-origin`)**.

Ngoài ra, một số ngữ cảnh đặc biệt như tài liệu mở từ chuỗi `data:` hoặc khung `<iframe>` bật thuộc tính `sandbox` mang nguồn gốc mờ (`opaque origin`), thường hiển thị là `null`. Nguồn gốc mờ luôn được trình duyệt coi là khác nguồn gốc với mọi địa chỉ khác, kể cả với một nguồn gốc mờ khác.

### Bảng so sánh các cặp URL cụ thể

Xét URL chuẩn của một trang tra cứu thời tiết là `https://thoitiet.example.com/du-bao/ha-noi` (giao thức `https`, tên miền `thoitiet.example.com`, cổng mặc định `443`). Bảng dưới đây đối chiếu URL chuẩn đó với sáu địa chỉ khác nhau.

| URL so sánh                                       | Quan hệ với URL chuẩn | Lý do cụ thể                                                                                           |
| ------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------ |
| `https://thoitiet.example.com/ban-do?vung=bac`    | Cùng nguồn gốc        | Chỉ đổi đường dẫn và chuỗi truy vấn; cả ba thành phần `https`, `thoitiet.example.com`, `443` đều khớp. |
| `https://thoitiet.example.com:443/du-bao/da-nang` | Cùng nguồn gốc        | Cổng `443` trùng cổng mặc định của `https`, nên ghi rõ hay ẩn đi đều cho cùng một nguồn gốc.           |
| `http://thoitiet.example.com/du-bao/ha-noi`       | Khác nguồn gốc        | Khác giao thức (`http` so với `https`) và kéo theo khác cả cổng mặc định (`80` so với `443`).          |
| `https://api.thoitiet.example.com/du-bao/ha-noi`  | Khác nguồn gốc        | Khác tên miền do thêm tên miền phụ `api.`; trình duyệt so khớp chính xác toàn bộ chuỗi `host`.         |
| `https://thoitiet.example.com:8443/du-bao/ha-noi` | Khác nguồn gốc        | Khác cổng (`8443` so với `443`), dù giao thức và tên miền hoàn toàn giống nhau.                        |
| `https://thoitiet.example.org/du-bao/ha-noi`      | Khác nguồn gốc        | Khác tên miền gốc (`example.org` so với `example.com`).                                                |

---

## 3. Chính sách cùng nguồn gốc (SOP) bảo vệ gì và cho phép gì

Chính sách cùng nguồn gốc không cắt đứt mọi kết nối giữa các trang web, vì bản chất của web là liên kết tài nguyên từ nhiều máy chủ khác nhau. Thay vào đó, trình duyệt phân tách rành mạch giữa thao tác **đọc dữ liệu** với thao tác **gửi yêu cầu hoặc nhúng tài nguyên**.

```text
Thẻ A: https://tintuc.example.net          Thẻ B: https://hopthu.example.org
┌──────────────────────────────────┐       ┌──────────────────────────────────┐
│ Mã JavaScript trang tin tức      │  chặn │ Cây DOM và nội dung hộp thư      │
│                                  │── X ─>│ localStorage, sessionStorage     │
│                                  │  đọc  │ IndexedDB, phản hồi fetch / XHR  │
└──────────────────────────────────┘       └──────────────────────────────────┘
                 │
                 │  cho phép gửi hoặc nhúng một chiều (không đọc nội dung bên trong)
                 v
     <img>, <script>, <link>, <form>, liên kết điều hướng sang nguồn gốc khác
```

### Những gì SOP bảo vệ (chặn đọc và truy cập chéo nguồn)

Khi mã JavaScript đang chạy ở nguồn gốc A tương tác với nguồn gốc B, trình duyệt chặn ba nhóm thao tác đọc dữ liệu sau:

- **Đọc phản hồi mạng (`fetch` và `XMLHttpRequest`):** mã ở `https://tintuc.example.net` có thể phát yêu cầu tới `https://hopthu.example.org/api/thu`, nhưng trình duyệt từ chối giao phần thân phản hồi cho mã gọi nếu máy chủ đích không cho phép tường minh qua cơ chế CORS.
- **Truy cập DOM của khung (`iframe`) hoặc cửa sổ khác nguồn gốc:** trang tin tức có thể mở hoặc nhúng một khung trỏ tới trang khác, nhưng không thể đọc hay chỉnh sửa phần tử HTML, biến JavaScript hoặc vị trí nội bộ bên trong khung đó.
- **Đọc bộ nhớ lưu trữ cục bộ của nguồn gốc khác:** trình duyệt cấp kho lưu riêng biệt cho từng nguồn gốc đối với `localStorage`, `sessionStorage` và `IndexedDB`. Dữ liệu mà `https://hopthu.example.org` ghi vào `localStorage` hoặc `IndexedDB` không thể bị truy xuất từ bất kỳ nguồn gốc nào khác.

### Những gì SOP cho phép (gửi yêu cầu và nhúng tài nguyên)

Để các trang web có thể liên kết và hiển thị tài nguyên từ nhiều nơi, SOP mặc định cho phép hai nhóm hành vi chéo nguồn sau:

- **Nhúng tài nguyên từ nguồn gốc khác:** một trang web có thể tải ảnh bằng `<img>`, tệp định dạng bằng `<link rel="stylesheet">`, phông chữ hoặc mã bằng `<script src="...">` từ máy chủ khác. Trình duyệt hiển thị hoặc chạy tài nguyên đó trên trang hiện tại, nhưng vẫn chặn mã JavaScript đọc lại mã nguồn thô hay dữ liệu điểm ảnh của tài nguyên khác nguồn.
- **Gửi yêu cầu một chiều và điều hướng:** trang web có thể gắn liên kết `<a>` hoặc gửi biểu mẫu `<form>` tới địa chỉ thuộc nguồn gốc khác. Trình duyệt vẫn chuyển yêu cầu HTTP tới máy chủ đích, chỉ không cho trang gửi đọc lại nội dung phản hồi trả về.

### Phân biệt rành mạch giữa ghi/nhúng và đọc

Bạn có thể tóm gọn nguyên tắc vận hành của SOP thành một câu: **trình duyệt mặc định chặn đọc chéo nguồn, nhưng cho phép gửi yêu cầu và nhúng nhiều loại tài nguyên chéo nguồn**.

Điểm này đặc biệt quan trọng khi bạn phân tích rủi ro ở phía trình duyệt. Việc trình duyệt chặn đọc phản hồi không đồng nghĩa yêu cầu chưa từng tới được máy chủ đích. Nếu một đường dẫn trên máy chủ thực hiện thay đổi trạng thái chỉ dựa vào cookie mà thiếu lớp kiểm soát bổ sung, yêu cầu gửi từ nguồn gốc khác vẫn có thể kích hoạt hành động dù trang gửi không đọc được kết quả.

### Ngoại lệ cần nhớ về phạm vi cookie

Khác với `localStorage`, `IndexedDB` hay cây DOM vốn bị khoá chặt theo đúng bộ ba `origin`, cookie tuân theo quy tắc phạm vi riêng dựa trên thuộc tính `Domain`, `Path` và cờ `Secure`.

- **Cookie không phân biệt cổng:** dịch vụ chạy tại `https://thoitiet.example.com` và `https://thoitiet.example.com:8443` vẫn có thể dùng chung cookie của cùng tên miền đó.
- **Cookie có thể mở rộng sang tên miền phụ:** khi máy chủ đặt thuộc tính `Domain=example.com`, cookie sẽ được gửi tới cả `thoitiet.example.com` lẫn `api.thoitiet.example.com` dù hai địa chỉ này khác `origin`.
- **Cờ `Secure` tách giao thức:** nếu thiếu cờ `Secure`, cookie được cấp qua `https` vẫn có thể bị gửi kèm trên kết nối `http` cùng tên miền.

---

## 4. Phân biệt `origin` với `site` (`same-origin` và `same-site`)

Khi đọc tài liệu về trình duyệt và cookie, bạn sẽ thường xuyên gặp hai thuật ngữ gần giống nhau là **`same-origin`** và **`same-site`**. Nếu đánh đồng hai khái niệm này, bạn sẽ rất dễ đọc sai hành vi của CORS lẫn thuộc tính `SameSite` trên cookie.

**Site** rộng hơn **origin** và được xác định dựa trên **eTLD+1** (tên miền đăng ký được — _registrable domain_) đi kèm giao thức (`scheme`) theo chuẩn trình duyệt hiện đại (_schemeful same-site_).

- **eTLD (effective Top-Level Domain)** là phần hậu tố công cộng trong danh sách hậu tố công cộng (Public Suffix List) mà cá nhân hay tổ chức không thể đăng ký làm tên miền riêng, ví dụ `.com`, `.org`, `.net`, `.co.uk` hoặc `.com.vn`.
- **eTLD+1** là phần eTLD cộng thêm đúng một nhãn tên miền đứng ngay trước nó. Ví dụ, cả `thoitiet.example.com` và `api.thoitiet.example.com` đều có eTLD+1 là `example.com`; còn `ban-do.thoitiet.com.vn` có eTLD là `.com.vn` nên eTLD+1 là `thoitiet.com.vn`.

### Bảng đối chiếu `same-origin` và `same-site`

Lấy địa chỉ chuẩn là `https://thoitiet.example.com` (cổng mặc định `443`, eTLD+1 là `example.com`). Bảng sau chỉ rõ sự khác biệt giữa hai ranh giới trên năm trường hợp tiêu biểu.

| URL đối chiếu                          | Cùng `origin`? | Cùng `site`? | Giải thích ngắn                                                                           |
| -------------------------------------- | -------------- | ------------ | ----------------------------------------------------------------------------------------- |
| `https://thoitiet.example.com/lien-he` | Có             | Có           | Trùng cả giao thức, tên miền, cổng và cùng eTLD+1 là `example.com`.                       |
| `https://api.thoitiet.example.com`     | Không          | Có           | Khác tên miền phụ nên khác `origin`, nhưng trùng giao thức `https` và cùng `example.com`. |
| `https://thoitiet.example.com:8443`    | Không          | Có           | Khác cổng nên khác `origin`, nhưng khái niệm `site` không xét tới số cổng.                |
| `http://thoitiet.example.com`          | Không          | Không        | Khác giao thức (`http` so với `https`) nên khác cả `origin` lẫn `site` (schemeful).       |
| `https://tintuc.example.net`           | Không          | Không        | Khác eTLD+1 (`example.net` so với `example.com`).                                         |

### Liên hệ trực tiếp tới cookie và `SameSite`

Thuộc tính `SameSite` của cookie (`Strict`, `Lax`, `None`) kiểm tra theo ranh giới **site**, không kiểm tra theo ranh giới **origin**.

Giả sử ứng dụng đặt giao diện ở `https://thoitiet.example.com` và API ở `https://api.thoitiet.example.com`. Khi trang giao diện gọi tới API đó, trình duyệt coi yêu cầu là **khác nguồn gốc (`cross-origin`)** nên áp dụng SOP và yêu cầu cấu hình CORS để đọc phản hồi, nhưng lại coi đây là **cùng site (`same-site`)** nên vẫn có thể đính kèm cookie đặt `SameSite=Lax` hoặc `SameSite=Strict`.

---

## 5. Vai trò nền tảng của SOP đối với toàn bộ Chương 4

Toàn bộ các bài còn lại trong Chương 4 đều xoay quanh một trục chung: ranh giới nguồn gốc bị phá vỡ từ bên trong như thế nào, hoặc bị nới lỏng sai cách ra sao.

| Chủ đề tiếp theo trong Chương 4                   | Liên hệ trực tiếp với mô hình nguồn gốc và SOP                                                                                                                                                  |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Kịch bản chéo trang (XSS — bài 02)**            | Khi mã không tin cậy chạy được ngay trong trang web, nó thực thi dưới **cùng nguồn gốc** với nạn nhân. SOP không chặn mã cùng nguồn gốc, nên mã đó đọc được DOM, bộ nhớ cục bộ và phản hồi API. |
| **Ô nhiễm nguyên mẫu (bài 03)**                   | Thay đổi chuỗi nguyên mẫu JavaScript ngay trong không gian chạy của cùng một nguồn gốc, làm sai lệch hành vi ứng dụng hoặc tạo điều kiện dẫn tới thực thi mã ngoài ý muốn.                      |
| **Chia sẻ tài nguyên khác nguồn (CORS — bài 04)** | Là cơ chế chuẩn giúp máy chủ cho phép trình duyệt **nới lỏng có kiểm soát** rào chắn đọc dữ liệu của SOP. Nếu máy chủ cấu hình sai, trang lạ có thể đọc dữ liệu vốn được SOP bảo vệ.            |
| **Nhắn tin giữa khung `postMessage` (bài 05)**    | Mở một kênh trao đổi thông điệp có chủ đích giữa các cửa sổ hoặc `iframe` khác nguồn gốc. Nếu bỏ qua bước kiểm tra `event.origin` hoặc gửi tới `*`, ranh giới cô lập giữa hai nguồn gốc bị gãy. |
| **Bộ nhớ đệm web (bài 05)**                       | Lớp đệm trung gian lưu và phát lại phản hồi dưới chính nguồn gốc đáng tin cậy của trang web, khiến dữ liệu bị lệch ảnh hưởng trực tiếp tới người dùng trong cùng nguồn gốc đó.                  |
| **Cách phòng tránh (bài 06)**                     | Mọi kỹ thuật phòng thủ của chương đều nhằm giữ nguyên vẹn ranh giới nguồn gốc và chỉ mở ngoại lệ theo danh sách trắng rõ ràng.                                                                  |

---

## 6. Những hiểu nhầm cần tránh và phạm vi tài liệu không đề cập

### Ba hiểu nhầm thường gặp

- **Không xem SOP là bức tường chặn mọi yêu cầu từ trang khác.** SOP chặn trang khác đọc lại dữ liệu trả về, nhưng vẫn cho phép gửi yêu cầu qua biểu mẫu, thẻ nhúng hoặc gọi mạng; việc kiểm tra quyền và xác thực ý định yêu cầu vẫn phải làm ở máy chủ.
- **Không đánh đồng tên miền phụ với cùng nguồn gốc.** Hai địa chỉ `https://app.thoitiet.example.com` và `https://api.thoitiet.example.com` chỉ cùng `site`, không cùng `origin` nên không thể đọc DOM hay `localStorage` của nhau.
- **Không áp quy tắc của `localStorage` sang cho cookie.** Bộ nhớ cục bộ tách cứng theo từng bộ ba `origin`, còn cookie có thể đi qua nhiều cổng và nhiều tên miền phụ nếu cấu hình thuộc tính `Domain` rộng hoặc thiếu cờ `Secure`.

### Phạm vi tài liệu này không làm

Tài liệu này nằm ở mức nguyên lý chung (`L0`) nhằm giúp bạn dựng khung tư duy chuẩn về mô hình bảo mật của trình duyệt. Tài liệu không đề cập tới bối cảnh, tên miền hay cấu hình cụ thể của bất kỳ lab nào trong nền tảng, và không cung cấp chuỗi đầu vào hay hướng dẫn khai thác.

Những chi tiết riêng theo từng tình huống thực hành được tách hẳn sang hệ thống gợi ý của từng lab để bạn chủ động quan sát và suy luận.

---

## 7. Tóm tắt và bước tiếp theo

Bạn có thể ghi nhớ toàn bộ nền tảng nguồn gốc của trình duyệt qua bốn điểm sau:

1. **Nguồn gốc (`origin`)** gồm đúng ba thành phần: `scheme`, `host` và `port`; đường dẫn, chuỗi truy vấn và phần sau dấu `#` không làm đổi nguồn gốc.
2. **Same-Origin Policy (SOP)** chặn thao tác đọc chéo nguồn đối với phản hồi mạng, DOM của khung khác và `localStorage`/`IndexedDB`, trong khi vẫn cho phép gửi yêu cầu và nhúng nhiều loại tài nguyên.
3. **Origin** và **site** là hai ranh giới khác nhau: `site` dựa trên eTLD+1 kèm giao thức và là cơ sở để trình duyệt áp dụng thuộc tính `SameSite` của cookie.
4. Mọi chủ đề còn lại của Chương 4 — từ XSS, ô nhiễm nguyên mẫu tới CORS, `postMessage` và bộ nhớ đệm web — đều đặt trên nền tảng bảo vệ và kiểm soát ranh giới nguồn gốc này.

Ở bài tiếp theo trong Chương 4, bạn sẽ tìm hiểu **kịch bản chéo trang (XSS)** để thấy điều gì xảy ra khi ranh giới giữa dữ liệu và mã thực thi bị phá vỡ ngay bên trong cùng một nguồn gốc.
