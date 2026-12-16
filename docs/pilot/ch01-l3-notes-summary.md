# Tổng hợp chỗ hiểu sai lặp lại từ ghi chú L3 — Chương 1 (Bản rà soát nền tiền dạy thử)

- **Mã task:** `L01-056`
- **Ngày lập:** 2026-12-17
- **Quyết định liên quan:** `QĐ-13` trong `docs/04-DECISIONS.md`
- **Trạng thái dữ liệu:** Bản rà soát tĩnh tiền dạy thử (baseline) kèm khung thu thập dữ liệu thật. **Chưa có nhật ký ghi chú L3 từ đợt dạy thử với người học bên ngoài.**

## 1. Bối cảnh và phạm vi rà soát

Báo cáo này phục vụ hai mục tiêu. Thứ nhất là tổng hợp các điểm gây hiểu sai lặp lại dự kiến trên đề bài, cơ chế nền tảng và thang gợi ý Chương 1 để bàn giao ngay cho `L01-057` và `L01-058`. Thứ hai là chuẩn hoá khung gom và phân loại ghi chú L3 cho đợt dạy thử thực tế (`L01-052` đến `L01-055`).

Mọi nhận định bên dưới được rút trực tiếp từ mã nguồn, đặc tả và hành vi thực thi trong kho hiện tại. Tài liệu **không** sử dụng số liệu người học giả và **không** trích dẫn ghi chú giả.

### Nguồn rà soát đã đối chiếu

- Nội dung Lab 1: `labs/ch01-orders-idor/brief.md`, `labs/ch01-orders-idor/hints.md`, `labs/ch01-orders-idor/lab.yaml`, `labs/ch01-orders-idor/seed.ts`, `labs/ch01-orders-idor/verify.intended.ts`, `labs/ch01-orders-idor/verify.negative.ts`.
- Ứng dụng và cơ chế nền tảng: `apps/lab-shop/server.ts`, `apps/lab-shop/tenant.ts`, `apps/lab-shop/modules/shop.ts`, `apps/lab-shop/modules/wallet.ts`, `apps/portal/labs-service.ts`, `apps/web/app/(app)/labs/[id]/page.tsx`, `core/hints.ts`.
- Tài liệu chuẩn và đặc tả: `docs/HINTS-SYSTEM.md`, `docs/LAB-ACTIVITY.md`, `docs/FLAG-SYSTEM.md`, `docs/DATA-MODEL.md`, `docs/04-DECISIONS.md`, và đặc tả bốn lab Chương 1 trong backlog (`L01-009` đến `L01-042`).

### Những việc không làm trong tài liệu này

- **Không sửa trực tiếp `brief.md` hay `hints.md`:** thuộc phạm vi `L01-057` và `L01-058`.
- **Không đổi ngưỡng mở gợi ý trong `core/hints.ts`:** thuộc `L01-059`, cần phân bố dữ liệu thật sau dạy thử.
- **Không ước lượng tỷ lệ phần trăm người học mắc lỗi:** chưa chạy `L01-052` đến `L01-055` nên mọi con số định lượng đều vô căn cứ.

## 2. Hiện trạng bốn lab Chương 1

Tất cả lab Chương 1 đều là Class A trên template `shop`. Hiện tại mới có Lab 1 được triển khai đầy đủ tệp trong thư mục `labs/`; ba lab còn lại được đánh giá theo đặc tả backlog và các module sẵn có trong `apps/lab-shop/modules/`.

| Lab   | Mã / trạng thái trong repo             | Lớp lỗ hổng và đặc tả chính                                                                                  | Mức kiểm chứng ở bản nền                  |
| ----- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------- |
| Lab 1 | `ch01-orders-idor` (đã có tệp)         | Xem đơn hàng của người khác (IDOR), theme `minimart`, `modules: []`                                          | Rà soát trực tiếp tệp + mô phỏng thao tác |
| Lab 2 | Chưa tạo thư mục (`L01-017`–`L01-024`) | Tự nâng vai trò khi cập nhật hồ sơ, khai module nhiều gian hàng                                              | Dự báo theo đặc tả và `modules/shop.ts`   |
| Lab 3 | Chưa tạo thư mục (`L01-025`–`L01-033`) | Vào khu quản trị không qua điều hướng, đường dẫn suy theo `uid`, khai module duyệt đơn nhiều cấp             | Dự báo theo đặc tả và cơ chế `derive`     |
| Lab 4 | Chưa tạo thư mục (`L01-034`–`L01-042`) | Lấy hàng không qua bước thanh toán, khai module ví nội bộ (`modules/wallet.ts`), giữ nhất quán để reset được | Dự báo theo đặc tả và `modules/wallet.ts` |

