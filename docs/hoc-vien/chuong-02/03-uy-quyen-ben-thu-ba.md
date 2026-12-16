# Uỷ quyền bên thứ ba

> Tài liệu nguyên lý mức `L0` thuộc Chương 2 dành cho người học.
>
> Bạn nên đọc hai bài trước về vòng đời phiên và token có chữ ký trong Chương 2 trước khi tiếp tục, vì uỷ quyền bên thứ ba kết hợp trực tiếp cả phiên trình duyệt lẫn JWT có chữ ký.

---

## 1. Mở đầu từ tình huống ứng dụng in ảnh trực tuyến

Hãy hình dung bạn có một thư mục ảnh du lịch lưu trên **kho lưu trữ đám mây** (`luu-tru.example`). Nay bạn muốn dùng một **ứng dụng in ảnh trực tuyến** (`in-anh.example`) để chọn vài tấm ảnh từ thư mục đó và đặt in thành sách ảnh.

Nếu không có cơ chế uỷ quyền, ứng dụng in ảnh sẽ phải hỏi thẳng tên đăng nhập và mật khẩu kho lưu trữ của bạn. Cách làm này rất rủi ro vì ứng dụng in ảnh sẽ giữ toàn quyền trên toàn bộ tài liệu riêng tư của bạn, và quyền đó chỉ mất đi khi bạn tự đổi mật khẩu gốc.

**Uỷ quyền bên thứ ba** giải quyết vấn đề này bằng nguyên tắc cấp giấy phép có giới hạn. Thay vì đưa mật khẩu, bạn xác nhận trực tiếp với kho lưu trữ rằng ứng dụng in ảnh chỉ được đọc riêng thư mục ảnh du lịch trong một khoảng thời gian nhất định và có thể bị thu hồi bất cứ lúc nào.

---

## 2. Bốn vai trò trong uỷ quyền bên thứ ba

Các chuẩn uỷ quyền hiện đại như **OAuth 2.0** và **OpenID Connect (OIDC)** tách trách nhiệm giữa bốn vai trò độc lập. Việc nắm rõ từng vai trò giúp bạn hiểu dữ liệu nào đi qua đâu và bên nào chịu trách nhiệm kiểm tra điều gì.

- **Người dùng — Chủ sở hữu tài nguyên (Resource Owner):** là cá nhân sở hữu dữ liệu và có quyền quyết định có cấp phép cho ứng dụng bên ngoài hay không. Trong ví dụ trên, bạn chính là chủ sở hữu thư mục ảnh du lịch.
- **Ứng dụng khách (Client):** là ứng dụng muốn thay mặt người dùng truy cập tài nguyên hoặc xác nhận danh tính người dùng. Trong ví dụ, đó là ứng dụng in ảnh trực tuyến `in-anh.example`.
- **Máy chủ uỷ quyền (Authorization Server):** là dịch vụ xác thực người dùng, hiển thị màn hình xin đồng ý và phát hành mã uỷ quyền cùng các token tương ứng. Trong ví dụ, đó là cổng định danh và cấp phép `id.luu-tru.example`.
- **Máy chủ tài nguyên (Resource Server):** là dịch vụ lưu trữ dữ liệu và cung cấp API thao tác trên dữ liệu đó. Trong ví dụ, đó là máy chủ API kho ảnh `api.luu-tru.example`, nơi kiểm tra token trước khi trả ảnh về.

Bảng dưới đây tóm tắt vai trò và ranh giới trách nhiệm của bốn bên:

