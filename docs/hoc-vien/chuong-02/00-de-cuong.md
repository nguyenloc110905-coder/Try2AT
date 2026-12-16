# Đề cương tài liệu nguyên lý Chương 2: Xác thực, phiên và token

> Tài liệu thuộc `docs/hoc-vien/chuong-02/` — bộ tài liệu nguyên lý mức `L0` dành cho người học.
>
> Mã task: `LAB-001`. Phạm vi bao phủ sáu bài viết từ `LAB-002` đến `LAB-007` và tiêu chí rà soát tại `LAB-008`.

---

## 1. Mục tiêu học tập và đối tượng đọc

### Đối tượng đọc

Tài liệu viết cho người học đã nắm kiến thức HTTP cơ bản và nguyên lý kiểm soát truy cập ở Chương 1. Bạn chưa cần kinh nghiệm làm việc với cơ chế xác thực phức tạp, giao thức uỷ quyền hay xử lý đồng thời ở máy chủ. Bạn cũng không cần kinh nghiệm kiểm thử bảo mật trước khi đọc chương này.

### Mục tiêu học tập của toàn Chương 2

Sau khi đọc xong sáu bài viết nguyên lý của Chương 2, bạn cần đạt được sáu kết quả sau:

- Giải thích được vòng đời đầy đủ của một phiên đăng nhập và nhận diện các rủi ro khi quản lý phiên thiếu chặt chẽ.
- Đọc hiểu cấu trúc của token có chữ ký, phân biệt mã hoá hiển thị với ký số và nhận ra những chỗ hay cấu hình sai.
- Trình bày được luồng uỷ quyền bên thứ ba theo OAuth 2.0 và OpenID Connect cùng các điểm kiểm tra bắt buộc ở mỗi bước.
- Hiểu vai trò của yếu tố xác thực thứ hai (MFA/2FA) và những sai sót thiết kế khiến bước xác thực này bị bỏ qua.
- Giải thích được nguyên nhân hình thành điều kiện tranh chấp khi nhiều yêu cầu song song chạm cùng một trạng thái dùng chung và nguyên lý phòng tránh.
- Áp dụng được biện pháp phòng tránh cụ thể và đọc hiểu đoạn mã bảo vệ chuẩn cho từng nhóm vấn đề trong ứng dụng thực tế.

### Vị trí trong lộ trình học

Bộ tài liệu này đóng vai trò tài liệu nguyên lý mức `L0` của toàn Chương 2, nối tiếp nền tảng kiểm soát truy cập ở Chương 1. Bạn có thể đọc trước khi mở lab đầu tiên hoặc tra cứu lại song song khi thực hành lab và chuẩn bị cho bài thi cuối chương. Tài liệu chỉ cung cấp nền tảng khái niệm chung, tách bạch hoàn toàn với hệ thống gợi ý và lời giải của từng lab riêng lẻ.

---

## 2. Cấu trúc sáu bài viết nguyên lý

