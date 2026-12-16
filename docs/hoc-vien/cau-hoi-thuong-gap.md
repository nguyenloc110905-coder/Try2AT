# Câu hỏi thường gặp (FAQ)

Tài liệu này giải đáp các vướng mắc phổ biến khi thực hành trên Try2AT. Nội dung được gom trực tiếp từ bản rà soát tiền dạy thử Chương 1 (`L01-056`) và hành vi thực tế của hệ thống. Nếu bạn cần xem quy trình sử dụng từ đầu, hãy đọc thêm [Hướng dẫn sử dụng nền tảng Try2AT](huong-dan-su-dung.md).

## Mục lục

1. [Tài khoản và Đăng nhập](#1-tài-khoản-và-đăng-nhập)
2. [Mở lab, phiên và đặt lại dữ liệu](#2-mở-lab-phiên-và-đặt-lại-dữ-liệu)
3. [Flag và Giới hạn nộp](#3-flag-và-giới-hạn-nộp)
4. [Gợi ý và Ghi chú L3](#4-gợi-ý-và-ghi-chú-l3)
5. [Phạm vi thử nghiệm và Báo lỗi nền tảng](#5-phạm-vi-thử-nghiệm-và-báo-lỗi-nền-tảng)
6. [Nguồn tổng hợp và cách bổ sung câu hỏi mới](#6-nguồn-tổng-hợp-và-cách-bổ-sung-câu-hỏi-mới)

## 1. Tài khoản và Đăng nhập

### Vì sao không có nút đăng ký tài khoản công khai?

Try2AT chỉ mở theo lớp học được mời, không mở đăng ký tự do. Giảng viên sẽ gửi cho bạn một mã mời trước buổi học.

Nếu lớp dùng đăng nhập bằng Google hoặc Facebook, bạn chỉ cần nhập mã mời ở lần đầu để gắn tài khoản với lớp. Những lần sau bạn đăng nhập trực tiếp mà không cần nhập lại mã.

### Vì sao mã mời báo không hợp lệ hoặc đã có người dùng?

Mỗi mã mời chỉ gắn với một tài khoản và có thể đã hết hạn hoặc bị thu hồi. Bạn hãy kiểm tra lại chuỗi vừa dán để tránh khoảng trắng thừa hoặc nhầm ký tự.

Nếu mã vẫn báo không hợp lệ hoặc đã được dùng bởi tài khoản khác, bạn liên hệ giảng viên để kiểm tra và cấp mã mới. **Không** dùng chung mã mời của người học khác.

### Vì sao bị tạm chặn khi đăng nhập và phiên portal kéo dài bao lâu?

Để chống dò mã, hệ thống giới hạn 10 lần thử trong năm phút với mã mời và 20 lần trong năm phút với tài khoản Google hoặc Facebook. Khi chạm giới hạn, bạn đợi vài phút rồi thử lại thay vì bấm gửi liên tục.

Phiên đăng nhập trên portal có hiệu lực 24 giờ. Khi hết phiên, bạn chỉ cần đăng nhập lại tại trang `/login`.

### Có dùng tài khoản portal để đăng nhập vào ứng dụng trong lab được không?

Không. Portal và ứng dụng trong lab là hai hệ thống tách biệt với hai loại tài khoản khác nhau.

Tài khoản portal chỉ dùng để xem đề bài, mở lab, nộp flag và theo dõi tiến độ. Bên trong tab lab, bạn đăng nhập bằng tài khoản mẫu nêu trong đề bài (ví dụ `alice` / `alice123`), sau khi đã bấm nút **Mở lab** từ portal.

### Làm sao đổi tên hiển thị, tải dữ liệu cá nhân hoặc xoá tài khoản?

Bạn bấm vào tên của mình trên thanh điều hướng để vào trang **Hồ sơ cá nhân** (`/profile`). Tại đây bạn có thể đổi tên hiển thị, tải bản sao dữ liệu cá nhân dạng JSON hoặc xoá tài khoản.

**Không** xoá tài khoản nếu bạn chỉ muốn làm lại một lab. Thao tác xoá tài khoản sẽ xoá toàn bộ tiến độ học tập và không thể khôi phục.

## 2. Mở lab, phiên và đặt lại dữ liệu

### Vì sao liên kết mở lab hết hạn sau hai phút?

Khi bạn bấm **Mở lab**, portal tạo một liên kết khởi chạy (`/enter?token=...`) chỉ có hiệu lực 120 giây (hai phút) để đổi lấy phiên trong ứng dụng lab. Thời hạn ngắn giúp hạn chế rủi ro lộ hoặc dùng lại liên kết cũ.

Nếu bạn mở muộn quá hai phút, tự truy cập thẳng URL của lab hoặc dán liên kết sang trình duyệt khác, ứng dụng sẽ báo lỗi `401` (`chưa vào lab từ portal`). Bạn chỉ cần quay lại trang chi tiết lab trên portal và bấm **Mở lab** lần nữa.

### Phiên làm việc trong lab kéo dài bao lâu và hết phiên có mất dữ liệu đang làm dở không?

Phiên làm việc trong tab lab có hiệu lực 60 phút kể từ lúc bạn vào lab. Khi phiên hết hạn, ứng dụng sẽ yêu cầu mở lại từ portal.

Việc bấm **Mở lab** lại chỉ cấp phiên mới cho trình duyệt. Dữ liệu bạn đang thao tác dở trong vùng riêng của mình vẫn được giữ nguyên.

### Vì sao bấm Làm lại từ đầu trong lab lại bị đăng xuất tài khoản mẫu, và có mất tiến độ trên portal không?

Nút **Làm lại từ đầu** nằm trong tab lab dựng lại cơ sở dữ liệu mẫu của riêng bạn về trạng thái ban đầu và đặt lại phiên giả lập bên trong ứng dụng lab. Vì vậy, tài khoản mẫu (như `alice`) sẽ bị đăng xuất và các thao tác sau đó báo `401` (`chưa đăng nhập`) cho đến khi bạn đăng nhập lại tài khoản mẫu.

Thao tác này chỉ ảnh hưởng đến dữ liệu bên trong tab lab. Tiến độ đã giải, thời gian hoạt động, các mức gợi ý đã mở và ghi chú của bạn trên portal vẫn được giữ nguyên.

### Vì sao thử mã đối tượng cố định như `1`, `2`, `1000` hoặc dùng mã của bạn bè lại báo `404`?

Dữ liệu trong lab được cô lập riêng theo từng tài khoản người học. Các mã định danh (như mã đơn hàng) và đường dẫn mục tiêu đều được suy riêng, nên hai người học trên cùng một lab luôn có dải mã khác nhau.

Bạn nên kiểm tra dữ liệu trả về trong chính tài khoản mẫu của mình và quan sát yêu cầu HTTP qua công cụ trình duyệt (Network) thay vì đoán mã cố định. Ngoài ra, trong cùng một lab có thể có nhiều bản ghi của người khác nhưng chỉ một bản ghi chứa flag.

### Vì sao chưa mở được lab ở chương tiếp theo và vì sao không có bảng xếp hạng?

Lab của chương sau chỉ mở khi bạn đã hoàn thành bài thi cuối chương của chương trước (nếu chương đó có). Trên trang **Bài thực hành** (`/labs`), bài thi cuối chương được gắn thẻ **Bài tổng hợp**.

Try2AT không có bảng xếp hạng. Thiết kế này giúp bạn tập trung hiểu bản chất lỗ hổng và cách vá thay vì chạy đua tốc độ.

## 3. Flag và Giới hạn nộp

### Vì sao không dùng được flag của bạn bè?

Hệ thống suy ra flag riêng theo tài khoản của từng người học cho từng lab, không lưu sẵn flag dùng chung trong mã nguồn hay cơ sở dữ liệu. Vì vậy, hai người học khác nhau trên cùng một lab luôn có hai chuỗi flag khác nhau.

**Không** xin, chia sẻ hoặc nộp lại flag lấy từ máy của người học khác. Nếu bạn nộp flag thuộc về tài khoản khác, portal vẫn báo chưa đúng và ghi nhận lại để giảng viên xem xét; xem thêm [Kiến trúc hệ thống Flag](../FLAG-SYSTEM.md).

### Định dạng flag đúng là gì và cần tránh nhầm gì khi nộp?

Flag đúng luôn có dạng `FLAG{...}` với 20 ký tự bên trong dấu ngoặc nhọn. Ví dụ minh hoạ:

```text
FLAG{a1b2c3d4e5f67890abcd}
```

**Không** dán cả đoạn JSON phản hồi hoặc văn bản ghi chú thông thường trong ứng dụng lab vào ô nộp. Ô nhập trên portal tự động bỏ khoảng trắng thừa ở hai đầu khi bạn dán.

### Giới hạn nộp flag là bao nhiêu và khi bị chặn thì làm gì?

Portal giới hạn tối đa 10 lần nộp trong năm phút cho mỗi lab để ngăn việc dò tự động. Khi vượt mức này, hệ thống tạm chặn và bạn cần đợi vài phút trước khi nộp lại.

Mỗi lần nộp sai cũng làm tăng bộ đếm lần nộp sai trên trang chi tiết lab. Bạn nên kiểm tra kỹ đúng định dạng `FLAG{...}` trước khi bấm **Nộp**.

## 4. Gợi ý và Ghi chú L3

### Vì sao đã mở tab lab lâu nhưng thời gian hoạt động tăng chậm hoặc chưa mở `L2`?

Mức `L2` mở khi bạn đạt 30 phút hoạt động thực hoặc năm lần nộp sai. Thời gian hoạt động chỉ được cộng khi có tương tác thực hoặc khi tab chi tiết lab trên portal đang hiển thị, và khoảng nghỉ quá năm phút không được cộng dồn.

**Không** mở tab rồi treo máy để chờ đủ 30 phút vì thời gian đứng yên không được tính. Bạn có thể xem chi tiết cách đo tại [Định nghĩa hoạt động trong lab](../LAB-ACTIVITY.md).

### Vì sao phải viết ít nhất ba dòng ghi chú để mở `L3` và viết thế nào cho hợp lệ?

Khi `L2` đã mở, bạn cần lưu ít nhất một ghi chú có từ ba dòng trở lên, mỗi dòng dài hơn ba ký tự, để mở `L3`. Việc tóm tắt lại quá trình thử giúp bạn tự rà soát giả thuyết trước khi xem tên kỹ thuật và tài liệu ngoài.

Bạn nên tách rõ ba ý bằng phím xuống dòng: đã thử thao tác gì, kết quả nhận được ra sao và bạn đang suy luận điều gì. Ví dụ ghi chú hợp lệ:

```text
Đã thử đăng nhập tài khoản mẫu và gọi API lấy danh sách đơn hàng của chính mình.
Khi đổi mã đơn hàng sang các mã lân cận, máy chủ trả về đơn của người khác nhưng chưa thấy flag.
Tôi nghĩ máy chủ không kiểm tra chủ sở hữu đơn hàng và cần rà thêm các mã lân cận khác.
```

**Không** viết gộp cả đoạn trên một dòng liền và **không** gõ ký tự lặp vô nghĩa chỉ để đủ bộ đếm. Hiện tại nếu bạn bấm **Lưu ghi chú** khi chưa đủ ba dòng hợp lệ, khung nhập sẽ bị xoá trắng sau khi gửi, nên bạn hãy kiểm tra bộ đếm `3/3 dòng` trước khi bấm.

### Mất mạng hoặc chuyển tab khi đang viết ghi chú thì có mất nội dung không?

Không. Nội dung bạn đang gõ trong khung ghi chú được trình duyệt tự lưu tạm trong bộ nhớ cục bộ (`localStorage`) trên máy bạn.

Nếu bạn chuyển sang tab lab, tải lại trang hoặc bị mất mạng trước khi bấm **Lưu ghi chú**, bản nháp vẫn còn nguyên khi bạn quay lại. Khi có mạng trở lại, bạn chỉ cần bấm **Lưu ghi chú** trên cùng trình duyệt đó.

Lưu ý rằng bản nháp tạm không đồng bộ sang thiết bị khác. Bản nháp cũng sẽ mất nếu bạn xoá dữ liệu trình duyệt hoặc đóng cửa sổ ẩn danh trước khi lưu.

### Khi nào mở được lời giải (`L4`) và vì sao bài thi cuối chương không có gợi ý?

Mức `L4` (**Lời giải**) tự mở ngay khi bạn nộp đúng flag, hoặc sau bảy ngày kể từ lần mở đầu tiên. Bạn có thể đọc ngay trong **Thang gợi ý** hoặc xem bản toàn trang tại đường dẫn `/labs/<mã-lab>/writeup`.

Bài thi cuối chương không có thang gợi ý nội dung để bạn tự rà soát lỗ hổng bằng kiến thức đã học trong chương. Chi tiết quy tắc mở từng mức xem tại [Cơ chế hệ thống gợi ý](../HINTS-SYSTEM.md).

## 5. Phạm vi thử nghiệm và Báo lỗi nền tảng

### Phạm vi được phép thử nghiệm là gì và những gì nằm ngoài phạm vi?

Bạn chỉ được kiểm thử và khai thác trên địa chỉ URL của ứng dụng lab mở ra từ nút **Mở lab** trong tài khoản của chính mình. Portal và lab chạy ở hai tên miền tách biệt để cookie đăng nhập portal không gửi sang tab lab.

Các hành động sau nằm ngoài phạm vi và **không** được phép thực hiện:

- **Không tấn công portal:** không sửa tham số gọi API của portal (`/api/labs/...`), trang đăng nhập, ô nộp flag hay khu vực giảng viên.
- **Không quét hạ tầng hoặc tác động tài khoản khác:** không dò quét máy chủ và không can thiệp vào phiên hay dữ liệu của người học khác.
- **Không áp dụng lên hệ thống bên ngoài:** chỉ dùng kỹ thuật đã học trên hệ thống bạn có sự cho phép rõ ràng.

### Tìm thấy lỗi kỹ thuật hoặc lỗ hổng bảo mật trên chính portal thì báo ở đâu?

Nếu lab không mở được, gặp lỗi máy chủ kéo dài hoặc bạn phát hiện lỗ hổng bảo mật trên chính portal, hãy dừng thử nghiệm thêm và nhắn riêng cho giảng viên phụ trách lớp.

**Không** đăng chi tiết lỗ hổng bảo mật công khai trong kênh chung để tránh ảnh hưởng tới dữ liệu và tiến độ của lớp học. Khi báo lỗi, bạn gửi kèm mã lab hoặc đường dẫn gặp lỗi, thời điểm xảy ra và các bước tái hiện ngắn gọn; người học báo lỗi nền tảng có trách nhiệm sẽ được ghi nhận.

## 6. Nguồn tổng hợp và cách bổ sung câu hỏi mới

### Nguồn tổng hợp của phiên bản hiện tại

Bộ câu hỏi này được gom trực tiếp từ hai nguồn: bản rà soát tiền dạy thử Chương 1 (`L01-056`, phân tích từ mã nguồn và đặc tả bốn lab Chương 1) và hành vi thực thi hiện tại của hệ thống. Hiện chưa có nhật ký người học từ đợt dạy thử bên ngoài, nên tài liệu **không** sử dụng câu hỏi hay số liệu giả.

### Cách bổ sung câu hỏi mới sau mỗi đợt dạy thử thực tế

Sau mỗi đợt dạy thử thực tế (như các buổi `L01-052` đến `L01-055`), giảng viên và người phụ trách nội dung tổng hợp câu hỏi phát sinh trong lớp cùng nhật ký ghi chú `L3` đã ẩn danh. Trước khi tổng hợp, toàn bộ chuỗi `FLAG{...}`, token phiên và thông tin cá nhân phải được xoá bỏ.

Một vướng mắc được bổ sung vào tài liệu này khi lặp lại từ hai người học trở lên trên cùng một lab hoặc làm một người học tắc trên 15 phút do chưa rõ cơ chế nền tảng. Câu hỏi mới được xếp vào đúng nhóm ở trên kèm nguyên nhân cụ thể và bước xử lý; các lỗi câu chữ thuộc riêng một lab sẽ được sửa thẳng trong `brief.md` hoặc `hints.md` thay vì dồn vào FAQ.
