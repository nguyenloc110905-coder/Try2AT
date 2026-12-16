# Đề cương tài liệu nguyên lý Chương 5: API, GraphQL và xử lý tệp

> Tài liệu thuộc `docs/hoc-vien/chuong-05/` — bộ tài liệu nguyên lý mức `L0` dành cho người học.
>
> Mã task: `LAB-161`. Phạm vi bao phủ năm bài viết từ `LAB-162` đến `LAB-166` cùng tiêu chí duyệt và quy trình rà soát trước khi xuất bản.

---

## 1. Mục tiêu học tập và đối tượng đọc

### Đối tượng đọc

Tài liệu viết cho người học đã nắm kiến thức nền của bốn chương trước về kiểm soát truy cập, xác thực, lỗi phía máy chủ và bảo mật phía trình duyệt. Bạn đã quen đọc yêu cầu và phản hồi HTTP dạng JSON cũng như hiểu vì sao mọi kiểm tra quan trọng phải đặt ở phía máy chủ. Bạn chưa cần kinh nghiệm xây dựng GraphQL hay dịch vụ lưu trữ tệp trước khi đọc chương này.

### Mục tiêu học tập của toàn Chương 5

Sau khi đọc xong năm bài viết nguyên lý của Chương 5, bạn cần đạt được năm kết quả sau:

- Giải thích vì sao giao diện lập trình ứng dụng (API) thường có bề mặt tấn công rộng hơn những gì hiển thị trên giao diện trình duyệt.
- Phân biệt rành mạch mô hình phân quyền ở tầng endpoint truyền thống với mô hình phân quyền ở tầng trường và tầng đối tượng trong GraphQL, cùng rủi ro đi kèm từ lược đồ tự mô tả và gộp truy vấn.
- Trình bày được nguyên lý hình thành lỗi duyệt đường dẫn tệp (Path Traversal), vì sao các phép lọc chuỗi đơn giản dễ thất bại và cách chuẩn hoá đường dẫn an toàn.
- Liệt kê đầy đủ các lớp kiểm tra cần có khi tiếp nhận tệp từ người dùng, từ kiểm chứng nội dung thực sự đến lưu trữ tách biệt và phục vụ tệp an toàn.
- Đọc hiểu và áp dụng được các mẫu phòng tránh chuẩn kèm mã ví dụ rõ ràng cho từng nhóm lỗ hổng khi tự xây dựng ứng dụng thực tế.

### Vị trí trong lộ trình học

Bộ tài liệu này là tài liệu nguyên lý mức `L0` của Chương 5 — chương cuối cùng trong lộ trình năm chương. Bạn có thể đọc trọn chuỗi trước khi mở lab đầu tiên hoặc tra cứu song song trong lúc thực hành lab và chuẩn bị cho bài thi cuối chương. Nội dung chỉ dừng ở nguyên lý chung, tách biệt hoàn toàn với hệ thống gợi ý và lời giải của từng lab riêng lẻ.

---

## 2. Cấu trúc năm bài viết nguyên lý