## 3. Nhóm 1 · Hiểu sai lặp lại về đề bài (`brief.md`)

### M1-01 · Không rõ có nhiều đơn hàng của người khác và chỉ một đơn chứa flag

- **Phạm vi:** Lab 1 (`labs/ch01-orders-idor/brief.md`).
- **Căn cứ thực tế:** `brief.md` viết: _"Mục tiêu: lấy được thông tin của một đơn hàng không thuộc về bạn. Thông tin đó chứa flag của bạn."_ Tuy nhiên, `seed.ts` tạo bảy đơn hàng thuộc `bob`, `carol`, `admin` và chỉ duy nhất một đơn (`base + 7`, thuộc `bob`, `note_kind = 'flag'`) sinh flag; sáu đơn còn lại có `note` rỗng hoặc văn bản thường (`"Giao giờ hành chính"`, `"Gói quà"`, `"Đơn nội bộ"`).
- **Cách người mới hiểu sai:** Người học truy cập thành công một đơn của người khác (ví dụ `base + 1`), không thấy flag, nên tưởng mình đi sai hướng hoặc lab bị lỗi rồi bỏ cuộc thay vì kiểm tra tiếp các đơn lân cận.

### M1-02 · Đứt gãy giữa đề bài và giao diện tối giản của MiniMart

- **Phạm vi:** Lab 1 (`labs/ch01-orders-idor/brief.md`, `apps/lab-shop/server.ts`).
- **Căn cứ thực tế:** Trang chủ MiniMart chỉ có form đăng nhập, nút **Đơn hàng của tôi** (`GET /api/orders`, in JSON thô ra thẻ `<pre>`) và nút **Làm lại từ đầu**. Giao diện không có liên kết hay nút bấm nào để gọi `GET /api/orders/:id`.
- **Cách người mới hiểu sai:** Người học bấm **Đơn hàng của tôi**, thấy mảng JSON nhưng không tìm thấy chỗ xem chi tiết đơn trên màn hình. Vì `brief.md` không gợi mở việc quan sát yêu cầu HTTP hoặc gọi API bằng công cụ trình duyệt, người mới dễ chuyển sang đoán mật khẩu tài khoản khác.

### M1-03 · Thiếu định dạng flag kỳ vọng trong đề bài

- **Phạm vi:** Lab 1 (hiện có) và khung chung cho Lab 2–4.
- **Căn cứ thực tế:** `brief.md` chỉ nói _"Thông tin đó chứa flag của bạn"_, không nêu định dạng `FLAG{...}` (chỉ hiện mờ trong placeholder ô nộp trên portal).
- **Cách người mới hiểu sai:** Người học dán nhầm chuỗi `note` thường (như `"Đơn nội bộ"`) hoặc cả JSON đơn hàng vào ô nộp. Việc nộp sai nhiều lần làm tăng `wrongSubmits` oan và có thể mở sớm `L2` (ngưỡng năm lần sai) trước khi người học thật sự phân tích.

### M1-04 · Rủi ro thiếu ranh giới mục tiêu nghiệp vụ ở Lab 2, Lab 3 và Lab 4

- **Phạm vi:** Đặc tả `L01-017`–`L01-042`.
- **Lab 2 (tự nâng vai trò):** Nếu `brief.md` không nêu vai trò khởi đầu của tài khoản mẫu và dấu hiệu nhận biết đã có quyền cao hơn, người mới dễ nhầm sang dò mật khẩu tài khoản quản trị thay vì kiểm tra luồng cập nhật hồ sơ.
- **Lab 3 (vào khu quản trị không qua điều hướng):** Đường dẫn khu quản trị được suy riêng theo `uid` (`L01-028`) để tránh dùng chung payload. Nếu đề bài không nhấn mạnh manh mối nằm trong chính ứng dụng, người học dễ tốn thời gian chạy từ điển quét đường dẫn công cộng mà không có kết quả.
- **Lab 4 (lấy hàng không qua bước thanh toán):** Với module ví nội bộ (`SHP-027`, `MOD-021`), nếu đề bài không nói rõ số dư ban đầu thấp hơn giá sản phẩm đích và không hợp lệ nếu mua bằng đường thường, người mới dễ thử nạp tiền hoặc đặt hàng theo luồng COD rồi thắc mắc vì sao không có flag.

