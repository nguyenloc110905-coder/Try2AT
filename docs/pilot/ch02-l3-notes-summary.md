# Tổng hợp chỗ hiểu sai lặp lại từ ghi chú L3 — Chương 2 (Bản rà soát nền tiền dạy thử)

- **Mã task:** `LAB-053`
- **Ngày lập:** 2026-12-17
- **Quyết định liên quan:** `QĐ-04`, `QĐ-08`, `QĐ-09`, `QĐ-10` trong `CONVENTIONS.md`
- **Trạng thái dữ liệu:** Bản rà soát nền tiền dạy thử kèm khung gom log L3 thực tế. **Chưa có nhật ký ghi chú L3 và chưa có số liệu từ đợt dạy thử với người học bên ngoài (`LAB-052`).**

## 1. Bối cảnh và phạm vi rà soát

Báo cáo này phục vụ hai mục tiêu. Thứ nhất là tổng hợp các chỗ hiểu sai lặp lại dự kiến, mang tính đặc thù của Chương 2 để bàn giao cho `LAB-054`. Thứ hai là chuẩn hoá khung gom và phân loại ghi chú L3 thật khi mở đợt dạy thử `LAB-052`.

Mọi nhận định bên dưới dựa trên tài liệu thiết kế, đặc tả backlog và cơ chế nền tảng hiện có trong kho mã. Báo cáo **không** tạo số liệu người học giả và **không** trích dẫn ghi chú L3 giả.

### Nguồn rà soát đã đối chiếu

- Đề cương nguyên lý Chương 2 (`LAB-001`): `docs/hoc-vien/chuong-02/00-de-cuong.md` (phạm vi sáu bài từ `LAB-002` đến `LAB-007` và quy trình rà soát `LAB-008`).
- Đặc tả Chương 2 trong backlog: mục `22.1 Chương 2 — Xác thực, phiên, token` trong `BACKLOG-FULL.md` (`LAB-009` đến `LAB-055`).
- Cơ chế nền tảng và gợi ý trong kho mã: `core/hints.ts`, `cli/lab-hints-lint.ts`, `apps/lab-shop/server.ts`, `apps/hr-portal/index.ts`, `docs/HINTS-SYSTEM.md`, `docs/LAB-ACTIVITY.md`, `docs/DATA-MODEL.md`.
- Quy ước chuẩn và mẫu báo cáo Chương 1: `CONVENTIONS.md` (§6.3, §7, §8.3, §9.3) và `docs/pilot/ch01-l3-notes-summary.md` (`L01-056`).

### Những việc không làm trong tài liệu này

- **Không sửa trực tiếp đề bài hay gợi ý của các lab Chương 2:** phạm vi chỉnh sửa thuộc `LAB-054` sau khi thống nhất danh sách hành động.
- **Không đổi ngưỡng mở gợi ý trong `core/` hay giao diện trong `apps/portal/`:** các đề xuất về trải nghiệm nền tảng được tách sang mục chuyển giao riêng.
- **Không chứa payload, tham số khai thác hay chuỗi bước tấn công:** tuân thủ nghiêm ranh giới `CONVENTIONS.md` §6.3 để tài liệu có thể đối chiếu an toàn.
- **Không ước lượng tỷ lệ người học mắc lỗi:** đợt dạy thử `LAB-052` chưa diễn ra nên mọi con số định lượng ở thời điểm này đều thiếu căn cứ.

## 2. Hiện trạng các lab và bài thi cuối chương 2

Chương 2 gồm sáu lab chuyên đề và một bài thi cuối chương nối tiếp ba bước. Hiện tại nhóm nội dung mới triển khai chuỗi bài nguyên lý (`LAB-001`–`LAB-006`); các thư mục lab Chương 2 dưới `labs/` chưa dựng tệp và `LAB-052` chưa chạy. Vì vậy toàn bộ đánh giá dưới đây ở mức rà soát tiền dạy thử theo đặc tả và cơ chế thực thi sẵn có.