| STT | Mã task   | Tên file dự kiến                 | Kiến thức cốt lõi cần dạy                                                                                                                                                                                  | Ví dụ minh hoạ khái niệm trung lập                                                                                                                                                                       | Ranh giới KHÔNG nói gì                                                                                                                |
| --- | --------- | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| 01  | `LAB-002` | `01-phien-hoat-dong-the-nao.md`  | Vì sao HTTP không lưu trạng thái cần phiên; vòng đời phiên (tạo, gắn cookie, xác minh, xoay mã phiên, hết hạn, thu hồi); cờ bảo mật cookie (`HttpOnly`, `Secure`, `SameSite`); các lỗi quản lý phiên.      | Quầy gửi hành lý cấp thẻ số ngẫu nhiên (đổi thẻ khi bàn giao, thu hồi khi trả đồ) và bảng vòng đời phiên của ứng dụng quản lý lịch học trực tuyến.                                                       | Không nhắc tên, bối cảnh, đường dẫn, tên cookie hay cơ chế bị tắt của bất kỳ lab nào; không nêu cách lấy flag hay công cụ khai thác.  |
| 02  | `LAB-003` | `02-token-co-chu-ky.md`          | Cấu trúc ba phần của token có chữ ký (JWT); phân biệt mã hoá Base64URL với ký số; xác minh bằng khoá đối xứng và bất đối xứng; các điểm hay cấu hình sai về thuật toán, khoá, hạn dùng và nguồn phát.      | Vé mời sự kiện in thông tin công khai kèm con dấu chống giả; minh hoạ cấu trúc JWT của dịch vụ đặt phòng họp nội bộ với các trường chuẩn (`sub`, `iat`, `exp`, `iss`).                                   | Không nêu khoá bí mật, thuật toán gài lỗi, từ điển dò khoá hay payload giả mạo của bất kỳ lab nào; không hướng dẫn công cụ bẻ khoá.   |
| 03  | `LAB-004` | `03-uy-quyen-ben-thu-ba.md`      | Vai trò bốn bên trong uỷ quyền; luồng OAuth 2.0 Authorization Code (kèm PKCE) và lớp định danh OpenID Connect; các điểm hay sai khi kiểm tra `redirect_uri`, `state`, `nonce`, chữ ký và `iss`/`aud`.      | Ứng dụng in ảnh trực tuyến xin quyền chỉ đọc một thư mục trên kho lưu trữ đám mây mà không cần mật khẩu gốc; sơ đồ luồng chuyển hướng cấp mã uỷ quyền và đổi token.                                      | Không nhắc máy chủ định danh giả lập, đường dẫn callback, tham số lỗi hay bối cảnh SSO của lab cụ thể; không đưa kịch bản tấn công.   |
| 04  | `LAB-005` | `04-yeu-to-thu-hai-va-bo-qua.md` | Ba nhóm yếu tố xác thực; nguyên lý mã dùng một lần theo thời gian (TOTP) và khoá bảo mật; vì sao bước hai bị bỏ qua (tách rời trạng thái phiên, chỉ chặn trên giao diện, thiếu giới hạn thử, tái dùng mã). | Kho lưu trữ hồ sơ yêu cầu cả thẻ ra vào và mã đổi theo phút; sơ đồ hai trạng thái phiên riêng biệt (`pending_mfa` và `authenticated`) trên ứng dụng nhật ký cá nhân.                                     | Không nhắc bối cảnh, endpoint xác minh hay điểm gài của bất kỳ lab nào; không đưa chuỗi yêu cầu hay kỹ thuật thử mã để vượt bước hai. |
| 05  | `LAB-006` | `05-dieu-kien-tranh-chap.md`     | Khái niệm điều kiện tranh chấp (race condition) và cửa sổ kiểm tra trước khi dùng (TOCTOU) trong máy chủ web đa luồng; hậu quả của đọc và ghi tách rời; nguyên lý giao dịch, khoá và cập nhật nguyên tử.   | Hai người cùng đặt chiếc ghế cuối cùng trong phòng chiếu phim vào cùng một thời điểm; bảng minh hoạ thao tác đọc và trừ lượt tập thể dục khi có hai yêu cầu đến đồng thời.                               | Không nhắc bối cảnh nghiệp vụ, tài nguyên tranh chấp hay chi tiết cách ly của lab cụ thể; không đưa script gửi yêu cầu song song.     |
| 06  | `LAB-007` | `06-cach-phong-tranh.md`         | Nguyên tắc phòng thủ theo chiều sâu cho xác thực và đồng thời; biện pháp phòng tránh kèm mã ví dụ cho cả năm nhóm lỗi; các cách vá sai thường gặp cần tránh và lý do.                                      | Năm đoạn mã TypeScript ngắn, tự chứa trên bối cảnh trung lập của năm bài trước: xoay phiên và đặt cờ cookie, xác minh JWT chặt, đối chiếu `state` và `redirect_uri`, khoá phiên MFA, cập nhật nguyên tử. | Không chép mã nguồn ứng dụng lab hay chỉ đích danh dòng lỗi trong repo; không đảo ngược ví dụ phòng tránh thành hướng dẫn phá bài.    |

---

## 3. Phân rã nội dung chi tiết từng bài

Mỗi bài viết đi theo trình tự từ nền tảng đến nâng cao. Bài sau kế thừa khái niệm của bài trước để bạn nắm trọn bức tranh về định danh, phiên làm việc và tính nhất quán trạng thái ở máy chủ.