| STT | Mã task   | Tên file dự kiến                 | Kiến thức cốt lõi cần dạy                                                                                                                                                                                                                                              | Ví dụ minh hoạ khái niệm                                                                                                                                                                                                    | Ranh giới KHÔNG nói gì                                                                                                                               |
| --- | --------- | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01  | `LAB-162` | `01-be-mat-tan-cong-cua-api.md`  | Bản chất của API so với giao diện người dùng; vì sao API lộ nhiều hơn màn hình hiển thị (endpoint ẩn, trường dữ liệu thừa, phiên bản cũ chưa tắt, phương thức HTTP mở rộng, thông báo lỗi chi tiết); rủi ro tin vào giao diện để che dữ liệu.                          | Ứng dụng tra cứu lịch tàu hoả công cộng: giao diện chỉ hiển thị giờ chạy và số toa, nhưng API trả về cả bản ghi gồm ghi chú điều độ nội bộ và còn giữ đường dẫn phiên bản cũ chưa ngắt.                                     | Không nhắc tên, bối cảnh, đường dẫn, tên trường hay đặc điểm của bất kỳ lab nào; không hướng dẫn công cụ dò endpoint hay cách lấy flag.              |
| 02  | `LAB-163` | `02-phan-quyen-trong-graphql.md` | Cấu trúc GraphQL qua một endpoint duy nhất với đồ thị kiểu dữ liệu và hàm giải quyết (resolver); khác biệt giữa phân quyền tầng endpoint và phân quyền tầng trường, tầng đối tượng; lược đồ tự mô tả (introspection); rủi ro gộp truy vấn và truy vấn lồng sâu.        | Hệ thống thư viện đại học dùng GraphQL với kiểu sách, độc giả và phiếu mượn: một nhánh trường liên kết thiếu kiểm quyền trong resolver làm lộ dữ liệu người khác, kèm minh hoạ khái niệm gộp nhiều nhánh trong một yêu cầu. | Không nêu tên kiểu, tên trường, tên truy vấn hay cấu trúc lược đồ của lab cụ thể; không đưa câu truy vấn khai thác lược đồ hay gộp dò trong lab.     |
| 03  | `LAB-164` | `03-xu-ly-duong-dan-tep.md`      | Cách hệ điều hành phân giải đường dẫn tương đối, đường dẫn tuyệt đối và liên kết tượng trưng; nguyên lý lỗi duyệt đường dẫn (Path Traversal); vì sao lọc chuỗi đơn giản thất bại; nguyên lý chuẩn hoá đường dẫn và kiểm tra ranh giới thư mục gốc.                     | Dịch vụ tải bản đồ tuyến xe buýt theo tên tuyến: so sánh luồng ghép chuỗi trực tiếp gây thoát khỏi thư mục chứa bản đồ với luồng chuẩn hoá đường dẫn tuyệt đối và kiểm tra tiền tố thư mục gốc.                             | Không nêu đường dẫn nội bộ, vị trí lưu flag hay tên tham số của lab trong chương; không đưa chuỗi payload vượt thư mục hay mã hoá nhiều tầng cụ thể. |
| 04  | `LAB-165` | `04-nhan-tep-tu-nguoi-dung.md`   | Các nhóm rủi ro khi nhận, xử lý và phục vụ tệp từ người dùng; đủ các lớp kiểm tra theo chiều sâu (giới hạn kích thước, danh sách trắng định dạng, chữ ký đầu tệp, tái mã hoá nội dung, đổi tên ngẫu nhiên, lưu ngoài thư mục công khai, phục vụ tách origin, dọn tệp). | Cổng nộp ảnh dự thi phong cảnh của câu lạc bộ nhiếp ảnh: minh hoạ đủ các lớp kiểm từ nhận luồng dữ liệu, kiểm chữ ký đầu tệp và tái mã hoá ảnh, đổi tên lưu trữ ngẫu nhiên tới trả tệp bằng tiêu đề an toàn.                | Không nhắc tính năng tải tệp, định dạng mục tiêu hay phân loại môi trường chạy của lab cụ thể; không hướng dẫn tạo tệp giả mạo hay thực thi mã.      |
| 05  | `LAB-166` | `05-cach-phong-tranh.md`         | Nguyên tắc phòng thủ theo chiều sâu cho bốn nhóm lỗ hổng của Chương 5; giải pháp cụ thể cho API, GraphQL, xử lý đường dẫn và nhận tệp; các cách vá sai thường gặp và lý do cần tránh.                                                                                  | Bốn đoạn mã TypeScript ngắn, tự chứa trên các ngữ cảnh trung lập của bốn bài trước: lược đồ lọc phản hồi API, kiểm quyền ở tầng dịch vụ cho resolver, chuẩn hoá kèm kiểm ranh giới thư mục, bộ kiểm nhận tệp nhiều lớp.     | Không trích dẫn mã nguồn hay đường dẫn tệp từ thư mục `labs/` hoặc ứng dụng mẫu; không đảo ngược ví dụ vá thành hướng dẫn phá bài.                   |

---

## 3. Phân rã nội dung chi tiết từng bài

Chuỗi tài liệu gồm hai mạch kiến thức song song nối nhau vào bài tổng hợp phòng tránh: mạch thứ nhất đi từ bề mặt API tổng quát (`01`) sang mô hình phân quyền GraphQL (`02`), mạch thứ hai đi từ xử lý đường dẫn tệp (`03`) sang tiếp nhận tệp từ người dùng (`04`), và bài cuối (`05`) tổng hợp cách phòng tránh cụ thể cho từng loại.

### Bài 01 · Bề mặt tấn công của API (`LAB-162`)

