# Đề cương tài liệu nguyên lý Chương 4: Bảo mật phía trình duyệt

> Tài liệu thuộc `docs/hoc-vien/chuong-04/` — bộ tài liệu nguyên lý mức `L0` dành cho người học.
>
> Mã task: `LAB-113`. Phạm vi bao phủ sáu bài viết từ `LAB-114` đến `LAB-119` cùng tiêu chí rà soát trước khi xuất bản.

---

## 1. Mục tiêu học tập và đối tượng đọc

### Đối tượng đọc

Tài liệu viết cho người học đã nắm được cách trình duyệt gửi yêu cầu HTTP và nhận phản hồi từ máy chủ, kèm kiến thức nền cơ bản về HTML và JavaScript. Bạn không cần kinh nghiệm kiểm thử bảo mật phía trình duyệt trước khi đọc chương này. Mọi khái niệm về mô hình bảo mật của trình duyệt đều được xây dựng lại từ gốc.

### Nguyên tắc nền tảng: hiểu nguồn gốc (`origin`) trước mọi bài khác

Chương 4 có một trục kiến thức xuyên suốt là mô hình nguồn gốc (`origin`) và chính sách cùng nguồn gốc (Same-Origin Policy) của trình duyệt. Nếu chưa hiểu ranh giới `origin`, bạn sẽ khó hiểu vì sao kịch bản chéo trang nguy hiểm, vì sao CORS tồn tại hay vì sao `postMessage` cần kiểm tra nguồn gửi. Vì vậy, bài `01` đóng vai trò nền tảng bắt buộc cho toàn bộ năm bài còn lại.

### Mục tiêu học tập của toàn Chương 4

Sau khi đọc xong sáu bài viết nguyên lý của Chương 4, bạn cần đạt được sáu kết quả sau:

- Xác định chính xác hai URL có cùng nguồn gốc (`same-origin`) hay khác nguồn gốc (`cross-origin`) và giải thích phạm vi bảo vệ của chính sách cùng nguồn gốc.
- Phân biệt rành mạch ba biến thể của kịch bản chéo trang (XSS): phản xạ, lưu trữ và trong DOM, dựa trên đường đi của dữ liệu và nơi mã được thực thi.
- Giải thích được cơ chế ô nhiễm nguyên mẫu (Prototype Pollution) từ nguyên lý chuỗi nguyên mẫu trong ngôn ngữ JavaScript thay vì chỉ ghi nhớ triệu chứng.
- Đọc hiểu cấu hình chia sẻ tài nguyên khác nguồn (CORS) chuẩn và nhận diện các kiểu cấu hình sai thường gặp ở phía máy chủ.
- Hiểu nguyên lý hoạt động và điểm gãy bảo mật của nhắn tin giữa khung (`postMessage`) cũng như bộ nhớ đệm web (Web Cache) trung gian.
- Trình bày được biện pháp phòng tránh cụ thể, đọc hiểu đoạn mã bảo vệ mẫu và tránh các cách vá sai cho từng nhóm lỗ hổng trong chương.

### Vị trí trong lộ trình học

Bộ tài liệu này đóng vai trò tài liệu nguyên lý mức `L0` của toàn Chương 4. Bạn nên đọc bài `01` trước khi mở bất kỳ bài viết hay lab nào trong chương, sau đó đọc tuần tự tới bài `06` hoặc tra cứu song song khi làm lab và chuẩn bị cho bài thi cuối chương. Tài liệu chỉ giải thích nền tảng khái niệm chung, tách bạch hoàn toàn với hệ thống gợi ý và lời giải của từng lab riêng lẻ.

---

## 2. Cấu trúc sáu bài viết nguyên lý