| Hạng mục            | Mã task backlog     | Trọng tâm kỹ thuật theo đặc tả                                         | Ràng buộc thiết kế nổi bật                                                             |
| ------------------- | ------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Lab 2.1             | `LAB-009`–`LAB-013` | Cố định phiên (quản lý vòng đời và xoay mã phiên)                      | Chỉ tắt đúng một cơ chế bảo vệ phiên trên template `shop`                              |
| Lab 2.2             | `LAB-014`–`LAB-018` | Xác minh chữ ký token sai cách (JWT)                                   | Tập trung vào sai sót kiểm tra chữ ký và cấu hình xác minh phía máy chủ                |
| Lab 2.3             | `LAB-019`–`LAB-023` | Khoá ký token đoán được                                                | Khoá yếu bắt buộc suy theo `uid` để không chia sẻ được giữa các người học              |
| Lab 2.4             | `LAB-024`–`LAB-028` | Cấu hình uỷ quyền bên thứ ba sai (OAuth 2.0 / OIDC)                    | Có máy chủ định danh giả lập chạy cùng instance (`HRP-030`)                            |
| Lab 2.5             | `LAB-029`–`LAB-033` | Bỏ qua yếu tố xác thực thứ hai (MFA/2FA)                               | Tập trung vào lỗi tách trạng thái phiên giữa bước mật khẩu và bước xác minh thứ hai    |
| Lab 2.6             | `LAB-034`–`LAB-038` | Điều kiện tranh chấp trên mã dùng một lần                              | Khó nhất chương; phải giữ cách ly tenant; không khai thác được bằng một yêu cầu đơn    |
| Bài thi cuối chương | `LAB-039`–`LAB-046` | Chuỗi ba bước liên hoàn, chấm bước phía máy chủ (`recordCapstoneStep`) | Không bước nào bỏ qua được; theo `QĐ-09` không có gợi ý `L0`–`L3`, chỉ có lời giải sau |

## 3. Nhóm 1 · Hiểu sai lặp lại đặc thù về kiến thức và đề bài Chương 2

### M1-01 · Nhầm giữa cờ bảo mật cookie với xoay mã phiên và thu hồi phiên (Lab 2.1)

- **Phạm vi:** Lab 2.1 (`LAB-009`–`LAB-013`).
- **Căn cứ thiết kế:** Đề cương `LAB-002` dạy song song cả vòng đời phiên, xoay mã phiên sau đăng nhập và các cờ cookie (`HttpOnly`, `Secure`, `SameSite`). Lab 2.1 chỉ tắt đúng một cơ chế liên quan đến cố định phiên.
- **Cách người mới hiểu sai:** Người học kiểm tra thấy cookie có cờ `HttpOnly` hoặc `SameSite` nên kết luận cơ chế phiên đã an toàn, hoặc cố tìm cách đọc cookie bằng tập lệnh phía trình duyệt. Nhiều người học không so sánh giá trị mã phiên trước và sau thời điểm đăng nhập nên bỏ sót việc mã phiên không được xoay mới.

### M1-02 · Đánh đồng mã hoá hiển thị Base64URL với mã hoá bảo mật và chữ ký số trên JWT (Lab 2.2 và Lab 2.3)

- **Phạm vi:** Lab 2.2 (`LAB-014`–`LAB-018`) và Lab 2.3 (`LAB-019`–`LAB-023`).
- **Căn cứ thiết kế:** Chuỗi bài `LAB-003` tách rõ hai lớp lỗi: máy chủ xác minh chữ ký sai cách (Lab 2.2) và máy chủ xác minh chữ ký đầy đủ nhưng dùng khoá bí mật yếu suy theo `uid` (Lab 2.3).
- **Cách người mới hiểu sai:** Người mới giải mã được phần dữ liệu JWT bằng Base64URL liền cho rằng token không có bảo vệ, rồi sửa trường dữ liệu và gửi lại kèm chữ ký cũ. Khi bị máy chủ từ chối ở Lab 2.3, người học dễ tưởng định dạng token sai hoặc quay sang dò mật khẩu đăng nhập trực tuyến thay vì phân biệt giữa lỗ hổng kiểm tra chữ ký và độ mạnh của khoá ký.

### M1-03 · Nhầm vai trò hai máy chủ và mục đích của `state` với `redirect_uri` trong OAuth (Lab 2.4)

- **Phạm vi:** Lab 2.4 (`LAB-024`–`LAB-028`).
- **Căn cứ thiết kế:** Lab 2.4 vận hành kèm máy chủ định danh giả lập trong cùng instance (`HRP-030`). Luồng uỷ quyền đi qua nhiều bước chuyển hướng giữa ứng dụng khách và máy chủ uỷ quyền kèm các tham số `redirect_uri`, `state` và mã uỷ quyền.
- **Cách người mới hiểu sai:** Người học không phân biệt yêu cầu nào thuộc ứng dụng đích và yêu cầu nào thuộc máy chủ định danh, hoặc không bật chế độ giữ nhật ký chuyển hướng trong công cụ mạng trình duyệt nên bỏ lỡ toàn bộ tham số trung gian. Nhiều người tưởng `state` chỉ dùng để nhớ trang quay lại và cho rằng kiểm tra `redirect_uri` theo tiền tố đã đủ chặt.

