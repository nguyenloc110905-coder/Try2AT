# Rà soát và hiệu chỉnh đề bài cùng gợi ý — Chương 4 (Bản rà soát tiền dạy thử)

- **Mã task:** `LAB-159`
- **Ngày lập:** 2026-12-17
- **Quyết định liên quan:** `QĐ-04`, `QĐ-06`, `QĐ-09`, `QĐ-10` trong `CONVENTIONS.md`
- **Trạng thái dữ liệu:** Rà soát tiền dạy thử và bộ mẫu hiệu chỉnh chuẩn hoá. **Chưa có thư mục `labs/ch04-*` từ nhánh nền và chưa có nhật ký hay số liệu từ đợt dạy thử với người học bên ngoài (`LAB-158`).**

---

## 1. Bối cảnh và phạm vi tài liệu

Tài liệu này tổng hợp các chỗ dễ gây hiểu sai mang tính đặc thù của Chương 4 trước khi dạy thử thật. Nội dung cung cấp mẫu hiệu chỉnh `brief.md`, khung chuẩn hoá gợi ý năm mức `L0`–`L4`, danh mục kiểm duyệt PR và quy trình nạp nhật ký ghi chú L3 sau `LAB-158`. Mọi hạng mục bám sát đặc tả kỹ thuật sẵn có trong kho mã và không tạo số liệu người học giả.

### Nguồn đối chiếu

- Mục `22.3 Chương 4 — Phía trình duyệt` trong `BACKLOG-FULL.md` (`LAB-113` đến `LAB-160`).
- Đề cương nguyên lý Chương 4 tại `docs/hoc-vien/chuong-04/00-de-cuong.md` (`LAB-113`) và phạm vi sáu bài viết `01`–`06` (`LAB-114` đến `LAB-119`).
- Cơ chế gợi ý, đặc tả lab, bất biến hệ thống và dịch vụ bot trong kho mã: `core/hints.ts`, `cli/lab-hints-lint.ts`, `apps/bot/index.ts`, `docs/HINTS-SYSTEM.md`, `docs/LAB-SPEC.md`, `docs/INVARIANTS.md`, `docs/ARCHITECTURE-EXTENDED.md`.
- Quy ước viết lab, ranh giới gợi ý, ngôn ngữ hiển thị và tài liệu: `CONVENTIONS.md` §6.1–§6.5, §7, §8.3 và §9.3.

### Hiện trạng các hạng mục Chương 4

Chương 4 gồm năm lab chuyên đề và một bài thi cuối chương nối tiếp ba bước. Hiện trên nhánh nền mới có phần khung nền tảng và tài liệu nguyên lý, còn các thư mục `labs/ch04-*` và đợt dạy thử `LAB-158` chưa chạy. Bảng dưới đây tóm tắt trọng tâm và ràng buộc kiến trúc của từng hạng mục làm cơ sở rà soát.

| Hạng mục              | Mã task backlog     | Trọng tâm kỹ thuật theo đặc tả               | Ràng buộc thiết kế nổi bật                                                |
| --------------------- | ------------------- | -------------------------------------------- | ------------------------------------------------------------------------- |
| Lab 4.1               | `LAB-120`–`LAB-124` | Kịch bản chéo trang trong DOM (DOM XSS)      | Có bot trình duyệt giả lập nạn nhân; bot không mở được URL ngoài          |
| Lab 4.2               | `LAB-125`–`LAB-129` | Ô nhiễm nguyên mẫu (Prototype Pollution)     | Gắn với nguyên lý chuỗi nguyên mẫu JavaScript và điểm kích hoạt           |
| Lab 4.3               | `LAB-130`–`LAB-134` | Chia sẻ tài nguyên khác nguồn sai cấu hình   | Cần ít nhất hai `origin` trong cùng một instance để kiểm chứng chéo nguồn |
| Lab 4.4               | `LAB-135`–`LAB-139` | Nhắn tin giữa khung (`postMessage`)          | Cô lập ranh giới `origin` giữa khung nhúng và trang gọi                   |
| Lab 4.5               | `LAB-140`–`LAB-144` | Đầu độc bộ nhớ đệm web (Web Cache Poisoning) | Có lớp đệm đặt trước ứng dụng trong instance; cần dọn đệm giữa lần kiểm   |
| Bài thi cuối chương 4 | `LAB-145`–`LAB-152` | Chuỗi ba bước không bỏ qua được              | Tín hiệu chấm bước đến từ phía server; không có `L1`–`L3` theo `QĐ-09`    |

### Những việc tài liệu này không làm

Ghi rõ giới hạn giúp tách bạch phạm vi nội dung với hạ tầng và giữ nguyên các bất biến hệ thống.

- **Không sửa trực tiếp tệp dưới `labs/ch04-*`:** các thư mục lab Chương 4 chưa tồn tại trên nhánh nền, nên mẫu chuẩn tại đây được dùng ngay khi từng PR lab được dựng hoặc khi cập nhật sau `LAB-158`.
- **Không chỉnh sửa `core/` hay `apps/portal/`:** quy tắc mở khoá gợi ý trong `core/hints.ts` và giao diện portal giữ nguyên theo `QĐ-09`.
- **Không bịa số liệu dạy thử hay trích dẫn ghi chú L3 giả:** mọi phân tích hiểu sai ở phần dưới đều ghi rõ là đánh giá tiền dạy thử từ đặc tả kỹ thuật.
- **Không đưa payload, đoạn kịch bản khai thác hay tham số cụ thể của từng lab:** bảo đảm tài liệu rà soát tuân thủ tuyệt đối `CONVENTIONS.md` §6.3 và không rò đường giải.

---

## 2. Tổng hợp các chỗ hiểu sai lặp lại đặc thù của Chương 4 (rà soát tiền dạy thử)

> Phần này tổng hợp bảy nhóm hiểu sai có rủi ro lặp lại cao nhất dựa trên đặc thù mô hình bảo mật phía trình duyệt và kiến trúc Chương 4. Hiện chưa có dữ liệu thống kê từ người học thật ở `LAB-158`.

### 2.1 Vai trò bot trình duyệt giả lập nạn nhân và cách gửi URL cho bot

Trong các lab cần mô phỏng nạn nhân truy cập liên kết (đặc biệt là Lab 4.1 và các kịch bản liên quan tới `Admin Bot`), bot chạy bằng trình duyệt không giao diện (`Playwright` tại `apps/bot/index.ts`), chỉ nhận URL `http` hoặc `https` thuộc phạm vi cho phép và ngắt sau thời gian chờ cố định (`timeoutMs`). Người học thường hiểu sai theo ba hướng phổ biến sau.