| STT | Mã task   | Tên file dự kiến                              | Kiến thức cốt lõi cần dạy                                                                                                                                                                                | Ví dụ minh hoạ khái niệm                                                                                                                                                                           | Ranh giới KHÔNG nói gì                                                                                                                                        |
| --- | --------- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01  | `LAB-114` | `01-mo-hinh-nguon-goc-trinh-duyet.md`         | Khái niệm `origin` gồm giao thức, tên miền và cổng; chính sách cùng nguồn gốc (SOP); phạm vi cô lập DOM, bộ nhớ cục bộ, cookie và đọc phản hồi mạng; phân biệt `same-origin` và `same-site`.             | Bảng đối chiếu năm cặp URL của trang tra cứu thời tiết (`https://thoitiet.example.com`) với các biến thể khác giao thức, cổng, tên miền phụ và đường dẫn; sơ đồ cô lập hai tab đang mở song song.  | Không nhắc tên, đường dẫn hay cách cấp tên miền phụ của từng lab trong nền tảng; không nhắc công cụ tự động nội bộ hay cách lấy flag.                         |
| 02  | `LAB-115` | `02-kich-ban-cheo-trang-xss.md`               | Bản chất XSS là làm gãy ranh giới dữ liệu và mã thực thi trong trình duyệt; phân biệt ba biến thể phản xạ, lưu trữ và trong DOM; khái niệm nguồn dữ liệu (`source`), điểm ghi (`sink`) và ngữ cảnh chèn. | Ba tình huống trên trang tra cứu từ điển và sổ lưu bút trực tuyến: hiển thị lại từ khoá tìm kiếm từ URL, lưu nhận xét công khai vào cơ sở dữ liệu và đọc chuỗi sau dấu `#` để cập nhật DOM.        | Không đưa payload XSS sẵn dùng hay kỹ thuật vượt bộ lọc; không nhắc biến, hàm hay bối cảnh của lab cụ thể; không hướng dẫn đánh cắp phiên để lấy flag.        |
| 03  | `LAB-116` | `03-o-nhiem-nguyen-mau.md`                    | Nguyên lý kế thừa chuỗi nguyên mẫu (`prototype chain`) của JavaScript; thuộc tính riêng và thuộc tính kế thừa từ `Object.prototype`; cơ chế hàm gộp sâu ghi đè nguyên mẫu qua khoá đặc biệt.             | Trình đọc sách trực tuyến gộp cấu hình mặc định (cỡ chữ, màu nền, khoảng cách dòng) với đối tượng tuỳ chọn của người dùng, minh hoạ đường tra cứu thuộc tính dọc chuỗi nguyên mẫu.                 | Không nhắc tên thư viện, tên thuộc tính cấu hình hay điểm kích hoạt (`gadget`) của lab cụ thể; không đưa chuỗi truy vấn hay thân JSON khai thác lab.          |
| 04  | `LAB-117` | `04-chia-se-tai-nguyen-khac-nguon-cors.md`    | Vai trò CORS khi nới lỏng có kiểm soát chính sách cùng nguồn gốc; các tiêu đề `Origin` và `Access-Control-Allow-*`; yêu cầu đơn giản và thăm dò trước (`preflight`); cấu hình đúng và cấu hình sai.      | Dịch vụ dự báo thời tiết tách giao diện web và API ở hai nguồn gốc riêng: so sánh danh sách trắng nguồn gốc đúng với ba lỗi kiểm tra sai (phản chiếu mù quáng, cho phép `null`, so khớp lỏng lẻo). | Không nhắc tên miền, đường dẫn API hay cách định tuyến nhiều nguồn gốc của bất kỳ lab nào; không đưa mã tấn công đọc dữ liệu chéo nguồn hay kịch bản phá bài. |
| 05  | `LAB-118` | `05-nhan-tin-giua-khung-va-bo-nho-dem-web.md` | Cơ chế `window.postMessage` (`targetOrigin`, kiểm tra `event.origin`, xác thực cấu trúc thông điệp); cơ chế khoá đệm (`cache key`), đầu vào ngoài khoá đệm (`unkeyed input`) và đầu độc bộ nhớ đệm web.  | Hai ngữ cảnh độc lập: trang báo điện tử giao tiếp với khung phát âm thanh nhúng bằng `postMessage`; máy chủ đệm trang tin tức dùng đường dẫn làm khoá nhưng bỏ qua tiêu đề phụ ảnh hưởng nội dung. | Không nhắc cấu trúc khung nhúng, tên sự kiện thông điệp hay tên tiêu đề lớp đệm của lab cụ thể; không đưa mã HTML khai thác hay chuỗi yêu cầu đầu độc đệm.    |
| 06  | `LAB-119` | `06-cach-phong-tranh.md`                      | Biện pháp phòng tránh cụ thể theo chiều sâu cho cả năm nhóm lỗ hổng của Chương 4, kèm mã ví dụ rõ ràng và danh sách các cách vá sai thường gặp cần tránh.                                                | Các đoạn mã TypeScript ngắn, tự chứa cho năm ngữ cảnh trung lập của năm bài trước: thoát ký tự và CSP, gộp đối tượng an toàn, kiểm tra danh sách trắng CORS, xác minh `postMessage`, tiêu đề đệm.  | Không trích dẫn mã nguồn hay tên tệp từ thư mục `labs/` hoặc ứng dụng mẫu trong kho mã; không đảo ngược ví dụ phòng tránh thành hướng dẫn tấn công lab.       |