## 4. Nhóm 2 · Hiểu sai về ranh giới phạm vi và cơ chế nền tảng

### M2-01 · Nhầm giữa tài khoản portal, phiên tenant và tài khoản mẫu trong lab

- **Phạm vi:** Toàn bộ Chương 1 (`apps/lab-shop/server.ts`, `apps/portal/labs-service.ts`).
- **Căn cứ thực tế:** Nút **Mở lab** cấp liên kết `/enter?token=...` có hạn 120 giây (hai phút) để đặt cookie `sess` mang định danh `tenant`. Nếu người học tự mở thẳng URL lab, sao chép link cũ quá hạn hoặc mở ở trình duyệt khác, bấm đăng nhập `alice` / `alice123` vẫn trả `401 {"error":"chưa vào lab từ portal"}`.
- **Cách người mới hiểu sai:** Người học tưởng tài khoản mẫu `alice` / `alice123` bị sai, hoặc cố dùng tài khoản đăng nhập portal để nhập vào form MiniMart.

### M2-02 · Hiểu sai tác dụng của nút "Làm lại từ đầu" trong lab so với reset trên portal

- **Phạm vi:** Toàn bộ Chương 1 (`apps/lab-shop/server.ts`, `apps/portal/labs-service.ts`).
- **Căn cứ thực tế:** Nút **Làm lại từ đầu** trong lab gọi `POST /api/reset`, dựng lại tệp SQLite của tenant và đặt lại cookie `sess` không còn `actor`. Gọi ngay **Đơn hàng của tôi** sau khi reset sẽ nhận `401 {"error":"chưa đăng nhập"}`. Trong khi đó, reset trên portal (`POST /api/labs/:id/reset`) lại xoá `progress` (`activeMinutes`, `wrongSubmits`, `solvedAt`).
- **Cách người mới hiểu sai:** Người học tưởng nút reset trong lab bị lỗi vì tự văng phiên đăng nhập `alice`. Ngược lại, nhiều người ngại bấm reset dữ liệu trong lab vì sợ mất thời gian hoạt động và các mức gợi ý đã mở trên portal.

### M2-03 · Chưa nắm tính cô lập theo tenant (ID động và flag riêng từng người học)

- **Phạm vi:** Toàn bộ Chương 1 (`labs/ch01-orders-idor/seed.ts`, `docs/FLAG-SYSTEM.md`).
- **Căn cứ thực tế:** Dải mã đơn hàng trong Lab 1 bắt đầu từ `base = 1000 + (... % 9000)` theo từng `tenant`, và flag được tính bằng `flagFor(secret, tenant)`. Hai người học luôn có dải ID và flag khác nhau.
- **Cách người mới hiểu sai:** Người mới thử các ID nhỏ cố định (`1`, `2`, `1000`) trước khi xem danh sách đơn của chính mình, nhận `404 không có đơn` rồi kết luận API không hoạt động. Khi học nhóm, người học mượn ID hoặc flag từ máy bạn sẽ gặp `404` hoặc `Chưa đúng` (và bị ghi vào `reviewQueue` mà không có cảnh báo).

### M2-04 · Mơ hồ về ranh giới giữa portal và ứng dụng lab

- **Phạm vi:** Toàn bộ Chương 1 (`brief.md`, `QĐ-10`).
- **Căn cứ thực tế:** `brief.md` ghi ngắn _"Phạm vi: chỉ ứng dụng MiniMart ở trang lab. Không tấn công portal."_ Người mới lần đầu dùng nền tảng hai origin tách biệt có thể chưa phân biệt rõ đâu là API của portal (`/api/labs/...`) và đâu là API của ứng dụng mục tiêu (`/api/orders/...`).
- **Cách người mới hiểu sai:** Người học mở DevTools ngay trên tab portal và thử sửa tham số gọi về portal thay vì chuyển sang tab ứng dụng lab vừa mở.

### M2-05 · Lệch cảm nhận về thời gian hoạt động (`activeMinutes`) và rào cản ô ghi chú mở L3