### Bài 01 · Phiên hoạt động thế nào (`LAB-002`)

- **File dự kiến:** `docs/hoc-vien/chuong-02/01-phien-hoat-dong-the-nao.md`
- **Mục tiêu:** giúp bạn hiểu máy chủ duy trì trạng thái đăng nhập qua giao thức HTTP không lưu trạng thái bằng cách nào và rủi ro nằm ở giai đoạn nào của vòng đời phiên.
- **Nội dung dạy:**
  - Vì sao HTTP không tự ghi nhớ danh tính giữa các yêu cầu liên tiếp và vai trò của mã phiên.
  - Năm giai đoạn trong vòng đời phiên: khởi tạo sau đăng nhập, truyền qua cookie, đối chiếu ở máy chủ, xoay mã phiên khi thay đổi đặc quyền, hết hạn và thu hồi khi đăng xuất.
  - Ý nghĩa của các thuộc tính bảo vệ cookie: `HttpOnly`, `Secure`, `SameSite`, `Path` và `Max-Age`.
  - Các sai sót phổ biến trong quản lý phiên: mã phiên sinh yếu hoặc dự đoán được, không đổi mã phiên sau đăng nhập (cố định phiên), chỉ xoá cookie ở trình duyệt mà không huỷ bản ghi phiên ở máy chủ.
- **Ví dụ minh hoạ:** phép so sánh thẻ gửi hành lý có mã ngẫu nhiên tại quầy gửi đồ và bảng mô tả vòng đời phiên trong một ứng dụng quản lý lịch học trực tuyến.
- **Ranh giới không đưa vào:** không nhắc tên, bối cảnh, đường dẫn hay tên cookie của bất kỳ lab nào; không mô tả thao tác đánh cắp hoặc chỉnh sửa cookie cụ thể.
- **Điều kiện xong (`LAB-002`):** giải thích rõ trọn vẹn vòng đời phiên và các rủi ro gốc, không nhắc bài thực hành cụ thể nào.

### Bài 02 · Token có chữ ký hoạt động thế nào (`LAB-003`)

- **File dự kiến:** `docs/hoc-vien/chuong-02/02-token-co-chu-ky.md`
- **Mục tiêu:** giúp bạn hiểu cách ứng dụng xác nhận danh tính bằng token tự mang thông tin mà không cần tra cứu kho phiên trên mỗi yêu cầu, đồng thời nhận biết các điểm dễ cấu hình sai.
- **Nội dung dạy:**
  - Sự khác nhau giữa phiên lưu trạng thái ở máy chủ và token tự chứa có chữ ký.
  - Cấu trúc ba phần của JWT (`header`, `payload`, `signature`) và lý do mã hoá Base64URL không phải là mã hoá bảo mật dữ liệu.
  - Cơ chế tạo và kiểm tra chữ ký số: khoá đối xứng (HMAC) so với cặp khoá bất đối xứng (khoá riêng để ký, khoá công khai để xác minh).
  - Các chỗ hay cấu hình sai ở máy chủ: cho phép thuật toán không ký, tin vào tên thuật toán trong phần đầu mà không cố định danh sách cho phép, dùng khoá bí mật ngắn hoặc dễ đoán, quên kiểm tra thời hạn (`exp`), nguồn phát hành (`iss`) và đối tượng nhận (`aud`).
- **Ví dụ minh hoạ:** phép so sánh vé mời sự kiện có con dấu chống giả và cấu trúc giải mã minh hoạ của một JWT trong dịch vụ đặt phòng họp nội bộ.
- **Ranh giới không đưa vào:** không nhắc khoá bí mật, thuật toán bị gài lỗi hay danh sách từ điển của bất kỳ lab nào; không hướng dẫn công cụ dò khoá hay từng bước giả mạo token.
- **Điều kiện xong (`LAB-003`):** giải thích mạch lạc cấu trúc, cơ chế chữ ký và các chỗ hay cấu hình sai ở mức nguyên lý.

### Bài 03 · Uỷ quyền bên thứ ba (`LAB-004`)