| Vai trò            | Tên chuẩn            | Trong ví dụ in ảnh        | Trách nhiệm chính                                             |
| ------------------ | -------------------- | ------------------------- | ------------------------------------------------------------- |
| Người dùng         | Resource Owner       | Chủ tài khoản kho lưu trữ | Đăng nhập tại máy chủ uỷ quyền và duyệt phạm vi quyền cấp     |
| Ứng dụng khách     | Client               | `in-anh.example`          | Xin cấp phép, nhận token và gọi API theo đúng phạm vi đã xin  |
| Máy chủ uỷ quyền   | Authorization Server | `id.luu-tru.example`      | Xác thực người dùng, kiểm tra tham số, cấp mã và phát token   |
| Máy chủ tài nguyên | Resource Server      | `api.luu-tru.example`     | Kiểm tra tính hợp lệ và phạm vi của access token trước khi mở |

Ứng dụng khách thường được chia thành hai nhóm theo khả năng giữ bí mật. **Ứng dụng khách bí mật (confidential client)** có máy chủ backend riêng nên giữ được khoá bí mật `client_secret` an toàn. **Ứng dụng khách công khai (public client)** như ứng dụng di động hoặc ứng dụng chạy hoàn toàn trên trình duyệt không thể giấu khoá bí mật cố định trong mã nguồn.

---

## 3. Phân biệt OAuth 2.0 và OpenID Connect (OIDC)

Một nhầm lẫn rất phổ biến khi mới tìm hiểu uỷ quyền bên thứ ba là gộp chung **OAuth 2.0** với tính năng đăng nhập bằng tài khoản bên ngoài. Hai chuẩn này liên quan chặt chẽ với nhau nhưng phục vụ hai mục đích khác nhau.

**OAuth 2.0 là giao thức uỷ quyền truy cập tài nguyên (authorization).** Giao thức này trả lời câu hỏi ứng dụng khách được phép làm gì với tài nguyên trên máy chủ tài nguyên. Kết quả cốt lõi của OAuth 2.0 là **Access Token**, đóng vai trò thẻ truy cập API với phạm vi quyền (`scope`) xác định.

**OpenID Connect (OIDC) là lớp xác thực danh tính (authentication) xây ngay phía trên OAuth 2.0.** OIDC trả lời câu hỏi người đang ngồi trước trình duyệt là ai để ứng dụng khách có thể đăng nhập họ vào hệ thống của mình. Khi ứng dụng khách xin thêm phạm vi `openid`, máy chủ uỷ quyền (lúc này còn gọi là nhà cung cấp định danh) phát hành thêm **ID Token**.

| Tiêu chí            | OAuth 2.0                                         | OpenID Connect (OIDC)                                  |
| ------------------- | ------------------------------------------------- | ------------------------------------------------------ |
| Mục tiêu cốt lõi    | Uỷ quyền truy cập tài nguyên (authorization)      | Xác thực danh tính người dùng (authentication)         |
| Câu hỏi trả lời     | Ứng dụng này được phép truy cập dữ liệu nào       | Người đang đăng nhập này là ai                         |
| Token trung tâm     | Access Token                                      | ID Token (kèm Access Token nếu cần gọi thêm API hồ sơ) |
| Định dạng chuẩn     | Chuỗi mờ hoặc JWT (tuỳ máy chủ uỷ quyền thiết kế) | Luôn là JWT có chữ ký theo cấu trúc chuẩn              |
| Bên đọc và xác minh | Máy chủ tài nguyên (`api.luu-tru.example`)        | Ứng dụng khách (`in-anh.example`)                      |
| Phạm vi tiêu biểu   | `photos:read`, `albums:list`                      | `openid`, `profile`, `email`                           |

Vì **ID Token** luôn là một JWT có chữ ký, bạn sẽ gặp lại đúng các trường chuẩn đã học ở bài trước. Dưới đây là ví dụ payload giải mã của một ID Token trung lập khi người dùng đăng nhập ứng dụng in ảnh bằng tài khoản kho lưu trữ:

```json
{
  "iss": "https://id.luu-tru.example",
  "sub": "acct_84920173",
  "aud": "client_in_anh_web",
  "iat": 1760000000,
  "exp": 1760000900,
  "nonce": "n-7b4d2e9a1f8c3056",
  "email": "minh.an@example.net",
  "email_verified": true
}
```