- **Phạm vi:** Cơ chế gợi ý trên portal (`core/hints.ts`, `apps/web/app/(app)/labs/[id]/page.tsx`, `docs/LAB-ACTIVITY.md`).
- **Căn cứ thực tế:** Trang chi tiết lab gửi `heartbeat` mỗi 60 giây chỉ khi tab portal đang hiển thị (`visibilityState === 'visible'`), trong khi người học làm việc chủ yếu trên tab lab ở origin khác. Khi đã mở `L2`, ô ghi chú mở `L3` yêu cầu ít nhất ba dòng, mỗi dòng dài hơn ba ký tự (`noteIsValid`); nếu người học viết một đoạn liền không xuống dòng, giao diện báo chưa đủ ba dòng và **xoá trắng nội dung vừa gõ** (`setNote('')`).
- **Cách người mới hiểu sai:** Người học thấy bộ đếm `activeMinutes` tăng chậm dù đang thao tác liên tục ở tab lab. Khi bị xoá nháp ghi chú do quên xuống dòng, người học dễ gõ đối phó ba dòng ngắn để mở `L3`, làm nghèo dữ liệu phân tích chỗ hiểu sai.

## 5. Nhóm 3 · Đánh giá thang gợi ý `L0`–`L3`

Đối chiếu `labs/ch01-orders-idor/hints.md` với quy ước phân tầng trong `CONVENTIONS.md` §6.3 và cơ chế mở khoá trong `docs/HINTS-SYSTEM.md`:

| Mức  | Quy ước chuẩn (`CONVENTIONS.md` §6.3)                                                        | Hiện trạng ở `ch01-orders-idor/hints.md`                                                        | Đánh giá                                  | Tác động lên người học                                                                                                                                        |
| ---- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `L0` | Nguyên lý lớp lỗ hổng nói chung; **không nói gì về lab này**                                 | Nêu trực tiếp `IDOR (Insecure Direct Object Reference)` và mô tả đúng hành vi của Lab 1         | **Nguy cơ lộ hướng quá sớm**              | `L0` luôn mở từ đầu, nên việc gọi thẳng tên lỗ hổng vô hiệu hoá quy tắc "không nêu tên lỗ hổng" ở `L1` (cần xét đồng bộ với `tags: [idor]` hiển thị ở portal) |
| `L1` | Vùng chức năng cần nhìn; **không nói tên lỗ hổng**                                           | _"Chú ý luồng xem chi tiết đơn hàng: xem cách client chỉ tới một đơn cụ thể."_                  | **Mơ hồ / lệch giao diện**                | MiniMart không có nút hay trang xem chi tiết đơn trên giao diện, khiến người mới tìm sai chỗ và mất niềm tin vào gợi ý                                        |
| `L2` | Một câu hỏi dẫn; **không nói câu trả lời**                                                   | _"Máy chủ đang kiểm điều gì khi bạn yêu cầu một đơn: bạn là ai, hay chỉ là đơn đó có tồn tại?"_ | **Đúng chuẩn câu hỏi, đứt nhịp từ L1**    | Câu hỏi tốt và không lộ lời giải, nhưng người mới vẫn tắc nếu chưa biết gửi yêu cầu một đơn ở đâu                                                             |
| `L3` | Tên kỹ thuật, một đường dẫn tài liệu ngoài; **không payload, không tham số, không các bước** | _"Kỹ thuật: liệt kê định danh đối tượng lân cận."_ + link trang chủ OWASP WSTG                  | **Không lộ payload, nhưng link quá rộng** | Đạt điều kiện chặn merge (không lộ `/api/orders/:id`), nhưng link trỏ về trang chủ chung của WSTG gây khó tra cứu cho người mới                               |

Ghi chú thêm về `L4`: nội dung `L4` hiện mới dài hai câu, chưa tách đủ sáu phần của `CONVENTIONS.md` §6.4 (`bối cảnh`, `quan sát ban đầu`, `suy luận`, `khai thác`, `vì sao lỗ hổng tồn tại`, `cách vá`). Điểm này nên đồng bộ khi hoàn thiện `L01-016` (writeup Lab 1).

### Rủi ro gợi ý dự báo cho Lab 2, Lab 3 và Lab 4