- **File dự kiến:** `docs/hoc-vien/chuong-05/01-be-mat-tan-cong-cua-api.md`
- **Mục tiêu:** giúp bạn hiểu bản chất mối quan hệ giữa giao diện web và API phía sau, từ đó thấy rõ vì sao API thường phơi bày nhiều bề mặt tấn công hơn màn hình người dùng nhìn thấy.
- **Nội dung dạy:**
  - Phân biệt lớp giao diện (chỉ quyết định thứ được vẽ lên màn hình) với lớp API (nơi thực sự nhận yêu cầu và trả dữ liệu từ máy chủ).
  - Bốn nguyên nhân khiến API lộ nhiều hơn giao diện: tồn tại endpoint phục vụ công cụ nội bộ hoặc ứng dụng di động nhưng không gắn trên web, phản hồi JSON trả thừa trường dữ liệu rồi để trình duyệt tự ẩn, phiên bản API cũ còn chạy song song nhưng thiếu lớp bảo vệ mới, và thiếu kiểm soát phương thức HTTP hoặc giới hạn tần suất gọi.
  - Rủi ro khi tài liệu đặc tả API hoặc thông báo lỗi kỹ thuật vô tình để lộ cấu trúc tài nguyên và tham số nội bộ.
  - Tư duy kiểm kê bề mặt tấn công API: mọi endpoint còn lắng nghe trên mạng đều nằm trong phạm vi cần bảo vệ, bất kể có nút bấm trên giao diện hay không.
- **Ví dụ minh hoạ:** ứng dụng tra cứu lịch tàu hoả công cộng với màn hình chỉ hiện giờ khởi hành và số toa, trong khi API trả nguyên đối tượng chuyến tàu gồm ghi chú điều độ nội bộ và còn giữ đường dẫn phiên bản cũ chưa ngắt.
- **Ranh giới không đưa vào:** không nhắc tên, bối cảnh, đường dẫn hay trường dữ liệu của bất kỳ lab nào trong Chương 5; không hướng dẫn dùng công cụ dò quét đường dẫn hay chặn sửa yêu cầu để tìm flag.
- **Điều kiện xong (`LAB-162`):** giải thích rõ ràng, dễ hiểu vì sao API lộ nhiều hơn giao diện với ví dụ cụ thể tách biệt khỏi mọi lab.

### Bài 02 · Mô hình phân quyền trong GraphQL (`LAB-163`)

- **File dự kiến:** `docs/hoc-vien/chuong-05/02-phan-quyen-trong-graphql.md`
- **Mục tiêu:** giúp bạn hiểu kiến trúc xử lý truy vấn của GraphQL và lý do phân quyền ở tầng trường khác hẳn mô hình phân quyền ở tầng endpoint truyền thống.
- **Nội dung dạy:**
  - Tổng quan luồng xử lý GraphQL: một endpoint duy nhất nhận truy vấn mô tả hình dạng dữ liệu cần lấy, sau đó máy chủ duyệt đồ thị kiểu dữ liệu và gọi từng hàm giải quyết (resolver) tương ứng.
  - So sánh trực diện phân quyền tầng endpoint (một đường dẫn gắn một bộ kiểm quyền rõ ràng) với phân quyền tầng trường và tầng đối tượng trong GraphQL (một đối tượng có thể truy cập từ nhiều nhánh quan hệ khác nhau trên đồ thị).
  - Bảng so sánh hai mô hình theo các tiêu chí: điểm đặt kiểm tra quyền, rủi ro bỏ sót khi thêm quan hệ mới, cách kiểm soát tập trung và tác động khi một trường bị hở.
  - Cơ chế tự mô tả lược đồ (introspection): lợi ích trong giai đoạn phát triển và rủi ro mở rộng bản đồ bề mặt tấn công nếu để mở công khai ở môi trường vận hành.
  - Rủi ro đặc thù của truy vấn linh hoạt: gộp nhiều truy vấn hoặc dùng bí danh trong một yêu cầu HTTP làm sai lệch cơ chế giới hạn tần suất đếm theo từng yêu cầu, và truy vấn lồng sâu nhiều tầng gây quá tải máy chủ.
