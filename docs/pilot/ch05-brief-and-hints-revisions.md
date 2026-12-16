# Rà soát và hiệu chỉnh đề bài, gợi ý Chương 5: API, GraphQL và xử lý tệp

- **Mã task:** `LAB-210`
- **Phạm vi:** Sáu lab hướng dẫn (`Lab 5.1` đến `Lab 5.6`) và bài thi cuối chương thuộc mục `22.4` trong `BACKLOG-FULL.md` (`LAB-167`–`LAB-212`).
- **Quy ước tham chiếu:** `CONVENTIONS.md` §6.1, §6.3, §6.4, §7, §8.3, §9.3; đề cương nguyên lý Chương 5 (`docs/hoc-vien/chuong-05/00-de-cuong.md`, `LAB-161`); `docs/HINTS-SYSTEM.md` và `docs/LAB-SPEC.md`.
- **Trạng thái dữ liệu:** Bản rà soát và hiệu chỉnh tiền dạy thử. Các thư mục `labs/ch05-*` chưa được làn BE tạo trên nhánh nền và đợt dạy thử với người học bên ngoài (`LAB-209`) chưa diễn ra. Tài liệu này không tạo số liệu người học giả và không trích dẫn ghi chú `L3` giả.

---

## 1. Bối cảnh, hiện trạng Chương 5 và phạm vi không làm

### 1.1 Hiện trạng các hạng mục Chương 5 trên nhánh nền

Chương 5 kết thúc lộ trình năm chương với hai mạch kỹ thuật chính là bề mặt API/GraphQL và xử lý tệp phía máy chủ. Trên nhánh nền hiện tại, nhóm nội dung mới hoàn thiện đề cương nguyên lý (`LAB-161`) và chuỗi tài liệu nền ở mức `L0`. Các thư mục lab thực thi của Chương 5 và nhật ký dạy thử `LAB-209` chưa có dữ liệu thực tế.

| Hạng mục            | Mã task backlog     | Trọng tâm kỹ thuật theo đặc tả          | Ràng buộc thiết kế và kiểm chứng nổi bật                                           |
| ------------------- | ------------------- | --------------------------------------- | ---------------------------------------------------------------------------------- |
| Lab 5.1             | `LAB-167`–`LAB-171` | Khai thác lược đồ GraphQL               | Phụ thuộc `SHP-055`, bật lại tự khám phá lược đồ đúng một chỗ                      |
| Lab 5.2             | `LAB-172`–`LAB-176` | Phân quyền GraphQL ở tầng trường        | Phụ thuộc `SHP-054`, chỉ một trường thiếu kiểm quyền; các trường khác kiểm đúng    |
| Lab 5.3             | `LAB-177`–`LAB-181` | Gộp truy vấn để dò                      | Phụ thuộc `LAB-163`, tách biệt lỗi đếm giới hạn theo yêu cầu HTTP với chi phí thật |
| Lab 5.4             | `LAB-182`–`LAB-186` | Duyệt đường dẫn tệp                     | Phụ thuộc `SHP-042`, `flag` nằm ngoài thư mục web gốc                              |
| Lab 5.5             | `LAB-187`–`LAB-191` | Nhận tệp không hạn chế                  | Phụ thuộc `SHP-039`; nếu dẫn tới thực thi mã bắt buộc Class B; dọn tệp (`LAB-208`) |
| Lab 5.6             | `LAB-192`–`LAB-196` | Yêu cầu phía máy chủ qua bộ sinh PDF    | Phụ thuộc `HRP-041`; `verify.negative` khẳng định môi trường không ra internet     |
| Bài thi cuối chương | `LAB-197`–`LAB-204` | Chuỗi ba bước phối hợp API và xử lý tệp | Chấm bước phía máy chủ một lần, không bỏ qua bước; không có `L1`–`L3` (`QĐ-09`)    |

### 1.2 Phạm vi tài liệu không làm và lý do

Xác định rõ ranh giới ngay từ đầu giúp tài liệu phục vụ đúng vai trò bàn giao cho quá trình biên soạn và duyệt `brief.md` cùng `hints.md` khi các thư mục lab Chương 5 được dựng lên.

- **Không tự tạo trước thư mục `labs/ch05-*`:** mã nguồn ứng dụng, `lab.yaml`, `seed.ts` và bộ kiểm `verify` thuộc làn BE/SEC theo thứ tự backlog. Tạo tệp rỗng sớm sẽ làm sai hợp đồng `core/spec.ts` và hỏng cổng `npm run verify`.
- **Không bịa số liệu dạy thử hay trích dẫn ghi chú `L3` giả:** đợt `LAB-209` chưa chạy nên mọi tỷ lệ bế tắc hoặc thời gian trung bình lúc này đều vô căn cứ. Toàn bộ phân tích bên dưới được đánh dấu rõ là rà soát tiền dạy thử.
- **Không sửa `core/` hay `apps/portal/`:** thay đổi ngưỡng mở gợi ý hay luồng ghi nhận tiến độ nằm ngoài phạm vi nội dung `LAB-210`.
- **Không chứa payload, tên trường ẩn, đường dẫn nội bộ hay truy vấn mẫu:** giữ an toàn ranh giới `CONVENTIONS.md` §6.3 ngay cả trong tài liệu nội bộ để tránh sao chép nhầm sang `hints.md`.

---

## 2. Tổng hợp các chỗ hiểu sai lặp lại đặc thù của Chương 5 (rà soát tiền dạy thử)

Các nhận định dưới đây được rút ra bằng cách đối chiếu đề cương `LAB-161`, mục `22.4` trong `BACKLOG-FULL.md`, cơ chế phân tích gợi ý `core/hints.ts` và các điểm dễ vướng đã rút kinh nghiệm từ bốn chương trước. Mỗi nhóm lỗi đi kèm mã phân loại để tái sử dụng nguyên vẹn khi nạp log thật sau `LAB-209`.

### 2.1 Tìm kiếm bề mặt API ngoài những gì giao diện hiển thị (`API-SURF`)

