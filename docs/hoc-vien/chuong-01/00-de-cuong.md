# Đề cương tài liệu nguyên lý Chương 1: Kiểm soát truy cập và luồng nghiệp vụ

> Tài liệu thuộc `docs/hoc-vien/chuong-01/` — bộ tài liệu nguyên lý mức `L0` dành cho người học.
>
> Mã task: `L01-001`. Phạm vi bao phủ sáu bài viết từ `L01-002` đến `L01-007` và tiêu chí rà soát tại `L01-008`.

---

## 1. Mục tiêu học tập và đối tượng đọc

### Đối tượng đọc

Tài liệu viết cho người học mới bắt đầu, chưa từng tìm hiểu về kiểm soát truy cập hay bảo mật ứng dụng web. Bạn chỉ cần biết cách một trang web gửi yêu cầu HTTP cơ bản từ trình duyệt tới máy chủ. Bạn không cần kinh nghiệm kiểm thử bảo mật trước khi đọc chương này.

### Mục tiêu học tập của toàn Chương 1

Sau khi đọc xong sáu bài viết nguyên lý của Chương 1, bạn cần đạt được năm kết quả sau:

- Phân biệt rành mạch giữa xác thực danh tính và kiểm soát quyền truy cập ở phía máy chủ.
- Nhận diện và phân biệt hai nhóm lỗi phân quyền phổ biến là vượt quyền dọc và vượt quyền ngang.
- Giải thích được cơ chế hình thành ba dạng lỗ hổng trọng tâm: tham chiếu đối tượng trực tiếp (IDOR), gán thuộc tính hàng loạt (Mass Assignment) và bỏ bước trong luồng nghiệp vụ.
- Hiểu vì sao các biện pháp che giấu ở phía trình duyệt không thể thay thế bước kiểm tra tại máy chủ.
- Trình bày được cách phòng tránh cụ thể và đọc hiểu đoạn mã bảo vệ chuẩn cho từng loại lỗ hổng khi tự viết ứng dụng.

### Vị trí trong lộ trình học

Bộ tài liệu này đóng vai trò tài liệu nguyên lý mức `L0` của toàn Chương 1. Bạn có thể đọc trước khi mở lab đầu tiên hoặc tra cứu lại song song khi thực hành lab và chuẩn bị cho bài thi cuối chương. Tài liệu chỉ cung cấp nền tảng khái niệm chung, tách bạch hoàn toàn với hệ thống gợi ý và lời giải của từng lab riêng lẻ.

---

## 2. Cấu trúc sáu bài viết nguyên lý