### M1-04 · Tập trung dò mã OTP thay vì kiểm tra trạng thái phiên giữa hai bước xác thực (Lab 2.5)

- **Phạm vi:** Lab 2.5 (`LAB-029`–`LAB-033`).
- **Căn cứ thiết kế:** Đề cương `LAB-005` nhấn mạnh mô hình hai trạng thái phiên riêng biệt (`pending_mfa` và `authenticated`) cùng các lỗi thiết kế khiến bước hai bị bỏ qua ở phía máy chủ.
- **Cách người mới hiểu sai:** Thấy màn hình yêu cầu nhập mã xác thực bước hai, người mới có xu hướng thử đoán mã hoặc gửi dồn dập nhiều mã khác nhau dù ứng dụng có giới hạn tần suất. Người học dễ tin rằng trình duyệt chuyển hướng sang màn hình nhập mã đồng nghĩa máy chủ đã khoá mọi tuyến tài nguyên chính.

### M1-05 · Nhầm điều kiện tranh chấp với gửi lặp lại tuần tự trên trình duyệt (Lab 2.6)

- **Phạm vi:** Lab 2.6 (`LAB-034`–`LAB-038`).
- **Căn cứ thiết kế:** Theo `LAB-036` và `LAB-037`, lỗ hổng chỉ kích hoạt khi nhiều yêu cầu chạm cùng lúc vào cửa sổ kiểm tra trước khi dùng (TOCTOU) và không khai thác được bằng một yêu cầu đơn lẻ.
- **Cách người mới hiểu sai:** Người học bấm nút áp dụng mã dùng một lần liên tiếp bằng tay hoặc gửi nhiều yêu cầu nối đuôi nhau theo thứ tự. Khi lần thứ hai luôn bị từ chối, người học tưởng lab không có lỗ hổng hoặc nghĩ mình cần tìm mã mới thay vì xem lại tính đồng thời giữa các yêu cầu.

### M1-06 · Áp dụng tư duy lab đơn lẻ cho bài thi cuối chương ba bước

- **Phạm vi:** Bài thi cuối chương 2 (`LAB-039`–`LAB-046`).
- **Căn cứ thiết kế:** Bài thi cuối chương ghép ba bước nối tiếp nhau, chấm từng bước ở phía máy chủ bằng `recordCapstoneStep` trong `core/hints.ts` và không có gợi ý `L0`–`L3` (`QĐ-09`).
- **Cách người mới hiểu sai:** Người học tìm cách nhảy thẳng tới flag ngay ở bước đầu hoặc chờ đủ 30 phút để mở gợi ý như sáu lab chuyên đề. Khi không thấy khung gợi ý theo cấp, người học dễ tưởng giao diện bị lỗi hoặc bỏ sót dấu hiệu xác nhận đã vượt qua bước một và bước hai.

## 4. Nhóm 2 · Hiểu sai lặp lại về nền tảng, cách ly tenant và cơ chế gợi ý

### M2-01 · Xoá nhầm cookie tenant khi thử nghiệm thao tác trên phiên và cookie

- **Phạm vi:** Toàn bộ Chương 2, nặng nhất ở Lab 2.1, Lab 2.4 và Lab 2.5 (`apps/lab-shop/server.ts`).
- **Căn cứ thực tế:** Phiên nền tảng của ứng dụng lab gắn định danh `tenant` trong cookie `sess` sau khi đi qua `/enter?token=...`. Mọi tuyến nghiệp vụ phía sau đều kiểm tra `needTenant` trước và trả `401 chưa vào lab từ portal` nếu thiếu cookie này.
- **Cách người mới hiểu sai:** Khi thực hành sửa hoặc xoá cookie trong trình duyệt để kiểm tra phiên đăng nhập, người học xoá toàn bộ kho cookie của trang lab. Lần gọi kế tiếp báo `401 chưa vào lab từ portal`, khiến người học tưởng tài khoản bị khoá thay vì bấm **Mở lab** lại từ portal để nạp lại ngữ cảnh `tenant`.

### M2-02 · Hiểu nhầm về dữ liệu riêng theo `uid` khi làm lab khoá ký và định danh