Người học mới chuyển từ bốn chương trước thường chỉ thao tác trên các nút bấm thấy sẵn trên trình duyệt. Khi không thấy đường dẫn hoặc trường dữ liệu xuất hiện trên giao diện, họ mặc định máy chủ không cung cấp chức năng đó. Một nhóm khác lại đi dò đường dẫn tràn lan hoặc quét nhầm sang hạ tầng portal nằm ngoài phạm vi lab.

- **Biểu hiện dự kiến:** bỏ qua thẻ Network của trình duyệt, không xem toàn bộ phản hồi JSON mà chỉ nhìn chữ hiển thị trên màn hình, hoặc thử các đường dẫn quản trị của portal thay vì quan sát lưu lượng của riêng ứng dụng lab.
- **Hướng xử lý ở đề bài và gợi ý:** `brief.md` phải tách rõ phạm vi ứng dụng lab với portal và nhấn mạnh rằng giao diện chỉ là một phần của dịch vụ phía sau. `L1` chỉ thẳng vùng thao tác phát sinh yêu cầu API thật trên giao diện để người học mở đúng luồng quan sát.

### 2.2 Gửi truy vấn GraphQL sai giao thức và nhầm tầng phân quyền (`GQL-PROTO`, `GQL-AUTH`, `GQL-BATCH`)

GraphQL vận hành khác mô hình REST nhiều đường dẫn mà người học quen gặp ở các chương đầu. Ba nhầm lẫn đặc thù dưới đây rất dễ lặp lại trên nhóm `Lab 5.1` đến `Lab 5.3`.

- **Nhầm giao thức và định dạng yêu cầu (`GQL-PROTO`):** người học gửi truy vấn dạng chuỗi thô không bọc JSON, dùng sai `Content-Type` hoặc đổi nhầm phương thức HTTP rồi tưởng endpoint bị hỏng. Họ cũng dễ hiểu sai phản hồi HTTP 200 có mảng `errors` là yêu cầu đã thành công.
- **Nhầm phân quyền tầng endpoint với tầng trường (`GQL-AUTH`):** ở `Lab 5.2`, khi thấy truy vấn gốc bị từ chối quyền hoặc khi thấy endpoint GraphQL trả 200, người học tưởng toàn bộ đối tượng đều đã khoá hoặc đều đã mở. Họ bỏ qua các nhánh quan hệ lồng nhau nơi từng hàm giải quyết (resolver) phải tự kiểm quyền độc lập.
- **Nhầm gửi lặp nhiều yêu cầu với gộp truy vấn (`GQL-BATCH`):** ở `Lab 5.3`, người học thử gửi hàng loạt yêu cầu HTTP riêng lẻ rồi bị bộ giới hạn tần suất chặn. Họ không nhận ra khác biệt giữa đếm số yêu cầu HTTP ở lớp ngoài với tổng số phép tra cứu chạy bên trong một truy vấn gộp hoặc dùng bí danh.

### 2.3 Hiểu sai đường dẫn tương đối và chuẩn hoá đường dẫn tệp (`FILE-PATH`)

Ở `Lab 5.4`, lỗi phổ biến là đánh đồng tên tệp trên giao diện với đường dẫn vật lý trên hệ thống tệp của máy chủ. Người học thường thử đổi tên tệp sang các giá trị ngẫu nhiên trong cùng thư mục hoặc không rõ điểm bắt đầu của đường dẫn tương đối nằm ở đâu. Một hiểu sai khác là tin rằng chỉ cần máy chủ chặn một ký tự đơn lẻ là không thể thoát khỏi thư mục phục vụ, do chưa phân biệt lọc chuỗi bề mặt với chuẩn hoá đường dẫn thực (canonical path).

- **Biểu hiện dự kiến:** thử đoán tên tệp cục bộ kéo dài mà không quan sát cách máy chủ phản hồi khi đường dẫn thay đổi cấp thư mục, hoặc không phân biệt mục tiêu nằm ngoài thư mục web gốc với tệp tĩnh trong thư mục công khai.
- **Hướng xử lý ở đề bài và gợi ý:** `brief.md` nêu rõ bối cảnh tính năng tải hoặc xem tài liệu và mục tiêu đọc được dữ liệu thuộc khu vực máy chủ không công khai, không tiết lộ cấu trúc thư mục đích. `L2` đặt câu hỏi dẫn về cách máy chủ ghép đầu vào vào thư mục gốc trước khi mở tệp.

### 2.4 Hiểu sai kiểm tra tệp tải lên và luồng yêu cầu qua bộ sinh PDF (`FILE-UP`, `PDF-SSRF`)

Hai lab cuối nhóm chuyên đề (`Lab 5.5` và `Lab 5.6`) kết hợp xử lý tệp với ranh giới vận hành nên dễ gây rối ở cả tầng kỹ thuật lẫn tầng hạ tầng.

- **Nhầm đuôi tệp, tiêu đề MIME và nội dung thực (`FILE-UP`):** ở `Lab 5.5`, người học thường nghĩ máy chủ chỉ kiểm tra phần mở rộng ở tên tệp, hoặc ngược lại tưởng rằng đổi tiêu đề `Content-Type` là đủ đánh lừa mọi lớp kiểm tra. Họ cũng hay nhầm việc tải tệp lên thành công với việc tệp được lưu ở vị trí có thể truy cập hay diễn giải lại.
- **Ngại dọn trạng thái và quên đặc thù Class B (`PLAT-RESET`):** khi tải thử nhiều tệp hỏng hoặc sai định dạng, người học lo bấm **Làm lại từ đầu** sẽ mất tiến độ trên portal. Nếu `Lab 5.5` chạy Class B theo yêu cầu thực thi mã (`LAB-187`), người học cũng có thể bất ngờ khi phiên container hết hạn và dữ liệu tạm được cấp mới.
- **Nhầm hướng yêu cầu ở bộ sinh PDF (`PDF-SSRF`):** ở `Lab 5.6`, người học thường nhầm nguồn phát yêu cầu nằm trên trình duyệt của mình thay vì từ dịch vụ dựng PDF phía máy chủ. Một lỗi lặp lại khác là đưa địa chỉ dịch vụ công cộng ngoài internet vào tài liệu để kiểm chứng, trong khi môi trường lab cố tình cô lập không cho ra internet (`LAB-195`).

