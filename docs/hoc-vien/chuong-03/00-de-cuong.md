# Đề cương tài liệu nguyên lý Chương 3: Lỗi phía máy chủ — Tiêm dữ liệu, SSRF và Giải tuần tự hoá

> Tài liệu thuộc `docs/hoc-vien/chuong-03/` — bộ tài liệu nguyên lý mức `L0` dành cho người học.
>
> Mã task: `LAB-056`. Phạm vi bao phủ bảy bài viết từ `LAB-057` đến `LAB-063` và tiêu chí rà soát tại `LAB-064`.

---

## 1. Mục tiêu học tập và đối tượng đọc

### Đối tượng đọc

Tài liệu viết cho người học đã nắm vững nền tảng kiểm soát truy cập, phiên đăng nhập và cách yêu cầu HTTP đi từ trình duyệt tới máy chủ ở hai chương trước. Bạn cần đọc hiểu được cấu trúc truy vấn cơ bản và khái niệm ứng dụng web gọi dịch vụ hoặc xử lý dữ liệu phía máy chủ. Bạn chưa cần kinh nghiệm khai thác lỗ hổng phía máy chủ trước khi đọc chương này.

### Mục tiêu học tập của toàn Chương 3

Sau khi đọc xong bảy bài viết nguyên lý của Chương 3, bạn cần đạt được sáu kết quả sau:

- Nắm vững nguyên lý chung của mọi lỗ hổng tiêm dữ liệu: ranh giới giữa **dữ liệu** và **mã hoặc lệnh thực thi** bị phá vỡ khi ứng dụng trộn đầu vào chưa tách biệt vào kênh thông dịch phía máy chủ.
- Áp dụng cùng một nguyên lý gốc đó để lý giải bốn biểu hiện cụ thể gồm tiêm vào truy vấn kho quan hệ, tiêm vào truy vấn kho phi quan hệ, tiêm vào template phía máy chủ (SSTI) và tiêm vào lệnh hệ thống (OS Command Injection).
- Phân biệt rõ bản chất hai nhóm lỗi truy vấn giữa kho quan hệ dựa trên chuỗi cú pháp và kho phi quan hệ dựa trên cấu trúc đối tượng.
- Giải thích được cơ chế yêu cầu phía máy chủ (SSRF) và hiểu ở mức nguyên lý vì sao các bộ lọc dựa trên danh sách đen thường thất bại.
- Giải thích được cơ chế giải tuần tự hoá không an toàn khi ứng dụng khôi phục đối tượng từ luồng dữ liệu đến từ nguồn không tin cậy.
- Trình bày được cách phòng tránh cụ thể và đọc hiểu đoạn mã bảo vệ chuẩn cho từng nhóm lỗ hổng, đồng thời nhận diện các cách vá sai cần tránh.

### Triết lý sắp xếp: nguyên lý trước, biểu hiện sau

Điểm trọng tâm của Chương 3 là dạy **nguyên lý trước, biểu hiện sau**. Thay vì để bạn học thuộc rời rạc từng loại lỗ hổng như những lỗi độc lập, bài `01` chốt một khung tư duy thống nhất về việc trộn dữ liệu với mã hoặc lệnh. Bốn biểu hiện tiêm dữ liệu ở bài `02`, bài `03` và bài `04` đều quy chiếu ngược về đúng khung này trước khi mở rộng sang SSRF (bài `05`), giải tuần tự hoá không an toàn (bài `06`) và tổng hợp biện pháp phòng tránh (bài `07`).

### Vị trí trong lộ trình học

Bộ tài liệu này đóng vai trò tài liệu nguyên lý mức `L0` của toàn Chương 3. Bạn có thể đọc tuần tự trước khi mở lab đầu tiên hoặc tra cứu lại song song khi thực hành lab và chuẩn bị cho bài thi cuối chương. Tài liệu chỉ cung cấp nền tảng khái niệm chung, tách bạch hoàn toàn với hệ thống gợi ý và lời giải của từng lab riêng lẻ.

---

## 2. Cấu trúc bảy bài viết nguyên lý