- **Chạy thử trên trình duyệt của chính mình rồi chờ thấy flag:** người học tự mở URL trên trình duyệt cá nhân, thấy mã chạy nhưng không có dữ liệu hay phiên của nạn nhân, từ đó nghĩ lab bị hỏng.
- **Gửi URL trỏ ra tên miền bên ngoài hoặc sai định dạng:** người học gửi đường dẫn tới máy chủ thử nghiệm ngoài mạng nội bộ dù `LAB-123` chặn bot truy cập URL ngoài, hoặc gửi đường dẫn tương đối thiếu giao thức.
- **Quên yếu tố thời gian chờ và trạng thái mới của mỗi lượt bot:** người học tưởng bot giữ nguyên tab mở mãi mãi sau khi gửi URL, hoặc gửi nhiều lượt liên tiếp trước khi hiểu mỗi lượt bot chạy một phiên độc lập có giới hạn thời gian.

### 2.2 Ranh giới `origin` riêng giữa từng lab, trang gửi URL và portal

Theo `QĐ-10`, `LAB-153` và `LAB-154`, mỗi lab Chương 4 chạy ở một `origin` riêng tách khỏi portal, cookie không đi chéo giữa các lab và Lab 4.3 có ít nhất hai `origin` trong cùng một instance. Ranh giới này thường bị người học nhầm lẫn khi mới tiếp cận bảo mật trình duyệt.

- **Nhầm `same-site` với `same-origin`:** người học thấy hai tên miền phụ chung tên miền gốc nên tưởng chúng cùng nguồn gốc và có thể đọc trực tiếp DOM hay `localStorage` của nhau.
- **Nhầm trang gửi URL cho bot với trang mục tiêu hoặc trang đóng vai bên thứ ba:** người học không tách bạch đâu là `origin` của portal, đâu là `origin` của ứng dụng nạn nhân, đâu là `origin` nơi đặt trang thử nghiệm chéo nguồn và đâu là biểu mẫu nộp URL cho bot.
- **Tưởng cookie phiên của portal dùng được trong lab hoặc giữa hai lab:** người học tìm cách tái sử dụng phiên đăng nhập portal trên tên miền lab, hoặc thắc mắc vì sao thao tác ở Lab 4.1 không giữ nguyên trạng thái phiên khi sang Lab 4.3.

### 2.3 Phân biệt kịch bản chéo trang phản xạ, lưu trữ và trong DOM

Ở Lab 4.1 (DOM XSS), đường đi của dữ liệu diễn ra ngay ở JavaScript phía trình duyệt thay vì chỉ phản hồi trực tiếp trong mã HTML ban đầu từ máy chủ. Khi chưa phân biệt rành mạch ba biến thể, người học dễ đi sai hướng ngay từ bước quan sát đầu tiên.

- **Chỉ đọc mã nguồn phản hồi HTTP (`View Source`) mà bỏ qua DOM thực tế:** người học thấy dữ liệu đầu vào không xuất hiện trong phần thân HTML máy chủ trả về nên kết luận trang không bị ảnh hưởng.
- **Đánh đồng dữ liệu sau dấu `#` với tham số gửi lên máy chủ:** người học kiểm tra thẻ Network thấy phần mảnh URL không gửi đi trong yêu cầu HTTP nên nghĩ trình duyệt cũng bỏ qua phần đó.
- **Gộp chung cách quan sát giữa phản xạ, lưu trữ và DOM:** người học cố tìm biểu mẫu lưu vào cơ sở dữ liệu như XSS lưu trữ hoặc chờ máy chủ in lại chuỗi như XSS phản xạ, thay vì lần theo nguồn dữ liệu (`source`) tới điểm ghi (`sink`) trong mã JavaScript tải về trình duyệt.

### 2.4 Hiểu sai về CORS: chỉ trình duyệt mới chặn, còn `curl` không chặn

Ở Lab 4.3, người học rất dễ đánh giá sai kết quả kiểm thử vì lẫn lộn giữa khả năng gửi yêu cầu HTTP từ dòng lệnh và cơ chế thực thi chính sách cùng nguồn gốc trong trình duyệt.

- **Dùng `curl` hoặc công cụ dòng lệnh để kết luận khai thác thành công:** người học thêm tiêu đề `Origin` tuỳ ý bằng `curl`, thấy máy chủ trả về dữ liệu JSON nên nghĩ đã vượt qua bảo vệ, trong khi `curl` vốn không thực thi chính sách cùng nguồn gốc và luôn in ra phần thân phản hồi.
- **Ngược lại, tưởng CORS chặn máy chủ xử lý yêu cầu:** người học hiểu sai rằng cấu hình CORS đúng sẽ tự động thay thế xác thực hoặc chống giả mạo yêu cầu, trong khi CORS chỉ quyết định mã JavaScript ở nguồn gốc khác trên trình duyệt có được đọc phản hồi hay không.
- **Hiểu sai tổ hợp ký tự đại diện `*` với thông tin xác thực:** người học thấy `Access-Control-Allow-Origin` cho phép rộng hoặc nhầm rằng `*` có thể đi kèm `Access-Control-Allow-Credentials: true` để đọc dữ liệu gắn cookie trên trình duyệt.

### 2.5 Hiểu sai về ô nhiễm nguyên mẫu cần điểm kích hoạt (`gadget`)

Ở Lab 4.2, nhiều người học dừng lại giữa chừng vì nhầm rằng làm thay đổi `Object.prototype` đã đồng nghĩa với hoàn thành bài toán khai thác.

- **Dừng ở bước xác nhận ghi bẩn nguyên mẫu:** người học chứng minh được một thuộc tính thử nghiệm xuất hiện trên đối tượng rỗng rồi bế tắc vì không thấy ứng dụng đổi hành vi hay trả về flag.
- **Không tách bạch hai nửa của lỗ hổng:** người học không phân biệt giữa điểm ghi (nơi hàm gộp hoặc phân tích đầu vào làm thay đổi nguyên mẫu) và điểm kích hoạt (`gadget`, nơi ứng dụng hoặc thư viện đọc một thuộc tính chưa được gán trực tiếp trên đối tượng và đưa vào thao tác nhạy cảm).
- **Nhầm phạm vi tác động giữa phía trình duyệt và phía máy chủ:** người học thay đổi nguyên mẫu trong bảng điều khiển DevTools cục bộ rồi nghĩ trạng thái đó tự động áp cho lượt tải trang mới hoặc cho phiên khác.