### 2.5 Hiểu sai phạm vi bài thi cuối chương phối hợp API và tệp (`CAP-CHAIN`)

Bài thi cuối chương 5 (`LAB-197`–`LAB-204`) nối ba bước bắt buộc theo đúng trình tự chấm phía máy chủ. Người học dễ vướng bốn điểm nếu `brief.md` viết quá vắn tắt.

- **Tìm kiếm gợi ý `L1`–`L3`:** theo `QĐ-09`, bài thi cuối chương không mở gợi ý trong lúc làm mà chỉ có lời giải sau khi hoàn thành. Nếu đề bài không nhắc ngắn gọn quy tắc này, người học dễ tưởng giao diện gợi ý bị lỗi.
- **Bỏ qua trình tự bước:** người học có thể thử nhảy thẳng sang bước lấy tệp hoặc bước cuối mà chưa hoàn thành bước thu thập thông tin trước đó, dù thiết kế `LAB-197` và `LAB-201` chặn hoàn toàn việc bỏ bước.
- **Quên cô lập theo tài khoản (`PLAT-TENANT`):** mọi giá trị chỉ đích như mã định danh, tên tệp mục tiêu hay đường dẫn nội bộ đều suy theo `uid` (`CONVENTIONS.md` §6.1). Thử dùng lại dữ liệu của người học khác sẽ luôn thất bại.
- **Vượt phạm vi thử nghiệm:** tương tự các lab đơn lẻ, người học cần được nhắc rõ không tấn công portal và không phụ thuộc kết nối ra internet công cộng.

### 2.6 Bảng ánh xạ chỗ hiểu sai sang hành động hiệu chỉnh

| Mã phân loại | Lab ảnh hưởng chính | Bản chất hiểu sai cần ngăn chặn                                       | Hành động hiệu chỉnh đề xuất (`LAB-210`)                            |
| ------------ | ------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `API-SURF`   | 5.1, 5.2, 5.3, cuối | Coi giao diện là toàn bộ bề mặt API; quét nhầm sang portal            | Sửa `brief.md` nêu rõ ranh giới ứng dụng (`A210-B01`); chỉnh `L1`   |
| `GQL-PROTO`  | 5.1, 5.2, 5.3       | Gửi sai định dạng JSON/HTTP tới GraphQL; hiểu nhầm HTTP 200 có lỗi    | Chỉnh `L1` chỉ luồng yêu cầu mẫu từ giao diện (`A210-H01`)          |
| `GQL-AUTH`   | 5.2                 | Đánh đồng phân quyền tầng endpoint với phân quyền tầng trường         | Chỉnh `L0`, `L2` tập trung vào quan hệ đồ thị (`A210-H02`)          |
| `GQL-BATCH`  | 5.3                 | Gửi lặp nhiều yêu cầu tách rời thay vì xem xét cấu trúc một truy vấn  | Chỉnh `L2` hỏi về đơn vị đếm của bộ giới hạn (`A210-H03`)           |
| `FILE-PATH`  | 5.4                 | Nhầm đường dẫn tương đối và lọc chuỗi với chuẩn hoá đường dẫn thực    | Chỉnh `brief.md` mục tiêu ngoài thư mục công khai (`A210-B02`)      |
| `FILE-UP`    | 5.5                 | Nhầm đuôi tệp, tiêu đề MIME và chữ ký đầu tệp / ngữ cảnh lưu phục vụ  | Chỉnh `brief.md` nhắc làm lại dọn tệp (`A210-B03`); chuẩn `L1`–`L3` |
| `PDF-SSRF`   | 5.6                 | Nhầm phía phát yêu cầu là trình duyệt; thử gọi máy chủ ngoài internet | Chỉnh `brief.md` nêu rõ môi trường không nối internet (`A210-B04`)  |
| `CAP-CHAIN`  | Bài thi cuối chương | Tìm gợi ý `L1`–`L3`; cố nhảy bước; dùng dữ liệu của tài khoản khác    | Chuẩn hoá `brief.md` nêu chuỗi ba bước và `QĐ-09` (`A210-B05`)      |

---

## 3. Mẫu chỉnh sửa đề bài (`brief.md`) cho từng nhóm lab Chương 5

Mọi `brief.md` trong Chương 5 cần giữ độ dài gọn (bốn đến sáu đoạn ngắn, mỗi đoạn tối đa ba câu), thống nhất xưng hô **bạn** và dùng đúng thuật ngữ theo `CONVENTIONS.md` §7.7. Đề bài phải nêu rõ bốn thành phần: bối cảnh nghiệp vụ, mục tiêu lấy `flag`, tài khoản khởi đầu cùng lưu ý cô lập dữ liệu, và phạm vi thử nghiệm kèm lưu ý nút **Làm lại từ đầu**.

### 3.1 Nhóm API và GraphQL (`Lab 5.1`, `Lab 5.2`, `Lab 5.3`)

- **Điểm cần sửa so với bản nháp dễ gặp:** tránh chỉ viết chung chung "tìm lỗi trong API" khiến người học quét đường dẫn vô định. Đồng thời không gọi tên "GraphQL introspection", "field-level authorization" hay "batching" ngay trong `brief.md` vì sẽ phá ranh giới `L0`/`L1`.
- **Mẫu chỉnh sửa đề xuất (`A210-B01`):**