| STT | Mã task   | Tên file dự kiến                       | Kiến thức cốt lõi cần dạy                                                                                                                                                                              | Ví dụ minh hoạ khái niệm                                                                                                                                                        | Ranh giới KHÔNG nói gì                                                                                                                               |
| --- | --------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01  | `LAB-057` | `01-nguyen-ly-chung-tiem-du-lieu.md`   | Một nguyên lý gốc: trộn dữ liệu với mã hoặc lệnh khi đưa vào trình thông dịch; mô hình bốn mắt xích (đầu vào, điểm ghép, trình thông dịch, hệ quả); quy chiếu sang bốn biểu hiện trong Chương 3.       | Phiếu yêu cầu gửi nhà kho bị viết lẫn chỉ thị điều động vào ô tên hàng; sơ đồ so sánh ghép chung một kênh chuỗi với tách riêng khung lệnh và tham số dữ liệu.                   | Không nêu payload khai thác cụ thể của bất kỳ ngôn ngữ hay công cụ nào; không nhắc tên, đường dẫn hay bối cảnh của lab cụ thể.                       |
| 02  | `LAB-058` | `02-tiem-vao-truy-van-du-lieu.md`      | Tiêm vào truy vấn kho quan hệ (nối chuỗi đổi cú pháp SQL) và kho phi quan hệ (truyền thẳng đối tượng đầu vào chứa toán tử lọc); so sánh điểm giống và khác; phá vỡ hiểu nhầm kho phi quan hệ luôn bền. | Hệ thống tra cứu lịch tàu chạy theo mã tuyến (kho quan hệ nối chuỗi) và danh bạ thư viện tra cứu sách bằng đối tượng lọc JSON (kho phi quan hệ không kiểm tra kiểu).            | Không liệt kê payload SQLi, toán tử khai thác NoSQLi hay kỹ thuật rút trích dữ liệu từng bước; không nhắc bảng, trường hay tham số của lab.          |
| 03  | `LAB-059` | `03-tiem-vao-template-phia-server.md`  | Cơ chế template engine phía máy chủ; phân biệt truyền dữ liệu vào biến đặt chỗ với ghép đầu vào làm mã nguồn template; vì sao đánh giá biểu thức trên máy chủ gây rủi ro thực thi mã; tách biệt XSS.   | Dịch vụ tạo thiệp chúc mừng trực tuyến: so sánh việc điền tên người nhận vào biến mẫu cố định với việc ghép thẳng chuỗi đầu vào vào khung template trước khi biên dịch.         | Không nêu cú pháp thăm dò nhận diện template engine, không đưa payload leo thang ngữ cảnh; không nhắc tên engine hay tính năng xuất tệp của lab.     |
| 04  | `LAB-060` | `04-tiem-vao-lenh-he-thong.md`         | Vai trò của shell khi diễn giải chuỗi lệnh hệ điều hành; rủi ro khi nối đầu vào vào lệnh chạy qua shell; so sánh gọi qua shell với gọi trực tiếp tệp thực thi kèm mảng tham số; nguyên tắc phòng đúng. | Trạm giám sát kiểm tra kết nối tới một tên miền: so sánh luồng ghép chuỗi chuyển qua shell với luồng gọi tiến trình trực tiếp cùng mảng tham số và danh sách trắng tên miền.    | Không liệt kê ký tự nối lệnh, mẹo vượt bộ lọc shell hay cách mở kết nối ngược; không nhắc tên lệnh, tham số hay bối cảnh của lab cụ thể.             |
| 05  | `LAB-061` | `05-yeu-cau-phia-server-ssrf.md`       | Cơ chế SSRF khi máy chủ gửi yêu cầu mạng theo đích đến từ đầu vào; lợi thế vị trí mạng nội bộ của máy chủ; nguyên lý vì sao bộ lọc danh sách đen hay thất bại (biểu diễn địa chỉ, chuyển hướng, DNS).  | Trình đọc tin RSS tải nguồn tin theo địa chỉ người dùng nhập: sơ đồ ranh giới giữa mạng công cộng và vùng dịch vụ nội bộ, cùng khoảng hở giữa bước kiểm tra chuỗi và kết nối.   | Không liệt kê danh sách kỹ thuật vượt lọc, biến thể mã hoá địa chỉ IP hay dải địa chỉ nội bộ mục tiêu; không nhắc tên dịch vụ nội bộ của lab.        |
| 06  | `LAB-062` | `06-giai-tuan-tu-hoa-khong-an-toan.md` | Khái niệm tuần tự hoá và giải tuần tự hoá; phân biệt dữ liệu thuần tuý với luồng chứa kiểu đối tượng và hành vi khởi tạo; rủi ro dựng lại đối tượng từ nguồn không tin cậy và chuỗi hành vi tự động.   | Kiện đồ nội thất tháo rời gửi kèm hướng dẫn lắp ráp: kho nhận tự làm theo mọi chỉ dẫn bên trong kiện hàng mà không xác minh nguồn gửi hay giới hạn loại vật dụng được lắp.      | Không cung cấp chuỗi payload tuần tự hoá khai thác, không nêu tên lớp gadget hay công cụ sinh payload; không chỉ đích danh định dạng dữ liệu lab.    |
| 07  | `LAB-063` | `07-cach-phong-tranh.md`               | Nguyên tắc phòng thủ thống nhất toàn chương; biện pháp phòng tránh cụ thể kèm mã TypeScript tự chứa cho từng nhóm lỗ hổng; các cách vá sai phổ biến cần tránh và lý do chúng không đủ bảo vệ.          | Sáu đoạn mã TypeScript ngắn áp dụng trên đúng các ngữ cảnh trung lập của bài `02` đến bài `06` (kho quan hệ, kho phi quan hệ, template, lệnh hệ thống, SSRF, giải tuần tự hoá). | Không chép mã nguồn hoặc trích dẫn tệp từ thư mục `apps/` hay `labs/`; không chỉ đích danh dòng lỗi trong kho mã hay đảo ngược ví dụ thành cách phá. |