| STT | Mã task   | Tên file dự kiến                       | Kiến thức cốt lõi cần dạy                                                                                                                                                                                  | Ví dụ minh hoạ khái niệm                                                                                                                                                       | Ranh giới KHÔNG nói gì                                                                                                               |
| --- | --------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| 01  | `L01-002` | `01-kiem-soat-truy-cap-la-gi.md`       | Khái niệm kiểm soát truy cập; phân biệt xác thực và phân quyền; mô hình chủ thể, tài nguyên, hành động; vì sao máy chủ mới là nơi ra quyết định.                                                           | Thẻ ra vào toà nhà (quẹt thẻ xác nhận danh tính và quyền mở từng phòng); sơ đồ luồng yêu cầu đi qua chốt kiểm tra ở máy chủ.                                                   | Không nhắc tên, bối cảnh, đường dẫn hay đặc điểm của bất kỳ lab nào; không nêu cách lấy flag hay công cụ khai thác.                  |
| 02  | `L01-003` | `02-phan-quyen-doc-va-ngang.md`        | Định nghĩa phân quyền dọc và phân quyền ngang; sự khác nhau về vai trò và phạm vi dữ liệu; hệ quả khi thiếu từng lớp kiểm tra; kết hợp hai lớp trong thực tế.                                              | Hệ thống thư viện trực tuyến có độc giả và thủ thư: độc giả xem dữ liệu của độc giả khác (ngang) và độc giả gọi chức năng xoá đầu sách của thủ thư (dọc).                      | Không liên hệ với cấu trúc vai trò, đường dẫn ẩn hay khu vực đặc quyền của lab cụ thể; không hướng dẫn kỹ thuật dò đường dẫn.        |
| 03  | `L01-004` | `03-tham-chieu-doi-tuong-truc-tiep.md` | Khái niệm tham chiếu đối tượng trực tiếp (IDOR); vai trò của định danh từ phía trình duyệt; nguyên nhân gốc khi máy chủ chỉ kiểm tra đăng nhập mà quên kiểm tra chủ sở hữu; vì sao giấu định danh chưa đủ. | Ứng dụng ghi chú cá nhân tải bài ghi chú theo mã định danh: máy chủ tìm thấy bản ghi nhưng không đối chiếu chủ sở hữu với phiên hiện tại.                                      | Không mô tả cách khai thác từng bước, không nêu payload, không nhắc tên tài nguyên hay tham số của lab trong chương.                 |
| 04  | `L01-005` | `04-gan-thuoc-tinh-hang-loat.md`       | Khái niệm gán thuộc tính hàng loạt (Mass Assignment); cơ chế tự động ánh xạ đầu vào vào mô hình dữ liệu; vì sao khung làm việc và ORM dễ mắc lỗi khi không lọc danh sách trắng.                            | Biểu mẫu cập nhật tiểu sử trên diễn đàn chỉ hiển thị tên và ảnh đại diện, nhưng bản ghi tài khoản còn chứa trường trạng thái nội bộ dễ bị ghi đè khi gán thẳng thân yêu cầu.   | Không nêu tên trường dữ liệu hay tên endpoint của lab cụ thể; không đưa ví dụ thân JSON khai thác nhằm thay đổi quyền hạn trong lab. |
| 05  | `L01-006` | `05-luong-nghiep-vu-va-bo-buoc.md`     | Khái niệm luồng nghiệp vụ nhiều bước; máy trạng thái và trạng thái hợp lệ; lỗi bỏ bước khi máy chủ chỉ kiểm tra từng yêu cầu rời rạc mà tin vào thứ tự giao diện.                                          | Quy trình đăng ký thi chứng chỉ gồm ba bước (chọn môn, xác nhận lệ phí, cấp phiếu báo danh): bỏ qua bước giữa khi máy chủ không kiểm tra trạng thái tiên quyết.                | Không nhắc bối cảnh hay quy trình cụ thể của bất kỳ lab nào; không đưa chuỗi yêu cầu để vượt bước trong lab.                         |
| 06  | `L01-007` | `06-cach-phong-tranh-tung-loai.md`     | Nguyên tắc mặc định từ chối và thứ tự kiểm tra trong handler; cách phòng tránh kèm mã ví dụ chạy được cho cả bốn nhóm lỗ hổng; các cách vá sai thường gặp.                                                 | Các đoạn mã TypeScript ngắn minh hoạ: kiểm tra vai trò tập trung, lọc chủ sở hữu trong truy vấn, danh sách trắng bằng lược đồ kiểm tra đầu vào, bảng chuyển trạng thái hợp lệ. | Không chép mã nguồn của ứng dụng lab hay chỉ đích danh dòng lỗi trong repo; không đảo ngược ví dụ vá thành hướng dẫn phá bài.        |

---

## 3. Phân rã nội dung chi tiết từng bài

Mỗi bài viết dưới đây tuân theo trình tự từ dễ đến khó. Bài sau kế thừa khái niệm của bài trước để người học không bị nhảy cóc kiến thức.

### Bài 01 · Kiểm soát truy cập là gì (`L01-002`)

- **File dự kiến:** `docs/hoc-vien/chuong-01/01-kiem-soat-truy-cap-la-gi.md`
- **Mục tiêu:** giúp người học chưa có nền tảng hiểu kiểm soát truy cập giải quyết vấn đề gì và khác gì với đăng nhập.
- **Nội dung dạy:**
  - Phân biệt xác thực (trả lời "bạn là ai") và phân quyền (trả lời "bạn được làm gì trên tài nguyên nào").
  - Ba thành phần cơ bản của một quyết định truy cập: chủ thể, tài nguyên, hành động.
  - Ranh giới tin cậy giữa trình duyệt và máy chủ: mọi ràng buộc chỉ đặt trên giao diện đều có thể bị bỏ qua.