- **File dự kiến:** `docs/hoc-vien/chuong-02/03-uy-quyen-ben-thu-ba.md`
- **Mục tiêu:** giúp bạn hiểu cách một ứng dụng xin quyền hoặc xác nhận danh tính thông qua dịch vụ bên thứ ba mà không cần người dùng chia sẻ mật khẩu gốc.
- **Nội dung dạy:**
  - Phân biệt uỷ quyền truy cập tài nguyên (OAuth 2.0) với xác thực danh tính liên kết (OpenID Connect).
  - Vai trò của bốn thành phần chính: chủ sở hữu tài nguyên, ứng dụng khách, máy chủ uỷ quyền và máy chủ tài nguyên.
  - Luồng chuẩn Authorization Code kết hợp PKCE: chuyển hướng xin đồng ý, nhận mã uỷ quyền ngắn hạn, đổi mã lấy access token và ID token qua kênh máy chủ với máy chủ.
  - Các điểm hay cấu hình sai: đối chiếu `redirect_uri` lỏng lẻo theo tiền tố thay vì khớp chính xác, thiếu hoặc không kiểm tra tham số `state` chống giả mạo phiên liên kết, thiếu `nonce` cho ID token, không xác minh chữ ký hay trường `iss` và `aud`, chấp nhận phạm vi quyền vượt mức cần thiết.
- **Ví dụ minh hoạ:** ứng dụng in ảnh trực tuyến xin quyền đọc riêng thư mục ảnh du lịch trên kho lưu trữ đám mây, kèm sơ đồ luồng chuyển hướng và kiểm tra tham số.
- **Ranh giới không đưa vào:** không nhắc tên máy chủ định danh giả lập, đường dẫn callback hay bối cảnh SSO của bất kỳ lab nào; không đưa đường dẫn tấn công hay kịch bản chiếm tài khoản cụ thể.
- **Điều kiện xong (`LAB-004`):** giải thích rõ luồng uỷ quyền bên thứ ba và các điểm hay cấu hình sai ở mức khái niệm.

### Bài 04 · Yếu tố thứ hai và các cách bị bỏ qua (`LAB-005`)

- **File dự kiến:** `docs/hoc-vien/chuong-02/04-yeu-to-thu-hai-va-bo-qua.md`
- **Mục tiêu:** giúp bạn hiểu vì sao một mật khẩu đơn lẻ chưa đủ an toàn và những lỗi thiết kế nào làm lớp bảo vệ thứ hai mất tác dụng.
- **Nội dung dạy:**
  - Ba nhóm yếu tố xác thực: thứ bạn biết (mật khẩu), thứ bạn có (ứng dụng tạo mã, khoá bảo mật) và đặc điểm sinh trắc.
  - Nguyên lý hoạt động cơ bản của mã dùng một lần theo thời gian (TOTP), mã dự phòng và khoá xác thực theo chuẩn WebAuthn.
  - Mô hình hai trạng thái phiên: phiên tạm sau bước mật khẩu chỉ được phép gọi bước xác minh yếu tố thứ hai, chưa được truy cập tài nguyên chính.
  - Các cách thiết kế sai khiến yếu tố thứ hai bị bỏ qua: chỉ chuyển hướng sang màn hình nhập mã ở trình duyệt trong khi phiên đã cấp đủ quyền, không gắn mã xác minh với đúng tài khoản đang đăng nhập, thiếu giới hạn số lần nhập sai, cho phép dùng lại mã đã xác minh hoặc để lộ mã qua phản hồi phụ.
- **Ví dụ minh hoạ:** quy trình vào kho lưu trữ hồ sơ cần cả thẻ ra vào và mã đổi theo phút, kết hợp sơ đồ chuyển trạng thái từ `pending_mfa` sang `authenticated` trên ứng dụng nhật ký cá nhân.
- **Ranh giới không đưa vào:** không nhắc bối cảnh, đường dẫn xác minh hay điểm gài của bất kỳ lab nào; không đưa chuỗi yêu cầu hay kỹ thuật thử mã cụ thể.
- **Điều kiện xong (`LAB-005`):** giải thích trọn vẹn nguyên lý hoạt động của yếu tố thứ hai và lý do gốc của từng nhóm lỗi bỏ qua.