- **Phạm vi:** Toàn bộ Chương 2, đặc biệt ở Lab 2.3 (`LAB-019`) và Lab 2.4.
- **Căn cứ thực tế:** Theo `QĐ-04` và đặc tả `LAB-019`, cả flag lẫn khoá ký yếu đều suy riêng theo `uid` của từng người học. Nộp flag của người học khác sẽ bị từ chối và chuyển vào `reviewQueue` (`docs/DATA-MODEL.md`).
- **Cách người mới hiểu sai:** Khi trao đổi nhóm, người học thử dùng lại khoá ký, token hoặc chuỗi flag từ máy người học khác. Thao tác thất bại làm tăng `wrongSubmits` ngoài ý muốn và dễ dẫn đến hiểu nhầm rằng cách suy luận của mình sai.

### M2-03 · Ngại dùng nút "Làm lại từ đầu" sau khi tiêu thụ mã dùng một lần

- **Phạm vi:** Lab 2.5 và Lab 2.6 (`apps/lab-shop/server.ts`).
- **Căn cứ thực tế:** Nút **Làm lại từ đầu** trong ứng dụng lab chỉ khôi phục cơ sở dữ liệu của riêng `tenant` và đưa phiên đăng nhập trong lab về trạng thái ban đầu. Thao tác này không xoá `activeMinutes`, số lần nộp sai hay mức gợi ý đã mở trên portal.
- **Cách người mới hiểu sai:** Ở Lab 2.6, sau khi lỡ gửi một yêu cầu đơn lẻ làm mã dùng một lần chuyển sang trạng thái đã sử dụng, người học tiếp tục thử trên cùng mã đã hết hiệu lực vì sợ bấm làm lại sẽ mất tiến độ học trên portal.

### M2-04 · Lệch cảm nhận về `activeMinutes` và chất lượng ghi chú mở L3 khi dùng công cụ ngoài

- **Phạm vi:** Cơ chế gợi ý trên portal (`core/hints.ts`, `docs/LAB-ACTIVITY.md`, `docs/HINTS-SYSTEM.md`).
- **Căn cứ thực tế:** Để mở `L2`, người học cần `activeMinutes >= 30` (giới hạn cộng tối đa năm phút mỗi nhịp hoạt động thực) hoặc `wrongSubmits >= 5`. Để mở `L3`, người học phải viết ghi chú đạt `noteIsValid` (ít nhất ba dòng, mỗi dòng dài hơn ba ký tự).
- **Cách người mới hiểu sai:** Ở Chương 2, người học dành nhiều thời gian phân tích token, luồng chuyển hướng hoặc gửi yêu cầu song song trên công cụ ngoài tab portal, nên bộ đếm phút hoạt động trên portal tăng chậm hơn cảm nhận thực tế. Khi bị chặn bởi điều kiện ba dòng, người học dễ gõ ba dòng đối phó thay vì mô tả rõ giả thuyết đang mắc, làm giảm giá trị phân tích cho `LAB-053` và `LAB-054`.

## 5. Nhóm 3 · Đánh giá rủi ro trên thang gợi ý `L0`–`L3` Chương 2

Đối chiếu yêu cầu thiết kế Chương 2 (`LAB-013`, `LAB-018`, `LAB-023`, `LAB-028`, `LAB-033`, `LAB-038`, `LAB-050`) với bảng phân tầng trong `CONVENTIONS.md` §6.3:

| Mức  | Quy ước chuẩn (`CONVENTIONS.md` §6.3)                                                   | Rủi ro dễ vấp ở Chương 2                                                                                     | Tiêu chí chặn duyệt trước khi phát hành (`LAB-050`, `LAB-054`)                                             |
| ---- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `L0` | Nguyên lý lớp lỗ hổng nói chung; **không nói gì về lab này**                            | Nêu đích danh biến thể lỗi của từng lab (ví dụ chỉ rõ lỗi thuật toán hay lỗi khoá yếu) trong khi `L0` mở sẵn | Dẫn chiếu nguyên lý chung khớp bài `01`–`05` trong `docs/hoc-vien/chuong-02/`, không nêu chi tiết lab      |
| `L1` | Vùng chức năng cần nhìn; **không nói tên lỗ hổng**                                      | Nói chung chung kiểu _"kiểm tra xác thực"_ hoặc chỉ vào mục giao diện không có thật (như màn hình ẩn)        | Trỏ đúng luồng nghiệp vụ có thật trên ứng dụng (đăng nhập, cấp token, chuyển hướng liên kết, nhập mã)      |
| `L2` | Một câu hỏi dẫn; **không nói câu trả lời**                                              | Đặt câu hỏi đóng có sẵn đáp án (ví dụ hỏi thẳng _"có xoay cookie không"_) làm mất bước tự quan sát           | Đặt câu hỏi mở về giả định tin cậy ở máy chủ tại đúng thời điểm chuyển trạng thái                          |
| `L3` | Tên kỹ thuật, một liên kết tài liệu ngoài; **không payload, không tham số, không bước** | Lộ tên trường header/payload, tên tham số callback, tên công cụ kèm cách cấu hình hay kịch bản gửi song song | Nêu đúng tên kỹ thuật chuẩn và trỏ tới đúng mục tài liệu ngoài; riêng Lab 2.6 giữ đúng ranh giới `LAB-038` |