```markdown
Ứng dụng [Tên ứng dụng theo theme] cung cấp giao diện web kết nối tới một dịch vụ dữ liệu phía sau để tra cứu [nghiệp vụ hiển thị]. Bạn được cấp tài khoản khách hàng thường để sử dụng các chức năng công khai và xem dữ liệu của chính mình.

Mục tiêu: thu thập thông tin nội bộ chứa flag của riêng bạn từ dịch vụ dữ liệu của ứng dụng. Toàn bộ dữ liệu mục tiêu được tách riêng cho tài khoản của bạn.

Tài khoản khởi đầu: `<tên đăng nhập>` / `<mật khẩu>` (lấy đúng theo seed của từng lab).

Phạm vi: chỉ thử nghiệm trên ứng dụng ở trang lab này, không tấn công portal. Khi cần đưa dữ liệu ứng dụng về trạng thái ban đầu, bạn dùng nút **Làm lại từ đầu** ở thanh điều khiển lab mà không mất tiến độ đã ghi nhận.
```

- **Ranh giới không viết trong `brief.md` nhóm này:** không ghi đường dẫn endpoint cụ thể, không nhắc tên kiểu dữ liệu hay tên trường ẩn, không nhắc cơ chế tự khám phá lược đồ hoặc cơ chế giới hạn tần suất cụ thể.

### 3.2 Nhóm đường dẫn tệp và nhận tệp tải lên (`Lab 5.4`, `Lab 5.5`)

- **Điểm cần sửa so với bản nháp dễ gặp:** ở `Lab 5.4`, người học cần biết tài liệu mục tiêu là một tệp nằm ngoài phạm vi tệp công khai mà giao diện cung cấp để tránh tìm mãi trong danh sách tệp có sẵn. Ở `Lab 5.5`, đề bài cần nêu rõ định dạng tệp mà tính năng đang kỳ vọng ở góc độ nghiệp vụ và hướng dẫn dùng **Làm lại từ đầu** để dọn tệp đã tải lên (`LAB-208`). Nếu `Lab 5.5` phân loại Class B (`LAB-187`), cần thêm một câu thông báo môi trường riêng có thời hạn hoạt động và có thể khởi tạo lại bất cứ lúc nào.
- **Mẫu chỉnh sửa đề xuất (`A210-B02`, `A210-B03`):**

```markdown
Ứng dụng [Tên ứng dụng theo theme] cho phép người dùng [tải xuống tài liệu mẫu / tải lên tệp đính kèm cho hồ sơ cá nhân]. Chức năng này chỉ dự kiến phục vụ các tệp hợp lệ thuộc khu vực [tài liệu công khai / ảnh đại diện].

Mục tiêu: đọc được nội dung chứa flag của riêng bạn [từ khu vực máy chủ ngoài thư mục công khai / thông qua cơ chế xử lý tệp tải lên của ứng dụng]. Dữ liệu và flag trong phiên làm việc thuộc riêng tài khoản của bạn.

Tài khoản khởi đầu: `<tên đăng nhập>` / `<mật khẩu>` (nếu lab yêu cầu đăng nhập).

Phạm vi: chỉ thử nghiệm trên ứng dụng ở trang lab này, không tấn công portal. Bạn có thể bấm **Làm lại từ đầu** bất cứ lúc nào để dọn sạch các tệp đã tải lên và khôi phục trạng thái gốc mà không mất tiến độ portal. [Nếu là Class B: Phiên chạy của bạn nằm trong một môi trường riêng có thời hạn và tự làm sạch khi hết phiên.]
```

- **Ranh giới không viết trong `brief.md` nhóm này:** không nêu tên thư mục hay đường dẫn chứa `flag`, không ghi rõ máy chủ đang kiểm tra chữ ký đầu tệp hay phần mở rộng nào, không gợi ý cách giả mạo nội dung tệp.

### 3.3 Nhóm bộ sinh PDF phát yêu cầu phía máy chủ (`Lab 5.6`)

- **Điểm cần sửa so với bản nháp dễ gặp:** nếu không ghi rõ môi trường lab chạy trong mạng nội bộ tách biệt khỏi internet (`LAB-195`), người học rất dễ mất nhiều thời gian dựng dịch vụ lắng nghe bên ngoài hoặc kiểm thử tới tên miền công cộng rồi tưởng lỗ hổng không hoạt động.
- **Mẫu chỉnh sửa đề xuất (`A210-B04`):**

```markdown
Ứng dụng [Tên ứng dụng theo theme] có chức năng tạo tệp PDF tự động từ [biểu mẫu báo cáo / thông tin hồ sơ] do bạn nhập vào. Sau khi xử lý xong ở phía máy chủ, hệ thống trả về tệp PDF để bạn tải xuống và kiểm tra.

Mục tiêu: khai thác quá trình dựng tệp PDF để đọc thông tin chứa flag của riêng bạn từ tài nguyên nội bộ mà máy chủ có thể truy cập.

Tài khoản khởi đầu: `<tên đăng nhập>` / `<mật khẩu>` (lấy theo seed của lab).

Phạm vi: chỉ thử nghiệm trên ứng dụng ở trang lab này, không tấn công portal. Môi trường máy chủ của lab bị cô lập hoàn toàn và không thể gửi kết nối ra ngoài internet.
```

- **Ranh giới không viết trong `brief.md` nhóm này:** không ghi tên thư viện dựng PDF, không nêu địa chỉ IP, cổng hay đường dẫn dịch vụ nội bộ, không nhắc từ khoá SSRF trong đề bài.

### 3.4 Bài thi cuối chương 5 (`LAB-197`–`LAB-204`)

- **Điểm cần sửa so với bản nháp dễ gặp:** đề bài thi cuối chương cần nói thẳng hai quy tắc vận hành là chuỗi ba bước nối tiếp chấm tự động phía máy chủ và cơ chế không mở gợi ý theo `QĐ-09`. Nhờ đó người học không hiểu nhầm lỗi giao diện và chủ động ghi chép lại đầu ra của từng bước.
- **Mẫu chỉnh sửa đề xuất (`A210-B05`):**