---

## 3. Phân rã nội dung chi tiết từng bài

Thứ tự phụ thuộc của chuỗi bài viết đi từ nền tảng sang từng lớp lỗ hổng và khép lại bằng bài phòng tránh. Bài `01` là điều kiện tiên quyết của bài `02`, `03` và `04`; bài `04` nối tiếp sang bài `05`; bài `06` tổng hợp cách phòng vệ cho toàn bộ năm bài trước.

### Bài 01 · Mô hình nguồn gốc của trình duyệt (`LAB-114`)

- **File dự kiến:** `docs/hoc-vien/chuong-04/01-mo-hinh-nguon-goc-trinh-duyet.md`
- **Mục tiêu:** xây dựng nền tảng bắt buộc về `origin` và chính sách cùng nguồn gốc để người học có khung tư duy đúng cho toàn Chương 4.
- **Nội dung dạy:**
  - Định nghĩa nguồn gốc (`origin`) qua ba thành phần bắt buộc: giao thức (`scheme`), tên miền (`host`) và cổng (`port`).
  - Chính sách cùng nguồn gốc (Same-Origin Policy): trình duyệt cho phép gửi yêu cầu hay nhúng tài nguyên gì và chặn đọc lại dữ liệu gì giữa hai nguồn gốc khác nhau.
  - Phạm vi ranh giới cô lập: cây DOM, `localStorage`, `sessionStorage`, phản hồi `fetch`/`XMLHttpRequest` và quy tắc gắn kèm cookie khác gì với quy tắc của `origin`.
  - Phân biệt rõ `same-origin` và `same-site` để tránh nhầm lẫn khi đọc các bài về CORS và thuộc tính `SameSite` của cookie.
  - Liên kết ngược tới cấu trúc cả chương: tóm tắt ngắn gọn vì sao từng chủ đề từ bài `02` đến bài `05` đều xoay quanh việc giữ vững hay phá vỡ ranh giới nguồn gốc.
- **Ví dụ minh hoạ:** bảng so sánh năm cặp URL dựa trên trang tra cứu thời tiết giả định và sơ đồ giải thích vì sao một tab đọc tin tức không thể đọc nội dung hộp thư web mở ở tab kế bên.
- **Ranh giới không đưa vào:** không nhắc cấu hình tên miền phụ của hệ thống lab, không nhắc quy trình chấm bài hay cách lấy flag, không đi sâu vào kỹ thuật tấn công.
- **Điều kiện xong (`LAB-114`):** người học đọc hiểu được mô hình nguồn gốc kèm ví dụ cụ thể, tự phân định được cùng nguồn gốc và khác nguồn gốc trước khi đọc bài tiếp theo.

### Bài 02 · Kịch bản chéo trang và các biến thể (`LAB-115`)