---

## 3. Phân rã nội dung chi tiết từng bài

Các bài viết dưới đây sắp xếp theo trình tự từ nguyên lý gốc đến từng biểu hiện cụ thể, sau đó mở rộng sang hai lớp lỗi phía máy chủ khác và khép lại bằng biện pháp phòng tránh tổng hợp. Bài sau kế thừa trực tiếp khung khái niệm của bài trước để bạn không bị đứt mạch khi đọc.

### Bài 01 · Nguyên lý chung của tiêm dữ liệu (`LAB-057`)

- **File dự kiến:** `docs/hoc-vien/chuong-03/01-nguyen-ly-chung-tiem-du-lieu.md`
- **Mục tiêu:** giúp bạn nắm chắc một nguyên lý gốc duy nhất cho toàn bộ nhóm lỗi tiêm dữ liệu trước khi đi vào từng biểu hiện kỹ thuật.
- **Nội dung dạy:**
  - Bản chất chung của lỗ hổng tiêm dữ liệu: ứng dụng gửi **mã hoặc lệnh** cùng **dữ liệu đầu vào** qua chung một kênh chuỗi tới một trình thông dịch phía máy chủ mà không tách rạch ròi hai thành phần.
  - Mô hình bốn mắt xích của một điểm tiêm: nguồn đầu vào bên ngoài, thao tác ghép nối chuỗi, trình thông dịch đích và sự thay đổi cấu trúc thực thi ngoài ý định ban đầu.
  - Bảng ánh xạ từ một nguyên lý sang bốn biểu hiện trong Chương 3: truy vấn kho quan hệ, truy vấn kho phi quan hệ, template phía máy chủ và lệnh hệ thống (chỉ rõ ở mỗi nơi đâu là khung lệnh, đâu là dữ liệu và đâu là trình thông dịch).
  - Tư duy nhận diện theo nguyên lý: vì sao hiểu ranh giới dữ liệu và mã giúp bạn nhận ra rủi ro ngay cả khi làm việc với trình thông dịch mới chưa từng học.
- **Ví dụ minh hoạ:** phép so sánh phiếu yêu cầu gửi nhà kho (người điền ô tên hàng viết xen thêm chỉ thị điều động khiến nhân viên kho thực hiện theo) kèm sơ đồ so sánh ghép chung kênh chuỗi với tách riêng khung lệnh và tham số.
- **Ranh giới không đưa vào:** không đưa payload khai thác mẫu cho SQL, NoSQL, template hay shell; không nhắc tên, bối cảnh, đường dẫn hay đặc điểm của bất kỳ lab nào; không nhắc công cụ dò tìm hay cách lấy flag.
- **Điều kiện xong (`LAB-057`):** người học đọc một lượt hiểu trọn vẹn nguyên lý gốc và áp dụng được khung giải thích đó cho cả bốn loại tiêm dữ liệu trong Chương 3.

### Bài 02 · Tiêm vào truy vấn dữ liệu (`LAB-058`)

- **File dự kiến:** `docs/hoc-vien/chuong-03/02-tiem-vao-truy-van-du-lieu.md`
- **Mục tiêu:** giúp bạn thấy cùng một nguyên lý trộn dữ liệu và lệnh biểu hiện thế nào trên cả cơ sở dữ liệu quan hệ lẫn kho dữ liệu phi quan hệ.
- **Nội dung dạy:**
  - Kho quan hệ (SQL): cơ chế trình phân tích SQL đọc toàn bộ câu truy vấn dưới dạng một chuỗi duy nhất; điểm gãy xảy ra khi ứng dụng nối thẳng đầu vào vào chuỗi truy vấn khiến đầu vào thay đổi mệnh đề điều kiện hoặc cấu trúc câu lệnh.
  - Kho phi quan hệ (NoSQL): truy vấn thường biểu diễn bằng cấu trúc đối tượng thay vì chuỗi SQL, nhưng điểm gãy vẫn xảy ra khi ứng dụng lấy thẳng đối tượng đầu vào từ yêu cầu HTTP để ghép vào bộ lọc mà không kiểm tra kiểu dữ liệu.
  - Bảng so sánh hai loại kho theo ba tiêu chí: định dạng khung truy vấn, điểm mất ranh giới dữ liệu với lệnh và hệ quả thường gặp đối với tính bảo mật dữ liệu.
  - Hiểu nhầm phổ biến cần tránh: chuyển từ kho quan hệ sang kho phi quan hệ hoặc chỉ dùng cú pháp truy vấn hiện đại không tự động loại bỏ lỗi tiêm nếu thiếu kiểm soát kiểu và tham số.