```markdown
Đây là bài thi cuối chương 5 trên ứng dụng [Tên ứng dụng theo theme], phối hợp các kỹ năng về bề mặt API và xử lý tệp bạn đã thực hành trong chương. Hệ thống ghi nhận tiến trình của bạn qua ba bước nối tiếp ở phía máy chủ, mỗi bước tạo dữ kiện cho bước tiếp theo.

Mục tiêu: hoàn thành đủ ba bước theo đúng trình tự để thu được flag cuối cùng của riêng bạn. Các giá trị mục tiêu gắn với tài khoản của bạn và không dùng chéo với người học khác.

Tài khoản khởi đầu: `<tên đăng nhập>` / `<mật khẩu>` (lấy theo seed của bài thi cuối chương).

Phạm vi và quy tắc: chỉ thử nghiệm trên ứng dụng ở trang này, không tấn công portal và không cần kết nối ra internet. Theo quy ước của bài thi cuối chương, hệ thống không cung cấp gợi ý trong quá trình làm bài; lời giải chỉ mở sau khi bạn hoàn thành hoặc theo điều kiện mở khoá chung.
```

---

## 4. Khung chuẩn hoá gợi ý `L0`–`L4` cho Chương 5 (`CONVENTIONS.md` §6.3)

### 4.1 Ranh giới bắt buộc cho năm mức gợi ý

Mọi tệp `hints.md` của sáu lab hướng dẫn Chương 5 phải tách đúng năm tiêu đề `## L0` đến `## L4` để hàm `parseHints` trong `core/hints.ts` đọc chính xác. Theo `CONVENTIONS.md` §6.3, `L3` chứa payload, tên trường ẩn, tên tham số, đường dẫn nội bộ hoặc truy vấn mẫu là lỗi chặn merge.

- **`L0` (mở sẵn):** chỉ nêu nguyên lý chung của lớp lỗ hổng và nhắc liên kết tới bài nguyên lý tương ứng trong `docs/hoc-vien/chuong-05/`. Không nhắc tên ứng dụng, không gọi tên kỹ thuật khai thác cụ thể của lab đó.
- **`L1` (mở sẵn):** chỉ đúng vùng chức năng hoặc thao tác có thật trên giao diện vừa seed và nhắc quan sát yêu cầu/phản hồi tương ứng. Không nêu tên lỗ hổng và không nêu đường dẫn endpoint.
- **`L2` (mở sau điều kiện thời gian hoặc nộp sai):** đúng một câu hỏi dẫn duy nhất nối liền mạch với `L1`. Tuyệt đối không tự trả lời câu hỏi đó trong cùng đoạn văn.
- **`L3` (mở sau `L2` và ghi chú hợp lệ):** chỉ gồm tên kỹ thuật chuẩn và đúng một đường dẫn tài liệu ngoài uy tín. Đặt khoảng trắng sau URL trần và không gắn dấu chấm câu sát cuối URL để bộ hiển thị Markdown tách liên kết sạch.
- **`L4` (mở sau khi giải hoặc sau bảy ngày):** viết đủ sáu mục theo `CONVENTIONS.md` §6.4 gồm **Bối cảnh**, **Quan sát ban đầu**, **Suy luận**, **Khai thác**, **Vì sao lỗ hổng tồn tại**, **Cách vá**. Phần **Suy luận** phải giải thích rõ đường đi từ dấu hiệu quan sát tới giả thuyết, và không ghi cứng giá trị `flag` tĩnh.

### 4.2 Bảng khung chuẩn hoá `L0`–`L3` cho từng lab Chương 5