- **File dự kiến:** `docs/hoc-vien/chuong-04/02-kich-ban-cheo-trang-xss.md`
- **Mục tiêu:** giúp bạn hiểu vì sao chèn mã vào trang web vô hiệu hoá lớp bảo vệ nguồn gốc và phân biệt chính xác ba biến thể XSS.
- **Nội dung dạy:**
  - Bản chất của XSS: trình duyệt không phân biệt được mã do nhà phát triển viết với dữ liệu chưa được xử lý an toàn khi cả hai cùng nằm trong luồng phân tích HTML hoặc JavaScript của cùng một nguồn gốc.
  - Ba biến thể và bảng so sánh theo nơi xuất phát dữ liệu, vòng đời lưu trữ và vai trò của máy chủ: phản xạ (Reflected), lưu trữ (Stored) và trong DOM (DOM-based).
  - Cơ chế nguồn dữ liệu (`source`) và điểm ghi nguy hiểm (`sink`) ở phía trình duyệt trong biến thể DOM-based.
  - Ngữ cảnh đầu ra khác nhau (nội dung thẻ HTML, giá trị thuộc tính, chuỗi JavaScript, đường dẫn URL) đòi hỏi quy tắc xử lý khác nhau.
- **Ví dụ minh hoạ:** ba tình huống trung lập trên trang tra cứu từ điển và sổ lưu bút trực tuyến minh hoạ rõ sự khác nhau giữa phản xạ qua tham số tìm kiếm, lưu trữ trong danh sách nhận xét và xử lý trực tiếp phần `#` trong DOM.
- **Ranh giới không đưa vào:** không đưa payload XSS có sẵn, không liệt kê mẹo vượt bộ lọc, không nhắc ngữ cảnh hay chức năng cụ thể của bất kỳ lab nào trong Chương 4.
- **Điều kiện xong (`LAB-115`):** phân biệt rành mạch ba biến thể phản xạ, lưu trữ và trong DOM, nêu rõ đường đi dữ liệu của từng loại.

### Bài 03 · Ô nhiễm nguyên mẫu (`LAB-116`)

- **File dự kiến:** `docs/hoc-vien/chuong-04/03-o-nhiem-nguyen-mau.md`
- **Mục tiêu:** giúp bạn nắm cơ chế chuỗi nguyên mẫu trong JavaScript để hiểu nguyên nhân gốc của Prototype Pollution ở tầng ngôn ngữ.
- **Nội dung dạy:**
  - Mô hình đối tượng dựa trên nguyên mẫu của JavaScript: thuộc tính riêng, liên kết `[[Prototype]]` và quy trình tra cứu thuộc tính ngược lên `Object.prototype` cho tới `null`.
  - Vì sao ghi vào một thuộc tính trên `Object.prototype` làm thay đổi hành vi của hầu hết đối tượng khác trong cùng môi trường chạy.
  - Con đường phổ biến dẫn tới ô nhiễm nguyên mẫu: các hàm gộp sâu (`deep merge`), sao chép đệ quy hoặc gán giá trị theo chuỗi khoá lồng nhau mà không kiểm soát các khoá đặc biệt như `__proto__`, `constructor` và `prototype`.
  - Phân biệt hai nửa của một sự cố ô nhiễm nguyên mẫu ở phía trình duyệt: điểm ghi làm bẩn nguyên mẫu và đoạn mã đọc thuộc tính chưa khởi tạo (điểm kích hoạt ở mức khái niệm).
- **Ví dụ minh hoạ:** trình đọc sách trực tuyến hợp nhất cấu hình mặc định với tuỳ chọn giao diện người dùng, kèm sơ đồ tra cứu thuộc tính trước và sau khi nguyên mẫu bị thay đổi.
- **Ranh giới không đưa vào:** không chỉ tên thư viện, tên thuộc tính mục tiêu hay điểm kích hoạt của lab cụ thể; không đưa chuỗi URL hoặc khối JSON khai thác nhằm đạt tác động trong lab.
- **Điều kiện xong (`LAB-116`):** giải thích đầy đủ nguyên lý ngôn ngữ JavaScript tạo ra lỗ hổng, không dừng ở việc mô tả triệu chứng.