- **Ví dụ minh hoạ:** hệ thống tra cứu lịch tàu chạy theo mã tuyến (kho quan hệ nối chuỗi vào câu lệnh lọc) và hệ thống danh bạ thư viện tra cứu đầu sách bằng đối tượng lọc JSON (kho phi quan hệ truyền trực tiếp đầu vào chưa kiểm tra kiểu).
- **Ranh giới không đưa vào:** không liệt kê chuỗi payload SQLi hay danh sách toán tử khai thác NoSQLi; không trình bày kỹ thuật rút trích dữ liệu từng bước hay tấn công mù; không nhắc tên bảng, bộ sưu tập, cột hay tham số của bất kỳ lab nào.
- **Điều kiện xong (`LAB-058`):** bao phủ đầy đủ và cân bằng cả kho quan hệ lẫn kho phi quan hệ, quy chiếu rõ về nguyên lý ở bài `01`.

### Bài 03 · Tiêm vào template phía máy chủ (`LAB-059`)

- **File dự kiến:** `docs/hoc-vien/chuong-03/03-tiem-vao-template-phia-server.md`
- **Mục tiêu:** giúp bạn hiểu vì sao template engine phía máy chủ trở nên nguy hiểm khi nhận đầu vào từ bên ngoài làm một phần của mã mẫu.
- **Nội dung dạy:**
  - Chức năng của template engine phía máy chủ: kết hợp khung giao diện hoặc tài liệu cố định với dữ liệu động trước khi trả kết quả về cho trình duyệt.
  - Hai cách sử dụng trái ngược hoàn toàn: truyền đầu vào làm **giá trị biến** cho mẫu đã biên dịch sẵn (đầu vào nằm trong vùng dữ liệu) so với ghép đầu vào trực tiếp vào **chuỗi mã mẫu** trước khi biên dịch (đầu vào trở thành mã nguồn template).
  - Vì sao lỗi này đặc biệt nguy hiểm: nhiều template engine hỗ trợ biểu thức logic, gọi phương thức và truy cập ngữ cảnh máy chủ, nên việc đánh giá mã mẫu không tin cậy có thể dẫn tới đọc thông tin nhạy cảm hoặc thực thi mã trên máy chủ.
  - Phân biệt rõ với lỗi phía trình duyệt: SSTI diễn ra khi máy chủ dựng nội dung, khác với kịch bản chạy trên trình duyệt của người xem ở chương sau.
- **Ví dụ minh hoạ:** dịch vụ tạo thiệp chúc mừng trực tuyến cho phép chọn mẫu thiệp có sẵn và điền tên người nhận, so sánh luồng truyền tên vào biến đặt chỗ cố định với luồng ghép thẳng nội dung người dùng gõ vào chuỗi khung mẫu.
- **Ranh giới không đưa vào:** không nêu chuỗi cú pháp thăm dò để nhận diện loại template engine; không đưa payload leo thang ngữ cảnh hay thực thi lệnh; không nhắc tên template engine đang cài trong ứng dụng lab hoặc chức năng xuất tệp của lab.
- **Điều kiện xong (`LAB-059`):** giải thích rõ vì sao template engine phía máy chủ nguy hiểm khi nhận đầu vào làm mã mẫu, tách biệt rành mạch vai trò biến dữ liệu và mã template.

### Bài 04 · Tiêm vào lệnh hệ thống (`LAB-060`)

- **File dự kiến:** `docs/hoc-vien/chuong-03/04-tiem-vao-lenh-he-thong.md`
- **Mục tiêu:** giúp bạn hiểu cơ chế tiêm vào lệnh hệ điều hành, vai trò của shell trong điểm gãy và nguyên tắc phòng tránh đúng ngay từ gốc.
- **Nội dung dạy:**
  - Khi nào ứng dụng gọi lệnh hệ điều hành và vai trò của shell như một trình thông dịch trung gian có nhiệm vụ phân tách lệnh, mở rộng biến và điều hướng luồng vào ra.
  - Điểm gãy bảo mật: nối chuỗi đầu vào vào dòng lệnh rồi chuyển qua shell khiến đầu vào có thể bị shell diễn giải thành tham số phụ hoặc lệnh mới chạy dưới quyền của tiến trình ứng dụng.
  - So sánh hai cách gọi tiến trình: gọi qua shell diễn giải chuỗi lệnh so với gọi trực tiếp tệp thực thi kèm mảng tham số tách biệt (mỗi phần tử chỉ là một đối số dữ liệu, không đi qua bước phân tách của shell).
  - Nguyên tắc phòng đúng: ưu tiên thư viện gốc thay vì gọi chương trình ngoài; khi bắt buộc phải gọi thì tắt shell, truyền mảng tham số cố định và kiểm tra đầu vào theo danh sách trắng chặt chẽ; giải thích vì sao chỉ chặn vài ký tự đặc biệt thường bỏ sót.