- **Nguy cơ lộ hướng quá sớm ở `L0` và `L3`:** Nếu `L0` gọi đúng tên lỗ hổng cụ thể của lab khi `L0` mở sẵn, người học không còn tự nhận diện lớp lỗi. Ở `L3`, lỗi dễ phạm nhất là ghi tên trường JSON (`role`, `isAdmin`) ở Lab 2, ghi tiền tố đường dẫn khu quản trị ở Lab 3, hoặc liệt kê thứ tự bước gọi API thanh toán ở Lab 4.
- **Nguy cơ mơ hồ ở `L1`–`L2`:** Nếu `L1` chỉ nói chung _"xem lại phân quyền"_ hay _"xem lại thanh toán"_ mà không chỉ đúng vùng chức năng (cập nhật hồ sơ và gian hàng ở Lab 2, luồng duyệt đơn nhiều cấp ở Lab 3, luồng giỏ hàng–ví–đặt hàng ở Lab 4), gợi ý sẽ trở nên vô dụng.

## 6. Bảng hành động đề xuất cho `L01-057` và `L01-058`

### 6.1 Hành động cho `L01-057` (Sửa mô tả lab)

| Mã hành động | Phạm vi | Liên kết vấn đề  | Việc cần sửa trong `brief.md`                                                                                                                                                                                                                | Ràng buộc không lộ hướng                                                                                        |
| ------------ | ------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `A57-01`     | Lab 1   | `M1-01`, `M1-03` | Ghi rõ trong hệ thống có nhiều đơn hàng không thuộc tài khoản mẫu, chỉ một đơn chứa flag có dạng `FLAG{...}`                                                                                                                                 | Không nêu tên nạn nhân (`bob`), không nêu trường `note`                                                         |
| `A57-02`     | Lab 1   | `M1-02`          | Bổ sung một câu hướng dẫn quan sát yêu cầu/phản hồi HTTP bằng công cụ trình duyệt (Network) hoặc công cụ gửi request khi làm việc với MiniMart                                                                                               | Không nêu đường dẫn `/api/orders/:id` hay phương thức khai thác                                                 |
| `A57-03`     | Lab 1–4 | `M2-01`, `M2-02` | Thêm mục ngắn **Cách vào và làm lại**: luôn bấm **Mở lab** từ portal (liên kết có hạn 2 phút) trước khi đăng nhập tài khoản mẫu; nút **Làm lại từ đầu** trong lab chỉ đặt lại dữ liệu lab và cần đăng nhập lại, không làm mất tiến độ portal | Giữ tối đa ba câu, ngôn ngữ phổ thông theo `CONVENTIONS.md` §7.7                                                |
| `A57-04`     | Lab 1–4 | `M2-03`, `M2-04` | Nêu rõ dữ liệu và flag riêng theo từng người học (không dùng lại ID hay flag từ người khác) và phân biệt rõ tab ứng dụng lab với tab portal                                                                                                  | Không nhắc cơ chế `reviewQueue` để giữ nguyên bất biến phát hiện thụ động                                       |
| `A57-05`     | Lab 2–4 | `M1-04`          | Áp dụng khung `brief.md` năm phần thống nhất: bối cảnh nghiệp vụ, tài khoản và trạng thái khởi đầu, mục tiêu và định dạng `FLAG{...}`, cách mở/làm lại, phạm vi                                                                              | Lab 3 nhắc manh mối nằm trong ứng dụng (không quét từ điển mù); Lab 4 nêu rõ giá mục tiêu vượt số dư ví ban đầu |

### 6.2 Hành động cho `L01-058` (Sửa gợi ý)