### Bài 04 · Chia sẻ tài nguyên khác nguồn (`LAB-117`)

- **File dự kiến:** `docs/hoc-vien/chuong-04/04-chia-se-tai-nguyen-khac-nguon-cors.md`
- **Mục tiêu:** giúp bạn hiểu cách CORS mở rộng chính sách cùng nguồn gốc một cách an toàn và nhận diện các sai sót cấu hình thường gặp.
- **Nội dung dạy:**
  - Vì sao các ứng dụng hiện đại cần CORS khi giao diện web và API đặt ở hai nguồn gốc khác nhau, kế thừa trực tiếp từ bài `01`.
  - Vai trò của tiêu đề yêu cầu `Origin` và nhóm tiêu đề phản hồi `Access-Control-Allow-Origin`, `Access-Control-Allow-Credentials`, `Access-Control-Allow-Methods`, `Access-Control-Allow-Headers`.
  - Sự khác nhau giữa yêu cầu đơn giản và yêu cầu thăm dò trước (`preflight` dùng phương thức `OPTIONS`).
  - Cấu hình đúng bằng danh sách trắng nguồn gốc tin cậy so với các lỗi cấu hình sai phổ biến: phản chiếu nguyên xi `Origin` đi kèm cho phép gửi thông tin xác thực, tin cậy nguồn gốc `null`, kiểm tra tên miền bằng so khớp chuỗi con hoặc tiền tố và hậu tố thiếu chặt chẽ.
  - Hiểu nhầm phổ biến: CORS kiểm soát quyền đọc phản hồi trên trình duyệt, không phải cơ chế thay thế xác thực hay chống giả mạo yêu cầu.
- **Ví dụ minh hoạ:** ứng dụng dự báo thời tiết có trang web và máy chủ API ở hai tên miền khác nhau, đối chiếu bảng phản hồi tiêu đề HTTP giữa cấu hình đúng và ba lỗi kiểm tra sai.
- **Ranh giới không đưa vào:** không nhắc tên miền, đường dẫn API hay thiết lập định tuyến của lab cụ thể; không cung cấp đoạn mã tấn công đọc dữ liệu chéo nguồn.
- **Điều kiện xong (`LAB-117`):** giải thích mạch lạc cả cấu hình CORS đúng lẫn cơ chế gây rủi ro của các kiểu cấu hình sai.

### Bài 05 · Nhắn tin giữa khung và bộ nhớ đệm web (`LAB-118`)

- **File dự kiến:** `docs/hoc-vien/chuong-04/05-nhan-tin-giua-khung-va-bo-nho-dem-web.md`
- **Mục tiêu:** giúp bạn hiểu nguyên lý của hai cơ chế giao tiếp và trung gian quan trọng ở phía trình duyệt cùng điểm gãy bảo mật của mỗi cơ chế.
- **Nội dung dạy:**
  - Nhắn tin giữa khung và cửa sổ (`window.postMessage`): mục đích trao đổi dữ liệu hợp lệ giữa hai nguồn gốc khác nhau mà không bỏ qua toàn bộ chính sách cùng nguồn gốc.
  - Rủi ro ở hai đầu giao tiếp `postMessage`: gửi đi với `targetOrigin` đặt bằng ký tự đại diện `*` làm lộ dữ liệu cho khung khác nguồn, hoặc nhận vào mà không kiểm tra chặt `event.origin` và không xác thực định dạng thông điệp.
  - Bộ nhớ đệm web (Web Cache) trung gian: vai trò giảm tải cho máy chủ gốc, khái niệm khoá đệm (`cache key`) và cách lớp đệm quyết định tái sử dụng bản phản hồi cho nhiều người dùng.
  - Nguyên lý đầu độc bộ nhớ đệm (Web Cache Poisoning): sự lệch pha giữa các thành phần đưa vào khoá đệm và các đầu vào không nằm trong khoá đệm (`unkeyed input`) vẫn ảnh hưởng tới nội dung phản hồi được lưu đệm.