| Lab     | `L0` — Nguyên lý chung (không chi tiết lab)                                                                                                     | `L1` — Vùng chức năng cần nhìn (không nêu tên lỗ hổng)                                                                                              | `L2` — Một câu hỏi dẫn (không trả lời)                                                                                                               | `L3` — Tên kỹ thuật và một đường dẫn tài liệu ngoài (đặt khoảng trắng sau URL)                                                                                                                                                                                                 | Cấm tuyệt đối trong `L3`                                                                                                      |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Lab 5.1 | Bề mặt API thường chứa nhiều kiểu dữ liệu và thao tác hơn phần giao diện hiển thị. Xem lại bài `01` và `02` trong tài liệu Chương 5.            | Mở thẻ Network khi thực hiện thao tác tra cứu trên ứng dụng để xem cấu trúc yêu cầu dữ liệu gửi lên máy chủ và cách máy chủ phản hồi JSON.          | Dịch vụ dữ liệu này có đang cho phép người gọi tự hỏi danh sách toàn bộ kiểu dữ liệu và trường mà nó hỗ trợ hay không?                               | Kỹ thuật: kiểm thử cơ chế tự khám phá lược đồ GraphQL (GraphQL Introspection). Tài liệu: https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/12-API_Testing/01-Testing_GraphQL                                                  | Câu truy vấn `__schema` hay `__type` mẫu, đường dẫn `/graphql` cụ thể của lab, tên kiểu hoặc tên trường ẩn chứa `flag`.       |
| Lab 5.2 | Trong mô hình truy vấn đồ thị, kiểm tra quyền ở cửa vào chung không thay thế được kiểm tra quyền trên từng đối tượng và từng trường.            | Quan sát luồng lấy dữ liệu hồ sơ và các đối tượng liên kết trong thẻ Network, chú ý cách một đối tượng có thể trỏ sang thông tin liên quan khác.    | Khi bạn truy xuất cùng một nhóm dữ liệu thông qua một trường liên kết khác trên đồ thị, máy chủ có áp dụng lại đúng lớp kiểm tra quyền sở hữu không? | Kỹ thuật: lỗ hổng phân quyền ở tầng trường và hàm giải quyết trong GraphQL (Field-level Authorization). Tài liệu: https://cheatsheetseries.owasp.org/cheatsheets/GraphQL_Cheat_Sheet.html                                                                                      | Tên trường bị thiếu kiểm quyền, tên resolver, câu truy vấn GraphQL mẫu, ID đối tượng nạn nhân hoặc chuỗi khai thác từng bước. |
| Lab 5.3 | Bộ giới hạn tần suất đặt theo từng yêu cầu HTTP có thể bị vượt qua nếu một yêu cầu duy nhất cho phép thực thi nhiều thao tác bên trong.         | Theo dõi luồng chức năng có giới hạn số lần thử liên tiếp trên ứng dụng và quan sát máy chủ phản hồi như thế nào khi bạn gửi từng yêu cầu riêng lẻ. | Máy chủ đang đếm giới hạn theo số yêu cầu HTTP gửi tới, hay theo tổng số thao tác tra cứu được thực thi bên trong mỗi yêu cầu đó?                    | Kỹ thuật: gộp truy vấn và dùng bí danh trong GraphQL để vượt giới hạn tần suất (Query Batching / Aliasing). Tài liệu: https://owasp.org/API-Security/editions/2023/en/0xa4-unrestricted-resource-consumption/                                                                  | Mẫu mảng JSON batching, mẫu cú pháp bí danh lặp, danh sách giá trị cần dò, tên mutation/query hay ngưỡng giới hạn cụ thể.     |
| Lab 5.4 | Ghép trực tiếp tên tệp từ đầu vào người dùng vào đường dẫn thư mục mà không chuẩn hoá có thể cho phép đọc tài nguyên ngoài phạm vi định trước.  | Mở thẻ Network khi dùng chức năng tải hoặc xem tài liệu trên ứng dụng và chú ý cách yêu cầu truyền định danh tệp lên máy chủ.                       | Trước khi mở tệp trên hệ thống, máy chủ có chuẩn hoá đường dẫn thực và xác minh vị trí đích vẫn nằm trong thư mục cho phép hay không?                | Kỹ thuật: duyệt đường dẫn tệp (Path Traversal / Directory Traversal). Tài liệu: https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/05-Authorization_Testing/01-Testing_Directory_Traversal_File_Include                        | Chuỗi `../` hoặc chuỗi mã hoá nhiều tầng cụ thể, tên tham số query, đường dẫn tới tệp chứa `flag`, số cấp thư mục cần lùi.    |
| Lab 5.5 | Tiếp nhận tệp từ người dùng cần kiểm tra theo chiều sâu từ định dạng thực, tên lưu trữ cho đến cách lưu tách biệt và phục vụ tệp an toàn.       | Quan sát yêu cầu gửi tệp trong thẻ Network ở tính năng tải tệp lên và kiểm tra cách ứng dụng phản hồi cũng như đường dẫn truy cập tệp sau khi lưu.  | Máy chủ đang xác minh nội dung thực của tệp tải lên và giới hạn cách phục vụ tệp, hay chỉ kiểm tra dấu hiệu bề mặt do trình duyệt khai báo?          | Kỹ thuật: kiểm thử tải tệp độc hại và bỏ qua lớp kiểm tra tệp tải lên (Unrestricted File Upload). Tài liệu: https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/10-Business_Logic_Testing/09-Test_Upload_of_Malicious_Files     | Phần mở rộng giả mạo cụ thể, chuỗi magic bytes mẫu, header `Content-Type` cần sửa, nội dung tệp payload hay thư mục lưu tệp.  |
| Lab 5.6 | Khi máy chủ tự dựng tài liệu từ nội dung có chứa liên kết hoặc thẻ nhúng từ người dùng, chính máy chủ có thể trở thành điểm gửi yêu cầu nội bộ. | Quan sát biểu mẫu tạo tệp PDF và kiểm tra những trường dữ liệu nào bạn nhập vào được đưa thẳng vào nội dung hiển thị bên trong tệp PDF xuất ra.     | Bộ dựng PDF phía máy chủ xử lý phần dữ liệu nhập vào như văn bản thuần, hay có phân tích thẻ đánh dấu và tự tải tài nguyên tham chiếu từ máy chủ?    | Kỹ thuật: giả mạo yêu cầu phía máy chủ qua bộ dựng tài liệu (Server-Side Request Forgery). Tài liệu: https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/07-Input_Validation_Testing/19-Testing_for_Server-Side_Request_Forgery | Thẻ HTML/CSS cụ thể dùng để chèn, địa chỉ IP hoặc cổng dịch vụ nội bộ, đường dẫn endpoint nội bộ hay cú pháp payload mẫu.     |

### 4.3 Quy chuẩn riêng cho `L4` và bài thi cuối chương 5

- **Cấu trúc `L4` cho `Lab 5.1` đến `Lab 5.6`:** mỗi mục `## L4` phải trình bày rõ sáu phần theo §6.4 (**Bối cảnh**, **Quan sát ban đầu**, **Suy luận**, **Khai thác**, **Vì sao lỗ hổng tồn tại**, **Cách vá**). Trong phần **Cách vá**, mô tả đúng cơ chế bị tắt ở dòng `VULN(` và đối chiếu với bài `05-cach-phong-tranh.md` (`LAB-166`).
- **Quy chuẩn cho bài thi cuối chương (`LAB-197`–`LAB-204`):** theo `QĐ-09`, bài thi cuối chương không cung cấp gợi ý `L1`–`L3` trong lúc làm bài. Tệp lời giải (`writeup.md`, `LAB-204`) chỉ mở theo điều kiện hoàn thành và phải tách rõ suy luận nối liền ba bước (bước một dẫn sang bước hai, bước hai dẫn sang bước ba) kèm lý do không thể bỏ qua bước nào ở phía máy chủ.

---

## 5. Checklist kiểm duyệt PR cho `brief.md` và `hints.md` Chương 5

Người biên soạn và người duyệt dùng danh sách dưới đây cho từng PR bổ sung hoặc chỉnh sửa nội dung Chương 5. Một mục bị lỗi thuộc nhóm ranh giới gợi ý hoặc an toàn là lỗi chặn merge.

### 5.1 Ranh giới gợi ý và chống lộ lời giải (`CONVENTIONS.md` §6.3, `LAB-207`)

