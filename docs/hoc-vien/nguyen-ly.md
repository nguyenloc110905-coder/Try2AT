# Tài liệu nguyên lý mức L0 theo từng chương

Tài liệu này là mục lục tổng hợp và bản tóm tắt toàn bộ kiến thức nguyên lý mức `L0` của cả năm chương trên Try2AT. Bạn có thể đọc nhanh trang này để nắm bức tranh toàn cảnh trước khi đi sâu vào từng bài viết chi tiết trong `chuong-01/` đến `chuong-05/`.

Toàn bộ nội dung tuân thủ ranh giới `L0`: chỉ trình bày nguyên lý chung của từng lớp lỗ hổng và cách phòng tránh ở mức khái niệm, không nhắc bất kỳ chi tiết nào của một lab cụ thể.

## Mục lục

1. [Bản đồ toàn cảnh năm chương](#1-bản-đồ-toàn-cảnh-năm-chương)
2. [Chương 1: Kiểm soát truy cập và luồng nghiệp vụ](#2-chương-1-kiểm-soát-truy-cập-và-luồng-nghiệp-vụ)
3. [Chương 2: Xác thực, phiên và token](#3-chương-2-xác-thực-phiên-và-token)
4. [Chương 3: Lỗi phía máy chủ — Tiêm dữ liệu, SSRF và Giải tuần tự hoá](#4-chương-3-lỗi-phía-máy-chủ--tiêm-dữ-liệu-ssrf-và-giải-tuần-tự-hoá)
5. [Chương 4: Bảo mật phía trình duyệt](#5-chương-4-bảo-mật-phía-trình-duyệt)
6. [Chương 5: API, GraphQL và xử lý tệp](#6-chương-5-api-graphql-và-xử-lý-tệp)
7. [Thứ tự đọc khuyến nghị và cách kết hợp khi làm lab](#7-thứ-tự-đọc-khuyến-nghị-và-cách-kết-hợp-khi-làm-lab)
8. [Ranh giới mức L0 và điều tài liệu này không làm](#8-ranh-giới-mức-l0-và-điều-tài-liệu-này-không-làm)

---

## 1. Bản đồ toàn cảnh năm chương

Lộ trình nguyên lý gồm năm chương, tổ chức thành 35 tệp tài liệu (năm bản đề cương và 30 bài viết nguyên lý cùng hướng dẫn phòng tránh). Mạch kiến thức đi từ ranh giới phân quyền cơ bản ở máy chủ, sang xác thực và đồng thời, qua các lỗi xử lý đầu vào phía máy chủ, mở rộng sang mô hình trình duyệt, rồi khép lại ở bề mặt API, GraphQL và hệ thống tệp.

| Chương   | Chủ đề chính                                              | Trọng tâm nguyên lý mức `L0`                                                                          | Số tệp | Thư mục      |
| -------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------ | ------------ |
| Chương 1 | Kiểm soát truy cập và luồng nghiệp vụ                     | Xác thực so với phân quyền, phân quyền dọc và ngang, IDOR, gán thuộc tính hàng loạt, bỏ bước luồng    | 7      | `chuong-01/` |
| Chương 2 | Xác thực, phiên và token                                  | Vòng đời phiên, cookie, JWT và chữ ký mật mã, OAuth 2.0 và OIDC, yếu tố thứ hai, điều kiện tranh chấp | 7      | `chuong-02/` |
| Chương 3 | Lỗi phía máy chủ — Tiêm dữ liệu, SSRF và Giải tuần tự hoá | Ranh giới dữ liệu và chỉ thị, tiêm SQL và NoSQL, SSTI, tiêm lệnh hệ thống, SSRF, giải tuần tự hoá     | 8      | `chuong-03/` |
| Chương 4 | Bảo mật phía trình duyệt                                  | Nguồn gốc `origin` và SOP, XSS, ô nhiễm nguyên mẫu, CORS, `window.postMessage`, bộ nhớ đệm web        | 7      | `chuong-04/` |
| Chương 5 | API, GraphQL và xử lý tệp                                 | Bề mặt tấn công API, phân quyền tầng trường trong GraphQL, duyệt đường dẫn tệp, nhận tệp tải lên      | 6      | `chuong-05/` |

Mỗi chương kết thúc bằng một bài tổng hợp cách phòng tránh kèm ví dụ mã chuẩn, danh sách các cách vá sai cần tránh và bảng kiểm rà soát nhanh. Đọc đủ cả phần nguyên lý lẫn phần phòng tránh giúp bạn hiểu cùng lúc vì sao lỗ hổng sinh ra và cách viết mã an toàn ngay từ đầu.

---

## 2. Chương 1: Kiểm soát truy cập và luồng nghiệp vụ

### Tóm tắt kiến thức cốt lõi mức L0

Kiểm soát truy cập trả lời câu hỏi một chủ thể đã xác thực có được thực hiện một hành động trên một tài nguyên cụ thể hay không. Ranh giới tin cậy nằm ở máy chủ, nên việc ẩn nút bấm hay khoá trường nhập ở giao diện trình duyệt không tạo ra lớp bảo vệ. Thiết kế an toàn luôn đi theo nguyên tắc mặc định từ chối và chỉ mở quyền khi điều kiện kiểm tra ở máy chủ thoả mãn.

Bài toán phân quyền gồm hai chiều độc lập là phân quyền dọc (giữa các vai trò khác mức đặc quyền) và phân quyền ngang (giữa các tài khoản cùng vai trò nhưng khác chủ sở hữu dữ liệu). Khi máy chủ nhận mã định danh tài nguyên từ yêu cầu mà không đối chiếu quyền sở hữu, lỗi tham chiếu đối tượng trực tiếp không an toàn (IDOR) xuất hiện dù mã đó là số tuần tự hay chuỗi ngẫu nhiên UUID.

Bên cạnh quyền truy cập tài nguyên, lỗi còn phát sinh ở cách máy chủ nhận dữ liệu và chuyển trạng thái nghiệp vụ. Gán thuộc tính hàng loạt (Mass Assignment) xảy ra khi mã gán thẳng toàn bộ trường từ thân yêu cầu vào đối tượng lưu trữ mà không lọc qua danh sách trắng. Lỗi bỏ bước xảy ra khi ứng dụng chỉ xếp thứ tự màn hình ở phía giao diện mà không xác minh trạng thái hiện tại ở máy chủ trước mỗi bước chuyển tiếp.

### Mục lục tài liệu Chương 1

| STT | Tài liệu                                                                               | Trọng tâm chính                                                                               |
| --- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| 00  | [Đề cương tài liệu nguyên lý Chương 1](chuong-01/00-de-cuong.md)                       | Mục tiêu học tập, cấu trúc sáu bài viết và ranh giới nội dung của Chương 1                    |
| 01  | [Kiểm soát truy cập là gì](chuong-01/01-kiem-soat-truy-cap.md)                         | Phân biệt xác thực, phiên và phân quyền; bốn thành phần quyết định truy cập; mặc định từ chối |
| 02  | [Phân quyền dọc và ngang khác nhau thế nào](chuong-01/02-phan-quyen-doc-va-ngang.md)   | Định nghĩa, so sánh và cách kết hợp kiểm tra vai trò với kiểm tra phạm vi sở hữu dữ liệu      |
| 03  | [Tham chiếu đối tượng trực tiếp là gì](chuong-01/03-tham-chieu-doi-tuong-truc-tiep.md) | Cơ chế hình thành IDOR và vì sao định danh ngẫu nhiên không thay thế được bước kiểm tra quyền |
| 04  | [Gán thuộc tính hàng loạt là gì](chuong-01/04-gan-thuoc-tinh-hang-loat.md)             | Cơ chế ràng buộc dữ liệu tự động, phân biệt trường được sửa với trường hệ thống quản lý       |
| 05  | [Luồng nghiệp vụ và chỗ bỏ bước](chuong-01/05-luong-nghiep-vu-bo-buoc.md)              | Máy trạng thái nhiều bước và sự khác nhau giữa lỗi kỹ thuật với lỗi logic nghiệp vụ           |
| 06  | [Cách phòng tránh từng loại lỗ hổng trong Chương 1](chuong-01/06-cach-phong-tranh.md)  | Mẫu kiểm tra quyền chuẩn, danh sách trắng thuộc tính, xác minh trạng thái và bảng kiểm PR     |

---

## 3. Chương 2: Xác thực, phiên và token

### Tóm tắt kiến thức cốt lõi mức L0

Giao thức HTTP vốn không lưu trạng thái, nên ứng dụng phải dùng phiên lưu phía máy chủ hoặc token tự chứa có chữ ký để nhận diện người gọi qua nhiều yêu cầu. Phiên cần vòng đời chặt chẽ gồm tạo mã đủ ngẫu nhiên, đổi mã phiên mới sau khi đăng nhập, thu hồi thật sự khi đăng xuất và gắn thuộc tính cookie phù hợp (`HttpOnly`, `Secure`, `SameSite`). Với JWT, phần tiêu đề và phần tải chỉ mã hoá Base64URL để truyền đi, còn tính toàn vẹn phụ thuộc hoàn toàn vào bước xác minh chữ ký mật mã với thuật toán và khoá cố định ở máy chủ.

Trong uỷ quyền bên thứ ba, OAuth 2.0 giải quyết việc cấp quyền truy cập có giới hạn còn OpenID Connect (OIDC) bổ sung lớp xác nhận danh tính. Luồng chuẩn dựa trên Authorization Code kèm PKCE và tham số `state` chống giả mạo yêu cầu chéo trang, đồng thời yêu cầu khớp chính xác `redirect_uri` theo danh sách trắng. Đối với xác thực đa yếu tố (MFA/2FA), máy chủ phải tách phiên đang chờ xác nhận yếu tố thứ hai khỏi phiên đã xác thực đầy đủ, và giới hạn số lần thử mã xác nhận.

Chương này cũng đặt nền móng về điều kiện tranh chấp (Race Condition) khi nhiều yêu cầu song song cùng đọc một trạng thái hợp lệ rồi mới ghi cập nhật. Mọi kiểm tra dùng một lần như khấu trừ số dư, dùng mã ưu đãi hay xác nhận phiếu phải thực hiện nguyên tử bằng khoá giao dịch hoặc ràng buộc duy nhất ở tầng cơ sở dữ liệu.

### Mục lục tài liệu Chương 2

| STT | Tài liệu                                                                              | Trọng tâm chính                                                                                |
| --- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| 00  | [Đề cương tài liệu nguyên lý Chương 2](chuong-02/00-de-cuong.md)                      | Mục tiêu học tập, cấu trúc sáu bài viết và ranh giới nội dung của Chương 2                     |
| 01  | [Phiên hoạt động thế nào](chuong-02/01-phien-hoat-dong-the-nao.md)                    | Vòng đời phiên, vai trò các thuộc tính cookie và các lỗi cố định, tái sử dụng phiên            |
| 02  | [Token có chữ ký hoạt động thế nào](chuong-02/02-token-co-chu-ky.md)                  | So sánh phiên có trạng thái với JWT, Base64URL so với chữ ký, khoá đối xứng và bất đối xứng    |
| 03  | [Uỷ quyền bên thứ ba](chuong-02/03-uy-quyen-ben-thu-ba.md)                            | Bốn vai trò OAuth 2.0, phân biệt với OIDC, luồng Authorization Code kèm PKCE và `state`        |
| 04  | [Yếu tố thứ hai và các cách bị bỏ qua](chuong-02/04-yeu-to-thu-hai-va-bo-qua.md)      | Ba nhóm yếu tố xác thực, mô hình hai trạng thái phiên ở máy chủ và các điểm lỗi bỏ qua         |
| 05  | [Điều kiện tranh chấp](chuong-02/05-dieu-kien-tranh-chap.md)                          | Dòng thời gian xen kẽ giữa các yêu cầu đồng thời và nguyên lý bảo vệ kiểm tra dùng một lần     |
| 06  | [Cách phòng tránh từng loại lỗ hổng trong Chương 2](chuong-02/06-cach-phong-tranh.md) | Phòng tránh lỗi phiên, cấu hình JWT, OAuth/OIDC, MFA/2FA, điều kiện tranh chấp và bảng kiểm PR |

---

## 4. Chương 3: Lỗi phía máy chủ — Tiêm dữ liệu, SSRF và Giải tuần tự hoá

### Tóm tắt kiến thức cốt lõi mức L0

Các lỗi tiêm dữ liệu ở phía máy chủ đều bắt nguồn từ một nguyên lý chung: dữ liệu không đáng tin bị ghép thẳng vào cùng kênh với mã hoặc chỉ thị trước khi trình thông dịch phân tích. Cùng một nguyên lý này tạo ra bốn biểu hiện khác nhau tuỳ trình thông dịch phía sau là cơ sở dữ liệu (SQL và NoSQL), template engine phía máy chủ (SSTI) hay shell hệ điều hành (OS Command Injection). Danh sách đen ký tự hay từ khoá thường thất bại vì ngôn ngữ đích có nhiều cú pháp tương đương, trong khi tách kênh dữ liệu khỏi chỉ thị giải quyết vấn đề ở gốc.

Ngoài lớp tiêm dữ liệu, máy chủ còn đối mặt hai lớp rủi ro nghiêm trọng khác ở tầng xử lý nội bộ. Yêu cầu phía máy chủ (SSRF) xảy ra khi máy chủ tự gửi yêu cầu mạng theo địa chỉ do bên ngoài cung cấp, lợi dụng vị trí mạng đặc quyền của máy chủ để chạm tới dịch vụ nội bộ. Giải tuần tự hoá không an toàn phát sinh khi ứng dụng khôi phục trực tiếp đối tượng mang kiểu và hành vi từ dữ liệu bên ngoài, cho phép kích hoạt chuỗi tiện ích có sẵn trong mã nguồn.

Hướng phòng vệ cốt lõi của Chương 3 đặt trọng tâm vào kiến trúc thay vì chắp vá chuỗi. Ứng dụng cần dùng truy vấn tham số hoá và kiểm tra kiểu dữ liệu đầu vào cho kho dữ liệu, tách biến khỏi mẫu cố định trong template, gọi tệp thực thi trực tiếp bằng mảng đối số không qua shell, kiểm tra dải IP sau phân giải DNS cho yêu cầu đi ra và chỉ dùng định dạng dữ liệu thuần như JSON kèm kiểm tra schema.

### Mục lục tài liệu Chương 3

| STT | Tài liệu                                                                                              | Trọng tâm chính                                                                                |
| --- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| 00  | [Đề cương tài liệu nguyên lý Chương 3](chuong-03/00-de-cuong.md)                                      | Mục tiêu học tập, cấu trúc bảy bài viết và ranh giới nội dung của Chương 3                     |
| 01  | [Nguyên lý chung của tiêm dữ liệu](chuong-03/01-nguyen-ly-chung-tiem-du-lieu.md)                      | Ranh giới dữ liệu với chỉ thị, bốn mắt xích điểm tiêm và vì sao tách kênh mạnh hơn lọc chuỗi   |
| 02  | [Tiêm vào truy vấn dữ liệu](chuong-03/02-tiem-vao-truy-van-du-lieu.md)                                | Cơ chế tiêm vào kho quan hệ (SQL) và kho tài liệu (NoSQL), cùng các điểm mù thường gặp         |
| 03  | [Tiêm vào template phía máy chủ](chuong-03/03-tiem-vao-template-phia-server.md)                       | Cách template engine đánh giá biểu thức, phân biệt truyền biến với ghép mã mẫu và khác XSS     |
| 04  | [Tiêm vào lệnh hệ thống](chuong-03/04-tiem-vao-lenh-he-thong.md)                                      | Vai trò của shell, khác biệt khi gọi trực tiếp bằng mảng đối số và rủi ro tiêm đối số tuỳ chọn |
| 05  | [Yêu cầu phía máy chủ (SSRF) và vì sao bộ lọc hay thất bại](chuong-03/05-yeu-cau-phia-server-ssrf.md) | Vị trí mạng đặc quyền của máy chủ, điểm yếu của bộ lọc chuỗi URL và hướng phòng vệ đúng        |
| 06  | [Giải tuần tự hoá không an toàn](chuong-03/06-giai-tuan-tu-hoa-khong-an-toan.md)                      | Định dạng dữ liệu thuần so với đối tượng mang hành vi, nguyên lý chuỗi tiện ích                |
| 07  | [Cách phòng tránh từng loại lỗ hổng phía máy chủ](chuong-03/07-cach-phong-tranh.md)                   | Ba nguyên tắc phòng thủ chung, mẫu vá cho cả năm nhóm lỗi, cách vá sai cần tránh và bảng kiểm  |

---

## 5. Chương 4: Bảo mật phía trình duyệt

### Tóm tắt kiến thức cốt lõi mức L0

Toàn bộ mô hình bảo mật phía trình duyệt dựa trên khái niệm nguồn gốc (`origin`), được xác định bởi bộ ba giao thức, tên miền và cổng. Chính sách cùng nguồn gốc (SOP) cô lập dữ liệu giữa các nguồn gốc khác nhau, đồng thời cần phân biệt rõ với khái niệm cùng trang (`same-site`) vốn chỉ dựa trên miền đăng ký gốc. Hiểu đúng ranh giới này giúp bạn thấy rõ mỗi lỗ hổng trình duyệt đang phá vỡ hoặc nới lỏng lớp cô lập nào.

Kịch bản chéo trang (XSS) ở cả ba biến thể (phản xạ, lưu trữ và DOM) xảy ra khi dữ liệu không đáng tin được trình duyệt diễn giải thành mã thực thi ngay bên trong một nguồn gốc tin cậy. Ô nhiễm nguyên mẫu (Prototype Pollution) lại nằm ở tầng ngôn ngữ JavaScript, khi hàm gộp sâu hoặc gán đường dẫn động ghi đè lên `Object.prototype` và làm đổi hành vi của các đoạn mã đọc thuộc tính kế thừa. Cả hai đều cho thấy việc xử lý đầu ra theo đúng ngữ cảnh và khoá đường dẫn thuộc tính nguy hiểm là điều kiện bắt buộc.

Ở ranh giới giao tiếp liên nguồn và phân phối nội dung, sai sót thường nằm ở cấu hình chứ không chỉ ở mã giao diện. Cấu hình CORS sai (phản chiếu tuỳ ý tiêu đề `Origin` kèm cho phép gửi thông tin xác thực) làm vô hiệu hoá rào chắn đọc dữ liệu của SOP. Tương tự, `window.postMessage` thiếu kiểm tra nguồn gốc người gửi hoặc bộ nhớ đệm web cấu hình sai `Cache-Control` và `Vary` có thể làm rò thông tin nhạy cảm hoặc phát tán phản hồi bị nhiễm.

### Mục lục tài liệu Chương 4

| STT | Tài liệu                                                                                       | Trọng tâm chính                                                                               |
| --- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| 00  | [Đề cương tài liệu nguyên lý Chương 4](chuong-04/00-de-cuong.md)                               | Mục tiêu học tập, cấu trúc sáu bài viết và ranh giới nội dung của Chương 4                    |
| 01  | [Mô hình nguồn gốc của trình duyệt](chuong-04/01-mo-hinh-nguon-goc-trinh-duyet.md)             | Định nghĩa `origin`, chính sách cùng nguồn gốc SOP và phân biệt `same-origin` với `same-site` |
| 02  | [Kịch bản chéo trang (XSS) và các biến thể](chuong-04/02-kich-ban-cheo-trang-xss.md)           | Bản chất XSS, so sánh ba biến thể và tầm quan trọng của việc thoát ký tự theo ngữ cảnh đầu ra |
| 03  | [Ô nhiễm nguyên mẫu (Prototype Pollution)](chuong-04/03-o-nhiem-nguyen-mau.md)                 | Chuỗi nguyên mẫu JavaScript, ba mảnh ghép của sự cố và tác động phía trình duyệt lẫn Node.js  |
| 04  | [Chia sẻ tài nguyên khác nguồn (CORS)](chuong-04/04-chia-se-tai-nguyen-khac-nguon-cors.md)     | Bên thực thi CORS, tiêu đề HTTP cốt lõi, yêu cầu tiền kiểm `OPTIONS` và các cấu hình sai      |
| 05  | [Nhắn tin giữa khung và bộ nhớ đệm web](chuong-04/05-nhan-tin-giua-khung-va-bo-nho-dem-web.md) | Hai phía dễ sai trong `window.postMessage`, rủi ro bộ nhớ đệm web, `Cache-Control` và `Vary`  |
| 06  | [Cách phòng tránh từng loại lỗ hổng phía trình duyệt](chuong-04/06-cach-phong-tranh.md)        | Ba nguyên tắc phòng thủ nền tảng, mẫu bảo vệ từng nhóm lỗi, cách vá sai và bảng kiểm PR       |

---

## 6. Chương 5: API, GraphQL và xử lý tệp

### Tóm tắt kiến thức cốt lõi mức L0

Giao diện người dùng chỉ là một góc nhìn hạn chế đặt lên trên lớp API. Nhiều lỗ hổng sinh ra vì API trả thừa trường dữ liệu nội bộ, mở phương thức hoặc đường dẫn không hiển thị trên màn hình, giữ lại phiên bản cũ thiếu lớp kiểm tra quyền, hoặc tin vào giới hạn đặt ở ứng dụng khách. Bởi vậy, mọi quy tắc kiểm soát truy cập, lọc trường phản hồi và giới hạn tần suất đều phải thực thi nhất quán ngay trên tầng API.

Với GraphQL, toàn bộ yêu cầu đi qua một điểm truy cập duy nhất và truy vấn dữ liệu theo dạng đồ thị, nên kiểm tra quyền chỉ ở mức đường dẫn là không đủ. Phân quyền phải đặt ở lớp nghiệp vụ và áp cho từng trường, từng đối tượng được truy xuất, đồng thời giới hạn độ sâu, độ phức tạp và tắt tự thăm dò lược đồ ở môi trường vận hành khi không cần thiết.

Ở lớp tương tác với hệ thống tệp, hai bề mặt rủi ro cao nhất là đọc đường dẫn và nhận tệp tải lên. Đường dẫn do bên ngoài truyền vào dễ gây lỗi duyệt đường dẫn (Path Traversal) qua ký tự tương đối hoặc liên kết tượng trưng; cách phòng đúng là chuẩn hoá đường dẫn thật rồi kiểm tra tiền tố thư mục gốc cố định. Khi nhận tệp từ người dùng, kiểm tra đuôi tệp hay tiêu đề `Content-Type` không đủ an toàn mà cần phòng vệ nhiều lớp gồm kiểm tra chữ ký định dạng, giới hạn kích thước, đổi tên ngẫu nhiên, lưu ngoài thư mục thực thi và phát lại bằng tiêu đề ngăn thực thi.

### Mục lục tài liệu Chương 5

| STT | Tài liệu                                                                     | Trọng tâm chính                                                                                |
| --- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| 00  | [Đề cương tài liệu nguyên lý Chương 5](chuong-05/00-de-cuong.md)             | Mục tiêu học tập, cấu trúc năm bài viết và ranh giới nội dung của Chương 5                     |
| 01  | [Bề mặt tấn công của API](chuong-05/01-be-mat-tan-cong-cua-api.md)           | Đối chiếu màn hình hiển thị với phản hồi API và năm nguyên nhân khiến API lộ nhiều hơn UI      |
| 02  | [Mô hình phân quyền trong GraphQL](chuong-05/02-phan-quyen-trong-graphql.md) | Phân quyền tầng trường và tầng nghiệp vụ, cùng ba rủi ro đặc thù của truy vấn đồ thị linh hoạt |
| 03  | [Xử lý đường dẫn tệp](chuong-05/03-xu-ly-duong-dan-tep.md)                   | Đường dẫn tương đối, liên kết tượng trưng, lỗi duyệt đường dẫn và quy trình chuẩn hoá an toàn  |
| 04  | [Nhận tệp từ người dùng](chuong-05/04-nhan-tep-tu-nguoi-dung.md)             | Vì sao kiểm tra đuôi tệp hoặc `Content-Type` chưa đủ và các lớp phòng vệ theo chiều sâu        |
| 05  | [Cách phòng tránh từng loại lỗ hổng](chuong-05/05-cach-phong-tranh.md)       | Thứ tự kiểm tra chuẩn trong handler, phòng tránh cho REST, GraphQL, tệp và bảng kiểm PR        |

---

## 7. Thứ tự đọc khuyến nghị và cách kết hợp khi làm lab

### Thứ tự đọc giữa các chương

Bạn nên đọc tuần tự từ Chương 1 đến Chương 5, đúng theo thứ tự mở chương trên portal. Kiến thức ở chương sau kế thừa trực tiếp nền tảng của chương trước: ranh giới tin cậy ở máy chủ (Chương 1) là cơ sở để hiểu quản lý phiên (Chương 2) và bảo vệ API (Chương 5); nguyên lý tách dữ liệu khỏi chỉ thị (Chương 3) giúp bạn hiểu nhanh cơ chế XSS ở trình duyệt (Chương 4).

Nếu bạn đã nắm chắc một mảng cụ thể, bạn vẫn nên đọc lướt bản tóm tắt ở trang này và đề cương `00-de-cuong.md` của từng chương để không bỏ sót thuật ngữ dùng chung trong toàn lộ trình.

### Thứ tự đọc trong từng chương

Trong mỗi chương, hãy đi theo ba chặng rõ ràng:

1. **Đọc `00-de-cuong.md` trước tiên:** nắm mục tiêu học tập, phạm vi chương và danh sách chủ đề sẽ gặp.
2. **Đọc tuần tự từ bài `01` đến bài áp cuối:** mỗi bài giới thiệu khái niệm theo thứ tự phụ thuộc, từ mô hình nền tảng đến từng dạng lỗ hổng cụ thể.
3. **Đọc bài phòng tránh cuối chương sau cùng:** tổng hợp toàn bộ kiến thức qua góc nhìn của người xây hệ thống, đối chiếu đoạn mã chuẩn với các cách vá sai thường gặp.

### Cách kết hợp với quá trình thực hành lab

- **Trước khi mở lab đầu tiên của chương:** đọc ít nhất các bài nguyên lý cơ bản (`01` đến `03`) để có khung khái niệm khi quan sát ứng dụng.
- **Khi đang làm lab và gặp bế tắc:** quay lại bài nguyên lý tương ứng để tự đặt giả thuyết thay vì vội mở gợi ý mức cao hơn.
- **Sau khi hoàn thành lab hoặc trước bài thi cuối chương:** đọc lại bài phòng tránh cuối chương và đối chiếu với phần nguyên nhân gốc trong lời giải `L4`.

---

## 8. Ranh giới mức L0 và điều tài liệu này không làm

### Vị trí của mức L0 trong thang gợi ý năm mức

Trên Try2AT, mọi hỗ trợ học tập đều tách bạch rõ theo năm mức từ `L0` đến `L4`. Toàn bộ trang này và 35 tệp trong `chuong-01/` đến `chuong-05/` nằm trọn trong mức `L0`.

| Mức  | Được nói                                 | Không được nói                              | Nơi lưu trữ                                      |
| ---- | ---------------------------------------- | ------------------------------------------- | ------------------------------------------------ |
| `L0` | Nguyên lý lớp lỗ hổng nói chung          | Bất kỳ chi tiết nào về một lab cụ thể       | Trang này và `docs/hoc-vien/chuong-01/`..`05/`   |
| `L1` | Vùng chức năng cần nhìn                  | Tên lỗ hổng                                 | Tệp gợi ý riêng của từng lab trên portal         |
| `L2` | Một câu hỏi dẫn                          | Câu trả lời của chính câu hỏi đó            | Tệp gợi ý riêng của từng lab trên portal         |
| `L3` | Tên kỹ thuật và một nguồn tài liệu ngoài | Payload, tham số cụ thể, các bước thực hiện | Tệp gợi ý riêng của từng lab trên portal         |
| `L4` | Toàn bộ lời giải, nguyên nhân và cách vá | Không giới hạn                              | Mở sau khi giải hoặc theo điều kiện của từng lab |

Bạn có thể xem chi tiết điều kiện mở từng mức và cách viết ghi chú tại [Cơ chế gợi ý trên Try2AT](co-che-goi-y.md).

### Điều tài liệu nguyên lý mức L0 không làm và vì sao

- **Không nhắc tên, bối cảnh, đường dẫn hay tài khoản mẫu của bất kỳ lab nào:** giữ nguyên lý tách khỏi bài thực hành giúp bạn nhận diện lỗ hổng bằng tư duy phân tích thay vì ghi nhớ tên bài.
- **Không đưa payload khai thác sẵn hay chuỗi bước tìm flag:** sao chép payload sẵn không giúp bạn hiểu vì sao hệ thống lỗi và sẽ làm mất tác dụng của bài thi cuối chương.
- **Không thay thế hướng dẫn thao tác trên portal hay lời giải `L4`:** mỗi loại tài liệu phục vụ một mục đích riêng để giữ nội dung gọn và dễ tra cứu khi cần.

### Tài liệu liên quan cho người học

- [Hướng dẫn sử dụng nền tảng Try2AT](huong-dan-su-dung.md): quy trình đăng nhập, mở lab, nộp flag và đặt lại dữ liệu lab.
- [Cơ chế gợi ý trên Try2AT](co-che-goi-y.md): cách hoạt động của thang gợi ý `L0`–`L4` và cách viết ghi chú hiệu quả.
- [Câu hỏi thường gặp (FAQ)](cau-hoi-thuong-gap.md): giải đáp các vướng mắc phổ biến trong quá trình thực hành.