### 2.6 Hiểu sai về `postMessage` và khoá bộ nhớ đệm web (`web cache key`)

Hai chủ đề thuộc bài nguyên lý `05` (Lab 4.4 và Lab 4.5) thường gây nhầm lẫn vì đều liên quan tới một lớp trung gian ẩn sau giao diện thông thường.

- **Nhầm hai chiều kiểm soát của `postMessage` (Lab 4.4):** người học lẫn lộn vai trò của `targetOrigin` ở bên gửi với kiểm tra `event.origin` ở bên nhận, hoặc chỉ chú ý tới nội dung thông điệp mà quên xem khung nào gửi tới cửa sổ nào.
- **Bỏ qua vai trò đối tượng cửa sổ (`iframe` so với `window.open`):** người học gửi thông điệp trong cùng một tab thay vì tạo ngữ cảnh liên cửa sổ giữa hai nguồn gốc khác nhau, dẫn tới không kích hoạt đúng trình lắng nghe sự kiện.
- **Nhầm bộ nhớ đệm trình duyệt cục bộ với bộ nhớ đệm web trung gian (Lab 4.5):** người học bật tuỳ chọn tắt đệm trong DevTools rồi tưởng lớp đệm phía trước ứng dụng cũng bị tắt, hoặc thấy trình duyệt trả mã đệm cục bộ nên nhầm với bản đệm dùng chung cho nhiều người dùng.
- **Không phân biệt đầu vào trong khoá đệm (`keyed`) và ngoài khoá đệm (`unkeyed`):** người học chỉ thay đổi đường dẫn chính mà không quan sát những thành phần không nằm trong khoá đệm nhưng vẫn ảnh hưởng tới nội dung phản hồi được lưu lại.
- **Không kiểm soát hiệu lực đệm khi thử nghiệm:** người học không tách đường dẫn thử nghiệm bằng tham số riêng hoặc không kiểm tra tiêu đề trạng thái đệm (trúng hay trượt đệm), nên lẫn lộn giữa phản hồi trực tiếp từ máy chủ gốc và phản hồi đã lưu đệm.

### 2.7 Hiểu sai đặc thù ở bài thi cuối chương 4

Bài thi cuối chương 4 (`LAB-145`–`LAB-152`) nối ba bước liên tiếp, có tín hiệu chấm bước đến từ phía server (`LAB-149`) và không cung cấp gợi ý `L1`–`L3` (`QĐ-09`). Hai hiểu sai cần phòng ngừa ngay trong đề bài gồm:

- **Tưởng hành động phía trình duyệt tự chứng minh hoàn thành bước:** người học chỉ kích hoạt thay đổi cục bộ trên trình duyệt của chính mình mà không để chuỗi tương tác tạo ra tín hiệu hợp lệ gửi về phía server.
- **Cố tìm đường tắt bỏ qua bước trung gian hoặc tìm nút gợi ý:** người học không biết bài thi cuối chương chủ động ẩn gợi ý theo quy định và thiết kế bắt buộc đi đủ ba bước nối tiếp.

---

## 3. Mẫu chỉnh sửa `brief.md` chuẩn hoá cho từng nhóm lab Chương 4

### 3.1 Khung cấu trúc `brief.md` bắt buộc cho Chương 4

Mỗi tệp `brief.md` trong Chương 4 giữ độ dài gọn, đoạn tối đa ba câu, xưng hô **bạn**, không xưng "chúng tôi" và không dùng dấu chấm than. Bố cục chuẩn gồm năm khối cố định sau:

1. **Bối cảnh và mục tiêu:** nêu ứng dụng là gì, bạn có quyền ban đầu nào và điều kiện hoàn thành để lấy flag.
2. **Bản đồ `origin` và thành phần tham gia:** liệt kê rõ từng `origin` xuất hiện trong lab (ứng dụng mục tiêu, trang phụ trợ khác nguồn nếu có, khu vực gửi URL cho bot) và khẳng định chúng tách biệt với portal.
3. **Vai trò bot hoặc lớp trung gian (khi áp dụng):** nêu ngắn gọn bot mô phỏng ai, chấp nhận loại URL nào, có chặn URL ngoài hay không và mỗi lượt chạy độc lập trong thời gian giới hạn.
4. **Thao tác làm lại và dọn trạng thái:** hướng dẫn ngắn cách đặt lại dữ liệu hoặc lưu ý thời gian sống của bộ nhớ đệm khi kiểm thử lặp lại.
5. **Tài khoản và phạm vi hợp lệ:** cung cấp tài khoản khởi đầu (nếu có) và nhắc phạm vi chỉ nằm trong các `origin` của lab, không tấn công portal.

### 3.2 Mẫu hiệu chỉnh cụ thể theo từng nhóm lab

#### Nhóm 1 · Lab 4.1 — Kịch bản chéo trang trong DOM (có bot trình duyệt)

**Chỗ hay gây hiểu sai nếu viết sơ sài:** chỉ ghi "tìm lỗ hổng trên trang để lấy flag" mà không giải thích bot là nạn nhân giữ trạng thái mục tiêu và bot không truy cập được địa chỉ ngoài hệ thống lab.

**Mẫu `brief.md` chuẩn:**

```markdown
Ứng dụng trong lab cho phép bạn xem và chia sẻ đường dẫn các trang nội dung công khai.
Mục tiêu của bạn là khiến bot trình duyệt giả lập nạn nhân thực hiện hành động ngoài ý muốn khi mở liên kết bạn gửi, từ đó nhận flag từ trạng thái mà phía máy chủ ghi nhận.

Cơ chế bot: sau khi chuẩn bị liên kết thuộc phạm vi lab, bạn gửi URL đầy đủ (gồm `http://` hoặc `https://`) tại trang gửi liên kết của lab.
Bot mở liên kết trong trình duyệt riêng có sẵn phiên của nạn nhân và tự đóng sau thời gian chờ ngắn.
Bot không truy cập được các địa chỉ nằm ngoài phạm vi lab.

Ranh giới nguồn gốc: lab chạy trên `origin` riêng, tách biệt hoàn toàn với portal và các lab khác.
Nếu cần thử lại từ trạng thái sạch, dùng nút đặt lại lab trong trang quản lý phiên.