Ghi chú riêng cho bài thi cuối chương 2 (`LAB-039`–`LAB-046`): bài thi không dùng tệp gợi ý `L0`–`L3` theo `QĐ-09`. Do đó trọng tâm rà soát chuyển sang độ rõ ràng của đề bài, trạng thái xác nhận từng bước và chất lượng phần suy luận nối ba bước trong lời giải `LAB-046`.

## 6. Bảng hành động đề xuất cho `LAB-054` (Sửa đề bài và gợi ý Chương 2)

### 6.1 Hành động cho phần đề bài (`brief.md`)

| Mã hành động | Phạm vi             | Liên kết vấn đề  | Việc cần sửa hoặc bổ sung trong `brief.md`                                                                                                                                                                                   | Ràng buộc không lộ hướng                                                             |
| ------------ | ------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `A54-B01`    | Lab 2.1–2.6         | `M2-01`, `M2-03` | Chuẩn hoá mục ngắn **Cách vào và làm lại**: luôn mở từ nút **Mở lab** trên portal, tránh xoá toàn bộ cookie của trang làm mất phiên `tenant`, nêu rõ **Làm lại từ đầu** không xoá tiến độ portal và flag có dạng `FLAG{...}` | Giữ tối đa ba câu; không nhắc cơ chế `reviewQueue` hay cấu trúc cookie nội bộ        |
| `A54-B02`    | Lab 2.1             | `M1-01`          | Mô tả rõ bối cảnh người dùng đăng nhập trên máy dùng chung hoặc luồng bàn giao phiên và trạng thái mục tiêu cần đạt                                                                                                          | Không nêu tên kỹ thuật cố định phiên và không nêu tên cookie mục tiêu                |
| `A54-B03`    | Lab 2.2, Lab 2.3    | `M1-02`, `M2-02` | Ghi rõ trong bối cảnh rằng ứng dụng dùng token tự mang danh tính sau đăng nhập; ở Lab 2.3 nhấn mạnh dữ liệu và cấu hình riêng theo từng người học                                                                            | Không phân loại trước loại lỗi của Lab 2.2 với Lab 2.3 và không nhắc từ điển dò khoá |
| `A54-B04`    | Lab 2.4             | `M1-03`          | Nêu tường minh hai thành phần trong bối cảnh (ứng dụng chính và dịch vụ đăng nhập liên kết) kèm lưu ý bật chế độ giữ nhật ký chuyển hướng khi quan sát lưu lượng mạng                                                        | Không nhắc `state`, `redirect_uri` hay đường dẫn callback cụ thể                     |
| `A54-B05`    | Lab 2.5             | `M1-04`          | Nêu rõ tài khoản khởi đầu có hai bước xác thực theo thiết kế và mục tiêu là truy cập tài nguyên sau xác thực mà không cần dò mã ngẫu nhiên hàng loạt                                                                         | Không nhắc trạng thái phiên nội bộ hay tuyến API bỏ qua kiểm tra                     |
| `A54-B06`    | Lab 2.6             | `M1-05`, `M2-03` | Ghi rõ tài nguyên nghiệp vụ chỉ được phép dùng một lần trong mỗi lượt và người học có thể bấm **Làm lại từ đầu** bất kỳ lúc nào để khôi phục mã cho lần thử mới                                                              | Không nhắc điều kiện tranh chấp, không nhắc số luồng hay công cụ gửi đồng thời       |
| `A54-B07`    | Bài thi cuối chương | `M1-06`          | Ghi rõ ngay đầu đề bài rằng bài thi gồm ba bước liên hoàn chấm ở phía máy chủ, không có gợi ý theo cấp (`QĐ-09`), và mô tả dấu hiệu nhận biết khi hoàn thành từng bước                                                       | Không tiết lộ lớp lỗ hổng của từng bước hay thứ tự kỹ thuật khai thác                |

### 6.2 Hành động cho phần gợi ý (`hints.md`)