- **Ví dụ minh hoạ:** công cụ giám sát hạ tầng kiểm tra khả năng kết nối tới một tên miền, đối chiếu luồng ghép chuỗi gọi qua shell với luồng gọi tiến trình trực tiếp kèm mảng tham số và kiểm tra định dạng tên miền theo danh sách trắng.
- **Ranh giới không đưa vào:** không liệt kê danh sách ký tự phân tách lệnh hay kỹ thuật vượt bộ lọc shell; không hướng dẫn đọc tệp nhạy cảm, thiết lập kết nối ngược hay thoát vùng cách ly; không nhắc tên lệnh, tham số hay bối cảnh của bất kỳ lab nào.
- **Điều kiện xong (`LAB-060`):** giải thích trọn vẹn nguyên lý hình thành lỗ hổng tiêm lệnh hệ thống và trình bày rõ nguyên tắc phòng tránh đúng.

### Bài 05 · Yêu cầu phía máy chủ (SSRF) và vì sao bộ lọc hay thất bại (`LAB-061`)

- **File dự kiến:** `docs/hoc-vien/chuong-03/05-yeu-cau-phia-server-ssrf.md`
- **Mục tiêu:** giúp bạn hiểu bản chất SSRF, rủi ro từ vị trí mạng của máy chủ và nguyên lý giải thích vì sao các bộ lọc danh sách đen thường không đáng tin cậy.
- **Nội dung dạy:**
  - Định nghĩa yêu cầu phía máy chủ (SSRF): tính năng hợp lệ cho phép máy chủ thay mặt người dùng tải tài nguyên từ một địa chỉ, nhưng đầu vào bên ngoài lại điều khiển được đích đến của kết nối.
  - Vì sao máy chủ ở vị trí nhạy cảm hơn trình duyệt: từ bên trong mạng máy chủ, một yêu cầu gửi đi có thể chạm tới dịch vụ nội bộ, cổng chỉ lắng nghe cục bộ hoặc điểm cuối thông tin hạ tầng vốn bị tường lửa chặn từ internet.
  - Bốn nguyên nhân ở mức nguyên lý khiến bộ lọc kiểu danh sách đen hay thất bại: một địa chỉ đích có nhiều dạng biểu diễn hợp lệ khác nhau; trình phân tích URL ở bước kiểm tra và thư viện mạng ở bước kết nối có thể hiểu cùng một chuỗi theo hai cách khác nhau; phản hồi chuyển hướng HTTP làm đích đến cuối cùng đổi sau khi đã qua vòng lọc đầu; kết quả phân giải tên miền có thể thay đổi giữa thời điểm kiểm tra và thời điểm mở kết nối.
  - Hướng tư duy phòng tránh đúng: tách biệt mạng nội bộ ở tầng hạ tầng, hạn chế gọi địa chỉ tuỳ ý và áp dụng danh sách trắng đích đến thay vì cố chặn từng mẫu chuỗi xấu.
- **Ví dụ minh hoạ:** trình đọc tin RSS cho phép người dùng nhập địa chỉ nguồn tin để máy chủ tải về tóm tắt, kèm sơ đồ phân vùng mạng công cộng với mạng nội bộ và sơ đồ minh hoạ khoảng hở giữa bước kiểm tra chuỗi địa chỉ với bước mở kết nối thực tế.
- **Ranh giới không đưa vào:** không liệt kê các cách vượt bộ lọc cụ thể, không đưa chuỗi biến thể mã hoá địa chỉ IP, không nêu dải địa chỉ nội bộ hay đường dẫn dịch vụ nội bộ cụ thể; không tiết lộ dịch vụ nội bộ hay quy tắc lọc của bất kỳ lab nào.
- **Điều kiện xong (`LAB-061`):** giải thích mạch lạc nguyên lý SSRF và nguyên nhân gốc khiến bộ lọc danh sách đen hay thất bại, tuyệt đối không liệt kê cách vượt lọc cụ thể.

### Bài 06 · Giải tuần tự hoá không an toàn (`LAB-062`)