### Bài 05 · Điều kiện tranh chấp (`LAB-006`)

- **File dự kiến:** `docs/hoc-vien/chuong-02/05-dieu-kien-tranh-chap.md`
- **Mục tiêu:** giúp bạn nhìn thấy rủi ro khi nhiều yêu cầu đồng thời cùng đọc và ghi một trạng thái chia sẻ, cùng cách tư duy phòng tránh ở tầng dữ liệu.
- **Nội dung dạy:**
  - Điều kiện tranh chấp là gì và vì sao máy chủ web xử lý nhiều yêu cầu song song tự nhiên tạo ra cửa sổ tranh chấp.
  - Mô hình kiểm tra trước khi dùng (TOCTOU): khoảng trống thời gian giữa bước đọc trạng thái hiện tại, kiểm tra điều kiện hợp lệ và ghi trạng thái mới.
  - Các nhóm tình huống hay gặp trong ứng dụng web: sử dụng tài nguyên giới hạn số lần, kiểm tra số dư hoặc hạn mức, thao tác đổi trạng thái một lần.
  - Nguyên lý phòng tránh ở mức thiết kế: cập nhật có điều kiện nguyên tử trong một câu lệnh, giao dịch cơ sở dữ liệu kết hợp khoá hàng hoặc mức cô lập phù hợp, ràng buộc duy nhất tại cơ sở dữ liệu và thiết kế bất biến khi gọi lại bằng khoá chống trùng lặp.
- **Ví dụ minh hoạ:** tình huống hai người cùng đặt chiếc ghế cuối cùng tại phòng chiếu phim và bảng dòng thời gian minh hoạ hai yêu cầu đổi lượt tập thể dục cùng đọc một giá trị cũ trước khi ghi.
- **Ranh giới không đưa vào:** không nhắc bối cảnh nghiệp vụ, bảng dữ liệu hay chi tiết kỹ thuật của bất kỳ lab nào; không cung cấp script gửi yêu cầu song song hay hướng dẫn đồng bộ hoá gói tin để khai thác.
- **Điều kiện xong (`LAB-006`):** giải thích rõ nguyên lý hình thành điều kiện tranh chấp và nguyên lý phòng tránh tương ứng.

### Bài 06 · Cách phòng tránh từng loại (`LAB-007`)

- **File dự kiến:** `docs/hoc-vien/chuong-02/06-cach-phong-tranh.md`
- **Mục tiêu:** giúp bạn chuyển hoá kiến thức của năm bài trước thành nguyên tắc cài đặt và đoạn mã phòng tránh rõ ràng trong ứng dụng thực tế.
- **Nội dung dạy:**
  - Nguyên tắc chung: không tự viết thuật toán mật mã, giữ trạng thái xác thực và quyết định tin cậy ở máy chủ, luôn có giới hạn tần suất cho các điểm xác thực.
  - Phòng lỗi phiên: sinh mã phiên từ bộ sinh ngẫu nhiên an toàn mật mã, xoay mã phiên khi đăng nhập, đặt đủ `HttpOnly`, `Secure`, `SameSite`, thu hồi bản ghi phiên ở máy chủ khi đăng xuất.
  - Phòng lỗi cấu hình token có chữ ký: cố định danh sách thuật toán cho phép ở máy chủ, dùng khoá đủ độ dài lưu qua biến môi trường, bắt buộc kiểm tra chữ ký cùng `exp`, `iss` và `aud`.
  - Phòng lỗi uỷ quyền bên thứ ba: khớp chính xác `redirect_uri` theo danh sách trắng, sinh và đối chiếu `state` gắn với phiên hiện tại, bật PKCE và xác minh đầy đủ ID token.
  - Phòng bỏ qua yếu tố thứ hai: tách bạch cờ hoàn tất bước hai trong phiên ở máy chủ, bắt buộc lớp trung gian kiểm tra cờ này cho mọi tài nguyên chính, giới hạn số lần thử sai và đánh dấu mã đã dùng ngay lập tức.
  - Phòng điều kiện tranh chấp: ưu tiên câu lệnh cập nhật có điều kiện nguyên tử hoặc giao dịch có khoá ghi ở cơ sở dữ liệu kết hợp ràng buộc duy nhất.
  - Các cách vá sai cần tránh: đặt độ trễ giả tạo để né tranh chấp, chỉ ẩn bước nhập mã trên giao diện, kiểm tra `redirect_uri` bằng `startsWith`, lưu thông tin nhạy cảm chưa mã hoá trong phần dữ liệu JWT hoặc tự viết hàm so sánh chuỗi thường khi đối chiếu giá trị bí mật.
