# Rà soát và hiệu chỉnh đề bài, gợi ý Chương 3 (Bản tiền dạy thử)

- **Mã task:** `LAB-111` (tiếp nối đầu vào `LAB-110`, bàn giao kiểm chứng sang `LAB-112`)
- **Phạm vi:** mục `22.2 Chương 3 — Lỗi phía server` trong `BACKLOG-FULL.md` (toàn bộ Class B)
- **Quyết định liên quan:** `QĐ-02`, `QĐ-04`, `QĐ-05`, `QĐ-09`, `QĐ-10` trong `CONVENTIONS.md`
- **Trạng thái dữ liệu:** Bản rà soát và bộ khung hiệu chỉnh tiền dạy thử. Các thư mục `labs/ch03-*` chưa được dựng trên nhánh nền và đợt dạy thử với người học bên ngoài (`LAB-110`) chưa diễn ra nên tài liệu **không** chứa số liệu người học thật và **không** giả lập ghi chú `L3`.

---

## 1. Bối cảnh, phạm vi và giới hạn

Tài liệu này chốt các điểm dễ gây hiểu sai đặc thù của Chương 3 trước khi xuất bản lab và trước khi chạy đợt dạy thử `LAB-110`. Nội dung cung cấp mẫu chỉnh sửa `brief.md`, khung chuẩn hoá `hints.md` năm mức `L0`–`L4`, danh mục kiểm duyệt PR và quy trình nạp nhật ký ghi chú `L3` thực tế.

Mọi nhận định bên dưới dựa trên tài liệu thiết kế và cơ chế nền tảng đang chạy trong kho mã. Khi làn phát triển dựng xong `labs/ch03-*` và có nhật ký thật từ `LAB-110`, tài liệu này đóng vai trò khung áp dụng trực tiếp mà không phải thiết kế lại từ đầu.

### 1.1 Nguồn đã đối chiếu

- Đặc tả Chương 3 trong backlog: mục `22.2 Chương 3 — Lỗi phía server` (`LAB-056` đến `LAB-112`) trong `BACKLOG-FULL.md`.
- Đề cương nguyên lý Chương 3 (`LAB-056`): `docs/hoc-vien/chuong-03/00-de-cuong.md` trên nhánh `feat/LAB-056-de-cuong-nguyen-ly-chuong-3` (bảy bài từ `01` đến `07`).
- Cơ chế hạ tầng Class B và hệ thống gợi ý: `apps/orchestrator/index.ts`, `core/hints.ts`, `cli/lab-hints-lint.ts`, `docs/HINTS-SYSTEM.md`, `docs/ARCHITECTURE-EXTENDED.md`, `docs/INVARIANTS.md`.
- Quy ước viết nội dung và kiểm duyệt: `CONVENTIONS.md` (§6.3, §6.4, §6.5, §7, §8.3, §9.3).

### 1.2 Những việc không làm và lý do

- **Không bịa số liệu người học hay trích dẫn ghi chú `L3` giả:** đợt dạy thử `LAB-110` chưa chạy nên mọi con số định lượng lúc này đều thiếu căn cứ và sẽ làm lệch quyết định sửa đề.
- **Không tự tạo thư mục `labs/ch03-*` hay mã gài lỗ hổng:** phạm vi của `LAB-111` là rà soát và hiệu chỉnh đề bài cùng gợi ý; mã ứng dụng và bộ kiểm thuộc các task `LAB-065` đến `LAB-103`.
- **Không chỉnh sửa `core/` hay `apps/portal/`:** quy tắc mở khoá `L0`–`L4` và giao diện portal phải giữ nguyên để không làm lệch hợp đồng hệ thống.
- **Không chèn payload, chuỗi vượt lọc hay tên đường dẫn nội bộ cụ thể:** giữ ranh giới nghiêm theo `CONVENTIONS.md` §6.3 để tài liệu an toàn khi đối chiếu nội bộ và không làm lộ lời giải.

---

## 2. Hiện trạng Chương 3 và đặc thù môi trường Class B

Chương 3 bao gồm sáu lab chuyên đề và một bài thi cuối chương nối tiếp ba bước. Toàn bộ các lab trong chương thuộc Class B, mỗi phiên người học chạy trong một container cách ly riêng biệt thay vì dùng chung kho đa người thuê như Class A.

| Hạng mục            | Mã task backlog     | Trọng tâm kỹ thuật theo đặc tả            | Bài nguyên lý `L0` liên kết           |
| ------------------- | ------------------- | ----------------------------------------- | ------------------------------------- |
| Lab 3.1             | `LAB-065`–`LAB-069` | Tiêm vào truy vấn kho quan hệ (SQL)       | `01`, `02` trong `chuong-03/`         |
| Lab 3.2             | `LAB-070`–`LAB-074` | Tiêm vào truy vấn kho phi quan hệ (NoSQL) | `01`, `02` trong `chuong-03/`         |
| Lab 3.3             | `LAB-075`–`LAB-079` | Tiêm vào template phía máy chủ (SSTI)     | `01`, `03` trong `chuong-03/`         |
| Lab 3.4             | `LAB-080`–`LAB-085` | Tiêm vào lệnh hệ thống (OS Command)       | `01`, `04` trong `chuong-03/`         |
| Lab 3.5             | `LAB-086`–`LAB-091` | Yêu cầu phía máy chủ có bộ lọc (SSRF)     | `05` trong `chuong-03/`               |
| Lab 3.6             | `LAB-092`–`LAB-096` | Giải tuần tự hoá không an toàn            | `06` trong `chuong-03/`               |
| Bài thi cuối chương | `LAB-097`–`LAB-104` | Chuỗi ba bước liên hoàn, chấm bước server | Tổng hợp `01`–`07` trong `chuong-03/` |

### Đặc thù Class B ảnh hưởng trực tiếp tới đề bài và gợi ý

Khác với hai chương đầu dùng môi trường Class A ổn định lâu dài, mọi phiên Chương 3 đều có vòng đời ngắn và tường lửa chặt theo `apps/orchestrator/index.ts` và `docs/INVARIANTS.md`.

- **TTL ngắn và gia hạn có trần:** mỗi container mặc định sống `30 phút`, cho phép gia hạn thêm `15 phút` mỗi lần và tối đa ba lần trước khi bị thu hồi tự động.
- **Hàng đợi cấp phát:** khi hệ thống đạt giới hạn phiên chạy song song (`maxConcurrent`), yêu cầu mở lab sẽ vào hàng đợi và hiển thị ước lượng thời gian chờ.
- **Chặn kết nối ra internet hoàn toàn:** container không thể mở kết nối ra máy chủ ngoài, không gọi được dịch vụ bên thứ ba và không gửi dữ liệu ngoài băng (out-of-band) ra máy cá nhân.
- **Không có dịch vụ metadata đám mây ngoài phạm vi lab:** mọi mục tiêu cần truy cập đều nằm ngay bên trong container hoặc mạng cô lập dựng riêng cho phiên đó.
- **Cô lập tuyệt đối với máy chủ nền và người học khác:** người học không thể đọc tài nguyên của container khác; `flag` được cấp riêng cho từng phiên qua biến môi trường hoặc hàm suy, không lưu trong ảnh container hay kho mã.

---

## 3. Tổng hợp các chỗ hiểu sai lặp lại đặc thù Chương 3 (tiền dạy thử)

Danh sách dưới đây tổng hợp các hiểu sai có xác suất lặp lại cao nhất khi người học chuyển từ lỗi phân quyền và phiên ở hai chương đầu sang lỗi phía máy chủ trên môi trường Class B. Mỗi hiểu sai gắn sẵn mã phân loại để đối chiếu đồng bộ khi nạp nhật ký `LAB-110`.