- **File dự kiến:** `docs/hoc-vien/chuong-03/06-giai-tuan-tu-hoa-khong-an-toan.md`
- **Mục tiêu:** giúp bạn hiểu quá trình tuần tự hoá, ranh giới giữa dữ liệu thuần tuý với đối tượng có hành vi và vì sao giải tuần tự hoá đầu vào không tin cậy gây rủi ro nghiêm trọng.
- **Nội dung dạy:**
  - Tuần tự hoá và giải tuần tự hoá là gì: cách ứng dụng chuyển đối tượng trong bộ nhớ thành chuỗi văn bản hoặc luồng byte để lưu trữ, truyền qua mạng rồi khôi phục lại trạng thái ban đầu.
  - Phân biệt hai loại định dạng: định dạng trao đổi dữ liệu thuần tuý (chỉ mang giá trị cơ bản như chuỗi, số, mảng, bản đồ) so với định dạng tuần tự hoá đối tượng gốc (mang theo tên lớp, cấu trúc lồng nhau và có thể kích hoạt hàm khởi tạo khi khôi phục).
  - Điểm gãy bảo mật: ứng dụng nhận luồng dữ liệu đã tuần tự hoá từ phía trình duyệt hoặc kênh bên ngoài rồi giải tuần tự hoá trực tiếp mà không kiểm chứng tính toàn vẹn và không giới hạn loại dữ liệu được dựng lại.
  - Giải thích ở mức nguyên lý cách chuỗi hành vi có sẵn trong ứng dụng (gadget) có thể bị kích hoạt tự động trong lúc khôi phục đối tượng, dẫn tới thay đổi trạng thái nghiệp vụ hoặc thực thi mã ngoài ý muốn.
- **Ví dụ minh hoạ:** phép so sánh kiện đồ nội thất tháo rời kèm bản hướng dẫn lắp ráp gửi tới kho: nếu kho tự động thực hiện mọi chỉ dẫn ghi bên trong kiện hàng mà không xác minh nguồn gửi hay giới hạn loại vật dụng được phép lắp, bên gửi có thể lồng chỉ dẫn ngoài ý muốn vào cùng kiện hàng.
- **Ranh giới không đưa vào:** không cung cấp chuỗi payload tuần tự hoá khai thác, không nêu tên lớp gadget cụ thể hay công cụ tạo payload; không nhắc thư viện, tên cookie hay cấu trúc phiên của bất kỳ lab nào.
- **Điều kiện xong (`LAB-062`):** giải thích rõ ràng, dễ hiểu nguyên lý giải tuần tự hoá không an toàn và ranh giới giữa dữ liệu thuần tuý với đối tượng mang hành vi.

### Bài 07 · Cách phòng tránh từng loại (`LAB-063`)

- **File dự kiến:** `docs/hoc-vien/chuong-03/07-cach-phong-tranh.md`
- **Mục tiêu:** giúp bạn chuyển hoá nguyên lý của sáu bài trước thành kỹ thuật phòng tránh cụ thể và mã nguồn mẫu dùng được ngay khi xây dựng ứng dụng.
- **Nội dung dạy:**
  - Nguyên tắc nền tảng cho toàn bộ Chương 3: tách tuyệt đối dữ liệu khỏi mã hoặc lệnh, kiểm soát đầu vào theo danh sách trắng, chỉ cấp quyền tối thiểu cho tiến trình và tầng mạng của máy chủ.
  - Phòng tiêm vào truy vấn dữ liệu: dùng truy vấn tham số hoá hoặc câu lệnh chuẩn bị sẵn cho kho quan hệ; kiểm tra lược đồ kiểu dữ liệu chặt chẽ để đảm bảo đầu vào là giá trị vô hướng thay vì đối tượng toán tử cho kho phi quan hệ.
  - Phòng tiêm vào template phía máy chủ: giữ khung mẫu cố định trong mã nguồn hoặc kho tin cậy, chỉ truyền đầu vào qua đối tượng biến dữ liệu và bật chế độ thoát ký tự mặc định của engine.
  - Phòng tiêm vào lệnh hệ thống: ưu tiên dùng thư viện gốc trong ngôn ngữ thay vì gọi lệnh ngoài; nếu bắt buộc gọi chương trình ngoài thì dùng lời gọi không qua shell với mảng tham số cố định và đối chiếu đầu vào với danh sách trắng.
  - Phòng SSRF: kiểm soát đích đến bằng danh sách trắng tên miền và giao thức được phép, kiểm tra địa chỉ IP sau bước phân giải DNS trước khi kết nối, tắt hoặc kiểm tra lại chuyển hướng và cô lập kết nối ra ngoài ở tầng mạng.
  - Phòng giải tuần tự hoá không an toàn: ưu tiên định dạng dữ liệu thuần tuý như JSON kèm xác thực lược đồ nghiêm ngặt; nếu phải lưu trạng thái phía trình duyệt thì ký xác thực tính toàn vẹn ở máy chủ và không giải tuần tự hoá kiểu đối tượng tuỳ ý từ nguồn bên ngoài.
  - Các cách vá sai cần tránh: lọc theo danh sách đen từ khoá, thoát ký tự thủ công bằng biểu thức chính quy chắp vá, chỉ kiểm tra chuỗi URL trước khi gọi mạng hoặc mã hoá Base64 luồng dữ liệu rồi coi đó là biện pháp bảo vệ.