- **Ví dụ minh hoạ:** phép so sánh thẻ vào toà nhà và bảng minh hoạ ba câu hỏi máy chủ cần trả lời cho một yêu cầu HTTP thông thường.
- **Ranh giới không đưa vào:** không nhắc tên hay bối cảnh ứng dụng của bất kỳ lab nào, không nhắc thao tác chặn sửa gói tin.
- **Điều kiện xong (`L01-002`):** người chưa biết gì đọc một lượt là hiểu khái niệm gốc, không có chi tiết gắn với bài thực hành cụ thể.

### Bài 02 · Phân quyền dọc và ngang khác nhau thế nào (`L01-003`)

- **File dự kiến:** `docs/hoc-vien/chuong-01/02-phan-quyen-doc-va-ngang.md`
- **Mục tiêu:** giúp bạn phân loại chính xác một sự cố truy cập thuộc chiều dọc hay chiều ngang.
- **Nội dung dạy:**
  - Phân quyền dọc: phân tách chức năng giữa các vai trò có mức đặc quyền khác nhau.
  - Phân quyền ngang: phân tách dữ liệu giữa những tài khoản có cùng vai trò.
  - Bảng so sánh hai chiều theo tiêu chí đối tượng bị ảnh hưởng, nguyên nhân thường gặp và tác động.
  - Trường hợp một chức năng cần đồng thời cả hai lớp kiểm tra.
- **Ví dụ minh hoạ:** hệ thống thư viện trực tuyến với vai trò độc giả và thủ thư, gồm một tình huống vượt quyền ngang và một tình huống vượt quyền dọc.
- **Ranh giới không đưa vào:** không lấy ví dụ từ cấu trúc quyền của lab trong chương, không chỉ cách dò chức năng ẩn hay lấy dữ liệu để tìm flag.
- **Điều kiện xong (`L01-003`):** có ít nhất một ví dụ rõ ràng, tách biệt cho mỗi loại phân quyền dọc và ngang.

### Bài 03 · Tham chiếu đối tượng trực tiếp (`L01-004`)

- **File dự kiến:** `docs/hoc-vien/chuong-01/03-tham-chieu-doi-tuong-truc-tiep.md`
- **Mục tiêu:** giúp bạn hiểu bản chất của IDOR và vì sao lỗi này phổ biến trong ứng dụng web.
- **Nội dung dạy:**
  - Tham chiếu đối tượng trực tiếp là gì: cách ứng dụng dùng mã định danh trong đường dẫn, tham số truy vấn hoặc thân yêu cầu để trỏ tới bản ghi.
  - Khi nào tham chiếu trực tiếp trở nên không an toàn: máy chủ kiểm tra tài khoản đã đăng nhập nhưng không kiểm tra tài khoản đó có quyền trên bản ghi được gọi hay không.
  - Hiểu nhầm phổ biến: dùng mã định danh ngẫu nhiên dài (như UUID) chỉ làm khó việc đoán mã, không thay thế bước kiểm tra quyền sở hữu.
- **Ví dụ minh hoạ:** ứng dụng ghi chú cá nhân cho phép xem một ghi chú theo mã định danh, minh hoạ hai luồng đối chiếu đúng và sai ở mức khái niệm.
- **Ranh giới không đưa vào:** không hướng dẫn liệt kê mã định danh, không đưa payload mẫu, không nhắc tên tài nguyên, bản ghi hay tham số của bất kỳ lab nào.
- **Điều kiện xong (`L01-004`):** giải thích trọn vẹn nguyên lý hình thành lỗ hổng mà không nêu cách khai thác bất kỳ bài nào.

### Bài 04 · Gán thuộc tính hàng loạt (`L01-005`)