- **Ví dụ minh hoạ:** hệ thống thư viện đại học dùng GraphQL gồm các kiểu sách, độc giả và phiếu mượn, minh hoạ hai tình huống ở mức khái niệm: truy cập vòng qua một trường liên kết thiếu kiểm quyền ở resolver, và một yêu cầu HTTP gom nhiều nhánh tra cứu cùng lúc.
- **Ranh giới không đưa vào:** không dùng tên kiểu, tên trường, tên truy vấn hay mô hình dữ liệu giống bất kỳ lab nào trong chương; không cung cấp câu truy vấn introspection cụ thể, truy vấn khai thác trường ẩn hay mẫu gộp truy vấn dùng để dò dữ liệu trong lab.
- **Điều kiện xong (`LAB-163`):** làm rõ sự khác biệt giữa phân quyền tầng trường và tầng endpoint cùng các rủi ro đặc thù của GraphQL ở mức nguyên lý `L0`.

### Bài 03 · Xử lý đường dẫn tệp (`LAB-164`)

- **File dự kiến:** `docs/hoc-vien/chuong-05/03-xu-ly-duong-dan-tep.md`
- **Mục tiêu:** giúp bạn hiểu cách hệ điều hành phân giải đường dẫn tệp, nguyên nhân gốc của lỗi duyệt đường dẫn (Path Traversal) và nguyên lý phòng tránh đúng đắn.
- **Nội dung dạy:**
  - Đường dẫn tuyệt đối, đường dẫn tương đối, thư mục gốc cho phép và liên kết tượng trưng (symlink) trong hệ thống tệp.
  - Cơ chế hình thành lỗi duyệt đường dẫn: ứng dụng ghép chuỗi tên tệp do người dùng truyền vào với thư mục gốc rồi gọi thẳng hàm đọc hoặc ghi của hệ điều hành mà không xác minh vị trí đích cuối cùng.
  - Vì sao các cách vá cảm tính thường thất bại: xoá chuỗi ký tự quay về thư mục cha một lần duy nhất, chỉ kiểm tra phần mở rộng ở cuối chuỗi, hoặc dùng danh sách đen chặn vài ký tự đặc biệt mà bỏ qua khác biệt dấu phân cách và mã hoá nhiều lớp.
  - Nguyên lý phòng đúng gồm hai hướng: ưu tiên không nhận tên tệp trực tiếp mà dùng mã định danh gián tiếp ánh xạ ở máy chủ; khi bắt buộc dùng tên tệp thì phải chuẩn hoá về đường dẫn thực (canonical path), kiểm tra kết quả vẫn nằm gọn trong thư mục gốc hợp lệ (có dấu phân cách ranh giới) và xử lý chặt liên kết tượng trưng.
- **Ví dụ minh hoạ:** dịch vụ tra cứu và tải bản đồ tuyến xe buýt dạng ảnh theo tên tuyến, minh hoạ sơ đồ luồng nối chuỗi trực tiếp bị lệch ra ngoài thư mục bản đồ đối chiếu với luồng chuẩn hoá đường dẫn tuyệt đối và kiểm tra ranh giới thư mục gốc.
- **Ranh giới không đưa vào:** không nhắc đường dẫn tệp, cấu trúc thư mục chứa flag hay tên tham số của lab trong chương; không đưa chuỗi payload vượt thư mục, chuỗi mã hoá nhiều lớp cụ thể hay các bước đọc tệp hệ thống nhạy cảm.
- **Điều kiện xong (`LAB-164`):** giải thích trọn vẹn nguyên lý lỗi duyệt đường dẫn và cách phòng đúng mà không để lộ chi tiết khai thác của bất kỳ lab nào.

### Bài 04 · Nhận tệp từ người dùng (`LAB-165`)