Phạm vi: chỉ ứng dụng và trang gửi liên kết trong lab này.
Không tấn công portal hay gửi URL trỏ ra ngoài hệ thống.
```

#### Nhóm 2 · Lab 4.2 — Ô nhiễm nguyên mẫu

**Chỗ hay gây hiểu sai nếu viết sơ sài:** chỉ nêu mục tiêu tổng quát mà không làm rõ yêu cầu tạo ra tác động thực tế trên ứng dụng thay vì chỉ đổi một thuộc tính thử nghiệm trong DevTools.

**Mẫu `brief.md` chuẩn:**

```markdown
Ứng dụng trong lab cung cấp chức năng tuỳ biến giao diện và đọc cấu hình từ đầu vào người dùng.
Mục tiêu của bạn là lợi dụng cách ứng dụng xử lý cấu hình phía trình duyệt để kích hoạt điều kiện nhận flag theo đúng luồng hoạt động của ứng dụng.

Lưu ý kiểm thử: thay đổi trạng thái bằng cách chỉnh trực tiếp trong bảng điều khiển trình duyệt chỉ tác động cục bộ trên màn hình của bạn và không được tính là hoàn thành.
Hãy quan sát toàn bộ đường đi từ lúc đầu vào được phân tích cho tới lúc ứng dụng đọc lại các thuộc tính cấu hình để xử lý.

Ranh giới nguồn gốc: lab chạy trên `origin` riêng, độc lập với portal.
Phạm vi: chỉ thao tác trong ứng dụng của lab này và không tấn công portal.
```

#### Nhóm 3 · Lab 4.3 — Chia sẻ tài nguyên khác nguồn sai cấu hình (nhiều `origin`)

**Chỗ hay gây hiểu sai nếu viết sơ sài:** không liệt kê hai `origin` cùng tồn tại trong instance và không nhắc sự khác biệt giữa kiểm tra bằng `curl` với thực thi thực tế trên trình duyệt.

**Mẫu `brief.md` chuẩn:**

```markdown
Hệ thống trong lab gồm hai nguồn gốc riêng đặt trong cùng một phiên làm việc: một `origin` cung cấp ứng dụng chứa dữ liệu nhạy cảm của nạn nhân và một `origin` riêng cho phép bạn dựng trang kiểm thử khác nguồn.
Mục tiêu của bạn là đọc được dữ liệu thuộc phiên nạn nhân từ trang đặt ở nguồn gốc khác thông qua trình duyệt của bot, rồi lấy flag.

Lưu ý về trình duyệt và công cụ dòng lệnh: công cụ như `curl` không áp dụng chính sách cùng nguồn gốc nên luôn hiển thị nội dung phản hồi máy chủ trả về.
Để kết quả hợp lệ trong lab này, yêu cầu đọc dữ liệu chéo nguồn phải thực hiện thành công trong ngữ cảnh trình duyệt của bot khi bot truy cập trang kiểm thử của bạn.

Tài khoản của bạn: `<tai-khoan-khoi-dau>` (điền theo `seed.ts` của lab).
Phạm vi: chỉ hai `origin` được cấp trong lab này.
Không tấn công portal và không gửi URL ngoài hệ thống cho bot.
```

#### Nhóm 4 · Lab 4.4 — Nhắn tin giữa khung (`postMessage`)

**Chỗ hay gây hiểu sai nếu viết sơ sài:** không nói rõ ứng dụng có cơ chế giao tiếp giữa các khung hoặc cửa sổ và không chỉ rõ nơi đặt trang kiểm thử khác nguồn gửi cho bot.

**Mẫu `brief.md` chuẩn:**

```markdown
Ứng dụng trong lab sử dụng cơ chế trao đổi thông điệp giữa các cửa sổ hoặc khung nhúng để cập nhật trạng thái hoạt động.
Mục tiêu của bạn là dựng một trang kiểm thử trên `origin` phụ trợ của lab để trao đổi thông điệp với trang mục tiêu khi bot mở liên kết, từ đó kích hoạt điều kiện nhận flag.

Cơ chế bot: bạn gửi URL của trang kiểm thử nằm trong phạm vi lab tại khu vực nộp liên kết.
Bot mở liên kết trong trình duyệt có phiên nạn nhân và kết thúc phiên sau thời gian chờ ngắn.

Ranh giới nguồn gốc: trang mục tiêu và trang phụ trợ chạy ở hai `origin` khác nhau và cùng tách khỏi portal.
Phạm vi: chỉ các `origin` thuộc lab này, không tấn công portal.
```

#### Nhóm 5 · Lab 4.5 — Đầu độc bộ nhớ đệm web

**Chỗ hay gây hiểu sai nếu viết sơ sài:** không thông báo có lớp đệm trung gian đứng trước ứng dụng trong cùng instance, làm người học nhầm với bộ nhớ đệm của trình duyệt và quên yếu tố thời gian sống của bản đệm.

**Mẫu `brief.md` chuẩn:**

```markdown
Ứng dụng trong lab được đặt phía sau một lớp bộ nhớ đệm web trung gian nằm ngay trong phiên làm việc của bạn.
Lớp đệm này phục vụ chung phản hồi đã lưu cho các yêu cầu phù hợp, bao gồm cả lượt truy cập định kỳ hoặc theo yêu cầu của bot nạn nhân.
Mục tiêu của bạn là khiến bot nhận về bản phản hồi đã lưu đệm có nội dung bị chi phối, từ đó đạt điều kiện lấy flag.

Lưu ý về bộ nhớ đệm: lớp đệm cần quan sát là bộ nhớ đệm trung gian phía trước ứng dụng, không phải bộ nhớ đệm cục bộ trong trình duyệt của bạn.
Bản ghi đệm chỉ tồn tại trong một khoảng thời gian giới hạn trước khi hết hạn và tự nạp lại từ máy chủ gốc.
Khi thử nghiệm nhiều lần, bạn nên tách đường dẫn thử nghiệm riêng để tránh tự làm nhiễu quan sát của chính mình trước khi áp dụng cho đường dẫn mục tiêu.