- **Ví dụ minh hoạ:** năm đoạn mã TypeScript ngắn, tự chứa, minh hoạ trực tiếp cách cài đặt đúng cho từng nhóm vấn đề trên năm bối cảnh trung lập đã dùng ở các bài trước.
- **Ranh giới không đưa vào:** không trích dẫn mã nguồn hay tên tệp từ thư mục `labs/` hoặc ứng dụng lab mẫu; không viết hướng dẫn phá ngược các đoạn mã mẫu.
- **Điều kiện xong (`LAB-007`):** cả năm nhóm vấn đề đều có biện pháp phòng tránh cụ thể kèm mã ví dụ rõ ràng, kiểm kiểu độc lập được.

---

## 4. Phạm vi tài liệu KHÔNG làm và lý do

Ghi rõ giới hạn ngay từ đề cương giúp người viết giữ đúng ranh giới mức `L0` và giúp bạn hiểu đúng vai trò của bộ tài liệu nguyên lý.

- **Không giải thích, gợi ý hay nhắc tới một lab cụ thể:** nếu tài liệu nguyên lý chứa manh mối chỉ vào từng lab, người học sẽ mất cơ hội tự quan sát và suy luận khi thực hành. Gợi ý riêng cho từng lab nằm trong hệ thống gợi ý theo cấp độ của lab đó.
- **Không cung cấp payload, script tự động hoá, từ điển dò khoá hay hướng dẫn khai thác từng bước:** thao tác thử nghiệm thuộc quá trình thực hành của người học và phần phân tích lời giải chỉ mở theo điều kiện sau khi giải.
- **Không mô tả kiến trúc nội bộ, cơ chế cách ly dữ liệu hay cách sinh flag của nền tảng:** các chi tiết vận hành này thuộc tài liệu kỹ thuật nội bộ, không phục vụ mục tiêu học nguyên lý bảo mật web.
- **Không mở rộng sang các lớp lỗ hổng ngoài Chương 2:** các chủ đề như tiêm truy vấn, XSS, SSRF hay kiểm soát truy cập cơ bản thuộc chương khác để giữ Chương 2 gọn và đúng trọng tâm.

---

## 5. Tiêu chí duyệt đề cương và quy ước rà soát

### 5.1 Ranh giới gợi ý mức L0 (`CONVENTIONS.md` §6.3)

Tài liệu nguyên lý Chương 2 nằm hoàn toàn ở mức `L0`. Khi viết và rà soát, tác giả và người duyệt đối chiếu trực tiếp với thang gợi ý năm mức để không vượt ranh giới sang các mức sâu hơn:

| Mức  | Được nói                                  | Không được nói                        | Phạm vi áp dụng                                    |
| ---- | ----------------------------------------- | ------------------------------------- | -------------------------------------------------- |
| `L0` | Nguyên lý lớp lỗ hổng nói chung           | Bất cứ chi tiết nào về một lab cụ thể | Toàn bộ chuỗi bài trong `docs/hoc-vien/chuong-02/` |
| `L1` | Vùng chức năng cần nhìn                   | Tên lỗ hổng                           | Chỉ nằm trong tệp gợi ý của từng lab               |
| `L2` | Một câu hỏi dẫn                           | Câu trả lời của câu hỏi đó            | Chỉ nằm trong tệp gợi ý của từng lab               |
| `L3` | Tên kỹ thuật, một liên kết tài liệu ngoài | Payload, tham số cụ thể, các bước     | Chỉ nằm trong tệp gợi ý của từng lab               |
| `L4` | Toàn bộ lời giải                          | Không có                              | Chỉ mở theo điều kiện trong từng lab               |