Trong đó, cặp `(iss, sub)` là định danh bền vững của người dùng tại nhà cung cấp định danh, còn `aud` chỉ đích danh ứng dụng khách được phép nhận token đó. Bạn không nên dùng **Access Token** để thay thế **ID Token** cho mục đích đăng nhập, vì Access Token được thiết kế cho máy chủ tài nguyên chứ không bảo đảm ràng buộc danh tính đăng nhập với ứng dụng khách.

---

## 4. Luồng Authorization Code kèm PKCE và tham số `state`

Trong thực tế, giao tiếp giữa bốn bên diễn ra qua hai kênh có mức tin cậy khác nhau. **Kênh trình duyệt (front-channel)** đi qua thanh địa chỉ và chuyển hướng HTTP nên dễ bị quan sát qua lịch sử trình duyệt hoặc trang trung gian. **Kênh máy chủ với máy chủ (back-channel)** là kết nối HTTPS trực tiếp giữa ứng dụng khách và máy chủ uỷ quyền, không đi qua trình duyệt.

**Luồng Authorization Code** tận dụng hai kênh này để giảm thiểu nguy cơ lộ token. Kênh trình duyệt chỉ truyền một **mã uỷ quyền (`code`)** ngắn hạn dùng đúng một lần, sau đó ứng dụng khách mới dùng kênh trực tiếp để đổi `code` lấy token thật.

Để bịt kín các điểm hở trong quá trình chuyển hướng, chuẩn hiện đại luôn kết hợp luồng Authorization Code với hai cơ chế bảo vệ cốt lõi:

- **Tham số `state`:** chuỗi ngẫu nhiên khó đoán do ứng dụng khách sinh ra trước khi chuyển hướng và lưu gắn vào phiên trình duyệt hiện tại. Khi trình duyệt quay lại, ứng dụng khách kiểm tra `state` nhận được có khớp giá trị đã lưu trong phiên hay không để chống giả mạo yêu cầu liên trang (CSRF).
- **PKCE (Proof Key for Code Exchange):** ứng dụng khách sinh một chuỗi bí mật ngẫu nhiên tên là `code_verifier` và giữ kín ở phía mình, rồi tính bản băm `SHA-256` mã hoá Base64URL thành `code_challenge` để gửi ở bước xin phép. Khi đổi `code` lấy token, ứng dụng khách gửi `code_verifier` gốc để máy chủ uỷ quyền băm lại và đối chiếu với `code_challenge` đã lưu; nhờ đó, kể cả khi `code` bị rò trên kênh trình duyệt, bên khác không có `code_verifier` vẫn không đổi được token.

Khi sử dụng thêm OIDC để đăng nhập, ứng dụng khách còn sinh thêm tham số **`nonce`** gắn với phiên trình duyệt. Máy chủ uỷ quyền đưa nguyên giá trị `nonce` đó vào payload của ID Token để ứng dụng khách đối chiếu lại, ngăn việc phát lại một ID Token cũ vào phiên mới.

### Sơ đồ từng bước của luồng Authorization Code kèm PKCE