| Mã hành động | Phạm vi             | Liên kết vấn đề  | Việc cần sửa hoặc chuẩn hoá trong `hints.md`                                                                                                                                                                                                              | Ràng buộc theo `CONVENTIONS.md` §6.3                                                |
| ------------ | ------------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `A54-H01`    | Lab 2.1 · `L0`–`L3` | `M1-01`, Nhóm 3  | `L0` bám nguyên lý vòng đời phiên (`LAB-002`); `L1` trỏ vùng đăng nhập và cấp phiên; `L2` hỏi về sự thay đổi của mã phiên qua mốc đăng nhập; `L3` nêu tên kỹ thuật và link mục quản lý phiên WSTG                                                         | Không nêu tên cookie, không hướng dẫn từng bước chèn hay gán cookie                 |
| `A54-H02`    | Lab 2.2 · `L0`–`L3` | `M1-02`, Nhóm 3  | `L0` nhấn mạnh khác biệt giữa Base64URL và chữ ký số (`LAB-003`); `L1` trỏ vùng mang token trong yêu cầu; `L2` hỏi điều gì máy chủ tin tưởng khi đọc phần đầu và chữ ký; `L3` trỏ mục kiểm thử JWT WSTG                                                   | Không nêu giá trị trường header, không đưa token mẫu đã sửa                         |
| `A54-H03`    | Lab 2.3 · `L0`–`L3` | `M1-02`, `M2-02` | `L0` bám nguyên lý khoá ký đối xứng (`LAB-003`); `L1` trỏ vùng phát và xác minh token; `L2` hỏi điều gì bảo vệ chữ ký khi thuật toán kiểm tra đúng; `L3` nêu khái niệm kiểm tra độ mạnh khoá ký và link tài liệu ngoài                                    | Không nêu độ dài khoá, không nêu quy tắc sinh khoá hay lệnh chạy công cụ dò khoá    |
| `A54-H04`    | Lab 2.4 · `L0`–`L3` | `M1-03`, Nhóm 3  | `L0` bám luồng uỷ quyền bốn bên (`LAB-004`); `L1` trỏ chuỗi chuyển hướng giữa hai máy chủ; `L2` hỏi máy chủ đối chiếu tính hợp lệ của địa chỉ quay lại và ngữ cảnh phiên ra sao; `L3` trỏ mục kiểm thử OAuth WSTG                                         | Không nêu tên đường dẫn callback, không nêu tham số hay URL mẫu                     |
| `A54-H05`    | Lab 2.5 · `L0`–`L3` | `M1-04`, Nhóm 3  | `L0` bám mô hình hai trạng thái phiên (`LAB-005`); `L1` trỏ vùng chuyển tiếp sau bước mật khẩu; `L2` hỏi máy chủ phân biệt trạng thái trước và sau bước hai ở đâu; `L3` trỏ mục kiểm thử vượt qua xác thực WSTG                                           | Không nêu tuyến API truy cập thẳng, không liệt kê chuỗi yêu cầu                     |
| `A54-H06`    | Lab 2.6 · `L0`–`L3` | `M1-05`, Nhóm 3  | `L0` bám nguyên lý TOCTOU (`LAB-006`); `L1` trỏ luồng kiểm tra và tiêu thụ mã dùng một lần; `L2` hỏi điều gì xảy ra nếu nhiều yêu cầu đọc trạng thái cùng một thời điểm; `L3` nêu tên kỹ thuật và khái niệm công cụ gửi đồng thời kèm link tài liệu ngoài | Tuân thủ `LAB-038`: không nêu cách cấu hình công cụ, không đưa script gửi song song |

### 6.3 Ghi nhận chuyển giao ngoài phạm vi nội dung

Hai điểm kỹ thuật sau ảnh hưởng trực tiếp tới dữ liệu ghi chú L3 của Chương 2 và cần nhóm phát triển phối hợp xem xét riêng:

1. **Tách rõ cookie phiên `tenant` với cookie nghiệp vụ trong lab Chương 2:** các lab thao tác phiên (Lab 2.1, Lab 2.4, Lab 2.5) nên tách tên cookie nghiệp vụ khỏi cookie định danh `tenant` để người học dễ thử nghiệm mà không tự văng khỏi tenant.
2. **Bảo vệ trải nghiệm nhập ghi chú L3 và bộ đếm hoạt động:** giữ nguyên nội dung nháp khi ghi chú chưa đạt `noteIsValid` và bảo đảm yêu cầu thực tế từ công cụ ngoài gửi tới ứng dụng lab vẫn ghi nhận `touch` theo đúng `docs/LAB-ACTIVITY.md`.