Bất kỳ câu văn, tên đường dẫn, tên tham số hay sơ đồ nào trong `01` đến `06` giúp người học nhận ra điểm gài của một lab cụ thể đều là lỗi chặn duyệt.

### 5.2 Quy ước trình bày và ngôn ngữ (`CONVENTIONS.md` §7 và §9.3)

Mỗi bài viết trong chuỗi phải đáp ứng đồng thời các quy ước sau:

- **Vị trí lưu trữ (§9.1):** đặt trong `docs/hoc-vien/chuong-02/`, tên file dạng `kebab-case` có tiền tố số thứ tự hai chữ số.
- **Câu ngắn, đoạn gọn (§9.3):** viết câu ngắn, rõ ý; mỗi đoạn văn tối đa ba câu.
- **Cụ thể và có ví dụ (§9.3):** giải thích bằng tình huống cụ thể, tránh nói chung chung; bài phòng tránh (`06`) bắt buộc có mã ví dụ rõ ràng cho từng nhóm vấn đề.
- **Nêu rõ điều không làm (§9.3):** chỉ rõ các hiểu nhầm hoặc cách vá sai không nên áp dụng và giải thích vì sao.
- **Giọng văn và xưng hô (§7.1–§7.3):** giọng bình thường, trung tính, không đùa, không dạy đời; gọi người đọc là **bạn**; không xưng "chúng tôi"; không dùng dấu chấm than.
- **Chữ số (§7.6):** số dưới mười viết bằng chữ trong câu văn; viết bằng chữ số trong bảng, số thứ tự và mã định danh.
- **Thuật ngữ thống nhất (§7.7):** dùng đúng `lab`, `flag`, `gợi ý`, `bài thi cuối chương`, `người học`, `giảng viên`. Không dùng các từ thay thế sai quy ước như cách gọi thừa trước từ `lab`, từ tiếng Anh trộn lẫn cho gợi ý hoặc tên gọi sai cho người học và giảng viên.

### 5.3 Tiêu chí duyệt đề cương (`LAB-001`)

Đề cương này đạt điều kiện duyệt khi đáp ứng đủ năm mục dưới đây:

- [x] Xác định rõ đối tượng đọc và mục tiêu học tập của toàn Chương 2.
- [x] Lập bảng đầy đủ sáu bài viết từ `01` đến `06`, ánh xạ một-một tới `LAB-002` đến `LAB-007`.
- [x] Mỗi bài nêu rõ kiến thức cần dạy, ví dụ minh hoạ khái niệm trung lập và ranh giới không được viết.
- [x] Nêu rõ phạm vi toàn bộ tài liệu không làm và lý do.
- [x] Ghi đủ quy ước ranh giới `L0` (§6.3), quy ước viết tài liệu (§9.3, §7) và quy trình kiểm duyệt trước khi xuất bản.

### 5.4 Quy trình rà soát chuỗi bài viết trước khi xuất bản (`LAB-008`)

Sau khi hoàn thành đủ sáu bài viết `01` đến `06`, một lượt rà soát độc lập (`LAB-008`) cần kiểm tra bốn hạng mục trước khi phát hành cho người học:

1. **Kiểm tra rò thông tin lab:** đối chiếu toàn bộ ví dụ, tên cookie, trường token, đường dẫn callback và sơ đồ với tất cả lab trong Chương 2 để chắc chắn không có chi tiết nào trỏ vào một lab cụ thể.
2. **Kiểm tra tính liền mạch:** đọc theo thứ tự từ `01` đến `06` bằng góc nhìn của người mới để bảo đảm mọi thuật ngữ mới đều được giải thích trước khi sử dụng.
3. **Kiểm tra độ chính xác kỹ thuật:** xác minh năm đoạn mã ví dụ ở bài `06` đúng nguyên tắc bảo mật, không tạo ra lỗ hổng ngược và nhất quán với thứ tự kiểm tra trong handler.
4. **Kiểm tra hình thức và thuật ngữ:** rà soát độ dài đoạn tối đa ba câu, giọng trung tính, xưng hô "bạn", không dùng dấu chấm than, bảng thuật ngữ thống nhất và định dạng Prettier sạch lỗi.