```text
Trình duyệt          Ứng dụng in ảnh        Máy chủ uỷ quyền       Máy chủ tài nguyên
(Người dùng)        (in-anh.example)       (id.luu-tru.example)    (api.luu-tru.example)
     |                      |                        |                       |
     |-- 1. Bấm "Kết nối"-->|                        |                       |
     |                      |-- (sinh state,         |                       |
     |                      |    code_verifier,      |                       |
     |                      |    code_challenge,     |                       |
     |                      |    nonce; lưu phiên)   |                       |
     |<-- 2. HTTP 302 ------|                        |                       |
     |    chuyển hướng kèm client_id, redirect_uri,  |                       |
     |    scope, state, code_challenge, nonce        |                       |
     |                                               |                       |
     |--- 3. Mở trang uỷ quyền --------------------->|                       |
     |<== 4. Đăng nhập & bấm đồng ý phạm vi ========>|                       |
     |                                               |                       |
     |<-- 5. HTTP 302 về redirect_uri ---------------|                       |
     |    kèm ?code=...&state=...                    |                       |
     |                      |                        |                       |
     |-- 6. Gửi callback -->|                        |                       |
     |    (code, state)     |-- (kiểm tra state      |                       |
     |                      |    khớp phiên & xoá)   |                       |
     |                      |                        |                       |
     |                      |-- 7. POST /token ----->|                       |
     |                      |   (code, redirect_uri, |                       |
     |                      |    code_verifier,      |                       |
     |                      |    client_id/secret)   |                       |
     |                      |                        |-- (xác minh code,     |
     |                      |                        |    PKCE, đánh dấu     |
     |                      |                        |    code đã dùng)      |
     |                      |<-- 8. access_token ----|                       |
     |                      |    (+ id_token OIDC)   |                       |
     |                      |                        |                       |
     |                      |-- (xác minh id_token   |                       |
     |                      |    nếu dùng OIDC)      |                       |
     |                      |                        |                       |
     |                      |-- 9. Gọi API kèm access_token ---------------->|
     |                      |<-- 10. Trả danh sách ảnh trong phạm vi --------|
```

### Giải thích chi tiết bốn giai đoạn trong sơ đồ

1. **Khởi tạo và chuyển hướng xin đồng ý (bước 1–2):** khi bạn bấm kết nối trên `in-anh.example`, ứng dụng khách tạo bộ giá trị ngẫu nhiên riêng cho phiên hiện tại gồm `state`, `code_verifier` (kèm `code_challenge`) và `nonce` nếu cần đăng nhập OIDC. Sau đó, trình duyệt được chuyển hướng sang trang uỷ quyền của `id.luu-tru.example` kèm `response_type=code` và phạm vi quyền yêu cầu như `openid email photos:read`.
2. **Xác thực người dùng và cấp mã tạm (bước 3–5):** máy chủ uỷ quyền kiểm tra `client_id` tồn tại và đối chiếu `redirect_uri` khớp chính xác với danh sách đã đăng ký. Bạn đăng nhập trực tiếp tại `id.luu-tru.example` (ứng dụng in ảnh không bao giờ nhìn thấy mật khẩu) rồi duyệt màn hình liệt kê quyền; máy chủ uỷ quyền tạo một `code` ngắn hạn gắn với phiên duyệt này và chuyển hướng trình duyệt về `redirect_uri` cùng `state` ban đầu.
3. **Kiểm tra callback và đổi mã lấy token (bước 6–8):** ứng dụng khách nhận `code` và `state`, đối chiếu `state` khớp với giá trị đang giữ trong phiên trình duyệt hiện tại rồi xoá ngay giá trị `state` đó. Tiếp theo, ứng dụng khách gọi trực tiếp `POST /token` gửi kèm `code`, `redirect_uri`, thông tin định danh khách và `code_verifier`; máy chủ uỷ quyền kiểm tra toàn bộ điều kiện, đánh dấu `code` đã tiêu thụ rồi trả `access_token` và `id_token`.
4. **Xác minh danh tính và truy cập tài nguyên (bước 9–10):** nếu dùng OIDC, ứng dụng khách kiểm tra chữ ký và các trường bắt buộc của `id_token` trước khi tạo phiên đăng nhập nội bộ cho bạn. Khi cần đọc ảnh, ứng dụng gửi `access_token` tới `api.luu-tru.example`, nơi kiểm tra hiệu lực token và phạm vi `photos:read` trước khi trả dữ liệu.

Bảng dưới đây tóm tắt các tham số trọng tâm xuất hiện trong luồng:

| Tham số          | Bên tạo          | Truyền qua kênh   | Mục đích kiểm tra                                                 |
| ---------------- | ---------------- | ----------------- | ----------------------------------------------------------------- |
| `client_id`      | Máy chủ uỷ quyền | Cả hai kênh       | Xác định ứng dụng khách đang xin quyền                            |
| `redirect_uri`   | Ứng dụng khách   | Cả hai kênh       | Chỉ định địa chỉ nhận callback, phải khớp chính xác danh sách gốc |
| `scope`          | Ứng dụng khách   | Kênh trình duyệt  | Liệt kê quyền tối thiểu cần người dùng đồng ý                     |
| `state`          | Ứng dụng khách   | Kênh trình duyệt  | Gắn callback với đúng phiên trình duyệt, chống CSRF               |
| `code_challenge` | Ứng dụng khách   | Kênh trình duyệt  | Bản băm của `code_verifier`, ràng buộc quyền đổi `code`           |
| `code_verifier`  | Ứng dụng khách   | Kênh trực tiếp    | Chứng minh bên đổi token chính là bên đã khởi tạo yêu cầu         |
| `nonce`          | Ứng dụng khách   | Trình duyệt & JWT | Gắn ID Token với đúng lượt đăng nhập, chống phát lại              |
| `code`           | Máy chủ uỷ quyền | Cả hai kênh       | Mã tạm ngắn hạn dùng một lần để đổi lấy token thật                |

---

## 5. Các điểm hay cấu hình sai phổ biến

Luồng uỷ quyền có nhiều bước chuyển tiếp qua lại giữa các bên nên chỉ cần bỏ sót một điểm đối chiếu, toàn bộ ranh giới tin cậy có thể bị phá vỡ. Dưới đây là sáu sai sót phổ biến nhất khi triển khai OAuth 2.0 và OIDC.

### 5.1 Kiểm tra `redirect_uri` lỏng lẻo dẫn tới rò `code`

Sau khi người dùng bấm đồng ý, máy chủ uỷ quyền gắn mã `code` vào đường dẫn `redirect_uri` và chuyển hướng trình duyệt tới đó. Vì vậy, `redirect_uri` quyết định ai sẽ nhận được mã uỷ quyền nhạy cảm này.

Nhiều máy chủ uỷ quyền cấu hình sai bằng cách chỉ kiểm tra chuỗi bắt đầu bằng tên miền đã đăng ký, chấp nhận ký tự đại diện quá rộng cho tên miền phụ hay đường dẫn con, hoặc tin vào danh sách ngoại lệ thiếu chặt chẽ. Một lỗi khác là chỉ kiểm tra `redirect_uri` ở bước đầu mà quên đối chiếu `redirect_uri` gửi ở bước đổi token có khớp chính xác với giá trị đã dùng khi cấp `code` hay không.

Khi việc kiểm tra lỏng lẻo, trình duyệt có thể bị điều hướng về một địa chỉ ngoài ý muốn hoặc đi qua trang chuyển hướng trung gian khiến `code` bị rò rỉ. Nguyên tắc đúng là máy chủ uỷ quyền chỉ chấp nhận **khớp chính xác từng ký tự** giữa `redirect_uri` yêu cầu và danh sách trắng đã đăng ký trước (bao gồm giao thức, tên miền, cổng và đường dẫn), kết hợp bắt buộc bật PKCE để `code` bị rò cũng không đổi được token.

### 5.2 Thiếu hoặc không kiểm tra `state` dẫn tới CSRF gắn nhầm tài khoản

Đường dẫn callback của ứng dụng khách nhận trực tiếp tham số từ trình duyệt nên bất kỳ liên kết hay chuyển hướng nào cũng có thể dẫn trình duyệt của người dùng tới đó. Nếu ứng dụng khách không gửi tham số `state`, dùng một giá trị cố định, hoặc quên so sánh `state` nhận về với phiên trình duyệt đang mở, ứng dụng sẽ không biết callback đó có xuất phát từ yêu cầu của chính người dùng này hay không.