### 3.1 Hiểu sai về môi trường Class B và vòng đời phiên (`CLS-B-ENV`, `CLS-B-TTL`)

- **Cố mở kết nối ngược hoặc gửi dữ liệu ra máy chủ ngoài (`CLS-B-ENV`):** người học quen thực hành trên nền tảng có VPN hoặc máy chủ công cộng thường thử gọi về máy cá nhân khi gặp SSTI, tiêm lệnh hoặc SSRF. Vì container Class B chặn egress hoàn toàn, mọi thử nghiệm ra ngoài đều hết thời gian chờ và dễ bị hiểu nhầm là ứng dụng không có lỗ hổng.
- **Tìm dịch vụ metadata đám mây ngoài phạm vi hoặc quét máy chủ nền (`CLS-B-ENV`):** khi thấy lỗ hổng phía máy chủ, người học dễ thử gọi các địa chỉ siêu dữ liệu của nhà cung cấp đám mây công cộng thay vì quan sát cấu trúc nội bộ của chính lab.
- **Hoang mang khi container hết TTL hoặc cần khởi tạo lại (`CLS-B-TTL`):** người học sợ mất toàn bộ tiến độ trên portal nếu bấm gia hạn muộn hoặc khởi tạo lại phiên mới. Thực tế, tiến độ nộp `flag`, thời gian hoạt động và ghi chú nằm ở portal, không mất khi tạo lại container.

### 3.2 Tiêm vào truy vấn kho quan hệ — Lab 3.1 (`INJ-SQL`)

- **Rải danh sách chuỗi tiêm mẫu một cách mù quáng:** người học hay dán hàng loạt chuỗi lấy trên mạng mà không đọc phản hồi để hiểu vị trí dữ liệu đang nằm trong câu truy vấn. Cách làm này nhanh chóng đụng giới hạn tần suất ở proxy mà không rút ra được suy luận.
- **Nhầm lỗi kiểm tra định dạng bình thường với bộ lọc bảo vệ:** nhiều chỗ trong ứng dụng chỉ kiểm tra kiểu dữ liệu đầu vào hợp lệ, không phải điểm gài lỗ hổng. Không phân biệt hai vùng này khiến người học bám nhầm vào chức năng an toàn.
- **Tìm sai mục tiêu dữ liệu:** một số người học cố chỉnh sửa bản ghi hoặc tìm dữ liệu của người học khác thay vì xác định đúng vùng dữ liệu mục tiêu được gieo sẵn trong phiên của chính mình.

### 3.3 Tiêm vào truy vấn kho phi quan hệ — Lab 3.2 (`INJ-NOSQL`)

- **Áp nguyên tư duy nối chuỗi văn bản của SQL sang kho phi quan hệ:** người học thử các ký tự ngắt chuỗi văn bản quen thuộc, thấy ứng dụng không báo lỗi cú pháp liền kết luận chức năng đó an toàn.
- **Bỏ qua cấu trúc đối tượng của dữ liệu đầu vào:** ở kho phi quan hệ, điểm mất ranh giới thường xuất hiện khi ứng dụng nhận trực tiếp cấu trúc đối tượng từ thân yêu cầu hoặc tham số truy vấn mà không ép về giá trị vô hướng.
- **Hiểu nhầm kho phi quan hệ miễn nhiễm tiêm dữ liệu:** người học rời bỏ giả thuyết tiêm truy vấn và quay sang dò lỗi phân quyền hay phiên đăng nhập của hai chương trước.

### 3.4 Tiêm vào template phía máy chủ — Lab 3.3 (`INJ-SSTI`)

- **Nhầm SSTI với XSS phía trình duyệt:** người học nhập thẻ HTML hoặc mã kịch bản trình duyệt, thấy giao diện tự thoát ký tự liền bỏ qua chức năng đó. Họ chưa tách bạch bước máy chủ dựng nội dung trước khi trả phản hồi với bước trình duyệt hiển thị HTML.
- **Không phân biệt biến dữ liệu với khung mẫu:** người học không kiểm chứng xem đầu vào của mình đang đi vào biến đặt chỗ cố định hay bị ghép trực tiếp vào mã nguồn mẫu trước lúc biên dịch.
- **Tìm kết quả qua kênh ngoài băng:** sau khi nghi ngờ có đánh giá biểu thức phía máy chủ, người học thử gọi mạng ra ngoài thay vì tìm cách quan sát kết quả ngay trong nội dung máy chủ trả về.

### 3.5 Tiêm vào lệnh hệ thống trên container Class B — Lab 3.4 (`INJ-CMD`)

- **Mặc định cần phiên điều khiển tương tác qua internet:** thói quen mở kết nối ngược làm người học tắc hoàn toàn trên môi trường chặn egress. Đề bài cần nói rõ mọi kết quả cần quan sát đều nằm ngay trong phạm vi ứng dụng và phiên container.
- **Thử thoát container hoặc dò tài nguyên máy chủ nền:** đây là lab rủi ro cao nhất toàn dự án (`LAB-080`, `LAB-083`). Người học chưa nắm ranh giới dễ mất thời gian thử kiểm tra tài nguyên ngoài container dù toàn bộ đường ra đã bị chặn và kiểm chứng tự động.
- **Bỏ qua khác biệt giữa luồng xuất chuẩn và luồng báo lỗi:** khi ứng dụng chỉ trả về một phần kết quả hoặc mã trạng thái đơn giản, người học dễ tưởng đầu vào không được chạy trong khi lệnh đã thực thi nhưng kết quả không hiện ra giao diện.

### 3.6 Yêu cầu phía máy chủ có bộ lọc — Lab 3.5 (`SSRF-SCOPE`, `SSRF-FILTER`)

- **Gọi địa chỉ công cộng bên ngoài để thử SSRF (`SSRF-SCOPE`):** container không có đường ra internet nên mọi thử nghiệm trỏ tới tên miền công cộng đều thất bại ngay ở tầng mạng. Người học cần hiểu mục tiêu là dịch vụ nội bộ dựng cùng phiên (`LAB-087`), chỉ truy cập được từ phía máy chủ của chính phiên đó.
- **Dừng lại ngay khi thấy bộ lọc từ chối (`SSRF-FILTER`):** thấy thông báo từ chối địa chỉ cục bộ ở lần thử đầu, người học dễ nghĩ chức năng đã chặn kín và chuyển hướng tìm lỗi khác.
- **Chưa tách bước kiểm tra chuỗi với bước mở kết nối:** người học thường chỉ nhìn chuỗi đầu vào mà bỏ qua bốn khoảng hở nguyên lý đã dạy ở bài `05` (biểu diễn địa chỉ, khác biệt bộ phân tích, chuyển hướng và phân giải tên miền).

### 3.7 Giải tuần tự hoá không an toàn — Lab 3.6 (`DESER-FORMAT`)

- **Nhầm chuỗi mã hoá trạng thái với token đăng nhập của Chương 2:** thấy chuỗi dữ liệu đóng gói dạng văn bản mã hoá, người học cố kiểm tra chữ ký theo kiểu JWT hoặc sửa từng ký tự ngẫu nhiên rồi báo lỗi định dạng.
- **Không nhận ra sự khác biệt giữa dữ liệu thuần tuý và đối tượng có hành vi:** người học chỉ chỉnh sửa giá trị hiển thị bên ngoài mà không phân tích cách máy chủ khôi phục cấu trúc đối tượng từ nguồn không tin cậy.
- **Dùng công cụ sinh dữ liệu lệch hệ sinh thái:** thử chuỗi tuần tự hoá của ngôn ngữ hoặc thư viện khác làm máy chủ từ chối ngay ở bước phân tích cú pháp, gây tốn thời gian không cần thiết.