- **File dự kiến:** `docs/hoc-vien/chuong-01/04-gan-thuoc-tinh-hang-loat.md`
- **Mục tiêu:** giúp bạn hiểu cơ chế liên kết dữ liệu tự động của khung làm việc và rủi ro khi tin vào cấu trúc biểu mẫu.
- **Nội dung dạy:**
  - Cơ chế gán thuộc tính hàng loạt trong các khung làm việc web và ORM: tiện lợi vì giảm mã lặp khi ánh xạ dữ liệu vào đối tượng.
  - Điểm gãy bảo mật: khác biệt giữa tập trường hiển thị trên giao diện và tập trường tồn tại trong mô hình dữ liệu ở máy chủ.
  - Vì sao khung làm việc hiện đại dễ khiến lập trình viên vô tình mở lỗ hổng khi truyền nguyên khối dữ liệu đầu vào vào thao tác lưu hoặc cập nhật.
- **Ví dụ minh hoạ:** biểu mẫu cập nhật tiểu sử diễn đàn chỉ cho sửa tên hiển thị và ảnh đại diện, trong khi mô hình lưu thêm trường trạng thái nội bộ.
- **Ranh giới không đưa vào:** không nêu tên trường dùng để khai thác trong lab, không đưa ví dụ thân yêu cầu cụ thể nhằm leo thang vai trò.
- **Điều kiện xong (`L01-005`):** giải thích rõ vì sao cơ chế tiện lợi của khung làm việc làm tăng nguy cơ dính lỗi này.

### Bài 05 · Luồng nghiệp vụ và chỗ bỏ bước (`L01-006`)

- **File dự kiến:** `docs/hoc-vien/chuong-01/05-luong-nghiep-vu-va-bo-buoc.md`
- **Mục tiêu:** giúp bạn tư duy ứng dụng theo các trạng thái hợp lệ thay vì chỉ nhìn từng màn hình đơn lẻ.
- **Nội dung dạy:**
  - Luồng nghiệp vụ nhiều bước và khái niệm máy trạng thái: trạng thái ban đầu, điều kiện chuyển trạng thái và trạng thái kết thúc hợp lệ.
  - Thế nào là lỗi bỏ bước: mỗi endpoint riêng lẻ đều hoạt động đúng kỹ thuật, nhưng máy chủ không xác nhận bước liền trước đã hoàn tất.
  - Vì sao giao diện từng bước ở trình duyệt không tạo ra ràng buộc thứ tự: trình duyệt chỉ gọi các yêu cầu HTTP độc lập.
- **Ví dụ minh hoạ:** quy trình đăng ký thi chứng chỉ ba bước với sơ đồ chuyển trạng thái hợp lệ và đường nhảy bước bất hợp lệ.
- **Ranh giới không đưa vào:** không dùng bối cảnh trùng lặp với quy trình nghiệp vụ của các lab trong chương, không trình bày chuỗi yêu cầu khai thác cụ thể.
- **Điều kiện xong (`L01-006`):** giải thích mạch lạc khái niệm trạng thái hợp lệ và điều kiện chuyển trạng thái ở máy chủ.

### Bài 06 · Cách phòng tránh từng loại (`L01-007`)

- **File dự kiến:** `docs/hoc-vien/chuong-01/06-cach-phong-tranh-tung-loai.md`
- **Mục tiêu:** giúp bạn biết cách thiết kế và viết mã phòng tránh chuẩn khi xây dựng ứng dụng thực tế.
- **Nội dung dạy:**
  - Nguyên tắc nền tảng: mặc định từ chối và thực hiện đúng thứ tự kiểm tra trong mỗi handler (xác thực, phân quyền, kiểm tra lược đồ đầu vào, kiểm tra điều kiện nghiệp vụ).
  - Phòng vượt quyền dọc: kiểm tra vai trò ở lớp trung gian tập trung dựa trên phiên đã xác thực, không dựa vào thông tin tự khai từ trình duyệt.
  - Phòng vượt quyền ngang và IDOR: gắn điều kiện chủ sở hữu trực tiếp vào truy vấn dữ liệu ở máy chủ và trả phản hồi đồng nhất khi không có quyền.
  - Phòng gán thuộc tính hàng loạt: định nghĩa danh sách trắng trường được phép ghi bằng lược đồ kiểm tra đầu vào, loại bỏ mọi trường ngoài danh sách.
  - Phòng bỏ bước luồng nghiệp vụ: khai báo bảng chuyển trạng thái hợp lệ ở máy chủ và kiểm tra điều kiện tiên quyết trước khi cập nhật trạng thái.
  - Các cách vá sai cần tránh: chỉ ẩn nút trên giao diện, chỉ đổi sang mã ngẫu nhiên mà bỏ kiểm tra quyền, dùng danh sách đen thay cho danh sách trắng.