Rủi ro trực tiếp của lỗi này là **CSRF trên luồng đăng nhập hoặc liên kết tài khoản**. Một phiên trình duyệt hợp lệ của người dùng đang mở có thể bị ép hoàn tất bước callback bằng mã uỷ quyền của một tài khoản khác, dẫn tới tình trạng đăng nhập nhầm vào tài khoản người lạ hoặc gắn tài khoản bên thứ ba của người khác vào hồ sơ hiện tại của nạn nhân.

Để phòng tránh, ứng dụng khách phải sinh `state` ngẫu nhiên có độ khó đoán cao cho mỗi lần bắt đầu luồng và lưu gắn với phiên trình duyệt hiện tại. Khi callback trả về, ứng dụng bắt buộc đối chiếu khớp chính xác rồi thu hồi `state` đó ngay lập tức trước khi đổi mã lấy token.

### 5.3 Cho phép dùng lại `code` hoặc đặt thời hạn `code` quá dài

Theo đặc tả OAuth 2.0, mã uỷ quyền `code` chỉ đóng vai trò vé trao đổi tạm thời tồn tại trong vài chục giây và chỉ hợp lệ cho đúng một lần đổi token. Một số máy chủ uỷ quyền tự cài đặt lại quên xoá hoặc đánh dấu `code` đã sử dụng ngay sau khi phát hành token thành công, hoặc để `code` sống tới nhiều phút.

Sai sót này còn nghiêm trọng hơn nếu máy chủ uỷ quyền không gắn chặt `code` với đúng `client_id`, `redirect_uri` và `code_challenge` ban đầu. Khi đó, một mã cũ còn lưu trong lịch sử trình duyệt hay nhật ký trung gian có thể bị gửi lại để nhận thêm một cặp token mới.

Cách cài đặt đúng là giới hạn thời hạn sống của `code` rất ngắn (thường tối đa 60 giây) và đánh dấu đã tiêu thụ một cách nguyên tử ngay tại thời điểm đổi. Nếu máy chủ uỷ quyền phát hiện một `code` đã dùng lại được gửi lên lần thứ hai, máy chủ cần từ chối yêu cầu đó và cân nhắc thu hồi các token đã cấp từ chính `code` ấy vì có dấu hiệu lộ mã.

### 5.4 Không đối chiếu `email_verified` và danh tính chuẩn khi liên kết tài khoản

Nhiều ứng dụng cho phép người dùng vừa đăng ký bằng email và mật khẩu truyền thống, vừa đăng nhập qua nhà cung cấp OIDC bên ngoài. Để tiện cho người dùng, một số hệ thống tự động gộp hai tài khoản lại với nhau ngay khi thấy trường `email` trong ID Token trùng với một địa chỉ email đã tồn tại trong cơ sở dữ liệu nội bộ.

Cách gộp tự động này rất nguy hiểm nếu ứng dụng không kiểm tra `email_verified` có giá trị `true` hoặc nhà cung cấp bên ngoài cho phép người dùng tự khai báo địa chỉ email mà chưa xác minh quyền sở hữu. Trong trường hợp đó, hai cá nhân khác nhau có thể bị ghép nhầm vào cùng một tài khoản nội bộ chỉ vì khai báo trùng một địa chỉ email.

Nguyên tắc an toàn là luôn dùng cặp `(iss, sub)` làm khoá định danh ổn định của người dùng đến từ nhà cung cấp OIDC, vì `email` có thể thay đổi theo thời gian còn `sub` thì gắn cố định với tài khoản tại nguồn phát đó. Nếu cần hỗ trợ liên kết với tài khoản nội bộ sẵn có, ứng dụng phải kiểm tra `email_verified` là `true` từ nguồn tin cậy và yêu cầu người dùng xác thực lại tài khoản nội bộ hiện có trước khi xác nhận liên kết.