- [ ] `L0` chỉ nói nguyên lý chung của lớp lỗ hổng, không nhắc tên lab, tên chức năng đặc thù hay chi tiết riêng của bài.
- [ ] `L1` khớp chính xác tên nút bấm, nhãn biểu mẫu và luồng yêu cầu trên ứng dụng vừa seed, không nêu tên lỗ hổng và không nêu đường dẫn endpoint.
- [ ] `L2` là đúng một câu hỏi dẫn duy nhất, nối trực tiếp với `L1` và không tự tiết lộ câu trả lời.
- [ ] `L3` chỉ có tên kỹ thuật và một đường dẫn tài liệu ngoài hợp lệ; không có payload, truy vấn GraphQL mẫu, tên trường ẩn, tên tham số, chuỗi `../`, header giả mạo hay danh sách bước khai thác.
- [ ] `L4` đủ sáu phần theo `CONVENTIONS.md` §6.4, phần **Suy luận** chi tiết hơn phần **Khai thác**, và không ghi cứng giá trị `flag`.
- [ ] Bài thi cuối chương không khai báo gợi ý mở sớm vi phạm `QĐ-09` và `lab.yaml` có `mode: 'capstone'` không khai báo `tags`.

### 5.2 Khớp kiến trúc, vận hành và an toàn lab (`CONVENTIONS.md` §6.1, `LAB-206`, `LAB-208`)

- [ ] `brief.md` khớp đúng tài khoản seed, phạm vi không tấn công portal và cô lập dữ liệu theo `uid`.
- [ ] `brief.md` của `Lab 5.5` nêu rõ nút **Làm lại từ đầu** dọn sạch tệp đã tải lên; nếu là Class B thì có câu giải thích về phiên container riêng có thời hạn.
- [ ] `brief.md` của `Lab 5.6` nêu rõ máy chủ lab bị cô lập, không kết nối ra ngoài internet.
- [ ] Không có chuỗi `flag`, secret hay thông tin nội bộ hạ tầng bị lọt vào `brief.md`, `hints.md` hay `writeup.md`.

### 5.3 Ngôn ngữ, định dạng và cổng kiểm tra tự động (`CONVENTIONS.md` §7, §9.3)

- [ ] Giọng văn trung tính, xưng hô **bạn**, không xưng "chúng tôi", không dùng dấu chấm than.
- [ ] Câu ngắn, mỗi đoạn văn tối đa ba câu; số dưới mười trong câu văn viết bằng chữ.
- [ ] Đúng bảng thuật ngữ §7.7: `lab`, `flag`, `gợi ý`, `bài thi cuối chương`, `người học`, `giảng viên`.
- [ ] Tệp `hints.md` có đủ năm tiêu đề `## L0` đến `## L4`; mọi URL trần có khoảng trắng sau URL và không gắn dấu chấm câu sát cuối URL.
- [ ] Đã chạy và qua sạch: `npx prettier --check`, `npx tsx cli/lab.ts lint`, `npm run typecheck`, `npm run test` và `npm run verify`.

---

## 6. Quy trình nạp log `L3` và cập nhật sau dạy thử thật (`LAB-209`)

Tài liệu này là bước chuẩn bị nền trước dạy thử. Ngay khi `LAB-209` kết thúc, nhóm nội dung thực hiện quy trình bốn bước dưới đây để thay thế các giả thuyết tiền dạy thử bằng bằng chứng thật từ người học.

### 6.1 Nguồn trích xuất và làm sạch dữ liệu (`CONVENTIONS.md` §8.3)

1. **Trích xuất dữ liệu:** gom toàn bộ bản ghi thuộc nhóm `Lab 5.1` đến `Lab 5.6` từ collection `hint_notes` cùng số liệu `activeMinutes`, `wrongSubmits` tại thời điểm mở `L3`, và ghi chép quan sát của người hướng dẫn cho bài thi cuối chương.
2. **Ẩn danh và làm sạch trước khi phân tích:** thay mã tài khoản người học bằng mã ẩn danh `P01`, `P02` theo thứ tự. Xoá sạch mọi chuỗi `flag`, cookie, token xác thực, bí mật hoặc tên miền cá nhân trước khi đưa vào báo cáo tổng hợp.
3. **Gắn mã phân loại:** đối chiếu từng ghi chú với bảng mã ở mục 6.2; một ghi chú có thể gắn tối đa hai mã nếu người học vướng đồng thời cả giao thức lẫn đề bài.
4. **Quyết định hành động và chạy lại kiểm chứng:** áp dụng ngưỡng ở mục 6.3 để chỉnh sửa trực tiếp `brief.md` hoặc `hints.md`, sau đó bàn giao cho `LAB-211` chạy lại toàn bộ bộ kiểm Chương 5.

### 6.2 Bảng mã phân loại chuẩn hoá cho log `L3` Chương 5