| Mã hành động | Phạm vi             | Liên kết vấn đề        | Việc cần sửa trong `hints.md`                                                                                                                                                                                 | Ràng buộc theo `CONVENTIONS.md` §6.3                                                     |
| ------------ | ------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `A58-01`     | Lab 1 · `L0`        | Nhóm 3 (`L0`)          | Viết lại `L0` theo nguyên lý kiểm soát truy cập tài nguyên chung của Chương 1, tránh gọi đích danh tên lỗ hổng của Lab 1 khi `L0` mở sẵn từ đầu                                                               | Không nhắc chi tiết nào của Lab 1; thống nhất chính sách hiển thị `tags` với nhóm portal |
| `A58-02`     | Lab 1 · `L1`        | `M1-02`, Nhóm 3 (`L1`) | Sửa `L1` khớp với MiniMart hiện hành: chỉ vùng chức năng tra cứu đơn hàng và cách ứng dụng truy xuất dữ liệu đơn qua API thay vì nhắc giao diện "chi tiết đơn hàng" không tồn tại                             | Không nêu tên lỗ hổng, không ghi thẳng `/api/orders/:id`                                 |
| `A58-03`     | Lab 1 · `L2`        | Nhóm 3 (`L2`)          | Giữ câu hỏi dẫn hiện có nhưng làm rõ ngữ cảnh truy vấn một đơn hàng theo mã định danh, giúp nối mượt với `L1`                                                                                                 | Chỉ đặt câu hỏi, không đưa câu trả lời                                                   |
| `A58-04`     | Lab 1 · `L3`        | Nhóm 3 (`L3`)          | Thay liên kết trang chủ WSTG bằng đường dẫn trực tiếp tới mục kiểm thử IDOR (`WSTG-ATHZ-04`) và giữ tên kỹ thuật rõ ràng                                                                                      | Tuyệt đối không chứa payload, endpoint, tham số hay chuỗi bước                           |
| `A58-05`     | Lab 2–4 · `L0`–`L3` | Nhóm 3 (dự báo)        | Áp dụng checklist hai chiều trước khi duyệt `hints.md`: (1) `L1` phải khớp đúng thành phần thật trên ứng dụng; (2) `L3` trỏ thẳng mục WSTG tương ứng và không chứa tên field, tiền tố URL hay thứ tự bước API | Kiểm chứng độc lập cùng `L01-047`                                                        |

### 6.3 Ghi nhận chuyển giao ngoài phạm vi nội dung

Hai điểm kỹ thuật sau ảnh hưởng trực tiếp tới trải nghiệm mở gợi ý và chất lượng ghi chú L3, cần chuyển nhóm phát triển xem xét riêng (không sửa trong `L01-057`/`L01-058`):

1. **Giữ lại nháp ghi chú khi chưa đủ ba dòng:** trong `apps/web/app/(app)/labs/[id]/page.tsx`, khi `addNote` trả `valid: false`, nên giữ nguyên nội dung trong khung nhập thay vì xoá trắng để người học sửa tiếp.
2. **Đồng bộ giao diện xem chi tiết đơn trên MiniMart hoặc giữ chủ đích thao tác API:** cần chốt dứt khoát MiniMart Lab 1 có thêm nút xem chi tiết từng đơn của `alice` hay giữ thuần API để `brief.md` và `L1` khớp hoàn toàn.

## 7. Khung thu thập và chuẩn hoá ghi chú L3 cho đợt dạy thử thực tế

Ngay sau khi hoàn tất `L01-052` đến `L01-055`, người phụ trách nội dung trích xuất ghi chú L3 thật và cập nhật lại báo cáo này theo quy trình bốn bước dưới đây.

### 7.1 Nguồn dữ liệu và quy tắc ẩn danh

- **Nguồn trích xuất:** collection con `progress/{userId}_{labId}/notes` trong Firestore (`docs/DATA-MODEL.md`), ghép kèm `activeMinutes`, `wrongSubmits`, `solvedAt` từ `progress` và số lần nộp từ `submissions`.
- **Bộ lọc hợp lệ:** tách riêng ghi chú đạt `noteIsValid` (ít nhất ba dòng, mỗi dòng hơn ba ký tự) và ghi chú bị từ chối hoặc viết đối phó để đánh giá độ ma sát của biểu mẫu.
- **Ẩn danh và bảo mật (`CONVENTIONS.md` §8.3):** thay `userId` bằng mã ẩn danh (`P01`, `P02`...), xoá toàn bộ chuỗi `FLAG{...}`, token phiên hoặc thông tin cá nhân nếu người học lỡ dán vào ghi chú.

### 7.2 Hệ mã phân loại chỗ hiểu sai (Taxonomy)