- **File dự kiến:** `docs/hoc-vien/chuong-05/04-nhan-tep-tu-nguoi-dung.md`
- **Mục tiêu:** giúp bạn nhìn đầy đủ vòng đời của một tệp tải lên và nắm trọn các lớp kiểm tra cần thiết để chặn rủi ro từ lúc tiếp nhận đến lúc phục vụ lại tệp.
- **Nội dung dạy:**
  - Bốn nhóm rủi ro chính khi nhận tệp từ người dùng: tệp bị máy chủ diễn giải như mã thực thi, tệp chứa mã kịch bản hoặc nội dung nguy hiểm được phục vụ trên cùng origin của ứng dụng, tên tệp ghi đè tệp hệ thống hoặc thoát thư mục lưu trữ, và tệp quá lớn hoặc nén phình gây cạn đĩa, cạn bộ nhớ.
  - Chuỗi lớp kiểm tra bắt buộc khi tiếp nhận tệp: giới hạn dung lượng và số tệp ngay từ lớp nhận luồng; kiểm tra danh sách trắng phần mở rộng thay vì danh sách đen; không tin tiêu đề kiểu nội dung do trình duyệt tự khai mà phải đối chiếu chữ ký đầu tệp (magic bytes); phân tích và tái tạo lại nội dung ở dạng an toàn (ví dụ giải mã rồi xuất lại ảnh sạch) khi bối cảnh cho phép.
  - Quy tắc lưu trữ và phục vụ an toàn: bỏ hẳn tên tệp gốc khi lưu trên đĩa và sinh tên ngẫu nhiên vô nghĩa; lưu ngoài thư mục web gốc hoặc trên kho lưu trữ đối tượng tách biệt không có quyền thực thi; phục vụ qua tên miền riêng tách origin kèm tiêu đề chống đoán kiểu nội dung và buộc tải xuống khi thích hợp; thiết lập hạn mức và cơ chế dọn tệp định kỳ.
  - Vì sao chỉ một lớp kiểm tra đơn lẻ (như chỉ kiểm phần mở rộng hoặc chỉ xem kiểu MIME) không bao giờ đủ.
- **Ví dụ minh hoạ:** cổng nộp ảnh phong cảnh cho câu lạc bộ nhiếp ảnh chỉ nhận ảnh tĩnh, đi qua sơ đồ tuần tự đủ các lớp kiểm từ lúc tiếp nhận, xác minh định dạng thực và tái mã hoá, đổi tên lưu trữ ngoài thư mục công khai cho đến bước trả tệp an toàn.
- **Ranh giới không đưa vào:** không nhắc bối cảnh chức năng tải tệp, loại tệp mục tiêu hay cách phân loại môi trường chạy của bất kỳ lab nào; không hướng dẫn tạo tệp giả mạo chữ ký đầu tệp, tệp đa định dạng hay kịch bản kích hoạt thực thi mã.
- **Điều kiện xong (`LAB-165`):** trình bày đủ và mạch lạc các lớp kiểm cần có theo đúng vòng đời tiếp nhận, lưu trữ và phục vụ tệp.

### Bài 05 · Cách phòng tránh từng loại (`LAB-166`)

- **File dự kiến:** `docs/hoc-vien/chuong-05/05-cach-phong-tranh.md`
- **Mục tiêu:** giúp bạn chuyển hoá kiến thức nguyên lý của bốn bài trước thành thói quen thiết kế và các đoạn mã phòng tránh áp dụng được ngay khi viết ứng dụng.
- **Nội dung dạy:**
  - Nguyên tắc nền tảng: phòng thủ theo chiều sâu, mặc định từ chối và thực hiện đúng thứ tự kiểm tra trong mỗi handler (xác thực, phân quyền, kiểm tra lược đồ đầu vào, giới hạn tần suất, kiểm tra nghiệp vụ).
  - Phòng hở bề mặt API: định nghĩa lược đồ đầu ra tường minh (chỉ chọn các trường được phép trả về), tắt các phiên bản và endpoint không còn dùng, kiểm soát phương thức HTTP hợp lệ và không trả chi tiết lỗi nội bộ ra ngoài.
  - Phòng lỗi phân quyền và lạm dụng GraphQL: đặt logic kiểm tra quyền ở lớp dịch vụ nghiệp vụ dùng chung và gọi từ mọi resolver (kể cả trường liên kết), tắt introspection ở môi trường vận hành khi không công khai API, giới hạn độ sâu, độ phức tạp truy vấn và tính hạn mức theo chi phí truy vấn thay vì chỉ đếm số yêu cầu HTTP.
  - Phòng lỗi duyệt đường dẫn tệp: ưu tiên ánh xạ mã định danh gián tiếp sang đường dẫn cố định; khi cần mở tệp theo tên thì chuẩn hoá bằng đường dẫn thực, kiểm tra tiền tố thư mục gốc kèm dấu phân cách và chặn liên kết tượng trưng thoát ra ngoài.
  - Phòng lỗi nhận tệp từ người dùng: gom đủ các lớp kiểm (kích thước, danh sách trắng định dạng, kiểm chữ ký tệp, đổi tên ngẫu nhiên, lưu ngoài thư mục web gốc không quyền thực thi, tiêu đề phản hồi an toàn và chính sách dọn tệp).
  - Bảng tổng hợp các cách vá sai phổ biến cho từng nhóm (che trường ở giao diện, chỉ kiểm quyền ở tầng endpoint GraphQL, thay chuỗi ký tự điều hướng một lần, chỉ kiểm phần mở rộng hoặc tiêu đề kiểu tệp) và giải thích ngắn vì sao từng cách đều thất bại.