Phạm vi: chỉ ứng dụng và lớp đệm trong lab này.
Không tấn công portal và không gửi yêu cầu ra ngoài phạm vi lab.
```

#### Nhóm 6 · Bài thi cuối chương 4 (chuỗi ba bước, chấm phía server)

**Chỗ hay gây hiểu sai nếu viết sơ sài:** người học tìm khu vực gợi ý nhưng không thấy, hoặc làm thay đổi cục bộ trên trình duyệt mà không biết server mới là nơi xác nhận hoàn thành từng bước.

**Mẫu `brief.md` chuẩn:**

```markdown
Đây là bài thi cuối chương 4, kết hợp các kiến thức bảo mật phía trình duyệt thành một chuỗi ba bước nối tiếp.
Bạn cần hoàn thành tuần tự đủ cả ba bước; không có đường tắt bỏ qua bước trung gian.
Mỗi bước chỉ được ghi nhận khi tín hiệu xác thực hợp lệ đến được phía máy chủ của lab.

Chế độ gợi ý: theo quy định chung của bài thi cuối chương, hệ thống không cung cấp gợi ý trong lúc làm bài.
Lời giải chi tiết chỉ mở sau khi bạn hoàn thành bài thi hoặc hết thời hạn quy định.

Ranh giới nguồn gốc và bot: mọi `origin` liên quan đều nằm trong phạm vi của bài thi này và tách biệt với portal.
Khi gửi liên kết cho bot, chỉ dùng URL thuộc các `origin` được cấp trong bài thi.
Phạm vi: chỉ ứng dụng thuộc bài thi cuối chương 4, không tấn công portal.
```

---

## 4. Khung chuẩn hoá gợi ý `L0`–`L4` cho từng nhóm lab Chương 4

### 4.1 Quy tắc bắt buộc từ `CONVENTIONS.md` §6.3 và `core/hints.ts`

Tệp `hints.md` của mọi lab chuyên đề bắt buộc có đủ năm đề mục `## L0`, `## L1`, `## L2`, `## L3`, `## L4` và không mức nào được rỗng (`cli/lab-hints-lint.ts`). Hệ thống mở khoá ở server theo `core/hints.ts`: `L0`–`L1` mở sẵn, `L2` mở sau 30 phút hoạt động hoặc 5 lần nộp sai, `L3` mở sau khi có `L2` và ít nhất một ghi chú hợp lệ dài từ ba dòng trở lên, `L4` mở khi giải xong hoặc sau 7 ngày. Bài thi cuối chương (`mode: capstone`) không dùng `L1`–`L3` mà chỉ mở lời giải sau khi đạt điều kiện (`QĐ-09`).

| Mức  | Được nói                                       | Không được nói                                                     |
| ---- | ---------------------------------------------- | ------------------------------------------------------------------ |
| `L0` | Nguyên lý lớp lỗ hổng nói chung                | Bất cứ chi tiết, tên chức năng hay bối cảnh nào của lab cụ thể     |
| `L1` | Vùng chức năng, luồng hoặc cửa sổ cần quan sát | Tên lỗ hổng, tên kỹ thuật khai thác                                |
| `L2` | Một câu hỏi dẫn ngắn mở khoá suy luận          | Câu trả lời của chính câu hỏi đó                                   |
| `L3` | Tên kỹ thuật và một đường dẫn tài liệu ngoài   | Payload, đoạn script, thẻ HTML, tên tham số cụ thể, chuỗi bước làm |
| `L4` | Toàn bộ lời giải theo khung sáu phần (§6.4)    | Không bỏ trống phần suy luận hoặc phần cách vá                     |

### 4.2 Ranh giới chống vi phạm mức `L3` đặc thù Chương 4

Mức `L3` là vị trí dễ vi phạm quy ước nhất trong Chương 4 vì lỗ hổng phía trình duyệt thường gắn với các đoạn mã JavaScript ngắn. Khi biên tập hoặc duyệt PR, áp dụng bảng phân định dưới đây.

| Nhóm lab | Vi phạm chặn duyệt ở `L3` (cấm viết)                                                               | Cách viết đạt chuẩn `L3`                                                                                           |
| -------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Lab 4.1  | Đưa thẻ HTML, thuộc tính sự kiện, đoạn mã JavaScript mẫu hoặc nêu tên tham số cụ thể của lab       | Nêu tên kỹ thuật DOM-based XSS và gắn một đường dẫn tài liệu chuẩn (MDN hoặc OWASP WSTG về kiểm thử DOM-based XSS) |
| Lab 4.2  | Đưa chuỗi truy vấn hay khối JSON chứa khoá đặc biệt hoặc chỉ đích danh tên thuộc tính `gadget`     | Nêu tên kỹ thuật Prototype Pollution phía trình duyệt kết hợp tìm điểm kích hoạt, kèm một liên kết tài liệu chuẩn  |
| Lab 4.3  | Đưa đoạn mã `fetch` hoặc `XMLHttpRequest` sẵn dùng, tên endpoint API hoặc tên miền cụ thể của lab  | Nêu tên kỹ thuật khai thác cấu hình sai CORS có thông tin xác thực, kèm một liên kết tài liệu chuẩn (MDN/OWASP)    |
| Lab 4.4  | Đưa mẫu trang HTML chứa thẻ khung và lời gọi `postMessage`, hoặc nêu tên trường dữ liệu thông điệp | Nêu tên kỹ thuật khai thác thiếu kiểm tra nguồn gửi trong `window.postMessage`, kèm một liên kết tài liệu chuẩn    |
| Lab 4.5  | Đưa tên tiêu đề HTTP cụ thể để chèn, chuỗi yêu cầu mẫu hoặc liệt kê từng bước bơm bản đệm          | Nêu tên kỹ thuật đầu độc bộ nhớ đệm web qua đầu vào ngoài khoá đệm, kèm một liên kết tài liệu chuẩn                |

### 4.3 Khung gợi ý chuẩn cho năm lab chuyên đề Chương 4

Các khung dưới đây là mẫu chuẩn để tác giả hoàn thiện `hints.md` khi mã nguồn từng lab được dựng xong. Mục `L4` chỉ ghi cấu trúc sáu phần theo `CONVENTIONS.md` §6.4 và không bịa chi tiết đường dẫn nội bộ.

#### Lab 4.1 — Kịch bản chéo trang trong DOM