### 3.8 Bài thi cuối chương 3 (`CAP-CHAIN`)

- **Cố bỏ qua bước trung gian:** thiết kế `LAB-097` và `LAB-101` bảo đảm không thể nhảy cóc sang bước cuối và mọi bước đều được chấm ở phía máy chủ. Người học đi tắt dễ tưởng hệ thống lỗi khi không nhận được `flag`.
- **Chờ mở gợi ý `L1`–`L3` như lab chuyên đề:** theo `QĐ-09`, bài thi cuối chương không có gợi ý theo mức, chỉ mở lời giải sau khi giải xong (`LAB-104`).
- **Nhầm lẫn tác động của TTL lên tiến độ bước:** khi container hết hạn giữa chừng, người học cần biết rõ các bước đã được máy chủ ghi nhận vào tiến độ hay cần lặp lại trạng thái nào bên trong container mới.

---

## 4. Mẫu chỉnh sửa `brief.md` chuẩn hoá cho Chương 3

Đề bài (`brief.md`) chỉ đặt bối cảnh, mục tiêu, ranh giới hạ tầng Class B và cách nhận diện kết quả. Đề bài tuyệt đối không nêu tên lỗ hổng, không chỉ đích danh điểm gài và không dẫn dắt từng bước khai thác.

### 4.1 Khung năm phần bắt buộc cho mọi `brief.md` Chương 3

1. **Bối cảnh và mục tiêu:** hai đến ba câu nêu ngắn gọn ứng dụng làm gì, vai trò của người học là gì và thông tin mục tiêu cần lấy để có `flag`.
2. **Điểm bắt đầu:** thông tin tài khoản mẫu (nếu có) và ghi chú ngắn rằng mỗi phiên chạy độc lập cho riêng người học.
3. **Đặc thù môi trường Class B:** nêu rõ phiên có thời hạn `30 phút` (có thể gia hạn tối đa ba lần, mỗi lần `15 phút`), không có kết nối internet ra ngoài và không có dịch vụ đám mây ngoài phạm vi lab.
4. **Phạm vi và ranh giới:** chỉ kiểm thử ứng dụng trong tên miền lab được cấp; không tấn công portal, không quét máy chủ nền và không thử chạm vào phiên của người học khác.
5. **Định dạng `flag` và khởi tạo lại:** nêu rõ định dạng `FLAG{...}` gắn riêng với tài khoản hiện tại và giải thích việc khởi tạo lại phiên chỉ làm mới container, không xoá tiến độ đã ghi trên portal.

### 4.2 Bảng đối chiếu Trước -> Sau cho các chỗ dễ gây hiểu sai

| Điểm dễ gây hiểu sai           | Câu chữ cần tránh (Trước)                            | Câu chữ chuẩn thay thế (Sau)                                                                                                                                                          |
| ------------------------------ | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Phạm vi mạng Class B           | "Phạm vi: chỉ ứng dụng ở trang lab."                 | "Phiên chạy trong container cách ly, không có kết nối internet ra ngoài và không có dịch vụ metadata đám mây. Mục tiêu nằm gọn trong phạm vi phiên này."                              |
| Vòng đời TTL và gia hạn        | Không nhắc thời hạn container hoặc nói chung chung.  | "Mỗi phiên mặc định hoạt động 30 phút và có thể gia hạn thêm 15 phút (tối đa ba lần). Nếu phiên hết hạn, bạn mở lại phiên mới mà không mất tiến độ trên portal."                      |
| Mục tiêu của lab SSRF          | "Khai thác chức năng tải URL để đọc dịch vụ nội bộ." | "Ứng dụng cung cấp chức năng lấy tài nguyên theo địa chỉ người dùng nhập. Mục tiêu của bạn là đọc được thông tin nội bộ chỉ dành cho chính hệ thống trong cùng phiên."                |
| Mục tiêu của lab lệnh hệ thống | "Thực thi lệnh trên máy chủ để đọc flag."            | "Ứng dụng xử lý một số tác vụ hệ thống theo tham số bạn gửi lên. Mục tiêu của bạn là đọc được chuỗi `FLAG{...}` nằm trong phạm vi phiên hiện tại mà không cần kết nối ra internet."   |
| Bài thi cuối chương            | "Hoàn thành chuỗi ba bước để lấy flag."              | "Bài thi gồm ba chặng nối tiếp và máy chủ tự ghi nhận từng chặng khi bạn hoàn thành đúng điều kiện. Bài thi cuối chương không có gợi ý theo mức; lời giải mở sau khi bạn hoàn thành." |

### 4.3 Mẫu khối `brief.md` cho từng nhóm lab Chương 3

Các mẫu dưới đây dùng làm khuôn chuẩn khi làn phát triển hoàn thiện `labs/ch03-*/brief.md`. Chỗ trong ngoặc nhọn `<...>` là phần mô tả nghiệp vụ riêng của từng ứng dụng mà người viết điền sau khi mã nguồn lab ổn định.

#### Mẫu A · Nhóm tiêm truy vấn dữ liệu (Lab 3.1 và Lab 3.2)

```markdown
<Tên ứng dụng> là hệ thống <mô tả nghiệp vụ ngắn trong một câu>. Bạn được cấp một tài khoản thông thường để tra cứu dữ liệu thuộc phạm vi cho phép. Mục tiêu của bạn là đọc được bản ghi nhạy cảm có chứa `flag` riêng của bạn trong hệ thống.

Tài khoản mẫu của bạn: `<username>` / `<password>`

Môi trường phiên: lab chạy trong container cách ly riêng cho phiên hiện tại với thời hạn mặc định 30 phút (gia hạn tối đa ba lần, mỗi lần 15 phút). Nếu cần làm sạch trạng thái, bạn có thể khởi tạo lại phiên mới mà không ảnh hưởng đến tiến độ đã lưu trên portal.

Phạm vi: chỉ thao tác trên ứng dụng tại địa chỉ lab được cấp, không tấn công portal hay tài nguyên ngoài phiên. Chuỗi mục tiêu có định dạng `FLAG{...}` và gắn riêng với tài khoản của bạn.
```

#### Mẫu B · Nhóm tiêm vào template phía máy chủ (Lab 3.3)

```markdown
<Tên ứng dụng> cho phép người dùng tạo và xem trước <loại tài liệu hoặc nội dung hiển thị> theo thông tin nhập vào. Mục tiêu của bạn là khai thác cách máy chủ xử lý nội dung hiển thị để thu được `flag` của phiên hiện tại.

Tài khoản mẫu của bạn: `<username>` / `<password>` (bỏ dòng này nếu lab không yêu cầu đăng nhập)

Môi trường phiên: lab chạy trong container cách ly có thời hạn 30 phút (gia hạn tối đa ba lần, mỗi lần 15 phút) và không có kết nối internet ra ngoài. Bạn không cần mở kết nối về máy cá nhân; mọi kết quả cần quan sát đều nằm trong phạm vi phản hồi của phiên lab.

Phạm vi: chỉ kiểm thử ứng dụng ở trang lab, không tấn công portal hay máy chủ nền. Chuỗi mục tiêu có định dạng `FLAG{...}` và thuộc riêng tài khoản của bạn.
```

#### Mẫu C · Nhóm tiêm vào lệnh hệ thống trên Class B (Lab 3.4)