- **Ví dụ minh hoạ:** hai ngữ cảnh tách biệt: trang báo điện tử trao đổi trạng thái phát với khung trình phát âm thanh nhúng qua `postMessage`; hệ thống trang tin tức đặt máy chủ đệm phía trước và phản ánh một tiêu đề phụ không nằm trong khoá đệm vào phản hồi.
- **Ranh giới không đưa vào:** không nhắc cấu trúc khung, tên sự kiện thông điệp, tên tiêu đề đệm hay hạ tầng đệm của bất kỳ lab nào; không đưa mã khai thác hay chuỗi yêu cầu từng bước.
- **Điều kiện xong (`LAB-118`):** giải thích rõ ràng nguyên lý vận hành và điểm gãy bảo mật của cả hai cơ chế nhắn tin giữa khung và bộ nhớ đệm web.

### Bài 06 · Cách phòng tránh từng loại (`LAB-119`)

- **File dự kiến:** `docs/hoc-vien/chuong-04/06-cach-phong-tranh.md`
- **Mục tiêu:** giúp bạn nắm được biện pháp phòng vệ cụ thể, đọc hiểu mã mẫu an toàn và tránh các cách vá sai khi xây dựng ứng dụng thực tế.
- **Nội dung dạy:**
  - Phòng XSS: tách dữ liệu khỏi mã bằng API DOM an toàn như `textContent`, thoát ký tự đúng theo từng ngữ cảnh đầu ra, dùng thư viện lọc HTML chuẩn khi bắt buộc hiển thị nội dung định dạng, kết hợp Content Security Policy và thuộc tính cookie `HttpOnly` cùng `SameSite`.
  - Phòng ô nhiễm nguyên mẫu: chặn các khoá đặc biệt (`__proto__`, `constructor`, `prototype`) trong hàm gộp đối tượng, ưu tiên `Object.create(null)` hoặc `Map` cho bảng tra cứu động và kiểm tra đầu vào bằng lược đồ danh sách trắng.
  - Phòng cấu hình sai CORS: đối chiếu `Origin` bằng phép so sánh chính xác trên tập danh sách trắng cố định, tách rõ API công khai không cần thông tin xác thực với API riêng tư có xác thực và không đặt `Access-Control-Allow-Credentials: true` kèm kiểm tra lỏng lẻo.
  - Phòng lỗi `postMessage`: luôn truyền `targetOrigin` cụ thể khi gọi `postMessage`, kiểm tra chính xác `event.origin` ngay đầu trình lắng nghe và xác thực cấu trúc dữ liệu trước khi xử lý.
  - Phòng đầu độc bộ nhớ đệm web: đảm bảo mọi đầu vào ảnh hưởng tới phản hồi đều nằm trong khoá đệm hoặc được liệt kê ở tiêu đề `Vary`, thiết lập `Cache-Control` rõ ràng cho tài nguyên công khai và tắt lưu đệm cho phản hồi riêng tư.
  - Các cách vá sai cần tránh: lọc XSS bằng biểu thức chính quy tự viết theo danh sách đen, chỉ kiểm tra `origin.includes(...)` cho CORS hoặc `postMessage`, dùng `Object.freeze` chắp vá mà bỏ qua xác thực đầu vào, hay bỏ qua tiêu đề `Vary` khi dùng máy chủ đệm.
- **Ví dụ minh hoạ:** năm đoạn mã TypeScript ngắn, tự chứa, minh hoạ cách viết phòng vệ chuẩn trên chính các ngữ cảnh trung lập của năm bài trước.
- **Ranh giới không đưa vào:** không sao chép mã nguồn hay chỉ đích danh dòng lỗi từ thư mục `labs/` hoặc ứng dụng mẫu trong kho mã; không viết lại ví dụ vá theo hướng dẫn khai thác ngược.
- **Điều kiện xong (`LAB-119`):** cả năm nhóm lỗ hổng trong Chương 4 đều có biện pháp phòng tránh cụ thể, có ví dụ mã rõ ràng và có mục chỉ rõ các cách vá sai.