- **`## L0`:** Kịch bản chéo trang trong DOM xảy ra khi mã JavaScript phía trình duyệt lấy dữ liệu từ nguồn người dùng kiểm soát được và ghi trực tiếp vào điểm thực thi hoặc phân tích HTML không an toàn. Cơ chế này nằm hoàn toàn ở phía trình duyệt mà không cần máy chủ chèn lại dữ liệu vào HTML ban đầu. Đọc thêm tài liệu nguyên lý Chương 4 bài `02-kich-ban-cheo-trang-xss.md`.
- **`## L1`:** Chú ý các đoạn mã JavaScript chạy lúc tải trang ở khu vực hiển thị nội dung theo đường dẫn, đồng thời đối chiếu hành vi giữa cây DOM đang hiển thị và mã nguồn HTML ban đầu. Nếu thử nghiệm cần phiên của nạn nhân, xem lại luồng gửi liên kết cho bot.
- **`## L2`:** Dữ liệu từ địa chỉ trang đang đi qua hàm xử lý JavaScript nào trước khi được đưa vào cây DOM, và hàm đó coi dữ liệu là văn bản thuần hay là mã đánh dấu?
- **`## L3`:** Kỹ thuật: khai thác kịch bản chéo trang trong DOM (DOM-based XSS) kết hợp mô phỏng nạn nhân qua liên kết hợp lệ. Tham khảo: https://owasp.org/www-community/attacks/DOM_Based_XSS
- **`## L4`:** Trình bày đủ sáu mục theo §6.4: bối cảnh (gồm vai trò bot), quan sát ban đầu trong DevTools, suy luận lần từ `source` tới `sink`, khai thác gửi URL cho bot, vì sao lỗ hổng tồn tại, cách vá bằng API DOM an toàn và kiểm soát ngữ cảnh.

#### Lab 4.2 — Ô nhiễm nguyên mẫu

- **`## L0`:** Trong JavaScript, khi đọc một thuộc tính không tồn tại trực tiếp trên đối tượng, bộ máy thực thi tra cứu ngược lên chuỗi nguyên mẫu tới `Object.prototype`. Nếu một hàm gộp hoặc gán thuộc tính theo chuỗi khoá không chặn các khoá đặc biệt, dữ liệu đầu vào có thể làm thay đổi nguyên mẫu dùng chung và tác động tới các đoạn mã đọc thuộc tính chưa khởi tạo. Đọc thêm tài liệu nguyên lý Chương 4 bài `03-o-nhiem-nguyen-mau.md`.
- **`## L1`:** Chú ý luồng phân tích cấu hình đầu vào ở phía trình duyệt và xem cách các tuỳ chọn mặc định được đọc lại ở những chức năng tiếp theo trong cùng trang.
- **`## L2`:** Khi một đối tượng cấu hình không khai báo sẵn thuộc tính nào đó, đoạn mã xử lý phía sau lấy giá trị thay thế từ đâu và giá trị đó được dùng vào thao tác gì?
- **`## L3`:** Kỹ thuật: ô nhiễm nguyên mẫu phía trình duyệt (Client-Side Prototype Pollution) kết hợp xác định điểm kích hoạt (`gadget`). Tham khảo: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Inheritance_and_the_prototype_chain
- **`## L4`:** Trình bày đủ sáu mục theo §6.4: bối cảnh chức năng cấu hình, quan sát hàm gộp đối tượng, suy luận tách rõ điểm ghi và điểm kích hoạt (`gadget`), khai thác hoàn chỉnh, vì sao lỗ hổng tồn tại ở tầng chuỗi nguyên mẫu, cách vá bằng lọc khoá đặc biệt hoặc dùng `Object.create(null)` và `Map`.

#### Lab 4.3 — Chia sẻ tài nguyên khác nguồn sai cấu hình

- **`## L0`:** Chính sách cùng nguồn gốc ngăn mã JavaScript của một `origin` đọc dữ liệu phản hồi từ `origin` khác, và CORS dùng các tiêu đề phản hồi của máy chủ để nới lỏng có kiểm soát quy tắc này trên trình duyệt. Nếu máy chủ tin cậy sai tiêu đề `Origin` gửi lên trong khi vẫn cho phép đính kèm thông tin xác thực, trang ở nguồn gốc khác có thể đọc dữ liệu nhạy cảm của nạn nhân. Đọc thêm tài liệu nguyên lý Chương 4 bài `04-chia-se-tai-nguyen-khac-nguon-cors.md`.
- **`## L1`:** Chú ý các yêu cầu lấy dữ liệu cá nhân trong thẻ Network khi trình duyệt tải ứng dụng mục tiêu, đặc biệt là nhóm tiêu đề phản hồi liên quan tới kiểm soát truy cập giữa các nguồn gốc. Đối chiếu lại hành vi khi kiểm thử từ `origin` phụ trợ của lab thay vì công cụ dòng lệnh.
- **`## L2`:** Máy chủ quyết định giá trị tiêu đề cho phép nguồn gốc trong phản hồi dựa trên quy tắc so sánh chặt hay dựa vào chính dữ liệu từ yêu cầu gửi lên, và trạng thái đính kèm thông tin xác thực đang bật hay tắt?
- **`## L3`:** Kỹ thuật: khai thác cấu hình CORS sai cho phép đọc phản hồi có thông tin xác thực từ nguồn gốc khác trên trình duyệt. Tham khảo: https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS
- **`## L4`:** Trình bày đủ sáu mục theo §6.4: bối cảnh hai `origin` và bot, quan sát tiêu đề phản hồi HTTP, suy luận điểm hở trong logic đối chiếu `Origin` (và vì sao phải kiểm chứng trong trình duyệt thay vì `curl`), khai thác từ `origin` phụ trợ gửi cho bot, vì sao lỗ hổng tồn tại, cách vá bằng danh sách trắng so sánh chính xác.

#### Lab 4.4 — Nhắn tin giữa khung (`postMessage`)

- **`## L0`:** API `window.postMessage` cho phép hai cửa sổ hoặc khung ở các `origin` khác nhau trao đổi dữ liệu qua sự kiện `message`. Rủi ro phát sinh khi bên gửi dùng `targetOrigin` quá rộng hoặc khi bên nhận xử lý dữ liệu thông điệp mà không xác minh chính xác `event.origin` và cấu trúc dữ liệu. Đọc thêm tài liệu nguyên lý Chương 4 bài `05-nhan-tin-giua-khung-va-bo-nho-dem-web.md`.
- **`## L1`:** Chú ý các đoạn mã đăng ký lắng nghe sự kiện trao đổi thông điệp giữa các cửa sổ hoặc khung trong ứng dụng mục tiêu và xem dữ liệu nhận vào đi tới chức năng nào.
- **`## L2`:** Trình lắng nghe thông điệp đang kiểm tra nguồn gốc của cửa sổ gửi đến theo cách nào, hay đang chấp nhận dữ liệu từ bất kỳ cửa sổ nào mở được trang đó?
- **`## L3`:** Kỹ thuật: khai thác lỗi thiếu xác minh nguồn gốc hoặc xác thực thông điệp trong `window.postMessage`. Tham khảo: https://developer.mozilla.org/en-US/docs/Web/API/Window/postMessage
- **`## L4`:** Trình bày đủ sáu mục theo §6.4: bối cảnh giao tiếp giữa hai cửa sổ, quan sát trình lắng nghe `message`, suy luận lỗ hổng ở bước kiểm tra `event.origin` hoặc `targetOrigin`, khai thác bằng trang trung gian đặt ở `origin` phụ trợ gửi cho bot, vì sao lỗ hổng tồn tại, cách vá bằng đối chiếu chính xác nguồn gốc và kiểm tra lược đồ thông điệp.