| Mã phân loại  | Nhóm vấn đề                                           | Dấu hiệu nhận diện trong ghi chú `L3` hoặc quan sát trực tiếp                             | Đầu mối xử lý                      |
| ------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------- |
| `API-SURF`    | Không tìm ra bề mặt API ngoài giao diện               | Chỉ thử các nút trên màn hình hoặc quét đường dẫn sang portal                             | Sửa `brief.md` và `L1`             |
| `GQL-PROTO`   | Sai định dạng yêu cầu GraphQL                         | Gửi sai `POST`/JSON hoặc nhầm phản hồi 200 chứa `errors` là hợp lệ                        | Sửa `L1` và bổ sung ví dụ nền `L0` |
| `GQL-AUTH`    | Nhầm phân quyền tầng trường với tầng endpoint         | Dừng ở truy vấn gốc bị chặn mà không xét trường liên kết trên đồ thị                      | Sửa `L0`, `L2` của `Lab 5.2`       |
| `GQL-BATCH`   | Nhầm gửi lặp yêu cầu rời với gộp truy vấn             | Thử gửi lặp nhiều yêu cầu HTTP riêng lẻ rồi bế tắc trước bộ giới hạn tần suất             | Sửa `L2` của `Lab 5.3`             |
| `FILE-PATH`   | Nhầm đường dẫn tương đối và chuẩn hoá đường dẫn       | Chỉ đoán tên tệp trong thư mục công khai hoặc nhầm điểm gốc của đường dẫn                 | Sửa `brief.md` và `L2` (`Lab 5.4`) |
| `FILE-UP`     | Nhầm đuôi tệp, tiêu đề MIME và nội dung thực          | Chỉ đổi đuôi tệp hoặc chỉ sửa tiêu đề mà không xét cách máy chủ lưu và phục vụ tệp        | Sửa `brief.md` và `L1`–`L2` (5.5)  |
| `PDF-SSRF`    | Nhầm phía phát yêu cầu hoặc thử gọi ra internet       | Chèn địa chỉ dịch vụ công cộng ngoài internet hoặc tưởng trình duyệt tự tải tài nguyên    | Sửa `brief.md` và `L1`–`L2` (5.6)  |
| `CAP-CHAIN`   | Vướng chuỗi ba bước hoặc quy tắc bài thi cuối chương  | Tìm gợi ý `L1`–`L3`, cố nhảy bước hoặc bỏ qua dữ kiện từ bước trước                       | Sửa `brief.md` bài thi cuối chương |
| `PLAT-RESET`  | Hiểu sai nút **Làm lại từ đầu** hoặc vòng đời Class B | Ngại dọn tệp rác vì sợ mất tiến độ portal, hoặc bất ngờ khi container hết hạn             | Sửa ghi chú vận hành ở `brief.md`  |
| `PLAT-TENANT` | Dùng nhầm giá trị chỉ đích của tài khoản khác         | Dùng lại ID, tên tệp hay đường dẫn mượn từ máy khác rồi báo xác minh thất bại             | Sửa ghi chú cô lập ở `brief.md`    |
| `HINT-VAGUE`  | Gợi ý `L0`–`L2` mơ hồ hoặc lệch nhãn giao diện        | Đã đọc `L1`/`L2` nhưng không xác định được đúng luồng chức năng cần quan sát              | Sửa `hints.md`                     |
| `HINT-SPOIL`  | Gợi ý lộ sớm hoặc vi phạm ranh giới `L3`              | Giải ngay không cần suy luận sau `L0`/`L1`, hoặc `L3` lọt tên trường, tham số hay payload | Sửa `hints.md` ngay (`LAB-207`)    |
| `TECH-GAP`    | Thiếu thao tác công cụ HTTP cơ bản                    | Hiểu đúng nguyên lý nhưng chưa quen xem Network hoặc sửa yêu cầu JSON/multipart           | Bổ sung tài liệu nền chung         |

### 6.3 Tiêu chí kích hoạt sửa đổi sau dạy thử thật

- **Sửa ngay `brief.md` hoặc `hints.md`:** một mã hiểu sai lặp lại từ hai người học trở lên trên cùng một lab, hoặc khiến một người học bế tắc quá 15 phút vì câu chữ mơ hồ, lệch tên nút giao diện hay thiếu ghi chú cô lập mạng.
- **Chuyển xử lý kỹ thuật (BE/SEC và `LAB-211`):** thao tác **Làm lại từ đầu** không dọn sạch tệp rác (`LAB-208`), bộ sinh PDF hoạt động thiếu ổn định, hoặc xuất hiện đường tắt bỏ qua bước trong bài thi cuối chương.
- **Chỉ theo dõi hoặc chuyển tài liệu chung:** lỗi `TECH-GAP` xuất hiện đơn lẻ ở một người học thì gom vào hướng dẫn công cụ nền chung để giữ `brief.md` ngắn gọn.

### 6.4 Biểu mẫu tổng hợp chờ dữ liệu thật từ `LAB-209`

> Bảng dưới đây đang ở trạng thái chờ dữ liệu thật từ đợt dạy thử `LAB-209`. Hiện chưa có số liệu người học thật. Dòng đầu tiên chỉ minh hoạ định dạng cột và sẽ được xoá khi nhập log thực tế.

| Mã ghi nhận       | Hạng mục            | Mã người học (ẩn danh) | Phút hoạt động lúc mở `L3` | Lần nộp sai lúc mở `L3` | Mã phân loại | Tóm tắt hiểu sai từ ghi chú `L3` (đã làm sạch dữ liệu nhạy cảm)  | Hành động áp dụng      |
| ----------------- | ------------------- | ---------------------- | -------------------------- | ----------------------- | ------------ | ---------------------------------------------------------------- | ---------------------- |
| _(Mẫu định dạng)_ | Lab 5.2             | `P00`                  | `—`                        | `—`                     | `GQL-AUTH`   | _(Điền tóm tắt ghi chú `L3` thật, đã xoá `flag`, token, cookie)_ | `A210-B01`, `A210-H02` |
| _(Chờ dạy thử)_   | Lab 5.1             | `—`                    | `—`                        | `—`                     | `—`          | Chưa phát sinh dữ liệu `LAB-209`                                 | —                      |
| _(Chờ dạy thử)_   | Lab 5.2             | `—`                    | `—`                        | `—`                     | `—`          | Chưa phát sinh dữ liệu `LAB-209`                                 | —                      |
| _(Chờ dạy thử)_   | Lab 5.3             | `—`                    | `—`                        | `—`                     | `—`          | Chưa phát sinh dữ liệu `LAB-209`                                 | —                      |
| _(Chờ dạy thử)_   | Lab 5.4             | `—`                    | `—`                        | `—`                     | `—`          | Chưa phát sinh dữ liệu `LAB-209`                                 | —                      |
| _(Chờ dạy thử)_   | Lab 5.5             | `—`                    | `—`                        | `—`                     | `—`          | Chưa phát sinh dữ liệu `LAB-209`                                 | —                      |
| _(Chờ dạy thử)_   | Lab 5.6             | `—`                    | `—`                        | `—`                     | `—`          | Chưa phát sinh dữ liệu `LAB-209`                                 | —                      |
| _(Chờ dạy thử)_   | Bài thi cuối chương | `—`                    | `Không áp dụng`            | `—`                     | `—`          | Chưa phát sinh ghi chép quan sát `LAB-209` (`QĐ-09` không `L3`)  | —                      |