- **Ví dụ minh hoạ:** bốn đoạn mã TypeScript ngắn, tự chứa, minh hoạ trực tiếp cách viết đúng cho từng loại lỗ hổng trên các ngữ cảnh trung lập của năm bài trước.
- **Ranh giới không đưa vào:** không trích dẫn mã nguồn hay tên tệp từ thư mục `labs/` hoặc ứng dụng lab mẫu; không hướng dẫn cách tấn công ngược lại các đoạn mã.
- **Điều kiện xong (`L01-007`):** cả bốn loại lỗ hổng đều có hướng phòng tránh cụ thể kèm mã ví dụ rõ ràng, chạy hoặc kiểm kiểu độc lập được.

---

## 4. Phạm vi tài liệu KHÔNG làm và lý do

Ghi rõ giới hạn ngay từ đề cương giúp người viết giữ đúng ranh giới mức `L0` và giúp người học hiểu đúng vai trò của tài liệu.

- **Không giải thích, gợi ý hay nhắc tới một lab cụ thể:** nếu người học thấy manh mối trỏ vào từng lab ngay trong phần nguyên lý, mục tiêu tự suy luận khi thực hành sẽ bị phá vỡ. Gợi ý theo từng lab nằm trong tệp gợi ý riêng của lab đó.
- **Không cung cấp payload, tham số khai thác hay hướng dẫn dùng công cụ chặn sửa từng bước:** thao tác tấn công cụ thể thuộc về quá trình tự thử nghiệm của người học và phần viết lời giải sau khi hoàn thành lab.
- **Không đóng vai trò tài liệu đặc tả kỹ thuật của hệ thống lab:** tài liệu nguyên lý không mô tả kiến trúc nội bộ, cơ chế cách ly hay cách sinh flag. Các nội dung đó thuộc tài liệu kỹ thuật dành cho đội ngũ phát triển.
- **Không phủ rộng sang các lớp lỗ hổng ngoài Chương 1:** những chủ đề như SQL Injection, XSS hay SSRF thuộc các chương sau để giữ dung lượng Chương 1 gọn và tập trung.

---

## 5. Tiêu chí duyệt đề cương và quy ước rà soát

### 5.1 Ranh giới gợi ý mức L0 (`CONVENTIONS.md` §6.3)

Tài liệu nguyên lý Chương 1 nằm hoàn toàn ở mức `L0`. Khi viết và rà soát, tác giả và người duyệt đối chiếu trực tiếp với thang gợi ý năm mức để không vượt ranh giới sang các mức sâu hơn:

| Mức  | Được nói                                  | Không được nói                        | Phạm vi áp dụng                                    |
| ---- | ----------------------------------------- | ------------------------------------- | -------------------------------------------------- |
| `L0` | Nguyên lý lớp lỗ hổng nói chung           | Bất cứ chi tiết nào về một lab cụ thể | Toàn bộ chuỗi bài trong `docs/hoc-vien/chuong-01/` |
| `L1` | Vùng chức năng cần nhìn                   | Tên lỗ hổng                           | Chỉ nằm trong tệp gợi ý của từng lab               |
| `L2` | Một câu hỏi dẫn                           | Câu trả lời của câu hỏi đó            | Chỉ nằm trong tệp gợi ý của từng lab               |
| `L3` | Tên kỹ thuật, một liên kết tài liệu ngoài | Payload, tham số cụ thể, các bước     | Chỉ nằm trong tệp gợi ý của từng lab               |
| `L4` | Toàn bộ lời giải                          | Không có                              | Chỉ mở theo điều kiện trong từng lab               |