## 7. Khung gom và phân loại ghi chú L3 khi mở đợt dạy thử (`LAB-052`)

Ngay khi hoàn tất đợt dạy thử Chương 2 với người học bên ngoài (`LAB-052`), người phụ trách nội dung thu thập toàn bộ ghi chú L3 thật và cập nhật lại báo cáo này trước khi khoá `LAB-054`.

### 7.1 Nguồn trích xuất và quy tắc ẩn danh

- **Nguồn dữ liệu:** collection con `progress/{userId}_{labId}/notes` trong Firestore (`docs/DATA-MODEL.md`), đối chiếu cùng `activeMinutes`, `wrongSubmits`, `solvedAt` từ `progress` và lịch sử `submissions`. Với bài thi cuối chương (không có `L3`), gom thêm ghi chép quan sát chỗ tắc theo từng bước từ nhật ký `LAB-052`.
- **Phân loại chất lượng ghi chú:** tách riêng ghi chú hợp lệ đạt `noteIsValid` (có mô tả giả thuyết thực chất) và ghi chú gõ đối phó để nhận diện rào cản biểu mẫu.
- **Ẩn danh và làm sạch (`CONVENTIONS.md` §8.3):** thay `userId` bằng mã ẩn danh (`P01`, `P02`...), xoá toàn bộ chuỗi `FLAG{...}`, cookie phiên, chuỗi JWT, mã OTP hoặc thông tin cá nhân nếu người học dán vào ghi chú.

### 7.2 Hệ mã phân loại chỗ hiểu sai (Taxonomy Chương 2)

| Nhóm mã       | Ý nghĩa                                                   | Dấu hiệu nhận diện trong ghi chú L3                                                   | Hành động đích                                       |
| ------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `AUTH-SESS`   | Nhầm vòng đời phiên, cờ cookie hoặc xoay mã phiên         | Chỉ kiểm tra cờ cookie, không so sánh mã phiên trước và sau đăng nhập                 | Sửa đề/gợi ý Lab 2.1 (`A54-B02`, `A54-H01`)          |
| `AUTH-JWT`    | Nhầm Base64URL với ký số hoặc nhầm lỗi chữ ký và khoá yếu | Sửa dữ liệu rồi gửi lại chữ ký cũ, hoặc nhầm hướng giữa Lab 2.2 và Lab 2.3            | Sửa đề/gợi ý Lab 2.2–2.3 (`A54-B03`, `A54-H02`–`03`) |
| `AUTH-OAUTH`  | Nhầm hai máy chủ, vai trò `state` hoặc `redirect_uri`     | Mất dấu chuỗi chuyển hướng, tưởng `state` không quan trọng                            | Sửa đề/gợi ý Lab 2.4 (`A54-B04`, `A54-H04`)          |
| `AUTH-MFA`    | Cố dò mã bước hai thay vì kiểm tra trạng thái phiên       | Ghi chú liệt kê việc thử nhiều mã OTP, không kiểm tra quyền phiên sau bước một        | Sửa đề/gợi ý Lab 2.5 (`A54-B05`, `A54-H05`)          |
| `AUTH-RACE`   | Gửi lặp tuần tự thay vì đồng thời ở điều kiện tranh chấp  | Thử bấm nhiều lần bằng tay hoặc quên làm lại sau khi tiêu thụ mã dùng một lần         | Sửa đề/gợi ý Lab 2.6 (`A54-B06`, `A54-H06`)          |
| `CAP-CHAIN`   | Tắc nối bước hoặc hiểu nhầm quy tắc gợi ý bài thi         | Chờ mở gợi ý ở bài thi cuối chương hoặc không nhận ra đã qua bước trước               | Sửa đề bài thi cuối chương (`A54-B07`)               |
| `PLAT-AUTH`   | Mất ngữ cảnh `tenant` do xoá cookie hoặc hết hạn mở lab   | Báo lỗi `401 chưa vào lab từ portal` khi thao tác cookie                              | Sửa mục cách vào/làm lại (`A54-B01`)                 |
| `PLAT-RESET`  | Ngại hoặc hiểu sai tác dụng nút **Làm lại từ đầu**        | Không dám đặt lại mã đã tiêu thụ vì sợ mất tiến độ portal                             | Sửa mục cách vào/làm lại (`A54-B01`, `A54-B06`)      |
| `PLAT-TENANT` | Dùng lại khoá ký, token hoặc flag của người học khác      | Thử token/khoá mượn từ máy khác rồi báo xác minh thất bại                             | Sửa ghi chú cô lập dữ liệu (`A54-B03`)               |
| `HINT-VAGUE`  | Gợi ý `L0`–`L2` mơ hồ hoặc lệch giao diện thực tế         | Đã đọc `L1`/`L2` nhưng ghi chú vẫn không xác định được luồng cần quan sát             | Sửa `hints.md` (`LAB-054`)                           |
| `HINT-SPOIL`  | Gợi ý lộ hướng hoặc vi phạm ranh giới `L3`                | Người học bỏ qua suy luận ngay sau `L0`/`L1`, hoặc `L3` lộ tham số/cấu hình công cụ   | Sửa `hints.md` (`LAB-050`, `LAB-054`)                |
| `TECH-GAP`    | Thiếu kỹ năng công cụ nền (Network, công cụ gửi HTTP)     | Hiểu đúng nguyên lý nhưng không biết quan sát chuyển hướng hoặc gửi yêu cầu đồng thời | Bổ sung tài liệu hướng dẫn chung cho người học       |