#### Lab 4.5 — Đầu độc bộ nhớ đệm web

- **`## L0`:** Bộ nhớ đệm web trung gian lưu lại phản hồi theo một tập thành phần gọi là khoá đệm để tái sử dụng cho các yêu cầu tiếp theo có cùng khoá. Khi một đầu vào không nằm trong khoá đệm vẫn làm thay đổi nội dung phản hồi được lưu lại, bản phản hồi bị chi phối đó sẽ được trả cho những người dùng khác truy cập cùng đường dẫn. Đọc thêm tài liệu nguyên lý Chương 4 bài `05-nhan-tin-giua-khung-va-bo-nho-dem-web.md`.
- **`## L1`:** Chú ý các tiêu đề phản hồi cho biết yêu cầu vừa đi qua lớp đệm trung gian (trạng thái trúng đệm, trượt đệm và tuổi bản đệm), đồng thời quan sát những thành phần của yêu cầu ảnh hưởng tới nội dung trả về nhưng không làm đổi khoá đệm.
- **`## L2`:** Thành phần nào trong yêu cầu HTTP đang làm thay đổi nội dung phản hồi nhưng lớp đệm trung gian vẫn coi hai yêu cầu đó là cùng một khoá đệm?
- **`## L3`:** Kỹ thuật: đầu độc bộ nhớ đệm web (Web Cache Poisoning) thông qua đầu vào ngoài khoá đệm (`unkeyed input`). Tham khảo: https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Caching
- **`## L4`:** Trình bày đủ sáu mục theo §6.4: bối cảnh lớp đệm trong instance và lượt truy cập của bot, quan sát tiêu đề trạng thái đệm và tham số tách đệm tạm, suy luận xác định đầu vào ngoài khoá đệm, khai thác đưa bản phản hồi vào lớp đệm cho bot, vì sao lỗ hổng tồn tại, cách vá bằng đưa đủ đầu vào vào khoá đệm hoặc khai báo tiêu đề `Vary` chuẩn và tắt đệm phản hồi riêng tư.

---

## 5. Checklist kiểm duyệt PR sửa đề bài và gợi ý Chương 4

Người duyệt đối chiếu danh mục sau cho mọi PR tạo mới hoặc chỉnh sửa `brief.md`, `hints.md` và `writeup.md` thuộc Chương 4.

### Hạng mục chặn duyệt (phải đạt toàn bộ mới được merge)

- [ ] `hints.md` có đủ năm mục `## L0` đến `## L4`, không mức nào rỗng và vượt qua `cli/lab-hints-lint.ts`.
- [ ] Mức `L0` không chứa bất kỳ chi tiết nào về lab cụ thể; mức `L1` không nêu tên lỗ hổng; mức `L2` không trả lời chính câu hỏi dẫn.
- [ ] Mức `L3` tuyệt đối không chứa payload, thẻ HTML, đoạn script, tên tham số, tên tiêu đề HTTP cụ thể hay chuỗi bước khai thác (`CONVENTIONS.md` §6.3 và `LAB-156`).
- [ ] `brief.md` nêu rõ ranh giới `origin`, vai trò bot trình duyệt (khi có bot), điều kiện URL hợp lệ (chặn URL ngoài theo `LAB-123`) và phạm vi không tấn công portal.
- [ ] Không có flag, không có giá trị bí mật và không có tên đường dẫn nội bộ nhạy cảm xuất hiện trong `brief.md` hoặc `hints.md` (`LAB-156`).
- [ ] Bài thi cuối chương (`mode: capstone`) không khai báo `tags` trong `lab.yaml` và không mở gợi ý `L1`–`L3` (`QĐ-09`).
- [ ] Các cổng kiểm chứng tự động xanh: `npx prettier --check`, `npm run typecheck`, `npm test` và `npm run verify`.

### Hạng mục kiểm tra văn phong và tính nhất quán (nên sửa trước khi xuất bản)

- [ ] Câu ngắn, mỗi đoạn văn tối đa ba câu, không sử dụng dấu chấm than (`CONVENTIONS.md` §7.3, §9.3).
- [ ] Xưng hô với người học là **bạn** trong nội dung hiển thị, không xưng "chúng tôi" (`CONVENTIONS.md` §7.2).
- [ ] Chữ số dưới mười viết bằng chữ trong câu văn và viết bằng số trong bảng hoặc số liệu (`CONVENTIONS.md` §7.6).
- [ ] Thuật ngữ thống nhất theo §7.7: dùng `lab`, `flag`, `gợi ý`, `bài thi cuối chương`, `người học`, `giảng viên`.
- [ ] Liên kết tham khảo trong `L0` khớp đúng tên file trong `docs/hoc-vien/chuong-04/` và liên kết ngoài trong `L3` còn truy cập được, có nội dung trung lập.
- [ ] `writeup.md` đủ sáu phần chuẩn (§6.4) và phần suy luận được viết kỹ hơn phần thao tác khai thác.

---

## 6. Quy trình nạp log ghi chú L3 sau dạy thử thật (`LAB-158`)

Khi đợt dạy thử Chương 4 với người học bên ngoài (`LAB-158`) hoàn tất, nhóm nội dung thực hiện bốn bước sau để cập nhật tài liệu này và mở PR hiệu chỉnh trực tiếp trên `labs/ch04-*`.

### Bước 1 · Thu thập và làm sạch nhật ký (`CONVENTIONS.md` §8.3)

Trích xuất nhật ký ghi chú mở `L3` (từ `hint_notes`), chỉ số `activeMinutes` và `wrongSubmits` tại thời điểm mở `L3`, kèm ghi chép quan sát cho bài thi cuối chương (vốn không có `L3`). Trước khi đưa vào tài liệu phân tích, thay mã định danh người học bằng mã ẩn danh (`P01`, `P02`...) và xoá toàn bộ flag, cookie phiên, token, đường dẫn chứa thông tin cá nhân hoặc chuỗi bí mật.