- **Ví dụ minh hoạ:** bốn đoạn mã TypeScript ngắn, tự chứa, kiểm kiểu độc lập được trên các ngữ cảnh trung lập của bốn bài trước (lịch tàu hoả, thư viện đại học, bản đồ xe buýt, ảnh phong cảnh).
- **Ranh giới không đưa vào:** không trích dẫn mã nguồn hay tên tệp từ thư mục `labs/` hoặc ứng dụng lab mẫu của hệ thống; không viết hướng dẫn tấn công ngược lại các đoạn mã phòng tránh.
- **Điều kiện xong (`LAB-166`):** mỗi nhóm lỗ hổng trong chương đều có giải pháp phòng tránh cụ thể kèm mã ví dụ rõ ràng và phân tích rõ cách vá sai cần tránh.

---

## 4. Phạm vi tài liệu KHÔNG làm và lý do

Xác định rõ ranh giới ngay từ đề cương giúp người viết giữ đúng mức `L0` và giúp người học hiểu đúng vai trò của chuỗi tài liệu nguyên lý.

- **Không giải thích, gợi ý hay nhắc tới bất kỳ lab cụ thể nào:** nếu tài liệu nguyên lý để lộ tên trường GraphQL, đường dẫn tệp, biểu mẫu tải tệp hay dấu hiệu đặc trưng của từng lab, mục tiêu rèn tư duy tự quan sát và suy luận sẽ bị phá vỡ. Gợi ý theo từng bài nằm riêng trong tệp gợi ý của lab đó.
- **Không cung cấp payload, câu truy vấn khai thác hay hướng dẫn thao tác công cụ từng bước:** các thao tác kỹ thuật cụ thể thuộc về quá trình tự thử nghiệm của người học và phần lời giải mở sau khi hoàn thành lab.
- **Không đóng vai trò tài liệu kiến trúc hay vận hành của hệ thống lab:** những nội dung như cách phân lớp môi trường chạy, cấu hình cách ly mạng hay cơ chế dọn tệp của hạ tầng thuộc tài liệu kỹ thuật cho đội ngũ phát triển.
- **Không lặp lại sâu kiến thức cốt lõi của bốn chương trước:** các khái niệm nền về phân quyền dọc và ngang (Chương 1), xác thực và phiên (Chương 2), lỗi xử lý phía máy chủ (Chương 3) hay bảo mật phía trình duyệt (Chương 4) chỉ được dẫn chiếu ngắn gọn khi cần nối mạch, giữ Chương 5 gọn và tập trung.

---

## 5. Tiêu chí duyệt đề cương và quy ước rà soát

### 5.1 Ranh giới gợi ý mức L0 (`CONVENTIONS.md` §6.3)

Tài liệu nguyên lý Chương 5 nằm hoàn toàn ở mức `L0`. Khi viết và rà soát, tác giả và người duyệt đối chiếu trực tiếp với thang gợi ý năm mức để không vượt ranh giới sang các mức sâu hơn:

| Mức  | Được nói                                   | Không được nói                        | Phạm vi áp dụng                                    |
| ---- | ------------------------------------------ | ------------------------------------- | -------------------------------------------------- |
| `L0` | Nguyên lý lớp lỗ hổng nói chung            | Bất cứ chi tiết nào về một lab cụ thể | Toàn bộ chuỗi bài trong `docs/hoc-vien/chuong-05/` |
| `L1` | Vùng chức năng cần nhìn                    | Tên lỗ hổng                           | Chỉ nằm trong tệp gợi ý của từng lab               |
| `L2` | Một câu hỏi dẫn                            | Câu trả lời của chính câu hỏi đó      | Chỉ nằm trong tệp gợi ý của từng lab               |
| `L3` | Tên kỹ thuật, một đường dẫn tài liệu ngoài | Payload, tham số cụ thể, các bước     | Chỉ nằm trong tệp gợi ý của từng lab               |
| `L4` | Toàn bộ lời giải                           | Không có                              | Chỉ mở theo điều kiện trong từng lab               |

Bất kỳ câu văn nào trong `01` đến `05` giúp người học nhận ra điểm gài, tên trường GraphQL, đường dẫn tệp, định dạng tải lên hay kịch bản khai thác của một lab cụ thể đều là lỗi chặn duyệt.

