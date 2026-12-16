# Danh sách tài liệu đọc thêm

Tài liệu này tổng hợp các nguồn đọc ngoài chọn lọc theo đúng năm chương và từng lớp lỗ hổng trên Try2AT. Bạn có thể dùng danh sách này để đào sâu cơ chế giao thức, đọc đặc tả chuẩn và đối chiếu hướng dẫn phòng tránh từ các nguồn uy tín như OWASP, MDN Web Docs, IETF RFC, PortSwigger Web Security Academy, Node.js và GraphQL.

Mỗi mục đều ghi rõ tên tài liệu, liên kết chính thức, ngôn ngữ và một câu ngắn nêu trọng tâm nên đọc. Phần lớn tài liệu kỹ thuật gốc được viết bằng tiếng Anh (`EN`) để giữ nguyên thuật ngữ chuẩn của giao thức và khung bảo mật.

## Mục lục

1. [Chương 1: Kiểm soát truy cập và luồng nghiệp vụ](#1-chương-1-kiểm-soát-truy-cập-và-luồng-nghiệp-vụ)
2. [Chương 2: Xác thực, phiên và token](#2-chương-2-xác-thực-phiên-và-token)
3. [Chương 3: Lỗi phía máy chủ — Tiêm dữ liệu, SSRF và Giải tuần tự hoá](#3-chương-3-lỗi-phía-máy-chủ--tiêm-dữ-liệu-ssrf-và-giải-tuần-tự-hoá)
4. [Chương 4: Bảo mật phía trình duyệt](#4-chương-4-bảo-mật-phía-trình-duyệt)
5. [Chương 5: API, GraphQL và xử lý tệp](#5-chương-5-api-graphql-và-xử-lý-tệp)
6. [Cách dùng danh sách này khi học và làm lab](#6-cách-dùng-danh-sách-này-khi-học-và-làm-lab)
7. [Điều tài liệu này không làm](#7-điều-tài-liệu-này-không-làm)

---

## 1. Chương 1: Kiểm soát truy cập và luồng nghiệp vụ

Các nguồn dưới đây bổ trợ cho nhóm tài liệu nguyên lý trong `chuong-01/`, tập trung vào ranh giới tin cậy ở máy chủ, phân quyền dọc và ngang, kiểm tra quyền sở hữu đối tượng và kiểm soát trạng thái nghiệp vụ.

### 1.1. Kiểm soát truy cập

| Tài liệu                                                                                                                                                           | Ngôn ngữ | Nên đọc để hiểu điều gì                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| [OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)                                                   | EN       | Nắm nguyên tắc mặc định từ chối, tách biệt xác thực với phân quyền và cách tổ chức kiểm tra quyền theo vai trò (RBAC) hoặc thuộc tính (ABAC). |
| [OWASP WSTG — Authorization Testing](https://owasp.org/www-project-web-security-testing-guide/stable/4-Web_Application_Security_Testing/05-Authorization_Testing/) | EN       | Hiểu quy trình rà soát leo thang đặc quyền dọc, leo thang đặc quyền ngang và đường dẫn bị bỏ sót bước kiểm tra quyền.                         |
| [PortSwigger Web Security Academy — Access control](https://portswigger.net/web-security/access-control)                                                           | EN       | Xem hệ thống hoá các mô hình phân quyền phổ biến và những sai sót triển khai thường làm vỡ ranh giới truy cập ở máy chủ.                      |

### 1.2. IDOR (Tham chiếu đối tượng trực tiếp không an toàn)

| Tài liệu                                                                                                                                                                     | Ngôn ngữ | Nên đọc để hiểu điều gì                                                                                                                  |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| [OWASP Insecure Direct Object Reference Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Insecure_Direct_Object_Reference_Prevention_Cheat_Sheet.html) | EN       | Hiểu cách kiểm tra quyền sở hữu đối tượng ở máy chủ trước khi trả dữ liệu và vì sao định danh ngẫu nhiên không thay thế được phân quyền. |
| [OWASP API Security Top 10 (2023) — API1: Broken Object Level Authorization](https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/)        | EN       | Đối chiếu cơ chế lỗi phân quyền mức đối tượng trên điểm cuối API và cách gắn điều kiện chủ sở hữu ngay ở tầng truy vấn dữ liệu.          |
| [PortSwigger Web Security Academy — Insecure direct object references (IDOR)](https://portswigger.net/web-security/access-control/idor)                                      | EN       | Phân biệt tham chiếu trực tiếp vào bản ghi cơ sở dữ liệu với tham chiếu tệp tĩnh cùng cách nhận diện chúng trong yêu cầu HTTP.           |

### 1.3. Mass Assignment (Gán thuộc tính hàng loạt)

| Tài liệu                                                                                                                                                                                | Ngôn ngữ | Nên đọc để hiểu điều gì                                                                                                                           |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| [OWASP Mass Assignment Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Mass_Assignment_Cheat_Sheet.html)                                                                    | EN       | Hiểu cơ chế gán tự động tham số yêu cầu vào đối tượng dữ liệu và cách chặn bằng danh sách trắng trường hoặc đối tượng truyền dữ liệu (DTO) riêng. |
| [OWASP API Security Top 10 (2023) — API3: Broken Object Property Level Authorization](https://owasp.org/API-Security/editions/2023/en/0xa3-broken-object-property-level-authorization/) | EN       | Xem mối liên hệ giữa việc cho phép ghi thừa thuộc tính (Mass Assignment) với việc trả thừa trường nội bộ trong phản hồi API.                      |
| [OWASP Input Validation Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html)                                                                  | EN       | Nắm cách kiểm tra lược đồ dữ liệu theo danh sách trắng và loại bỏ thuộc tính không khai báo ngay tại biên nhận yêu cầu.                           |

### 1.4. Logic nghiệp vụ

| Tài liệu                                                                                                                                                             | Ngôn ngữ | Nên đọc để hiểu điều gì                                                                                                                                 |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [OWASP WSTG — Business Logic Testing](https://owasp.org/www-project-web-security-testing-guide/stable/4-Web_Application_Security_Testing/10-Business_Logic_Testing/) | EN       | Hiểu cách phân tích giả định của quy trình nhiều bước, kiểm tra điều kiện biên và phát hiện điểm cho phép bỏ qua bước bắt buộc.                         |
| [PortSwigger Web Security Academy — Business logic vulnerabilities](https://portswigger.net/web-security/logic-flaws)                                                | EN       | Phân loại các nhóm lỗi luồng nghiệp vụ thường gặp như tin vào thứ tự màn hình ở trình duyệt, giá trị biên bất thường và chuyển trạng thái không hợp lệ. |
| [OWASP Threat Modeling Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html)                                                 | EN       | Học cách rà soát ranh giới tin cậy và trạng thái hợp lệ ngay từ khâu thiết kế luồng thay vì đợi tới lúc kiểm thử mã nguồn.                              |

---

## 2. Chương 2: Xác thực, phiên và token

Các nguồn dưới đây đi cùng nhóm tài liệu `chuong-02/`, giúp bạn đọc thẳng đặc tả chuẩn về cookie, JWT, OAuth 2.0, OIDC, xác thực đa yếu tố và xử lý đồng thời.

### 2.1. Quản lý phiên

| Tài liệu                                                                                                                                                                     | Ngôn ngữ | Nên đọc để hiểu điều gì                                                                                                                   |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| [OWASP Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)                                                   | EN       | Nắm trọn vòng đời phiên từ sinh mã định danh đủ ngẫu nhiên, đổi mã sau khi đăng nhập, đặt thời hạn cho tới thu hồi thực sự khi đăng xuất. |
| [MDN Web Docs — Using HTTP cookies](https://developer.mozilla.org/en-US/docs/Web/HTTP/Cookies)                                                                               | EN       | Hiểu cách trình duyệt lưu, gửi và cô lập cookie theo các thuộc tính `HttpOnly`, `Secure`, `SameSite`, `Domain` và `Path`.                 |
| [RFC 6265 — HTTP State Management Mechanism](https://datatracker.ietf.org/doc/html/rfc6265)                                                                                  | EN       | Đọc đặc tả chuẩn của cơ chế cookie trên HTTP cùng các giới hạn cố hữu về phạm vi gửi và tính toàn vẹn của cookie.                         |
| [OWASP WSTG — Session Management Testing](https://owasp.org/www-project-web-security-testing-guide/stable/4-Web_Application_Security_Testing/06-Session_Management_Testing/) | EN       | Xem danh mục kiểm thử lỗi cố định phiên, tái sử dụng phiên cũ và xử lý thiếu chặt chẽ khi kết thúc phiên làm việc.                        |

### 2.2. JWT và Token có chữ ký

| Tài liệu                                                                                                           | Ngôn ngữ | Nên đọc để hiểu điều gì                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------ | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| [RFC 7519 — JSON Web Token (JWT)](https://datatracker.ietf.org/doc/html/rfc7519)                                   | EN       | Hiểu cấu trúc ba phần của JWT, ý nghĩa các claim chuẩn (`iss`, `sub`, `aud`, `exp`, `nbf`) và sự khác biệt giữa mã hoá Base64URL với chữ ký mật mã. |
| [RFC 8725 — JSON Web Token Best Current Practices](https://datatracker.ietf.org/doc/html/rfc8725)                  | EN       | Nắm các nguyên tắc phòng tránh nhầm lẫn thuật toán ký, xác minh khoá rõ ràng và tách biệt từng loại token theo ngữ cảnh dùng.                       |
| [OWASP JSON Web Token Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_Cheat_Sheet.html) | EN       | Đối chiếu các lỗi triển khai JWT phổ biến như chấp nhận thuật toán `none`, trộn khoá đối xứng với bất đối xứng và bỏ qua kiểm tra thời hạn.         |
| [PortSwigger Web Security Academy — JWT attacks](https://portswigger.net/web-security/jwt)                         | EN       | Xem phân tích cơ chế sai sót ở bước xác minh chữ ký, tham số tiêu đề (`kid`, `jwk`, `jku`) và cách khoá chặt cấu hình thư viện xác minh.            |

### 2.3. OAuth 2.0 và OIDC

| Tài liệu                                                                                                                  | Ngôn ngữ | Nên đọc để hiểu điều gì                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [RFC 6749 — The OAuth 2.0 Authorization Framework](https://datatracker.ietf.org/doc/html/rfc6749)                         | EN       | Hiểu bốn vai trò cốt lõi trong OAuth 2.0, luồng Authorization Code và lý do tách biệt lớp uỷ quyền truy cập khỏi mật khẩu gốc.                          |
| [RFC 7636 — Proof Key for Code Exchange (PKCE)](https://datatracker.ietf.org/doc/html/rfc7636)                            | EN       | Nắm cơ chế `code_verifier` và `code_challenge` giúp ngăn chặn đánh cắp và đổi trộm mã uỷ quyền trên đường chuyển hướng.                                 |
| [RFC 9700 — Best Current Practice for OAuth 2.0 Security](https://datatracker.ietf.org/doc/html/rfc9700)                  | EN       | Đọc bản chuẩn hiện hành về bảo mật OAuth 2.0 gồm khớp chính xác `redirect_uri`, bắt buộc PKCE, chống CSRF bằng `state` và loại bỏ luồng cũ kém an toàn. |
| [OpenID Connect Core 1.0](https://openid.net/specs/openid-connect-core-1_0.html)                                          | EN       | Phân biệt lớp xác thực danh tính qua ID Token của OIDC với lớp uỷ quyền truy cập tài nguyên của OAuth 2.0.                                              |
| [PortSwigger Web Security Academy — OAuth 2.0 authentication vulnerabilities](https://portswigger.net/web-security/oauth) | EN       | Hiểu các điểm lỗi thường gặp khi tích hợp đăng nhập bên thứ ba như kiểm tra lỏng `redirect_uri` hoặc bỏ qua tham số `state`.                            |

### 2.4. MFA (Xác thực đa yếu tố)

| Tài liệu                                                                                                                                                             | Ngôn ngữ | Nên đọc để hiểu điều gì                                                                                                         |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------- |
| [OWASP Multifactor Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html)                           | EN       | Nắm ba nhóm yếu tố xác thực, mô hình tách trạng thái phiên chờ yếu tố thứ hai và yêu cầu giới hạn số lần nhập mã xác nhận.      |
| [RFC 6238 — TOTP: Time-Based One-Time Password Algorithm](https://datatracker.ietf.org/doc/html/rfc6238)                                                             | EN       | Hiểu cơ chế sinh mã dùng một lần theo khung thời gian (TOTP) và lưu ý bảo vệ chống dùng lại mã trong cùng một khung thời gian.  |
| [OWASP WSTG — Authentication Testing](https://owasp.org/www-project-web-security-testing-guide/stable/4-Web_Application_Security_Testing/04-Authentication_Testing/) | EN       | Xem cách kiểm thử toàn bộ bề mặt xác thực gồm bỏ qua bước xác nhận phụ, luồng khôi phục tài khoản và giới hạn tần suất thử sai. |
| [PortSwigger Web Security Academy — Multi-factor authentication](https://portswigger.net/web-security/authentication/multi-factor)                                   | EN       | Hiểu các lỗi logic ở máy chủ thường khiến bước xác thực yếu tố thứ hai bị bỏ qua hoặc bị dò mã lặp lại.                         |

### 2.5. Điều kiện tranh chấp (Race Condition)

| Tài liệu                                                                                                                              | Ngôn ngữ | Nên đọc để hiểu điều gì                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| [PortSwigger Web Security Academy — Race conditions](https://portswigger.net/web-security/race-conditions)                            | EN       | Hiểu cơ chế xen kẽ thời gian giữa kiểm tra và sử dụng (TOCTOU) ở các thao tác dùng một lần khi nhiều yêu cầu HTTP tới đồng thời.        |
| [CWE-362 — Concurrent Execution using Shared Resource with Improper Synchronization](https://cwe.mitre.org/data/definitions/362.html) | EN       | Xem mô tả chuẩn về lỗi đồng bộ hoá tài nguyên dùng chung và các hướng phòng ngừa bằng thao tác nguyên tử hoặc khoá giao dịch.           |
| [PostgreSQL Documentation — Concurrency Control](https://www.postgresql.org/docs/current/mvcc.html)                                   | EN       | Nắm cách mức cô lập giao dịch và khoá mức dòng trong cơ sở dữ liệu quan hệ ngăn cập nhật chồng chéo làm sai lệch số dư hoặc trạng thái. |

---

## 3. Chương 3: Lỗi phía máy chủ — Tiêm dữ liệu, SSRF và Giải tuần tự hoá

Các nguồn dưới đây mở rộng nhóm tài liệu `chuong-03/`, xoay quanh nguyên lý tách dữ liệu khỏi chỉ thị, kiểm soát yêu cầu mạng đi ra từ máy chủ và khôi phục dữ liệu an toàn.

### 3.1. SQL và NoSQL Injection

| Tài liệu                                                                                                                               | Ngôn ngữ | Nên đọc để hiểu điều gì                                                                                                                          |
| -------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| [OWASP SQL Injection Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html) | EN       | Nắm cách tách kênh dữ liệu khỏi câu lệnh bằng truy vấn tham số hoá và cách bảo vệ các phần không tham số hoá được như tên cột hay chiều sắp xếp. |
| [OWASP Query Parameterization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Query_Parameterization_Cheat_Sheet.html)     | EN       | Xem ví dụ cụ thể về cách viết truy vấn tham số hoá đúng chuẩn trên nhiều ngôn ngữ và thư viện cơ sở dữ liệu phổ biến.                            |
| [PortSwigger Web Security Academy — SQL injection](https://portswigger.net/web-security/sql-injection)                                 | EN       | Hiểu toàn cảnh các bối cảnh xuất hiện lỗi tiêm SQL, bao gồm cả nhánh trả kết quả trực tiếp lẫn nhánh suy luận mù.                                |
| [PortSwigger Web Security Academy — NoSQL injection](https://portswigger.net/web-security/nosql-injection)                             | EN       | Hiểu cách toán tử truy vấn dạng đối tượng JSON và biểu thức phía kho tài liệu tạo ra lỗi tiêm khi thiếu kiểm tra kiểu dữ liệu đầu vào.           |

### 3.2. SSTI (Tiêm vào template phía máy chủ)

| Tài liệu                                                                                                                                                                                                                                | Ngôn ngữ | Nên đọc để hiểu điều gì                                                                                                       |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------- |
| [PortSwigger Web Security Academy — Server-side template injection](https://portswigger.net/web-security/server-side-template-injection)                                                                                                | EN       | Hiểu sự khác biệt giữa truyền dữ liệu làm biến đầu vào với việc ghép chuỗi thẳng vào mã mẫu của template engine phía máy chủ. |
| [OWASP WSTG — Testing for Server-Side Template Injection](https://owasp.org/www-project-web-security-testing-guide/stable/4-Web_Application_Security_Testing/07-Input_Validation_Testing/18-Testing_for_Server-side_Template_Injection) | EN       | Nắm quy trình nhận diện điểm ghép mẫu không an toàn và các nguyên tắc cô lập ngữ cảnh khi buộc phải hỗ trợ mẫu động.          |
| [CWE-1336 — Improper Neutralization of Special Elements Used in a Template Engine](https://cwe.mitre.org/data/definitions/1336.html)                                                                                                    | EN       | Xem định nghĩa chuẩn về điểm yếu trong bộ xử lý template và rủi ro khi biểu thức mẫu chạm tới đối tượng môi trường thực thi.  |

### 3.3. OS Command Injection (Tiêm vào lệnh hệ thống)

| Tài liệu                                                                                                                                       | Ngôn ngữ | Nên đọc để hiểu điều gì                                                                                                                |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| [OWASP OS Command Injection Defense Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/OS_Command_Injection_Defense_Cheat_Sheet.html) | EN       | Hiểu vì sao phải tránh gọi shell trung gian, ưu tiên API thư viện chuẩn hoặc gọi tệp thực thi trực tiếp bằng mảng đối số cố định.      |
| [PortSwigger Web Security Academy — OS command injection](https://portswigger.net/web-security/os-command-injection)                           | EN       | Nắm cơ chế shell diễn giải ký tự phân tách lệnh và phân biệt trường hợp thấy đầu ra trực tiếp với trường hợp không trả đầu ra.         |
| [Node.js Security Best Practices](https://nodejs.org/en/learn/getting-started/security-best-practices)                                         | EN       | Xem khuyến nghị chính thức cho ứng dụng Node.js về gọi tiến trình con an toàn, mô hình quyền hạn và giảm bề mặt tấn công phía máy chủ. |

### 3.4. SSRF (Yêu cầu phía máy chủ)

| Tài liệu                                                                                                                                                                                                                          | Ngôn ngữ | Nên đọc để hiểu điều gì                                                                                                                              |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| [OWASP Server Side Request Forgery Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html)                                                                | EN       | Nắm mô hình phòng vệ theo chiều sâu cho yêu cầu đi ra gồm danh sách trắng miền đích, chặn dải IP nội bộ sau phân giải DNS và kiểm soát chuyển hướng. |
| [PortSwigger Web Security Academy — Server-side request forgery (SSRF)](https://portswigger.net/web-security/ssrf)                                                                                                                | EN       | Hiểu vì sao máy chủ có vị trí mạng đặc quyền hơn trình duyệt và lý do các bộ lọc chuỗi URL đơn giản thường thất bại.                                 |
| [OWASP WSTG — Testing for Server-Side Request Forgery](https://owasp.org/www-project-web-security-testing-guide/stable/4-Web_Application_Security_Testing/07-Input_Validation_Testing/19-Testing_for_Server-Side_Request_Forgery) | EN       | Xem cách kiểm tra các điểm nhận URL, theo dõi chuyển hướng HTTP và đánh giá khả năng chạm tới dịch vụ nội bộ.                                        |

### 3.5. Deserialization (Giải tuần tự hoá không an toàn)

| Tài liệu                                                                                                             | Ngôn ngữ | Nên đọc để hiểu điều gì                                                                                                                                  |
| -------------------------------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [OWASP Deserialization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Deserialization_Cheat_Sheet.html) | EN       | Hiểu sự khác biệt giữa định dạng dữ liệu thuần như JSON với định dạng khôi phục đối tượng mang hành vi cùng biện pháp phòng ngừa theo từng hệ sinh thái. |
| [PortSwigger Web Security Academy — Insecure deserialization](https://portswigger.net/web-security/deserialization)  | EN       | Nắm nguyên lý chuỗi tiện ích (gadget chain) và cách dữ liệu giải tuần tự hoá kích hoạt mã sẵn có trong ứng dụng.                                         |
| [CWE-502 — Deserialization of Untrusted Data](https://cwe.mitre.org/data/definitions/502.html)                       | EN       | Xem tóm tắt nguyên nhân gốc, điều kiện phát sinh và yêu cầu xác minh tính toàn vẹn khi bắt buộc truyền cấu trúc tuần tự hoá.                             |

---

## 4. Chương 4: Bảo mật phía trình duyệt

Các nguồn dưới đây bổ sung cho nhóm tài liệu `chuong-04/`, tập trung vào mô hình nguồn gốc của trình duyệt, tiêm mã phía khách, chuỗi nguyên mẫu JavaScript và các ranh giới giao tiếp liên nguồn.

### 4.1. Same-Origin Policy (Chính sách cùng nguồn gốc)

| Tài liệu                                                                                                      | Ngôn ngữ | Nên đọc để hiểu điều gì                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| [MDN Web Docs — Same-origin policy](https://developer.mozilla.org/en-US/docs/Web/Security/Same-origin_policy) | EN       | Hiểu định nghĩa bộ ba `origin` (giao thức, tên miền, cổng) và quy tắc trình duyệt cô lập thao tác đọc dữ liệu giữa các nguồn gốc khác nhau. |
| [web.dev — Understanding "same-site" and "same-origin"](https://web.dev/articles/same-site-same-origin)       | EN       | Phân biệt rõ `same-origin` với `same-site` để tránh nhầm phạm vi gửi cookie `SameSite` với rào chắn cô lập của SOP.                         |
| [WHATWG HTML Standard — Origin](https://html.spec.whatwg.org/multipage/browsers.html#origin)                  | EN       | Tra cứu đặc tả gốc của khái niệm `origin`, bao gồm cả nguồn gốc mờ đục (`opaque origin`) trong khung `iframe` hộp cát.                      |

### 4.2. XSS (Kịch bản chéo trang)

| Tài liệu                                                                                                                                             | Ngôn ngữ | Nên đọc để hiểu điều gì                                                                                                                             |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| [OWASP Cross Site Scripting Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html) | EN       | Nắm quy tắc thoát ký tự đúng theo từng ngữ cảnh đầu ra (HTML, thuộc tính, JavaScript, CSS, URL) thay vì chỉ thay thế vài ký tự cố định.             |
| [OWASP DOM based XSS Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/DOM_based_XSS_Prevention_Cheat_Sheet.html)               | EN       | Hiểu luồng từ nguồn dữ liệu trình duyệt tới điểm ghi DOM nguy hiểm như `innerHTML` và cách thay thế bằng API gán văn bản an toàn như `textContent`. |
| [OWASP Content Security Policy Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html)                 | EN       | Biết cách thiết lập lớp phòng vệ thứ hai bằng tiêu đề `Content-Security-Policy` kèm `nonce` hoặc `hash` để hạn chế thực thi kịch bản ngoài ý muốn.  |
| [PortSwigger Web Security Academy — Cross-site scripting (XSS)](https://portswigger.net/web-security/cross-site-scripting)                           | EN       | So sánh rõ ba biến thể XSS (phản xạ, lưu trữ và DOM) cùng tác động khi mã chạy bên trong nguồn gốc của ứng dụng.                                    |

### 4.3. Prototype Pollution (Ô nhiễm nguyên mẫu)

| Tài liệu                                                                                                                                           | Ngôn ngữ | Nên đọc để hiểu điều gì                                                                                                                                 |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [OWASP Prototype Pollution Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Prototype_Pollution_Prevention_Cheat_Sheet.html) | EN       | Hiểu cách chặn các khoá đặc biệt (`__proto__`, `constructor`, `prototype`), dùng `Object.create(null)` hoặc `Map` và kiểm tra schema khi gộp đối tượng. |
| [PortSwigger Web Security Academy — Prototype pollution](https://portswigger.net/web-security/prototype-pollution)                                 | EN       | Nắm ba mảnh ghép (nguồn gán, đường dẫn tới `Object.prototype`, đoạn mã kế thừa thuộc tính) trên cả trình duyệt lẫn Node.js.                             |
| [OWASP Node.js Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Nodejs_Security_Cheat_Sheet.html)                              | EN       | Xem thêm các thực hành bảo vệ ở tầng ứng dụng Node.js liên quan tới kiểm tra đầu vào JSON, nguyên mẫu đối tượng và quản lý phụ thuộc.                   |

### 4.4. CORS (Chia sẻ tài nguyên khác nguồn)

| Tài liệu                                                                                                             | Ngôn ngữ | Nên đọc để hiểu điều gì                                                                                                                            |
| -------------------------------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| [MDN Web Docs — Cross-Origin Resource Sharing (CORS)](https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS)        | EN       | Hiểu vai trò của các tiêu đề `Access-Control-Allow-*`, yêu cầu tiền kiểm `OPTIONS` và quy tắc khi đi kèm thông tin xác thực (`credentials`).       |
| [PortSwigger Web Security Academy — Cross-origin resource sharing (CORS)](https://portswigger.net/web-security/cors) | EN       | Nhận diện các cấu hình sai nguy hiểm như phản chiếu tuỳ ý tiêu đề `Origin` hoặc tin nguồn `null` khi bật `Access-Control-Allow-Credentials: true`. |
| [WHATWG Fetch Standard — CORS protocol](https://fetch.spec.whatwg.org/#http-cors-protocol)                           | EN       | Tra cứu đặc tả chính thức mà trình duyệt thực thi khi quyết định cho phép hay chặn mã đọc phản hồi liên nguồn.                                     |

### 4.5. `postMessage` (Nhắn tin giữa khung)

| Tài liệu                                                                                                                                                   | Ngôn ngữ | Nên đọc để hiểu điều gì                                                                                                                      |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| [MDN Web Docs — Window.postMessage()](https://developer.mozilla.org/en-US/docs/Web/API/Window/postMessage)                                                 | EN       | Đọc mục bảo mật nhấn mạnh yêu cầu chỉ định rõ `targetOrigin` khi gửi và xác minh chính xác `event.origin` khi nhận thông điệp.               |
| [PortSwigger Web Security Academy — Controlling the web message source](https://portswigger.net/web-security/dom-based/controlling-the-web-message-source) | EN       | Hiểu cách trình lắng nghe `message` thiếu kiểm tra `origin` hoặc so khớp lỏng lẻo bằng `indexOf` dẫn tới thao túng DOM.                      |
| [OWASP HTML5 Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html)                                         | EN       | Xem tổng hợp khuyến nghị bảo mật cho các API trình duyệt hiện đại gồm `postMessage`, khung `iframe` hộp cát và kho lưu trữ phía trình duyệt. |

### 4.6. Web Cache (Bộ nhớ đệm web)

| Tài liệu                                                                                                           | Ngôn ngữ | Nên đọc để hiểu điều gì                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------ | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [RFC 9111 — HTTP Caching](https://datatracker.ietf.org/doc/html/rfc9111)                                           | EN       | Hiểu chuẩn vận hành của bộ nhớ đệm dùng chung, ý nghĩa chỉ thị `Cache-Control` (`private`, `no-store`) và cơ chế phân tách khoá lưu bằng tiêu đề `Vary`. |
| [MDN Web Docs — HTTP caching](https://developer.mozilla.org/en-US/docs/Web/HTTP/Caching)                           | EN       | Phân biệt bộ nhớ đệm cá nhân của trình duyệt với bộ nhớ đệm chia sẻ ở CDN hoặc proxy đảo ngược cùng quy tắc kiểm soát độ tươi dữ liệu.                   |
| [PortSwigger Web Security Academy — Web cache poisoning](https://portswigger.net/web-security/web-cache-poisoning) | EN       | Hiểu cơ chế đầu độc bộ nhớ đệm thông qua các đầu vào không nằm trong khoá lưu (`unkeyed inputs`) để phát tán phản hồi bị nhiễm.                          |
| [PortSwigger Web Security Academy — Web cache deception](https://portswigger.net/web-security/web-cache-deception) | EN       | Hiểu cách khác biệt khi phân tích đường dẫn giữa proxy đệm và máy chủ gốc khiến nội dung riêng tư bị lưu nhầm vào bộ nhớ đệm công cộng.                  |

---

## 5. Chương 5: API, GraphQL và xử lý tệp

Các nguồn dưới đây đi cùng nhóm tài liệu `chuong-05/`, bao quát bề mặt tấn công API REST, phân quyền theo đồ thị trong GraphQL và phòng vệ khi thao tác với hệ thống tệp.

### 5.1. Bảo mật API REST

| Tài liệu                                                                                                                                       | Ngôn ngữ | Nên đọc để hiểu điều gì                                                                                                                               |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| [OWASP API Security Top 10 (2023)](https://owasp.org/API-Security/editions/2023/en/0x11-t10/)                                                  | EN       | Nắm mười nhóm rủi ro trọng yếu của API hiện đại gồm phân quyền mức đối tượng, phân quyền mức thuộc tính, giới hạn tài nguyên và quản lý phiên bản cũ. |
| [OWASP REST Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html)                               | EN       | Tra cứu hướng dẫn thiết kế điểm cuối REST an toàn về xác thực, phân quyền, kiểm tra `Content-Type`, lọc trường phản hồi và mã trạng thái HTTP.        |
| [OWASP WSTG — API Testing](https://owasp.org/www-project-web-security-testing-guide/stable/4-Web_Application_Security_Testing/12-API_Testing/) | EN       | Xem phương pháp rà soát bề mặt API không hiển thị trên giao diện, các phương thức HTTP ngoài dự kiến và chính sách giới hạn tần suất gọi.             |

### 5.2. Phân quyền GraphQL

| Tài liệu                                                                                                       | Ngôn ngữ | Nên đọc để hiểu điều gì                                                                                                                                        |
| -------------------------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [GraphQL Official Docs — Authorization](https://graphql.org/learn/authorization/)                              | EN       | Hiểu vì sao logic phân quyền nên đặt ở lớp nghiệp vụ thay vì tầng vận chuyển để áp nhất quán cho mọi điểm vào đồ thị dữ liệu.                                  |
| [OWASP GraphQL Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/GraphQL_Cheat_Sheet.html)           | EN       | Nắm các biện pháp bảo vệ đặc thù cho GraphQL gồm giới hạn độ sâu, giới hạn độ phức tạp truy vấn, tắt introspection ở môi trường vận hành và kiểm soát gọi gộp. |
| [GraphQL Specification](https://spec.graphql.org/)                                                             | EN       | Tra cứu đặc tả chính thức của ngôn ngữ truy vấn, hệ thống kiểu, quy tắc kiểm tra hợp lệ và cơ chế thực thi trường trong GraphQL.                               |
| [PortSwigger Web Security Academy — GraphQL API vulnerabilities](https://portswigger.net/web-security/graphql) | EN       | Hiểu các bề mặt tấn công thường gặp ở API GraphQL như dò lược đồ qua introspection hoặc thông báo gợi ý và bỏ sót phân quyền ở trường lồng nhau.               |

### 5.3. Path Traversal (Duyệt đường dẫn tệp)

| Tài liệu                                                                                                                                                                                                                         | Ngôn ngữ | Nên đọc để hiểu điều gì                                                                                                                          |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| [PortSwigger Web Security Academy — Path traversal](https://portswigger.net/web-security/file-path-traversal)                                                                                                                    | EN       | Hiểu cơ chế thoát khỏi thư mục gốc bằng chuỗi tương đối (`../`), mã hoá kép và lý do bộ lọc chuỗi đơn giản dễ bị vượt qua.                       |
| [OWASP WSTG — Testing Directory Traversal File Include](https://owasp.org/www-project-web-security-testing-guide/stable/4-Web_Application_Security_Testing/05-Authorization_Testing/01-Testing_Directory_Traversal_File_Include) | EN       | Xem quy trình kiểm thử đọc tệp ngoài phạm vi cho phép trên nhiều hệ điều hành và cách xác minh bước chuẩn hoá đường dẫn thật.                    |
| [CWE-22 — Improper Limitation of a Pathname to a Restricted Directory](https://cwe.mitre.org/data/definitions/22.html)                                                                                                           | EN       | Nắm mô tả chuẩn về lỗi đường dẫn tương đối, liên kết tượng trưng (`symlink`) và yêu cầu đối chiếu tiền tố sau khi phân giải đường dẫn tuyệt đối. |

### 5.4. File Upload (Nhận tệp tải lên)

| Tài liệu                                                                                                                  | Ngôn ngữ | Nên đọc để hiểu điều gì                                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [OWASP File Upload Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)              | EN       | Nắm mô hình phòng vệ nhiều lớp gồm danh sách trắng đuôi tệp, kiểm tra chữ ký định dạng, giới hạn kích thước, đổi tên ngẫu nhiên và lưu ngoài thư mục thực thi. |
| [PortSwigger Web Security Academy — File upload vulnerabilities](https://portswigger.net/web-security/file-upload)        | EN       | Hiểu vì sao kiểm tra đuôi tệp hoặc tiêu đề `Content-Type` là không đủ và rủi ro khi máy chủ phục vụ lại tệp tải lên trên cùng nguồn gốc.                       |
| [MDN Web Docs — X-Content-Type-Options](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/X-Content-Type-Options) | EN       | Biết cách dùng tiêu đề `X-Content-Type-Options: nosniff` kết hợp `Content-Disposition: attachment` để ngăn trình duyệt đoán kiểu MIME và thực thi tệp tải về.  |

---

## 6. Cách dùng danh sách này khi học và làm lab

Bạn không cần đọc hết toàn bộ liên kết trong trang này cùng một lúc. Hãy đọc trước phần nguyên lý mức `L0` tương ứng trong [Tài liệu nguyên lý mức L0 theo từng chương](nguyen-ly.md) để nắm khung khái niệm cốt lõi bằng tiếng Việt.

Khi cần hiểu sâu hơn một cơ chế hoặc đang chuẩn bị rà soát mã nguồn thực tế, hãy chọn một tài liệu tổng quan (OWASP Cheat Sheet hoặc MDN) rồi mới đọc tới đặc tả chuẩn (RFC, WHATWG hoặc GraphQL Specification). Nếu gặp gợi ý mức `L3` khi làm lab, bạn có thể quay lại đúng mục lỗ hổng ở trang này để tự đối chiếu cơ chế phòng thủ và giả thuyết kiểm thử.

### Tài liệu nội bộ liên quan

- [Tài liệu nguyên lý mức L0 theo từng chương](nguyen-ly.md): bản tóm tắt và mục lục đầy đủ của cả năm chương trên Try2AT.
- [Cơ chế gợi ý trên Try2AT](co-che-goi-y.md): cách dùng thang gợi ý `L0`–`L4` và ghi chú suy luận khi làm lab.
- [Câu hỏi thường gặp (FAQ)](cau-hoi-thuong-gap.md): giải đáp các vướng mắc phổ biến trong quá trình thực hành.

---

## 7. Điều tài liệu này không làm

- **Không tổng hợp lời giải lab hay bộ payload khai thác sẵn:** danh sách chỉ trỏ tới chuẩn kỹ thuật và tài liệu giáo dục nền tảng để bạn tự rèn tư duy phân tích thay vì sao chép chuỗi mẫu.
- **Không nhắc tên, bối cảnh hay đường dẫn của bất kỳ lab nào:** toàn bộ trang giữ đúng ranh giới mức `L0` nhằm tránh lộ thông tin bài thực hành và bài thi cuối chương.
- **Không sao chép nguyên văn nội dung từ nguồn ngoài:** mỗi mục chỉ tóm gọn trọng tâm bằng một câu để bạn chủ động đọc bản gốc mới nhất từ tổ chức duy trì chuẩn.