---

## 4. Phạm vi tài liệu KHÔNG làm và lý do

Ghi rõ giới hạn ngay từ đề cương giúp người viết giữ vững ranh giới mức `L0` và giúp người học hiểu đúng vai trò của bộ tài liệu nguyên lý.

- **Không nhắc tới bối cảnh, đường dẫn hay đặc điểm của bất kỳ lab nào:** nếu phần nguyên lý để lộ manh mối trỏ thẳng vào từng lab, người học sẽ mất cơ hội tự quan sát và suy luận khi thực hành. Mọi hướng dẫn riêng cho từng lab chỉ nằm trong tệp gợi ý của chính lab đó.
- **Không cung cấp payload, tham số khai thác hay các bước tấn công mẫu:** việc thử nghiệm và ghép chuỗi khai thác thuộc về quá trình thực hành của người học và phần lời giải mở ra sau khi hoàn thành lab.
- **Không mô tả kiến trúc hạ tầng hoặc cơ chế chấm bài của nền tảng:** tài liệu nguyên lý không đề cập cách cô lập tên miền phụ giữa các lab, cách mô phỏng phiên duyệt tự động hay cách sinh flag. Những thông tin đó thuộc tài liệu kỹ thuật nội bộ.
- **Không mở rộng sang các lớp lỗ hổng ngoài Chương 4:** các chủ đề như kiểm soát truy cập phía máy chủ, tiêm lệnh hay bảo mật GraphQL và xử lý tệp nằm ở các chương khác để giữ Chương 4 tập trung trọn vẹn vào mô hình bảo mật phía trình duyệt.

---

## 5. Tiêu chí duyệt đề cương và quy ước rà soát

### 5.1 Ranh giới gợi ý mức L0 (`CONVENTIONS.md` §6.3)

Toàn bộ chuỗi bài viết nguyên lý Chương 4 nằm hoàn toàn ở mức `L0`. Khi viết và rà soát, tác giả và người duyệt đối chiếu trực tiếp với bảng năm mức dưới đây để bảo đảm không vượt sang các mức sâu hơn:

| Mức  | Được nói                                   | Không được nói                        | Phạm vi áp dụng                                    |
| ---- | ------------------------------------------ | ------------------------------------- | -------------------------------------------------- |
| `L0` | Nguyên lý lớp lỗ hổng nói chung            | Bất cứ chi tiết nào về một lab cụ thể | Toàn bộ chuỗi bài trong `docs/hoc-vien/chuong-04/` |
| `L1` | Vùng chức năng cần nhìn                    | Tên lỗ hổng                           | Chỉ nằm trong tệp gợi ý của từng lab               |
| `L2` | Một câu hỏi dẫn                            | Câu trả lời của chính câu hỏi đó      | Chỉ nằm trong tệp gợi ý của từng lab               |
| `L3` | Tên kỹ thuật, một đường dẫn tài liệu ngoài | Payload, tham số cụ thể, các bước     | Chỉ nằm trong tệp gợi ý của từng lab               |
| `L4` | Toàn bộ lời giải                           | Không có                              | Chỉ mở theo điều kiện trong từng lab               |

Bất kỳ câu văn, sơ đồ hay ví dụ nào trong `01` đến `06` cho phép người học suy ra điểm gài, tên tham số, tên sự kiện hay kịch bản khai thác của một lab cụ thể đều là lỗi chặn duyệt.

### 5.2 Quy ước trình bày và ngôn ngữ (`CONVENTIONS.md` §7 và §9.3)

Mỗi bài viết trong chuỗi phải đáp ứng đồng thời các quy ước sau:

- **Vị trí lưu trữ (§9.1):** đặt trong `docs/hoc-vien/chuong-04/`, tên file dạng `kebab-case` có tiền tố số thứ tự hai chữ số.
- **Câu ngắn, đoạn gọn (§9.3):** viết câu ngắn, rõ ý; mỗi đoạn văn tối đa ba câu.
- **Cụ thể và có ví dụ (§9.3):** tránh nhận định chung chung; mỗi bài đều có ví dụ minh hoạ cụ thể và bài `06` bắt buộc có mã ví dụ phòng tránh rõ ràng cho từng nhóm lỗ hổng.
- **Nêu rõ điều không làm (§9.3):** chỉ rõ phạm vi không đề cập hoặc các cách vá sai không nên áp dụng kèm lý do cụ thể.
- **Giọng văn và xưng hô (§7.1–§7.3):** giọng bình thường, trung tính, không đùa cợt, không dạy đời; xưng hô với người học là **bạn**; không xưng "chúng tôi"; không dùng dấu chấm than.
- **Chữ số (§7.6):** số dưới mười viết bằng chữ trong câu văn; viết bằng chữ số trong bảng, số thứ tự và mã định danh.
- **Thuật ngữ thống nhất (§7.7):** dùng đúng `lab`, `flag`, `gợi ý`, `bài thi cuối chương`, `người học`, `giảng viên`. Không dùng các từ thay thế sai quy ước như cách gọi thừa trước từ `lab`, từ tiếng Anh trộn lẫn cho gợi ý hoặc tên gọi khác cho người học và giảng viên.

### 5.3 Tiêu chí duyệt đề cương (`LAB-113`)

Đề cương này đạt điều kiện duyệt khi đáp ứng đủ năm mục dưới đây:

- [x] Xác định rõ đối tượng đọc, mục tiêu học tập của Chương 4 và nhấn mạnh yêu cầu hiểu mô hình nguồn gốc (`origin`) trước mọi bài khác.
- [x] Lập bảng đầy đủ sáu bài viết từ `01` đến `06`, ánh xạ một-một tới `LAB-114` đến `LAB-119`.
- [x] Mỗi bài nêu rõ kiến thức cần dạy, ví dụ minh hoạ trung lập, ranh giới không được viết và điều kiện hoàn thành.
- [x] Nêu rõ phạm vi toàn bộ tài liệu không làm và lý do.
- [x] Ghi đủ quy ước ranh giới `L0` (§6.3), quy ước ngôn ngữ và trình bày (§7, §9.3) cùng quy trình rà soát trước khi xuất bản.

### 5.4 Quy trình rà soát chuỗi bài viết trước khi xuất bản

Sau khi hoàn thành đủ sáu bài viết `01` đến `06` (`LAB-114` đến `LAB-119`), một lượt rà soát độc lập cần kiểm tra bốn hạng mục trước khi phát hành cho người học:

1. **Kiểm tra rò thông tin lab:** đối chiếu toàn bộ ví dụ, tên miền giả định, tên tiêu đề, tên thuộc tính và sơ đồ với tất cả lab trong Chương 4 để bảo đảm không có chi tiết nào chỉ thẳng vào một lab hay chứa payload.
2. **Kiểm tra tính liền mạch từ nền tảng `origin`:** đọc tuần tự từ `01` đến `06` theo góc nhìn người mới để chắc chắn khái niệm nguồn gốc được xây vững ở bài `01` và không có thuật ngữ nào xuất hiện trước khi được giải thích.
3. **Kiểm tra độ chính xác kỹ thuật:** xác minh nguyên lý chuỗi nguyên mẫu, hành vi CORS, `postMessage`, khoá đệm web và các đoạn mã phòng tránh ở bài `06` đúng chuẩn trình duyệt và không mắc lỗi ngược.
4. **Kiểm tra hình thức và thuật ngữ:** rà soát độ dài đoạn tối đa ba câu, giọng trung tính, xưng hô "bạn", không dùng dấu chấm than, bảng thuật ngữ thống nhất và định dạng Prettier sạch lỗi.