- **Ví dụ minh hoạ:** sáu đoạn mã TypeScript ngắn, tự chứa, minh hoạ cách viết đúng cho từng loại lỗ hổng trên đúng các ngữ cảnh trung lập của bài `02` đến bài `06` (lịch tàu chạy, danh bạ thư viện, thiệp chúc mừng, trạm giám sát mạng, trình đọc tin RSS và dữ liệu trạng thái JSON có lược đồ).
- **Ranh giới không đưa vào:** không sao chép mã nguồn hay nêu tên tệp từ thư mục `apps/` hoặc `labs/` trong kho mã; không chỉ đích danh dòng lỗi hay dấu `VULN(` trong ứng dụng lab; không đảo ngược ví dụ phòng tránh thành hướng dẫn tấn công.
- **Điều kiện xong (`LAB-063`):** mỗi nhóm lỗ hổng trong Chương 3 đều có biện pháp phòng tránh cụ thể kèm mã ví dụ rõ ràng và danh sách cách vá sai cần tránh.

---

## 4. Phạm vi tài liệu KHÔNG làm và lý do

Ghi rõ giới hạn ngay từ đề cương giúp người viết giữ vững ranh giới mức `L0` và giúp người học hiểu đúng vai trò của bộ tài liệu nguyên lý.

- **Không giải thích, gợi ý hay nhắc tới một lab cụ thể:** nếu người học thấy tên chức năng, tên tham số, tên dịch vụ nội bộ hay dấu vết của một lab ngay trong tài liệu nguyên lý, quá trình tự quan sát và suy luận sẽ bị phá vỡ. Gợi ý theo từng lab nằm riêng trong tệp gợi ý của lab đó.
- **Không liệt kê payload, danh sách kỹ thuật vượt lọc hay hướng dẫn dùng công cụ khai thác:** đặc biệt với nhóm lỗi tiêm dữ liệu, SSRF có bộ lọc và giải tuần tự hoá, việc đưa sẵn chuỗi payload hay bảng mẹo vượt lọc sẽ biến tài liệu nguyên lý thành sách giải mẫu và làm mất giá trị luyện tư duy.
- **Không mô tả kiến trúc vận hành hay cơ chế cách ly của nền tảng lab:** tài liệu nguyên lý không đề cập cách dựng container, giới hạn tài nguyên, phân loại hạ tầng hay cách sinh flag. Những nội dung này thuộc tài liệu kỹ thuật nội bộ dành cho đội ngũ phát triển.
- **Không mở rộng sang các lớp lỗ hổng thuộc chương khác:** các chủ đề như xác thực phiên, phân quyền ở Chương 1–2 hoặc lỗi phía trình duyệt như XSS, CSRF ở Chương 4 được giữ tách biệt để Chương 3 tập trung trọn vẹn vào lỗ hổng phía máy chủ.

---

## 5. Tiêu chí duyệt đề cương và quy ước rà soát

### 5.1 Ranh giới gợi ý mức L0 (`CONVENTIONS.md` §6.3)

Toàn bộ tài liệu nguyên lý Chương 3 nằm tuyệt đối ở mức `L0`. Khi viết và rà soát, tác giả và người duyệt đối chiếu trực tiếp với thang gợi ý năm mức để bảo đảm không tràn sang các mức sâu hơn:

| Mức  | Được nói                                  | Không được nói                        | Phạm vi áp dụng                                    |
| ---- | ----------------------------------------- | ------------------------------------- | -------------------------------------------------- |
| `L0` | Nguyên lý lớp lỗ hổng nói chung           | Bất cứ chi tiết nào về một lab cụ thể | Toàn bộ chuỗi bài trong `docs/hoc-vien/chuong-03/` |
| `L1` | Vùng chức năng cần nhìn                   | Tên lỗ hổng                           | Chỉ nằm trong tệp gợi ý của từng lab               |
| `L2` | Một câu hỏi dẫn                           | Câu trả lời của câu hỏi đó            | Chỉ nằm trong tệp gợi ý của từng lab               |
| `L3` | Tên kỹ thuật, một liên kết tài liệu ngoài | Payload, tham số cụ thể, các bước     | Chỉ nằm trong tệp gợi ý của từng lab               |
| `L4` | Toàn bộ lời giải                          | Không có                              | Chỉ mở theo điều kiện trong từng lab               |

Bất kỳ câu văn nào trong `01` đến `07` chứa payload khai thác, liệt kê cách vượt bộ lọc cụ thể, hoặc để lộ điểm gài, tên đường dẫn, tên dịch vụ nội bộ hay bối cảnh của một lab cụ thể đều là lỗi chặn duyệt.