### 5.5 Cấp hoặc chấp nhận phạm vi `scope` quá rộng

Trong ví dụ ứng dụng in ảnh trực tuyến, ứng dụng chỉ cần quyền đọc duy nhất thư mục ảnh du lịch (`photos:read`). Tuy nhiên, vì muốn viết mã nhanh cho nhiều tính năng về sau, một số ứng dụng lại yêu cầu luôn quyền đọc, ghi và xoá toàn bộ kho lưu trữ ngay từ lần kết nối đầu tiên.

Ở chiều ngược lại, một số máy chủ tài nguyên chỉ kiểm tra chữ ký và thời hạn của access token mà quên đối chiếu danh sách `scope` bên trong token với thao tác API đang được gọi. Khi đó, một token chỉ được người dùng duyệt quyền đọc vẫn có thể gọi thành công thao tác sửa hoặc xoá dữ liệu.

Cả hai phía đều cần tuân thủ nguyên tắc đặc quyền tối thiểu. Ứng dụng khách chỉ xin đúng các `scope` cần thiết tại thời điểm dùng, máy chủ uỷ quyền hiển thị rõ từng quyền bằng ngôn ngữ dễ hiểu để người dùng quyết định, còn máy chủ tài nguyên bắt buộc kiểm tra `scope` trên mọi điểm cuối API.

### 5.6 Bỏ sót bước xác minh chữ ký, `iss`, `aud` hoặc `nonce` của ID Token

Khi triển khai OIDC, ID Token được trả về dưới dạng JWT nên toàn bộ các rủi ro cấu hình token ở bài trước đều có thể lặp lại. Một số ứng dụng chỉ giải mã Base64URL để đọc `email` hay `sub` mà bỏ qua bước xác minh chữ ký bằng khoá công khai của nhà cung cấp định danh.

Ngay cả khi đã kiểm tra chữ ký hợp lệ, việc quên đối chiếu các trường ràng buộc ngữ cảnh vẫn mở ra lỗ hổng nghiêm trọng:

- Quên kiểm tra **`iss`**: ứng dụng có thể chấp nhận token từ một nguồn phát không nằm trong danh sách nhà cung cấp định danh đáng tin cậy.
- Quên kiểm tra **`aud`**: một ID Token hợp lệ do cùng nhà cung cấp phát hành cho một ứng dụng khách khác có thể bị đưa sang dùng nhầm cho ứng dụng hiện tại.
- Quên kiểm tra **`exp`**: token đã hết hạn từ lâu vẫn được chấp nhận để tạo phiên mới.
- Quên kiểm tra **`nonce`**: ứng dụng không phân biệt được ID Token vừa nhận có đúng là kết quả của lượt đăng nhập vừa khởi tạo hay là một bản sao cũ bị phát lại.

Ứng dụng khách luôn phải xác minh chữ ký bằng tập khoá công khai chính thức (JWKS) của nhà cung cấp định danh, rồi đối chiếu đầy đủ `iss`, `aud`, `exp` và `nonce` trước khi tạo phiên đăng nhập nội bộ.

---

## 6. Những hiểu nhầm thường gặp và điều không nên làm

Tránh sáu thói quen sai dưới đây giúp bạn giữ đúng ranh giới an toàn khi làm việc với OAuth 2.0 và OpenID Connect:

- **Không dùng Access Token của OAuth 2.0 để tự suy luận đăng nhập thay cho OIDC.** Access Token được thiết kế cho máy chủ tài nguyên và không bảo đảm ràng buộc người dùng với ứng dụng khách; muốn đăng nhập liên kết, hãy dùng OIDC kèm xác minh đầy đủ ID Token.
- **Không dùng luồng cũ trả token trực tiếp trên URL (Implicit) cho ứng dụng mới.** Token xuất hiện trên địa chỉ trình duyệt dễ lọt vào lịch sử duyệt web, nhật ký thiết bị hoặc bị đọc qua tập lệnh trên trang; hãy dùng Authorization Code kèm PKCE cho cả ứng dụng có máy chủ lẫn ứng dụng chạy trên trình duyệt.
- **Không kiểm tra `redirect_uri` bằng so sánh tiền tố (`startsWith`) hay biểu thức chính quy rộng.** Kiểu đối chiếu lỏng dễ cho phép lệch sang đường dẫn phụ hoặc tên miền giả dạng; luôn khớp chính xác tuyệt đối với danh sách trắng đã đăng ký.
- **Không tự động liên kết tài khoản theo `email` mà bỏ qua `email_verified` và cặp `(iss, sub)`.** Địa chỉ email chưa xác minh hoặc có thể đổi chủ không đủ tin cậy để làm khoá ghép tài khoản tự động.
- **Không bỏ qua `state` chỉ vì đã bật PKCE, và không bỏ PKCE chỉ vì đã có `state`.** PKCE ngăn bên khác đổi được `code` nếu mã bị rò trên đường truyền, còn `state` ngăn kẻ khác gắn mã uỷ quyền của họ vào phiên trình duyệt của nạn nhân; hai cơ chế bảo vệ hai điểm khác nhau.
- **Không ghi mã uỷ quyền, `code_verifier`, `client_secret` hay token vào nhật ký hệ thống hoặc tham số URL nội bộ.** Bất kỳ bản sao nào nằm trong nhật ký đều có thể bị đọc lại và sử dụng ngoài ý muốn.

---

## 7. Tóm tắt và bước tiếp theo

Bạn có thể tóm gọn nguyên lý uỷ quyền bên thứ ba trong năm ý chính sau:

1. Mô hình uỷ quyền bên thứ ba tách rõ bốn vai trò gồm **người dùng (Resource Owner)**, **ứng dụng khách (Client)**, **máy chủ uỷ quyền (Authorization Server)** và **máy chủ tài nguyên (Resource Server)** để người dùng không phải chia sẻ mật khẩu gốc.
2. **OAuth 2.0** giải quyết bài toán uỷ quyền truy cập tài nguyên thông qua **Access Token**, còn **OpenID Connect (OIDC)** bổ sung lớp xác thực danh tính trên nền OAuth 2.0 thông qua **ID Token** có chữ ký.
3. **Luồng Authorization Code** tách bước xin đồng ý trên kênh trình duyệt (chỉ truyền mã `code` dùng một lần) khỏi bước đổi token trên kênh trực tiếp, kết hợp **`state`** chống CSRF, **PKCE** bảo vệ quá trình đổi mã và **`nonce`** bảo vệ ID Token.
4. Các điểm hay cấu hình sai nhất gồm kiểm tra `redirect_uri` lỏng lẻo, thiếu kiểm tra `state`, cho phép dùng lại `code`, tự động ghép tài khoản theo `email` thiếu `email_verified`, cấp phạm vi `scope` quá rộng và bỏ sót kiểm tra chữ ký cùng `iss`, `aud`, `exp`, `nonce` trên ID Token.
5. Mọi quyết định tin cậy về danh tính và phạm vi quyền đều phải được xác minh chặt chẽ ở phía máy chủ nhận token thay vì tin vào dữ liệu thô đi qua trình duyệt.

Dù đăng nhập trực tiếp bằng mật khẩu hay liên kết qua nhà cung cấp bên thứ ba, nhiều hệ thống vẫn yêu cầu thêm một lớp bảo vệ bổ sung cho các thao tác quan trọng. Ở bài tiếp theo trong Chương 2, bạn sẽ tìm hiểu **yếu tố xác thực thứ hai (MFA/2FA)** hoạt động ra sao và những sai sót thiết kế nào khiến lớp bảo vệ này bị bỏ qua.