### 7.3 Tiêu chí kích hoạt hành động sau dạy thử thật

- **Bắt buộc sửa ngay trong `LAB-054`:** một mã hiểu sai lặp lại từ hai người học trở lên trên cùng một lab, hoặc làm một người học tắc trên 15 phút vì câu chữ đề bài, gợi ý chưa khớp hay thiếu mô tả luồng chuyển hướng và làm lại.
- **Chuyển kiểm tra kỹ thuật (`LAB-055` hoặc nhóm nền tảng):** cửa sổ tranh chấp ở Lab 2.6 thiếu ổn định giữa các lần thử, hoặc thao tác phiên trong lab vô tình xoá mất cookie định danh `tenant`.
- **Theo dõi thêm:** lỗi thuộc nhóm `TECH-GAP` chỉ xuất hiện đơn lẻ ở một người học thì gom vào tài liệu nền chung thay vì kéo dài `brief.md`.

### 7.4 Biểu mẫu ghi nhận tổng hợp sau đợt dạy thử (`LAB-052`)

> Bảng dưới đây đang ở trạng thái chờ dữ liệu thật từ `LAB-052`. **Hiện chưa có số liệu người học thật.** Dòng đầu tiên chỉ là ví dụ định dạng cột và sẽ bị xoá khi nhập dữ liệu dạy thử.

| Mã ghi nhận         | Hạng mục            | Mã người học (ẩn danh) | Phút hoạt động lúc mở L3 | Lần nộp sai lúc mở L3 | Mã phân loại | Tóm tắt hiểu sai từ ghi chú L3                                     | Hành động đề xuất    |
| ------------------- | ------------------- | ---------------------- | ------------------------ | --------------------- | ------------ | ------------------------------------------------------------------ | -------------------- |
| _(Ví dụ định dạng)_ | Lab 2.2             | `P00`                  | `—`                      | `—`                   | `AUTH-JWT`   | _(Điền tóm tắt ghi chú L3 thật, đã xoá flag, cookie và chuỗi JWT)_ | `A54-B03`, `A54-H02` |
| _(Chờ dạy thử)_     | Lab 2.1             | `—`                    | `—`                      | `—`                   | `—`          | Chưa phát sinh dữ liệu `LAB-052`                                   | —                    |
| _(Chờ dạy thử)_     | Lab 2.2             | `—`                    | `—`                      | `—`                   | `—`          | Chưa phát sinh dữ liệu `LAB-052`                                   | —                    |
| _(Chờ dạy thử)_     | Lab 2.3             | `—`                    | `—`                      | `—`                   | `—`          | Chưa phát sinh dữ liệu `LAB-052`                                   | —                    |
| _(Chờ dạy thử)_     | Lab 2.4             | `—`                    | `—`                      | `—`                   | `—`          | Chưa phát sinh dữ liệu `LAB-052`                                   | —                    |
| _(Chờ dạy thử)_     | Lab 2.5             | `—`                    | `—`                      | `—`                   | `—`          | Chưa phát sinh dữ liệu `LAB-052`                                   | —                    |
| _(Chờ dạy thử)_     | Lab 2.6             | `—`                    | `—`                      | `—`                   | `—`          | Chưa phát sinh dữ liệu `LAB-052`                                   | —                    |
| _(Chờ dạy thử)_     | Bài thi cuối chương | `—`                    | `Không áp dụng`          | `—`                   | `—`          | Chưa phát sinh ghi chép quan sát `LAB-052` (`QĐ-09` không có L3)   | —                    |