| Nhóm mã       | Ý nghĩa                                           | Dấu hiệu nhận diện trong ghi chú L3                                         | Hành động đích                                 |
| ------------- | ------------------------------------------------- | --------------------------------------------------------------------------- | ---------------------------------------------- |
| `BRIEF-GOAL`  | Hiểu sai mục tiêu hoặc định dạng flag             | Tìm sai đối tượng đích, nộp chuỗi thường thay cho `FLAG{...}`               | Sửa `brief.md` (`L01-057`)                     |
| `BRIEF-FLOW`  | Không tìm thấy vùng thao tác                      | Ghi chú nói không thấy nút hoặc trang chức năng trên giao diện              | Sửa `brief.md` + đối chiếu UI (`L01-057`)      |
| `PLAT-AUTH`   | Nhầm tài khoản portal / lab hoặc hết hạn token    | Báo lỗi `401 chưa vào lab từ portal`, thử tài khoản portal                  | Sửa `brief.md` / hướng dẫn mở lab (`L01-057`)  |
| `PLAT-RESET`  | Hiểu sai nút làm lại từ đầu hoặc mất phiên        | Báo mất đăng nhập sau reset, hỏi có mất tiến độ không                       | Sửa `brief.md` (`L01-057`)                     |
| `PLAT-TENANT` | Hiểu sai dữ liệu riêng theo tenant                | Thử ID cố định nhỏ, thử ID/flag của người khác                              | Sửa `brief.md` (`L01-057`)                     |
| `HINT-VAGUE`  | Gợi ý `L0`–`L2` mơ hồ hoặc lệch giao diện         | Ghi chú cho thấy đã đọc `L1`/`L2` nhưng vẫn không biết nhìn vào đâu         | Sửa `hints.md` (`L01-058`)                     |
| `HINT-SPOIL`  | Gợi ý lộ hướng sớm                                | Người học bỏ qua suy luận ngay sau khi mở `L0`/`L1`                         | Sửa `hints.md` (`L01-058`)                     |
| `HINT-L3`     | Đường dẫn hoặc tên kỹ thuật ở `L3` không giúp ích | Sau khi mở `L3` vẫn bế tắc lâu hoặc không tìm thấy mục trong tài liệu ngoài | Sửa `hints.md` (`L01-058`)                     |
| `TECH-GAP`    | Thiếu kỹ năng nền (HTTP, DevTools, JSON)          | Hiểu đúng đề nhưng không biết gửi request HTTP                              | Bổ sung tài liệu nền / hướng dẫn cho người học |

### 7.3 Tiêu chí kích hoạt sửa sau dạy thử thật

- **Bắt buộc sửa ngay:** một mã hiểu sai xuất hiện lặp lại từ hai người học trở lên trên cùng một lab, hoặc làm một người học tắc trên 15 phút mà nguyên nhân nằm ở câu chữ đề bài hay gợi ý.
- **Theo dõi thêm:** lỗi chỉ xuất hiện một lần và thuộc nhóm `TECH-GAP`; gom vào tài liệu hướng dẫn chung thay vì kéo dài `brief.md`.

### 7.4 Biểu mẫu ghi nhận tổng hợp sau đợt dạy thử

> Bảng dưới đây đang để trạng thái chờ dữ liệu thật từ `L01-052` đến `L01-055`. Dòng đầu tiên là **ví dụ định dạng minh hoạ** (không phải dữ liệu người học thật) và sẽ được xoá khi nhập dữ liệu dạy thử.

| Mã ghi nhận         | Lab                | Mã người học (ẩn danh) | Phút hoạt động lúc mở L3 | Lần nộp sai lúc mở L3 | Mã phân loại | Tóm tắt hiểu sai từ ghi chú L3                                  | Hành động đề xuất  |
| ------------------- | ------------------ | ---------------------- | ------------------------ | --------------------- | ------------ | --------------------------------------------------------------- | ------------------ |
| _(Ví dụ định dạng)_ | `ch01-orders-idor` | `P00`                  | `—`                      | `—`                   | `BRIEF-FLOW` | _(Điền tóm tắt nội dung ghi chú L3 thật, không dán flag/token)_ | `A57-02`, `A58-02` |
| _(Chờ dạy thử)_     | `ch01-orders-idor` | `—`                    | `—`                      | `—`                   | `—`          | Chưa phát sinh dữ liệu `L01-052`                                | —                  |
| _(Chờ dạy thử)_     | Lab 2              | `—`                    | `—`                      | `—`                   | `—`          | Chưa phát sinh dữ liệu `L01-053`                                | —                  |
| _(Chờ dạy thử)_     | Lab 3              | `—`                    | `—`                      | `—`                   | `—`          | Chưa phát sinh dữ liệu `L01-054`                                | —                  |
| _(Chờ dạy thử)_     | Lab 4              | `—`                    | `—`                      | `—`                   | `—`          | Chưa phát sinh dữ liệu `L01-055`                                | —                  |