```markdown
<Tên ứng dụng> cung cấp tiện ích <mô tả chức năng xử lý tác vụ hệ thống trung tính>. Mục tiêu của bạn là thu được chuỗi `FLAG{...}` đặt trong phạm vi phiên container của chính bạn.

Tài khoản mẫu của bạn: `<username>` / `<password>`

Môi trường phiên: đây là môi trường container cách ly có thời hạn 30 phút (gia hạn tối đa ba lần, mỗi lần 15 phút). Container bị chặn hoàn toàn kết nối ra internet, không có dịch vụ metadata đám mây và tách biệt tuyệt đối với máy chủ nền cũng như phiên của người học khác.

Phạm vi: chỉ làm việc bên trong ứng dụng lab được cấp; mọi kết quả đều đọc được trực tiếp qua phiên hiện tại mà không cần kênh kết nối ngoài. Khởi tạo lại phiên không làm mất tiến độ trên portal.
```

#### Mẫu D · Nhóm yêu cầu phía máy chủ có bộ lọc (Lab 3.5)

```markdown
<Tên ứng dụng> cho phép bạn gửi một địa chỉ tài nguyên để máy chủ tải dữ liệu thay mặt người dùng. Cùng mạng cô lập với phiên này có một dịch vụ nội bộ chỉ phục vụ riêng cho máy chủ ứng dụng. Mục tiêu của bạn là đọc được thông tin chứa `flag` từ dịch vụ nội bộ đó.

Tài khoản mẫu của bạn: `<username>` / `<password>`

Môi trường phiên: phiên chạy trong mạng cô lập với thời hạn 30 phút (gia hạn tối đa ba lần, mỗi lần 15 phút). Container không truy cập được internet công cộng và không có dịch vụ metadata đám mây; mọi địa chỉ bên ngoài phạm vi phiên đều không thể kết nối.

Phạm vi: chỉ thao tác trên ứng dụng lab được cấp, không tấn công portal hay máy chủ nền. Chuỗi mục tiêu có định dạng `FLAG{...}` và gắn riêng với phiên của bạn.
```

#### Mẫu E · Nhóm giải tuần tự hoá không an toàn (Lab 3.6)

```markdown
<Tên ứng dụng> lưu trữ và khôi phục một phần trạng thái làm việc của người dùng giữa các yêu cầu. Mục tiêu của bạn là phân tích cách ứng dụng tiếp nhận dữ liệu trạng thái đó để đạt được điều kiện lấy `flag` của phiên hiện tại.

Tài khoản mẫu của bạn: `<username>` / `<password>`

Môi trường phiên: lab chạy trong container cách ly có thời hạn 30 phút (gia hạn tối đa ba lần, mỗi lần 15 phút) và không có kết nối internet ra ngoài. Bạn có thể khởi tạo lại phiên bất kỳ lúc nào nếu trạng thái ứng dụng bị hỏng mà không mất tiến độ trên portal.

Phạm vi: chỉ thao tác trên ứng dụng lab được cấp, không tấn công portal hay tài nguyên ngoài phiên. Chuỗi mục tiêu có định dạng `FLAG{...}` riêng của bạn.
```

#### Mẫu F · Bài thi cuối chương 3 (`mode: capstone`)

```markdown
<Tên ứng dụng> mô phỏng một hệ thống hoàn chỉnh với nhiều chức năng vận hành phía máy chủ. Để hoàn thành bài thi cuối chương, bạn cần vượt qua đủ ba chặng nối tiếp nhau nhằm thu được `flag` cuối cùng.

Điểm bắt đầu: tài khoản mẫu `<username>` / `<password>` (hoặc điểm truy cập ban đầu do đề bài cấp).

Quy tắc chấm chặng và môi trường: máy chủ tự ghi nhận từng chặng một lần khi bạn đạt đúng điều kiện kỹ thuật của chặng đó và không thể bỏ qua chặng trung gian. Phiên chạy trong container cách ly có thời hạn 30 phút (gia hạn tối đa ba lần, mỗi lần 15 phút), không có kết nối internet ra ngoài.

Gợi ý và phạm vi: bài thi cuối chương không cung cấp gợi ý theo mức; tài liệu lời giải chỉ mở sau khi bạn nộp đúng `flag`. Chỉ thao tác trên ứng dụng lab được cấp và không tấn công portal.
```

---

## 5. Khung chuẩn hoá gợi ý `L0`–`L4` cho từng nhóm lab Chương 3

### 5.1 Nguyên tắc cứng theo `CONVENTIONS.md` §6.3 và `core/hints.ts`

Bộ phân tích tại `core/hints.ts` đọc đúng năm tiêu đề `## L0` đến `## L4` và `cli/lab-hints-lint.ts` chặn mọi tệp thiếu hoặc rỗng bất kỳ mức nào. Ngoài kiểm tra cấu trúc tự động, người duyệt bắt buộc đối chiếu nội dung theo năm ranh giới sau:

| Mức  | Được nói                                                  | Tuyệt đối không được nói                                                                            | Điều kiện mở ở server (`core/hints.ts`)                   |
| ---- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `L0` | Nguyên lý chung của lớp lỗ hổng và liên kết bài `01`–`07` | Bất kỳ chi tiết nào về ứng dụng, chức năng hay cấu trúc của lab hiện tại                            | Luôn mở                                                   |
| `L1` | Vùng chức năng hoặc luồng dữ liệu cần quan sát            | Tên lớp lỗ hổng, tên kỹ thuật, tên tham số hay cấu trúc đầu vào lỗi                                 | Luôn mở                                                   |
| `L2` | Đúng một câu hỏi dẫn hướng tư duy vào điểm gãy            | Câu trả lời của câu hỏi đó, tên kỹ thuật hay cách thử cụ thể                                        | `30 phút` hoạt động hoặc `5` lần nộp sai                  |
| `L3` | Tên kỹ thuật tổng quát và một liên kết tài liệu ngoài     | Payload, chuỗi vượt lọc, tên trường, tên tham số, tên dịch vụ nội bộ, đường dẫn endpoint, từng bước | Đã mở `L2` và có ít nhất một ghi chú hợp lệ (`>= 3` dòng) |
| `L4` | Toàn bộ lời giải theo khung sáu phần §6.4                 | Không có giới hạn (chỉ bảo đảm không chứa `flag` cố định của bất kỳ ai)                             | Đã giải xong hoặc sau bảy ngày từ lần mở đầu              |

Ranh giới `L3` là lỗi chặn duyệt số một theo `CONVENTIONS.md` §6.3 và `LAB-108`. Mọi ký tự đặc biệt dùng để khai thác, biểu thức thăm dò, biến thể địa chỉ vượt bộ lọc, tên trường dữ liệu hay đường dẫn cụ thể đều bị cấm trong `L3`.

### 5.2 Khung gợi ý chuẩn hoá theo từng nhóm lab

Các khối dưới đây cung cấp khung nội dung cho `L0`–`L3` ở mức áp dụng được ngay và khung cấu trúc `L4` chờ điền chi tiết thật sau khi mã nguồn `labs/ch03-*` hoàn thiện. Dòng nằm trong `<...>` ở `L1` và `L4` chỉ điền mô tả chức năng giao diện hiển thị với người dùng, không chèn đường dẫn kỹ thuật ở `L1`.

#### Nhóm 1 · Lab 3.1 — Tiêm vào truy vấn kho quan hệ