### 5.2 Quy ước trình bày và ngôn ngữ (`CONVENTIONS.md` §7 và §9.3)

Mỗi bài viết trong chuỗi phải đáp ứng đồng thời các quy ước sau:

- **Vị trí lưu trữ (§9.1):** đặt trong `docs/hoc-vien/chuong-05/`, tên file dạng `kebab-case` có tiền tố số thứ tự hai chữ số.
- **Câu ngắn, đoạn gọn (§9.3):** viết câu ngắn, rõ ý; mỗi đoạn văn tối đa ba câu.
- **Cụ thể và có ví dụ (§9.3):** tránh phát biểu chung chung; bài phòng tránh (`05`) bắt buộc có mã ví dụ rõ ràng, tự chứa cho từng nhóm lỗ hổng.
- **Nêu rõ điều không làm (§9.3):** chỉ rõ các hiểu nhầm phổ biến hoặc biện pháp vá sai không nên áp dụng và giải thích vì sao.
- **Giọng văn và xưng hô (§7.1–§7.3):** giọng bình thường, trung tính, không đùa cợt, không dạy đời; xưng hô với người học là **bạn**; không xưng "chúng tôi"; không dùng dấu chấm than.
- **Chữ số và đơn vị (§7.6):** số dưới mười viết bằng chữ trong câu văn; viết bằng chữ số trong bảng, số thứ tự, số chương và mã định danh; thời lượng viết đủ đơn vị.
- **Thuật ngữ thống nhất (§7.7):** dùng đúng `lab`, `flag`, `gợi ý`, `bài thi cuối chương`, `người học`, `giảng viên`. Không dùng các từ thay thế sai quy ước như cách gọi thừa trước từ `lab`, từ tiếng Anh trộn lẫn cho gợi ý hoặc tên gọi sai cho người học và giảng viên.

### 5.3 Tiêu chí duyệt đề cương (`LAB-161`)

Đề cương này đạt điều kiện duyệt khi đáp ứng đủ năm mục dưới đây:

- [x] Xác định rõ đối tượng đọc, vị trí trong lộ trình và mục tiêu học tập của toàn Chương 5.
- [x] Lập bảng đầy đủ năm bài viết từ `01` đến `05`, ánh xạ một-một tới `LAB-162` đến `LAB-166`.
- [x] Mỗi bài nêu rõ kiến thức cần dạy, ví dụ minh hoạ khái niệm trung lập, ranh giới không được viết và điều kiện xong tương ứng.
- [x] Nêu rõ phạm vi toàn bộ tài liệu không làm và lý do.
- [x] Ghi đủ quy ước ranh giới `L0` (§6.3), quy ước trình bày và ngôn ngữ (§7, §9.3) cùng quy trình rà soát trước khi xuất bản.

### 5.4 Quy trình rà soát chuỗi bài viết trước khi xuất bản

Sau khi hoàn thành đủ năm bài viết `01` đến `05` (`LAB-162` đến `LAB-166`), một lượt rà soát độc lập cần kiểm tra bốn hạng mục trước khi phát hành cho người học:

1. **Kiểm tra rò thông tin lab:** đối chiếu toàn bộ ví dụ, lược đồ minh hoạ, tên trường, đường dẫn và tình huống nhận tệp với tất cả lab trong Chương 5 để chắc chắn không có chi tiết nào chỉ thẳng vào một lab.
2. **Kiểm tra tính liền mạch và ranh giới liên chương:** đọc theo thứ tự từ `01` đến `05` để phát hiện thuật ngữ xuất hiện trước khi được giải thích, đồng thời đối chiếu với bốn chương trước để tránh trùng lặp nội dung cốt lõi.
3. **Kiểm tra độ chính xác kỹ thuật:** xác minh các đoạn mã ví dụ ở bài `05` đúng nguyên tắc bảo mật, chạy hoặc kiểm kiểu độc lập được, không mắc lỗi ngược ở bước chuẩn hoá đường dẫn hay kiểm tra tệp và nhất quán với thứ tự kiểm tra trong handler.
4. **Kiểm tra hình thức và thuật ngữ:** rà soát độ dài đoạn tối đa ba câu, giọng trung tính, xưng hô "bạn", không dùng dấu chấm than, quy tắc chữ số, bảng thuật ngữ thống nhất và định dạng Prettier sạch lỗi.