### Bước 2 · Gắn mã phân loại hiểu sai đặc thù Chương 4

Mỗi ghi chú L3 hợp lệ được gắn tối đa hai mã phân loại từ bảng chuẩn sau để tránh gom chung nguyên nhân kỹ thuật với lỗi câu chữ.

| Mã phân loại   | Định nghĩa chỗ hiểu sai                                                 | Hướng xử lý ưu tiên                                      |
| -------------- | ----------------------------------------------------------------------- | -------------------------------------------------------- |
| `BOT-ROLE`     | Nhầm vai trò bot, quên gửi URL hoặc gửi URL ngoài phạm vi lab           | Rõ hoá mục cơ chế bot trong `brief.md` và `L1`           |
| `ORIGIN-BOUND` | Nhầm ranh giới `origin` giữa portal, lab mục tiêu và `origin` phụ trợ   | Bổ sung sơ đồ chữ về các `origin` trong `brief.md`       |
| `XSS-TYPE`     | Tìm phản xạ trong HTML nguồn thay vì quan sát DOM và JavaScript         | Điều chỉnh câu hỏi dẫn `L2` và ghi chú quan sát `L1`     |
| `CORS-CLI`     | Dùng `curl` kết luận sai về CORS hoặc nhầm vai trò tiêu đề xác thực     | Làm rõ khác biệt trình duyệt và dòng lệnh ở `brief.md`   |
| `PP-GADGET`    | Dừng ở bước làm bẩn nguyên mẫu mà không tìm điểm kích hoạt (`gadget`)   | Chỉnh `L1`–`L2` hướng sự chú ý sang nơi đọc thuộc tính   |
| `PM-ORIGIN`    | Nhầm chiều `targetOrigin` với `event.origin` hoặc ngữ cảnh liên cửa sổ  | Làm rõ mô tả khung giao tiếp ở `brief.md` và `L2`        |
| `CACHE-KEY`    | Nhầm đệm trình duyệt với đệm trung gian hoặc chưa rõ khoá đệm           | Bổ sung lưu ý lớp đệm và tách đường dẫn thử ở `brief.md` |
| `CAP-SERVER`   | Tưởng thao tác cục bộ phía trình duyệt tự chấm bước bài thi cuối chương | Nêu rõ điều kiện tín hiệu phía server trong `brief.md`   |
| `HINT-VAGUE`   | Đã mở `L1`–`L2` nhưng vẫn không định vị được luồng chức năng cần xem    | Rà soát và viết lại `hints.md` khớp giao diện thực tế    |
| `HINT-SPOIL`   | Gợi ý để lộ hướng sớm hoặc `L3` quá sát lời giải                        | Siết lại ranh giới `hints.md` theo §6.3 và `LAB-156`     |
| `TECH-GAP`     | Hiểu đúng nguyên lý nhưng thiếu kỹ năng thao tác DevTools hoặc mạng     | Gom vào tài liệu nền chung, không kéo dài `brief.md`     |

### Bước 3 · Ngưỡng kích hoạt hành động và bàn giao `LAB-160`

- **Sửa ngay `brief.md` hoặc `hints.md`:** một mã hiểu sai lặp lại từ hai người học trở lên trên cùng một lab, hoặc làm một người học tắc trên 15 phút vì câu chữ đề bài thiếu rõ ràng.
- **Chuyển xử lý kỹ thuật (QA hoặc hạ tầng):** bot trình duyệt chập chờn giữa các lượt (`LAB-157`), lớp đệm không dọn sạch giữa các lượt kiểm (`LAB-143`), hoặc cookie đi chéo giữa các lab (`LAB-154`).
- **Khoá vòng kiểm chứng (`LAB-160`):** sau khi hoàn tất mọi sửa đổi đề và gợi ý trên `labs/ch04-*`, chạy lại toàn bộ bộ kiểm Chương 4 (`verify.intended`, `verify.negative`, kiểm origin, kiểm gợi ý) và bảo đảm mọi cổng đều xanh.

### Bước 4 · Biểu mẫu tổng hợp dữ liệu dạy thử thật (trạng thái chờ `LAB-158`)

> Bảng dưới đây đang chờ dữ liệu từ đợt dạy thử thật `LAB-158`. **Hiện chưa có số liệu người học thật.** Hàng ví dụ đầu tiên chỉ minh hoạ định dạng cột và phải xoá đi khi nhập log thật.

| Mã ghi nhận         | Hạng mục              | Mã ẩn danh | Phút hoạt động lúc mở L3 | Lần nộp sai lúc mở L3 | Mã phân loại | Tóm tắt ghi chú L3 đã làm sạch                                        | Tệp cần chỉnh sửa      |
| ------------------- | --------------------- | ---------- | ------------------------ | --------------------- | ------------ | --------------------------------------------------------------------- | ---------------------- |
| _(Ví dụ định dạng)_ | Lab 4.3               | `P00`      | `—`                      | `—`                   | `CORS-CLI`   | _(Ghi tóm tắt hiểu sai thật, đã xoá flag, cookie và đường dẫn riêng)_ | `brief.md`, `hints.md` |
| _(Chờ dạy thử)_     | Lab 4.1               | `—`        | `—`                      | `—`                   | `—`          | Chưa phát sinh dữ liệu từ `LAB-158`                                   | —                      |
| _(Chờ dạy thử)_     | Lab 4.2               | `—`        | `—`                      | `—`                   | `—`          | Chưa phát sinh dữ liệu từ `LAB-158`                                   | —                      |
| _(Chờ dạy thử)_     | Lab 4.3               | `—`        | `—`                      | `—`                   | `—`          | Chưa phát sinh dữ liệu từ `LAB-158`                                   | —                      |
| _(Chờ dạy thử)_     | Lab 4.4               | `—`        | `—`                      | `—`                   | `—`          | Chưa phát sinh dữ liệu từ `LAB-158`                                   | —                      |
| _(Chờ dạy thử)_     | Lab 4.5               | `—`        | `—`                      | `—`                   | `—`          | Chưa phát sinh dữ liệu từ `LAB-158`                                   | —                      |
| _(Chờ dạy thử)_     | Bài thi cuối chương 4 | `—`        | `Không áp dụng`          | `—`                   | `—`          | Chưa phát sinh ghi chép quan sát `LAB-158` (`QĐ-09` không có L3)      | —                      |