```markdown
## L0

Lỗ hổng tiêm vào truy vấn kho quan hệ xảy ra khi ứng dụng trộn trực tiếp dữ liệu đầu vào vào chuỗi câu lệnh truy vấn thay vì tách riêng khung lệnh và tham số. Đọc lại bài `01` (Nguyên lý chung của tiêm dữ liệu) và bài `02` (Tiêm vào truy vấn dữ liệu) trong tài liệu nguyên lý Chương 3.

## L1

Tập trung quan sát luồng <tên chức năng tra cứu hoặc lọc dữ liệu trên giao diện>: theo dõi cách đầu vào bạn gửi lên làm thay đổi kết quả trả về hoặc phản hồi lỗi của máy chủ.

## L2

Dữ liệu bạn nhập vào đang được máy chủ xử lý như một giá trị so sánh thuần tuý, hay đang tham gia trực tiếp vào cấu trúc điều kiện của câu truy vấn?

## L3

Kỹ thuật: tiêm vào truy vấn kho quan hệ dựa trên ngữ cảnh cú pháp của câu lệnh truy vấn. Tham khảo: https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/07-Input_Validation_Testing/05-Testing_for_SQL_Injection

## L4

- **Bối cảnh:** <mô tả chức năng kho quan hệ bị gài lỗ hổng và dữ liệu mục tiêu của phiên>.
- **Quan sát ban đầu:** <dấu hiệu bất thường trong phản hồi khi đầu vào thay đổi>.
- **Suy luận:** <phân tích cách ứng dụng ghép chuỗi truy vấn và vì sao đầu vào đổi được logic điều kiện>.
- **Khai thác:** <chuỗi kiểm chứng hợp lệ trong phạm vi phiên để đọc bản ghi chứa `flag`>.
- **Vì sao lỗ hổng tồn tại:** <chỉ rõ điểm nối chuỗi trong mã nguồn gắn dấu `VULN(`>.
- **Cách vá:** chuyển sang truy vấn tham số hoá hoặc câu lệnh chuẩn bị sẵn, giữ nguyên lớp kiểm tra đầu vào hiện có.
```

#### Nhóm 2 · Lab 3.2 — Tiêm vào truy vấn kho phi quan hệ

```markdown
## L0

Lỗ hổng tiêm vào truy vấn kho phi quan hệ phát sinh khi ứng dụng đưa thẳng đối tượng đầu vào chưa kiểm tra kiểu dữ liệu vào bộ lọc truy vấn, khiến dữ liệu bị diễn giải thành toán tử điều kiện. Đọc lại bài `01` và bài `02` trong tài liệu nguyên lý Chương 3.

## L1

Quan sát toàn bộ yêu cầu mạng gửi đi khi bạn dùng <tên chức năng tìm kiếm hoặc xác thực trên giao diện>, chú ý định dạng dữ liệu mà trình duyệt trao đổi với máy chủ.

## L2

Máy chủ có chắc chắn giá trị bạn gửi lên luôn là một chuỗi đơn giản, hay bộ lọc kho dữ liệu sẽ diễn giải lại nếu đầu vào mang cấu trúc đối tượng?

## L3

Kỹ thuật: tiêm vào truy vấn kho phi quan hệ thông qua cấu trúc đối tượng điều kiện. Tham khảo: https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/07-Input_Validation_Testing/05.6-Testing_for_NoSQL_Injection

## L4

- **Bối cảnh:** <mô tả chức năng dùng kho phi quan hệ và điều kiện lọc bị nới lỏng>.
- **Quan sát ban đầu:** <cách ứng dụng nhận thân yêu cầu hoặc tham số và phản hồi khi đổi kiểu dữ liệu>.
- **Suy luận:** <giải thích vì sao truyền thẳng đối tượng vào bộ lọc làm mất ranh giới giữa giá trị và toán tử>.
- **Khai thác:** <cách kiểm chứng trong phạm vi phiên để thu được `flag`>.
- **Vì sao lỗ hổng tồn tại:** <chỉ rõ thiếu kiểm tra lược đồ kiểu vô hướng tại vị trí `VULN(`>.
- **Cách vá:** xác thực nghiêm ngặt kiểu dữ liệu đầu vào bằng lược đồ và chỉ chấp nhận giá trị vô hướng cho từng điều kiện lọc.
```

#### Nhóm 3 · Lab 3.3 — Tiêm vào template phía máy chủ (SSTI)

```markdown
## L0

Tiêm vào template phía máy chủ xảy ra khi ứng dụng ghép trực tiếp đầu vào bên ngoài vào mã nguồn mẫu trước khi trình dựng template biên dịch và đánh giá biểu thức. Lỗi này khác với kịch bản chạy trên trình duyệt vì quá trình thực thi diễn ra ngay trên máy chủ. Đọc lại bài `01` và bài `03` trong tài liệu nguyên lý Chương 3.

## L1

Quan sát luồng <tên chức năng xem trước, cá nhân hoá hoặc xuất nội dung>: kiểm tra xem nội dung bạn nhập vào xuất hiện lại trong phản hồi như thế nào sau khi máy chủ dựng trang.

## L2

Đầu vào của bạn đang được truyền vào một biến đặt chỗ cố định sau khi mẫu đã biên dịch, hay đang trở thành một phần mã nguồn mẫu được máy chủ đánh giá?

## L3

Kỹ thuật: tiêm vào template phía máy chủ (Server-Side Template Injection). Tham khảo: https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/07-Input_Validation_Testing/18-Testing_for_Server-side_Template_Injection

## L4

- **Bối cảnh:** <mô tả chức năng dựng nội dung động trong container Class B>.
- **Quan sát ban đầu:** <dấu hiệu cho thấy máy chủ đánh giá biểu thức trước khi trả phản hồi, phân biệt với thoát ký tự HTML>.
- **Suy luận:** <cách xác định ngữ cảnh đánh giá của trình dựng mẫu trong môi trường không có internet ra ngoài>.
- **Khai thác:** <bước thu được `flag` hiển thị ngay trong phản hồi của phiên>.
- **Vì sao lỗ hổng tồn tại:** <chỉ rõ thao tác ghép đầu vào vào khung mẫu tại vị trí `VULN(`>.
- **Cách vá:** giữ khung mẫu cố định trong mã nguồn tin cậy và chỉ truyền đầu vào qua đối tượng biến dữ liệu đã bật thoát ký tự.
```

#### Nhóm 4 · Lab 3.4 — Tiêm vào lệnh hệ thống (Class B)

```markdown
## L0

Tiêm vào lệnh hệ thống xảy ra khi ứng dụng ghép chuỗi đầu vào vào dòng lệnh chạy qua shell, khiến shell diễn giải phần dữ liệu thành tham số bổ sung hoặc lệnh mới. Đọc lại bài `01` và bài `04` trong tài liệu nguyên lý Chương 3.

## L1

Quan sát <tên tiện ích xử lý tác vụ hệ thống trên giao diện>: theo dõi loại dữ liệu bạn nhập vào, thời gian máy chủ phản hồi và phần kết quả được hiển thị lại.

## L2

Ứng dụng đang gọi trực tiếp chương trình đích với danh sách đối số tách biệt, hay đang ghép chuỗi đầu vào rồi giao cho shell phân tích?

## L3

Kỹ thuật: tiêm vào lệnh hệ điều hành (OS Command Injection) trong môi trường cô lập không có kết nối ra ngoài. Tham khảo: https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/07-Input_Validation_Testing/12-Testing_for_Command_Injection

## L4

- **Bối cảnh:** <mô tả tiện ích gọi lệnh hệ thống chạy trong container Class B không egress>.
- **Quan sát ban đầu:** <phản hồi của ứng dụng khi đầu vào thay đổi và cách nhận biết kết quả trực tiếp trên phiên>.
- **Suy luận:** <phân tích vai trò của shell trong điểm ghép chuỗi và phạm vi dữ liệu mục tiêu nằm ngay trong container>.
- **Khai thác:** <cách đọc `flag` của phiên hiện tại mà không mở kết nối ra ngoài và không chạm ra ngoài container>.
- **Vì sao lỗ hổng tồn tại:** <chỉ rõ lời gọi chạy qua shell và thiếu kiểm tra danh sách trắng tại vị trí `VULN(`>.
- **Cách vá:** thay bằng thư viện gốc của ngôn ngữ; nếu bắt buộc gọi chương trình ngoài thì tắt shell, truyền mảng tham số cố định và kiểm tra đầu vào theo danh sách trắng.
```

#### Nhóm 5 · Lab 3.5 — Yêu cầu phía máy chủ có bộ lọc (SSRF trong mạng cô lập)

```markdown
## L0

Yêu cầu phía máy chủ (SSRF) xảy ra khi ứng dụng tự mở kết nối mạng tới địa chỉ do người dùng điều khiển, vô tình mở đường từ bên ngoài vào các dịch vụ nội bộ. Các bộ lọc dựa trên danh sách đen thường thất bại vì có khoảng hở giữa bước kiểm tra chuỗi và bước mở kết nối thực tế. Đọc lại bài `05` trong tài liệu nguyên lý Chương 3.

## L1

Quan sát chức năng <tên chức năng nạp tài nguyên từ địa chỉ bên ngoài>: chú ý cách máy chủ phản hồi khi bạn cung cấp địa chỉ hợp lệ so với địa chỉ bị từ chối hoặc không tồn tại trong mạng cô lập.

## L2

Bộ lọc hiện tại đang kiểm tra chuỗi địa chỉ ở thời điểm nào, và điểm kiểm tra đó có đảm bảo đích kết nối cuối cùng vẫn nằm ngoài mạng nội bộ của phiên hay không?

## L3

Kỹ thuật: yêu cầu phía máy chủ (Server-Side Request Forgery) kèm phân tích điểm yếu của bộ lọc danh sách đen. Tham khảo: https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/07-Input_Validation_Testing/19-Testing_for_Server-Side_Request_Forgery

## L4

- **Bối cảnh:** <mô tả ứng dụng và dịch vụ nội bộ chạy cùng phiên trong mạng cô lập Class B>.
- **Quan sát ban đầu:** <hành vi của bộ lọc địa chỉ và phản hồi trả về khi thử các nhóm đích khác nhau>.
- **Suy luận:** <phân tích khoảng hở nguyên lý giữa bước kiểm tra chuỗi với bước phân giải địa chỉ hoặc chuyển hướng>.
- **Khai thác:** <cách chạm tới dịch vụ nội bộ trong cùng phiên để đọc `flag`>.
- **Vì sao lỗ hổng tồn tại:** <chỉ rõ bộ lọc danh sách đen thiếu kiểm tra địa chỉ sau phân giải và thiếu kiểm soát chuyển hướng tại vị trí `VULN(`>.
- **Cách vá:** áp dụng danh sách trắng tên miền và giao thức được phép, kiểm tra địa chỉ IP ngay sau phân giải DNS trước khi kết nối và tắt chuyển hướng không kiểm soát.
```

#### Nhóm 6 · Lab 3.6 — Giải tuần tự hoá không an toàn

```markdown
## L0

Giải tuần tự hoá không an toàn xảy ra khi ứng dụng khôi phục trực tiếp đối tượng từ luồng dữ liệu đến từ nguồn không tin cậy mà không kiểm chứng tính toàn vẹn và không giới hạn kiểu dữ liệu. Đọc lại bài `06` trong tài liệu nguyên lý Chương 3.

## L1

Quan sát toàn bộ dữ liệu trạng thái mà trình duyệt lưu lại và gửi kèm trong các yêu cầu tới <tên vùng chức năng lưu trạng thái trên giao diện>.

## L2

Dữ liệu trạng thái mà máy chủ nhận lại chỉ chứa các giá trị đơn giản, hay còn mang theo thông tin cấu trúc khiến máy chủ tự dựng lại hành vi đối tượng?

## L3

Kỹ thuật: giải tuần tự hoá không an toàn (Insecure Deserialization) từ luồng dữ liệu phía trình duyệt. Tham khảo: https://cheatsheetseries.owasp.org/cheatsheets/Deserialization_Cheat_Sheet.html

## L4

- **Bối cảnh:** <mô tả cách ứng dụng đóng gói và khôi phục trạng thái phiên trong container Class B>.
- **Quan sát ban đầu:** <dấu hiệu nhận diện định dạng luồng dữ liệu tuần tự hoá gửi từ trình duyệt>.
- **Suy luận:** <giải thích sự khác biệt giữa giải mã văn bản thuần tuý với việc khôi phục đối tượng có hành vi trên máy chủ>.
- **Khai thác:** <cách điều chỉnh luồng trạng thái trong phạm vi phiên để đạt điều kiện nhận `flag`>.
- **Vì sao lỗ hổng tồn tại:** <chỉ rõ lệnh giải tuần tự hoá dữ liệu không tin cậy và thiếu xác thực tính toàn vẹn tại vị trí `VULN(`>.
- **Cách vá:** chuyển sang định dạng dữ liệu thuần tuý như JSON kèm xác thực lược đồ nghiêm ngặt và ký xác thực tính toàn vẹn ở máy chủ nếu cần lưu trạng thái phía trình duyệt.
```

#### Nhóm 7 · Bài thi cuối chương 3 (`mode: capstone`)

Theo `QĐ-09` trong `CONVENTIONS.md`, bài thi cuối chương không cung cấp gợi ý theo mức `L1`–`L3` và giao diện portal ẩn khu vực gợi ý khi `mode` là `capstone`. Chỉ tạo tài liệu lời giải (`writeup.md`, task `LAB-104`) mở sau khi giải xong, trình bày đủ sáu phần theo §6.4 cho cả ba chặng nối tiếp và giải thích rõ cơ chế chấm chặng ở máy chủ (`LAB-101`).

### 5.3 Ranh giới kiểm duyệt nhanh cho `L3`

Bảng dưới đây nêu các mẫu vi phạm hay gặp nhất khi viết `L3` ở Chương 3 và cách viết lại đúng chuẩn. Cột bên trái mô tả dạng lỗi ở mức khái niệm để không đưa payload thật vào tài liệu.

| Dạng lỗi chặn duyệt trong `L3`                                            | Lý do vi phạm §6.3                                               | Cách sửa đạt chuẩn                                                          |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Đưa ký tự ngắt chuỗi, biểu thức điều kiện hoặc toán tử truy vấn cụ thể    | Lộ payload khai thác, biến `L3` thành lời giải rút gọn           | Chỉ nêu tên kỹ thuật tiêm truy vấn và một liên kết tài liệu chuẩn bên ngoài |
| Đưa cú pháp thăm dò trình dựng mẫu hoặc ký tự nối lệnh shell              | Lộ chuỗi thăm dò và bước thực thi trực tiếp                      | Chỉ gọi tên kỹ thuật SSTI hoặc tiêm lệnh hệ điều hành ở mức tổng quát       |
| Liệt kê biến thể mã hoá địa chỉ IP, cổng nội bộ hay tên dịch vụ đích SSRF | Lộ mẹo vượt bộ lọc và cấu trúc hạ tầng nội bộ của lab            | Chỉ nêu kỹ thuật SSRF kèm hướng phân tích điểm yếu của bộ lọc danh sách đen |
| Nêu tên trường, tên tham số, tên cookie hay đường dẫn endpoint cụ thể     | Thu hẹp vượt ranh giới `L3`, xoá mất bước quan sát yêu cầu HTTP  | Giữ hoàn toàn trung tính; mọi chi tiết cụ thể chỉ xuất hiện trong `L4`      |
| Chèn liên kết tới bài viết giải lab cụ thể hoặc kho chứa payload sẵn      | Trái mục tiêu học theo nguyên lý và ranh giới tài liệu tham khảo | Chỉ dùng tài liệu chuẩn như OWASP WSTG hoặc OWASP Cheat Sheet Series        |

---

## 6. Checklist kiểm duyệt PR cho `brief.md` và `hints.md` Chương 3

Mọi PR thêm mới hoặc chỉnh sửa đề bài và gợi ý của các lab thuộc Chương 3 (`LAB-069`, `LAB-074`, `LAB-079`, `LAB-085`, `LAB-091`, `LAB-096`, `LAB-104`, `LAB-111`) phải vượt qua toàn bộ các mục dưới đây trước khi merge.

### 6.1 Ranh giới gợi ý và chống lộ lời giải (`CONVENTIONS.md` §6.3, `LAB-108`)

- [ ] `brief.md` không nêu tên lỗ hổng, không nêu tên kỹ thuật khai thác và không chỉ thẳng tên tham số hay endpoint lỗi.
- [ ] `L0` chỉ trình bày nguyên lý chung và dẫn chiếu đúng bài trong `docs/hoc-vien/chuong-03/`, không nhắc chi tiết của lab cụ thể.
- [ ] `L1` chỉ chỉ vùng chức năng trên giao diện cần quan sát, không nhắc tên lỗ hổng.
- [ ] `L2` là đúng một câu hỏi dẫn ngắn gọn và không chứa câu trả lời.
- [ ] `L3` chỉ gồm tên kỹ thuật tổng quát và đúng một liên kết tài liệu ngoài trung lập; **không** chứa payload, **không** chứa chuỗi vượt lọc, **không** nêu tên trường, tên tham số, tên dịch vụ nội bộ, đường dẫn endpoint hay chuỗi bước khai thác.
- [ ] `L4` có đủ sáu phần chuẩn theo §6.4 (`bối cảnh · quan sát ban đầu · suy luận · khai thác · vì sao lỗ hổng tồn tại · cách vá`), trong đó phần suy luận đầy đủ hơn phần thao tác.
- [ ] Bài thi cuối chương (`mode: capstone`) tuân thủ `QĐ-09`: không có gợi ý `L1`–`L3`, chỉ có lời giải đầy đủ sau khi giải xong.
- [ ] Không có chuỗi `FLAG{...}` cố định hay bí mật nào xuất hiện trong `brief.md`, `hints.md` hoặc `writeup.md`.

### 6.2 Đặc thù môi trường Class B (`LAB-107`, `docs/INVARIANTS.md`)

- [ ] `brief.md` nêu rõ thời hạn phiên mặc định `30 phút`, giới hạn gia hạn (tối đa ba lần, mỗi lần `15 phút`) và khẳng định khởi tạo lại phiên không làm mất tiến độ trên portal.
- [ ] `brief.md` nêu rõ container bị chặn internet ra ngoài và không có dịch vụ metadata đám mây ngoài phạm vi lab.
- [ ] Với Lab 3.3, Lab 3.4 và Lab 3.5, không có câu chữ nào khiến người học hiểu nhầm rằng cần mở kết nối ngược về máy cá nhân hay gọi ra tên miền công cộng.
- [ ] Không có câu chữ nào khuyến khích kiểm thử ngoài phạm vi ứng dụng lab (portal, máy chủ nền, container của người học khác).
- [ ] Mỗi lab vẫn giữ đúng nguyên tắc chỉ tắt một cơ chế bảo vệ (`LAB-106`) và không tiết lộ thông tin chéo sang lab khác.

### 6.3 Ngôn ngữ, giọng văn và trình bày (`CONVENTIONS.md` §7, §9.3)

- [ ] Câu ngắn, rõ ý; mỗi đoạn văn tối đa ba câu.
- [ ] Không dùng dấu chấm than trong toàn bộ tệp.
- [ ] Giọng văn trung tính, giúp người học đang bế tắc, không đùa cợt, không dạy đời, không xưng "chúng tôi"; gọi người học là `bạn`.
- [ ] Số dưới mười viết bằng chữ trong câu văn; viết bằng chữ số trong bảng, mã định danh và đơn vị đo (`15 phút`, `30 phút`, `L0`–`L4`).
- [ ] Thuật ngữ thống nhất theo §7.7: dùng `lab`, `flag`, `gợi ý`, `bài thi cuối chương`, `người học`, `giảng viên`; không dùng các từ thay thế sai quy ước.

### 6.4 Cổng kiểm chứng kỹ thuật (`LAB-112`)

- [ ] Chạy định dạng Prettier sạch lỗi trên toàn bộ tệp tài liệu đã sửa.
- [ ] Chạy `cli/lab-hints-lint.ts` (thông qua `npm run verify`) bảo đảm mọi tệp `hints.md` đủ năm mức `L0`–`L4` không rỗng.
- [ ] Chạy đủ cổng kiểm chứng của kho mã: `npm run typecheck`, `npm run test`, `npm run verify` đều xanh sau khi chỉnh sửa.

---

## 7. Quy trình nạp log `L3` sau đợt dạy thử thật (`LAB-110`)

Quy trình dưới đây áp dụng ngay sau khi đợt dạy thử Chương 3 với người học bên ngoài (`LAB-110`) kết thúc. Mục tiêu là chuyển ghi chú `L3` thực tế thành các chỉnh sửa có căn cứ cho từng tệp `brief.md` và `hints.md` rồi chạy lại toàn bộ bộ kiểm ở `LAB-112`.

### 7.1 Các bước thu thập và ẩn danh hoá dữ liệu (`CONVENTIONS.md` §8.3)

1. **Xuất dữ liệu trong phạm vi tối thiểu:** lấy bản ghi `hint_notes` và mốc mở `L3` (`activeMinutes`, `wrongSubmits`) của các lab Chương 3 từ phiên dạy thử `LAB-110`, kèm ghi chép quan sát cho bài thi cuối chương (vì không có `L3`).
2. **Ẩn danh hoá danh tính:** thay toàn bộ `uid`, email và tên hiển thị bằng mã ẩn danh theo đợt (ví dụ `P01`, `P02`, `P03`). Không lưu bảng ánh xạ ngược trong kho mã.
3. **Lọc sạch dữ liệu nhạy cảm trước khi phân loại:** xoá mọi chuỗi `FLAG{...}`, cookie phiên, mã xác thực, đường dẫn phiên riêng và mọi chuỗi payload chi tiết trong ghi chú trước khi tóm tắt vào báo cáo.
4. **Gắn mã phân loại và đối chiếu nhóm nguyên nhân:** mỗi ghi chú hợp lệ gắn một mã chính từ bảng mục `7.2` và đối chiếu trực tiếp với phần `3` để xác nhận dự báo nào xảy ra thật và điểm hiểu sai mới nào phát sinh.
5. **Thực thi chỉnh sửa và chạy cổng kiểm chứng:** cập nhật trực tiếp `labs/ch03-*/brief.md` và `labs/ch03-*/hints.md` theo mẫu mục `4` và mục `5`, duyệt theo checklist mục `6`, rồi bàn giao cho `LAB-112` chạy lại toàn bộ bộ kiểm Chương 3.

### 7.2 Bảng mã phân loại hiểu sai từ ghi chú `L3` Chương 3

| Mã phân loại   | Dạng hiểu sai quan sát được                                                | Dấu hiệu nhận diện trong ghi chú `L3`                                                      | Hướng xử lý chuẩn                                        |
| -------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| `CLS-B-ENV`    | Nhầm phạm vi mạng Class B (thử kết nối ra ngoài hoặc gọi metadata đám mây) | Ghi chú mô tả cố mở kết nối ngược, gọi địa chỉ công cộng hoặc dò dịch vụ đám mây ngoài lab | Bổ sung rõ ranh giới mạng trong `brief.md` (Mẫu B–E)     |
| `CLS-B-TTL`    | Hoang mang khi container hết TTL `30 phút` hoặc gặp hàng đợi               | Ghi chú hỏi về mất tiến độ khi phiên hết hạn hoặc không biết nút gia hạn                   | Chuẩn hoá mục vòng đời phiên trong `brief.md`            |
| `INJ-SQL`      | Rải chuỗi mẫu mù quáng hoặc nhầm vùng kiểm tra đầu vào bình thường         | Ghi chú chỉ chép danh sách chuỗi thử sai mà không nêu giả thuyết cấu trúc truy vấn         | Siết `L1`–`L2` theo Nhóm 1, rà thông báo phản hồi        |
| `INJ-NOSQL`    | Áp tư duy nối chuỗi SQL sang kho phi quan hệ                               | Ghi chú chỉ thử ký tự chuỗi văn bản, chưa đổi sang góc nhìn kiểu dữ liệu đối tượng         | Rà `L0`–`L2` theo Nhóm 2 để nhấn mạnh ranh giới kiểu     |
| `INJ-SSTI`     | Nhầm SSTI với XSS phía trình duyệt                                         | Ghi chú chỉ thử thẻ HTML hoặc kịch bản trình duyệt rồi kết luận không có lỗi               | Làm rõ `L0` và câu hỏi dẫn `L2` theo Nhóm 3              |
| `INJ-CMD`      | Tắc do tìm kênh kết nối ngược hoặc thử thoát container                     | Ghi chú cố dựng phiên tương tác ra ngoài thay vì quan sát phản hồi trong container         | Nhấn mạnh cô lập Class B trong `brief.md` và `L3` Nhóm 4 |
| `SSRF-SCOPE`   | Gọi tên miền công cộng bên ngoài thay vì dịch vụ nội bộ cùng phiên         | Ghi chú thử URL ngoài internet và báo hết thời gian chờ                                    | Chỉnh `brief.md` Mẫu D và `L1` Nhóm 5                    |
| `SSRF-FILTER`  | Bỏ cuộc ngay khi chạm bộ lọc danh sách đen ở lần thử đầu                   | Ghi chú kết luận tính năng an toàn vì bị chặn chuỗi cơ bản                                 | Làm rõ `L0` và câu hỏi dẫn `L2` Nhóm 5                   |
| `DESER-FORMAT` | Nhầm chuỗi tuần tự hoá với JWT hoặc dùng sai hệ sinh thái                  | Ghi chú thử kiểm tra chữ ký kiểu JWT hoặc báo lỗi cú pháp khi gửi luồng ngoài hệ           | Chỉnh `L1`–`L2` theo Nhóm 6 và đối chiếu bài `06`        |
| `CAP-CHAIN`    | Tìm cách nhảy cóc bước hoặc chờ gợi ý `L1`–`L3` ở bài thi cuối chương      | Ghi chép quan sát cho thấy người học bỏ qua chặng trung gian hoặc nhầm quy tắc gợi ý       | Làm rõ quy tắc chấm chặng trong `brief.md` Mẫu F         |
| `HINT-VAGUE`   | `L1` hoặc `L2` mơ hồ, lệch tên gọi trên giao diện thật                     | Đã đọc `L1` và `L2` nhưng vẫn không tìm đúng vùng chức năng cần quan sát                   | Cập nhật câu chữ `L1`–`L2` khớp giao diện thật           |
| `HINT-SPOIL`   | Gợi ý lộ hướng sớm hoặc `L3` vi phạm ranh giới §6.3                        | Ghi chú sao chép lại từ khoá kỹ thuật hoặc tham số bị lộ từ `L1`–`L3`                      | Chặn ngay, viết lại theo mục `5.3` và chạy lại `LAB-108` |
| `TECH-GAP`     | Thiếu kỹ năng công cụ nền (đọc lưu lượng HTTP, chỉnh thân yêu cầu)         | Hiểu đúng nguyên lý nhưng không biết gửi yêu cầu với cấu trúc dữ liệu tương ứng            | Bổ sung vào hướng dẫn công cụ chung, không kéo dài đề    |

### 7.3 Ngưỡng kích hoạt hành động sau dạy thử thật

- **Sửa ngay `brief.md` hoặc `hints.md`:** một mã hiểu sai lặp lại từ hai người học trở lên trên cùng một lab, hoặc làm một người học bế tắc trên `15 phút` vì câu chữ đề bài thiếu rõ ràng, lệch tên nút giao diện hay chưa giải thích đặc thù Class B.
- **Chặn phát hành để rà bảo mật (`LAB-108`):** phát hiện bất kỳ dấu hiệu nào thuộc mã `HINT-SPOIL` hoặc lộ chi tiết hạ tầng ngoài phạm vi lab.
- **Chuyển giao nhóm hạ tầng và QA (`LAB-109`, `LAB-112`):** nếu người học bị chậm kéo dài do hàng đợi Class B đầy, container khởi động quá lâu hoặc sập vì thiếu RAM/CPU, tách thành vấn đề tài nguyên ở `LAB-109` thay vì sửa đề bài để che lỗi hạ tầng.
- **Theo dõi thêm:** lỗi thuộc nhóm `TECH-GAP` chỉ xuất hiện đơn lẻ ở một người học được gom vào tài liệu hướng dẫn chung thay vì làm dài đề bài từng lab.

### 7.4 Biểu mẫu ghi nhận log `L3` thực tế sau `LAB-110`

> Bảng dưới đây đang ở trạng thái chờ dữ liệu thật từ `LAB-110`. **Hiện chưa có số liệu người học thật.** Dòng ví dụ đầu tiên chỉ minh hoạ định dạng cột và phải xoá khi nhập dữ liệu dạy thử.

| Mã ghi nhận         | Hạng mục            | Mã người học (ẩn danh) | Phút hoạt động lúc mở L3 | Lần nộp sai lúc mở L3 | Mã phân loại | Tóm tắt hiểu sai từ ghi chú L3 (đã lọc bí mật)                | Chỉnh sửa áp dụng |
| ------------------- | ------------------- | ---------------------- | ------------------------ | --------------------- | ------------ | ------------------------------------------------------------- | ----------------- |
| _(Ví dụ định dạng)_ | Lab 3.5             | `P00`                  | `—`                      | `—`                   | `SSRF-SCOPE` | _(Điền tóm tắt ghi chú thật, đã xoá `flag`, cookie, payload)_ | Mẫu D, Nhóm 5     |
| _(Chờ dạy thử)_     | Lab 3.1             | `—`                    | `—`                      | `—`                   | `—`          | Chưa phát sinh dữ liệu `LAB-110`                              | —                 |
| _(Chờ dạy thử)_     | Lab 3.2             | `—`                    | `—`                      | `—`                   | `—`          | Chưa phát sinh dữ liệu `LAB-110`                              | —                 |
| _(Chờ dạy thử)_     | Lab 3.3             | `—`                    | `—`                      | `—`                   | `—`          | Chưa phát sinh dữ liệu `LAB-110`                              | —                 |
| _(Chờ dạy thử)_     | Lab 3.4             | `—`                    | `—`                      | `—`                   | `—`          | Chưa phát sinh dữ liệu `LAB-110`                              | —                 |
| _(Chờ dạy thử)_     | Lab 3.5             | `—`                    | `—`                      | `—`                   | `—`          | Chưa phát sinh dữ liệu `LAB-110`                              | —                 |
| _(Chờ dạy thử)_     | Lab 3.6             | `—`                    | `—`                      | `—`                   | `—`          | Chưa phát sinh dữ liệu `LAB-110`                              | —                 |
| _(Chờ dạy thử)_     | Bài thi cuối chương | `—`                    | `Không áp dụng`          | `—`                   | `—`          | Chưa phát sinh ghi chép `LAB-110` (`QĐ-09` không có `L3`)     | —                 |