### 5.2 Quy ước trình bày và ngôn ngữ (`CONVENTIONS.md` §7 và §9.3)

Mỗi bài viết trong chuỗi phải đáp ứng đồng thời bảy quy ước sau:

- **Vị trí lưu trữ (§9.1):** đặt trong `docs/hoc-vien/chuong-03/`, tên file dạng `kebab-case` có tiền tố số thứ tự hai chữ số.
- **Câu ngắn, đoạn gọn (§9.3):** viết câu ngắn, rõ ý; mỗi đoạn văn tối đa ba câu.
- **Cụ thể và có ví dụ (§9.3):** tránh phát biểu chung chung; dùng ví dụ trung lập nhất quán và cung cấp mã ví dụ tự chứa ở bài `07` cho từng nhóm lỗ hổng.
- **Nêu rõ điều không làm (§9.3):** chỉ rõ các cách hiểu sai hoặc biện pháp vá sai không nên áp dụng và giải thích vì sao chúng thất bại.
- **Giọng văn và xưng hô (§7.1–§7.3):** giọng bình thường, trung tính, không đùa cợt, không dạy đời; xưng hô với người học là **bạn**; không xưng "chúng tôi"; không dùng dấu chấm than.
- **Chữ số (§7.6):** số dưới mười viết bằng chữ trong câu văn; viết bằng chữ số trong bảng, số thứ tự và mã định danh.
- **Thuật ngữ thống nhất (§7.7):** dùng đúng `lab`, `flag`, `gợi ý`, `bài thi cuối chương`, `người học`, `giảng viên`. Không dùng các từ thay thế sai quy ước như cách gọi thừa trước từ `lab`, từ tiếng Anh trộn lẫn cho gợi ý hoặc tên gọi sai cho người học và giảng viên.

### 5.3 Tiêu chí duyệt đề cương (`LAB-056`)

Đề cương này đạt điều kiện duyệt khi đáp ứng đủ sáu mục dưới đây:

- [x] Xác định rõ đối tượng đọc, mục tiêu học tập và triết lý dạy nguyên lý chung "trộn dữ liệu với mã/lệnh" trước, biểu hiện sau của Chương 3.
- [x] Lập bảng đầy đủ bảy bài viết từ `01` đến `07`, ánh xạ một-một tới `LAB-057` đến `LAB-063`.
- [x] Mỗi bài nêu rõ kiến thức cần dạy, ví dụ minh hoạ khái niệm trung lập, ranh giới không được viết và điều kiện xong tương ứng.
- [x] Nêu rõ phạm vi toàn bộ tài liệu không làm và lý do, nhấn mạnh không tiết lộ lab, không liệt kê payload và không liệt kê cách vượt bộ lọc.
- [x] Ghi đủ quy ước ranh giới `L0` (§6.3) và quy ước trình bày, giọng văn, thuật ngữ (§7, §9.3).
- [x] Chốt quy trình kiểm duyệt độc lập trước khi xuất bản theo `LAB-064`.

### 5.4 Quy trình rà soát chuỗi bài viết trước khi xuất bản (`LAB-064`)

Sau khi hoàn thành đủ bảy bài viết từ `01` đến `07`, một lượt rà soát độc lập (`LAB-064`) cần kiểm tra bốn hạng mục trước khi phát hành cho người học:

1. **Kiểm tra rò thông tin lab và cấm payload:** đối chiếu toàn bộ ví dụ, sơ đồ, tên trường, tên dịch vụ và đoạn mã với tất cả lab trong Chương 3 để chắc chắn không có chi tiết nào chỉ thẳng vào một lab, không có chuỗi payload khai thác và không liệt kê mẹo vượt bộ lọc SSRF hay shell.
2. **Kiểm tra mạch nguyên lý trước, biểu hiện sau:** đọc liền từ bài `01` đến bài `07` dưới góc nhìn người học để chắc chắn bốn biểu hiện ở bài `02` đến bài `04` đều quy chiếu nhất quán về nguyên lý ở bài `01` và không xuất hiện thuật ngữ trước khi được giải thích.
3. **Kiểm tra độ chính xác kỹ thuật:** xác minh sáu đoạn mã phòng tránh ở bài `07` đúng nguyên tắc bảo mật, kiểm kiểu sạch lỗi và không mắc lỗi ngược hay hướng dẫn vá chắp vá.
4. **Kiểm tra hình thức và thuật ngữ:** rà soát độ dài đoạn tối đa ba câu, giọng trung tính, xưng hô "bạn", không có dấu chấm than, chữ số đúng §7.6, thuật ngữ thống nhất theo §7.7 và định dạng Prettier sạch lỗi.