Bất kỳ câu văn nào trong `01` đến `06` cho phép người học nhận ra điểm gài, tên đường dẫn, tên trường dữ liệu hay kịch bản khai thác của một lab cụ thể đều là lỗi chặn duyệt.

### 5.2 Quy ước trình bày và ngôn ngữ (`CONVENTIONS.md` §7 và §9.3)

Mỗi bài viết trong chuỗi phải đáp ứng đồng thời các quy ước sau:

- **Vị trí lưu trữ (§9.1):** đặt trong `docs/hoc-vien/chuong-01/`, tên file dạng `kebab-case` có tiền tố số thứ tự hai chữ số.
- **Câu ngắn, đoạn gọn (§9.3):** viết câu ngắn, rõ ý; mỗi đoạn văn tối đa ba câu.
- **Cụ thể và có ví dụ (§9.3):** tránh phát biểu mơ hồ; bài phòng tránh (`06`) bắt buộc có mã ví dụ rõ ràng cho từng nhóm lỗ hổng.
- **Nêu rõ điều không làm (§9.3):** chỉ rõ các cách hiểu sai hoặc biện pháp vá sai không nên áp dụng và giải thích vì sao.
- **Giọng văn và xưng hô (§7.1–§7.3):** giọng bình thường, trung tính, không đùa cợt, không dạy đời; xưng hô với người học là **bạn**; không xưng "chúng tôi"; không dùng dấu chấm than.
- **Chữ số (§7.6):** số dưới mười viết bằng chữ trong câu văn; viết bằng chữ số trong bảng, số thứ tự và mã định danh.
- **Thuật ngữ thống nhất (§7.7):** dùng đúng `lab`, `flag`, `gợi ý`, `bài thi cuối chương`, `người học`, `giảng viên`. Không dùng các từ thay thế sai quy ước như cách gọi thừa trước từ `lab`, từ tiếng Anh trộn lẫn cho gợi ý hoặc tên gọi sai cho người học và giảng viên.

### 5.3 Tiêu chí duyệt đề cương (`L01-001`)

Đề cương này đạt điều kiện duyệt khi đáp ứng đủ năm mục dưới đây:

- [x] Xác định rõ đối tượng đọc và mục tiêu học tập của toàn Chương 1.
- [x] Lập bảng đầy đủ sáu bài viết từ `01` đến `06`, ánh xạ một-một tới `L01-002` đến `L01-007`.
- [x] Mỗi bài nêu rõ kiến thức cần dạy, ví dụ minh hoạ khái niệm trung lập và ranh giới không được viết.
- [x] Nêu rõ phạm vi toàn bộ tài liệu không làm và lý do.
- [x] Ghi đủ quy ước ranh giới `L0` (§6.3), quy ước viết tài liệu (§9.3, §7) và quy trình kiểm duyệt trước khi xuất bản.

### 5.4 Quy trình rà soát chuỗi bài viết trước khi xuất bản (`L01-008`)

Sau khi hoàn thành đủ sáu bài viết `01` đến `06`, một lượt rà soát độc lập (`L01-008`) cần kiểm tra bốn hạng mục trước khi phát hành cho người học:

1. **Kiểm tra rò thông tin lab:** đối chiếu toàn bộ ví dụ, tên trường, tên đường dẫn và sơ đồ với tất cả lab trong Chương 1 để chắc chắn không có chi tiết nào chỉ thẳng vào một lab.
2. **Kiểm tra tính liền mạch:** đọc theo thứ tự từ `01` đến `06` bằng góc nhìn của người mới để phát hiện thuật ngữ xuất hiện trước khi được giải thích.
3. **Kiểm tra độ chính xác kỹ thuật:** xác minh các đoạn mã ví dụ ở bài `06` đúng nguyên tắc bảo mật, không mắc lỗi ngược và nhất quán với thứ tự kiểm tra trong handler.
4. **Kiểm tra hình thức và thuật ngữ:** rà soát độ dài đoạn tối đa ba câu, giọng trung tính, xưng hô "bạn", bảng thuật ngữ thống nhất và định dạng Prettier sạch lỗi.
