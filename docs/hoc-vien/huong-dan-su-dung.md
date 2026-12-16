# Hướng dẫn sử dụng nền tảng Try2AT

Tài liệu này hướng dẫn toàn bộ quy trình thực hành trên Try2AT, từ lúc đăng nhập lần đầu đến khi hoàn thành lab và đọc lời giải. Bạn có thể tự làm theo từng mục dưới đây mà không cần cài đặt thêm thành phần của nền tảng.

## Mục lục

1. [Bắt đầu](#1-bắt-đầu)
2. [Chọn và mở lab](#2-chọn-và-mở-lab)
3. [Tìm và nộp flag](#3-tìm-và-nộp-flag)
4. [Dùng thang gợi ý và viết ghi chú](#4-dùng-thang-gợi-ý-và-viết-ghi-chú)
5. [Theo dõi tiến độ, đọc lời giải và đặt lại dữ liệu lab](#5-theo-dõi-tiến-độ-đọc-lời-giải-và-đặt-lại-dữ-liệu-lab)
6. [Phạm vi thử nghiệm và kênh báo lỗi nền tảng](#6-phạm-vi-thử-nghiệm-và-kênh-báo-lỗi-nền-tảng)

## 1. Bắt đầu

### Đăng nhập bằng tài khoản được mời

Try2AT không mở đăng ký công khai. Giảng viên sẽ gửi cho bạn một mã mời trước khi bắt đầu học.

Tại trang **Vào học** (`/login`), bạn đăng nhập theo một trong hai cách tuỳ cấu hình của lớp:

- **Dùng tài khoản Google hoặc Facebook:** bấm **Tiếp tục với Google** hoặc **Tiếp tục với Facebook**. Lần đầu tiên, hệ thống yêu cầu nhập mã mời và bấm **Xác nhận** để gắn tài khoản với lớp học. Những lần đăng nhập sau bạn không cần nhập lại mã.
- **Dùng trực tiếp mã mời:** nhập mã vào ô **Nhập mã mời** rồi bấm **Vào học**.

Phiên đăng nhập trên portal có hiệu lực 24 giờ. Nếu thử sai quá giới hạn (10 lần trong năm phút với mã mời, hoặc 20 lần trong năm phút với tài khoản xã hội), hệ thống tạm chặn vài phút. Sau khi vào thành công, thanh điều hướng phía trên hiển thị **Trang chủ**, **Bài thực hành**, tên của bạn và nút **Đăng xuất**.

### Đồng ý và tuân thủ nội quy

Trước khi mở lab đầu tiên, bạn cần đọc và tuân thủ **Nội quy sử dụng** tại `/rules`. Ba quy tắc bắt buộc gồm:

- Chỉ thực hành khai thác lỗ hổng trong phạm vi lab được cấp quyền.
- Không tấn công, quét hạ tầng hoặc can thiệp vào dữ liệu của người học khác.
- Không chia sẻ hoặc nộp lại flag của người học khác.

## 2. Chọn và mở lab

### Chọn lab

Bạn có thể chọn lab theo hai cách ngay trên portal:

- **Từ Trang chủ (`/home`):** mục **Bài tiếp theo** (hoặc **Tiếp tục** nếu có lab đang làm dở) gợi ý sẵn lab cần làm. Bấm **Bắt đầu** hoặc **Làm tiếp** để mở trang chi tiết.
- **Từ Bài thực hành (`/labs`):** xem toàn bộ lab đang mở theo từng chương kèm trạng thái **Chưa bắt đầu**, **Đang làm** hoặc **Đã giải**.

Lab của chương sau chỉ mở khi bạn đã hoàn thành bài thi cuối chương của chương trước (nếu chương đó có). Trên giao diện, bài thi cuối chương gắn thẻ **Bài tổng hợp** và không có đề bài chi tiết để bạn tự rà soát lỗ hổng.

### Mở lab và phân biệt hai môi trường

Tại trang chi tiết lab, bạn đọc phần **Đề bài** rồi bấm **Mở lab** trong mục **Môi trường lab**. Nếu trình duyệt chặn tự động mở tab mới, bấm đường dẫn **Bấm vào đây** ngay bên dưới nút đó.

Portal và môi trường lab là hai vùng hoàn toàn tách biệt:

| Thành phần     | Chạy ở đâu                                  | Vai trò                                                                    |
| -------------- | ------------------------------------------- | -------------------------------------------------------------------------- |
| Portal         | Tên miền chính của Try2AT                   | Xem đề bài, mở lab, nộp flag, đọc gợi ý, lưu ghi chú, theo dõi tiến độ     |
| Môi trường lab | Tên miền riêng (origin riêng), mở ở tab mới | Ứng dụng web mục tiêu có lỗ hổng được gài sẵn để bạn kiểm thử và khai thác |

Tách riêng tên miền đảm bảo cookie đăng nhập portal không bao giờ gửi sang tab lab. Dữ liệu trong lab cũng được cô lập theo từng tài khoản, nên thao tác của bạn không làm hỏng bài của người học khác.

### Thời lượng phiên và cách làm mới

- **Liên kết khởi chạy:** đường dẫn tạo ra sau khi bấm **Mở lab** chỉ có hiệu lực trong hai phút. Nếu quá thời gian này trước khi kịp mở, bạn bấm **Mở lab** lại trên portal.
- **Phiên làm việc trong lab:** có hiệu lực 60 phút kể từ lúc vào tab lab.
- **Làm mới phiên:** khi hết phiên hoặc lab báo chưa vào từ portal, bạn quay lại trang chi tiết lab và bấm **Mở lab** lần nữa. Dữ liệu bạn đang làm dở trong vùng riêng vẫn được giữ nguyên.

## 3. Tìm và nộp flag

### Định dạng flag và cách nộp

Khi khai thác thành công lỗ hổng trong ứng dụng ở tab lab, bạn sẽ thu được chuỗi flag theo định dạng `FLAG{...}` gồm 20 ký tự bên trong dấu ngoặc nhọn. Ví dụ minh hoạ:

```text
FLAG{a1b2c3d4e5f67890abcd}
```

Quay lại trang chi tiết lab trên portal, dán chuỗi vào ô ở mục **Nộp flag** rồi bấm **Nộp**. Ô nhập tự động bỏ khoảng trắng thừa ở hai đầu khi bạn dán. Khi nộp đúng, lab chuyển sang trạng thái **Đã giải**, ghi nhận thời điểm hoàn thành và mở mục lời giải (`L4`).

### Lưu ý quan trọng khi nộp flag

- **Mỗi người học có flag riêng:** hệ thống suy ra flag riêng theo tài khoản của bạn cho từng lab, không lưu sẵn trong mã nguồn hay cơ sở dữ liệu.
- **Không dùng flag của người khác:** không xin, không chép và không nộp flag của tài khoản khác. Nếu bạn nộp flag thuộc về người học khác, portal vẫn báo sai và ghi nhận vào hàng chờ để giảng viên xem xét.
- **Giới hạn tần suất:** tối đa 10 lần nộp trong năm phút cho mỗi lab. Khi vượt giới hạn này, bạn cần chờ vài phút rồi thử lại thay vì gửi liên tục.

## 4. Dùng thang gợi ý và viết ghi chú

Mỗi lab có hướng dẫn đi kèm **Thang gợi ý** nằm ở cột bên phải trang chi tiết lab. Các mức bị khoá chỉ hiển thị điều kiện mở; nội dung chỉ trả về từ máy chủ khi bạn đạt đủ điều kiện.

| Mức  | Tên mức              | Điều kiện mở khoá                                  |
| ---- | -------------------- | -------------------------------------------------- |
| `L0` | Nguyên lý            | Luôn mở                                            |
| `L1` | Vùng cần nhìn        | Luôn mở                                            |
| `L2` | Câu hỏi dẫn          | Đạt 30 phút hoạt động thực hoặc 5 lần nộp sai      |
| `L3` | Kỹ thuật và tài liệu | Đã mở `L2` và có ít nhất 1 ghi chú hợp lệ          |
| `L4` | Lời giải             | Đã giải xong lab, hoặc sau 7 ngày kể từ lần mở đầu |

Thời gian hoạt động được tính khi bạn tương tác thật với lab hoặc giữ tab chi tiết lab hiển thị, và không cộng dồn các khoảng nghỉ quá năm phút. **Không** mở tab rồi bỏ đó để chờ đủ 30 phút vì thời gian treo máy không được tính. Bài thi cuối chương không có thang gợi ý nội dung.

### Viết ghi chú những gì bạn đã thử

Khi `L2` đã mở, khung ghi chú xuất hiện ngay phía dưới danh sách gợi ý. Bạn viết ít nhất ba dòng, mỗi dòng dài hơn ba ký tự, rồi bấm **Lưu ghi chú** để mở mức `L3`.

Một ghi chú hữu ích nên nêu rõ ba ý: bạn đã thử thao tác nào, kết quả nhận được là gì và bạn đang suy luận ra sao. Bản nháp chưa lưu được trình duyệt tự giữ tạm để không bị mất khi đổi tab hoặc mất mạng.

Ví dụ ghi chú hợp lệ:

```text
Đã thử đăng nhập bằng tài khoản alice và gọi API xem chi tiết đơn hàng của chính mình.
Kết quả là khi đổi mã đơn hàng sang một số khác, máy chủ vẫn trả dữ liệu thay vì từ chối quyền.
Tôi nghĩ máy chủ chỉ kiểm tra đơn hàng có tồn tại chứ chưa kiểm tra chủ sở hữu đơn hàng.
```

**Không** gõ các dòng lặp ký tự vô nghĩa chỉ để đủ bộ đếm, vì viết lại quá trình thử nghiệm thường giúp bạn tự thấy chỗ hổng trong suy luận. Để xem chi tiết quy tắc mở khoá và công thức tính thời gian hoạt động, xem thêm [Cơ chế hệ thống gợi ý](../HINTS-SYSTEM.md) và [Định nghĩa hoạt động trong lab](../LAB-ACTIVITY.md).

## 5. Theo dõi tiến độ, đọc lời giải và đặt lại dữ liệu lab

### Theo dõi tiến độ

- **Trang chủ (`/home`):** hiển thị số lab đã giải trên tổng số lab đang mở, tổng thời gian hoạt động, tổng số lần nộp sai và thanh tiến độ theo từng chương.
- **Hồ sơ cá nhân (`/profile`):** bấm vào tên bạn trên thanh điều hướng để xem bảng tiến độ chi tiết từng lab. Tại trang này bạn cũng có thể đổi tên hiển thị (**Lưu tên**), tải bản sao dữ liệu cá nhân (**Tải xuống dữ liệu cá nhân (JSON)**) hoặc xoá tài khoản khi không còn nhu cầu sử dụng.

Try2AT không có bảng xếp hạng để bạn tập trung hiểu bản chất lỗ hổng thay vì chạy đua tốc độ.

### Đọc lời giải sau khi giải xong

Ngay khi bạn nộp đúng flag (hoặc sau bảy ngày kể từ lần mở đầu tiên), mức `L4` (**Lời giải**) tự mở trong mục **Thang gợi ý**. Bạn cũng có thể đọc bản toàn trang tại đường dẫn `/labs/<mã-lab>/writeup`.

Lời giải không chỉ đưa ra bước khai thác mà còn giải thích quá trình suy luận, nguyên nhân gốc và cách vá lỗ hổng. Bạn nên đọc hết phần nguyên nhân và cách vá kể cả khi đã lấy được flag.

### Đặt lại dữ liệu lab khi cần

Nếu quá trình thử nghiệm làm hỏng dữ liệu mẫu trong ứng dụng lab, bạn bấm nút **Làm lại từ đầu** ngay trên giao diện của tab lab. Dữ liệu trong vùng riêng của bạn sẽ được dựng lại về trạng thái ban đầu sau vài giây.

Thao tác này chỉ đặt lại dữ liệu bên trong lab và đăng xuất tài khoản giả lập của lab đó. Tiến độ đã giải, thời gian hoạt động và các ghi chú trên portal được giữ nguyên.

## 6. Phạm vi thử nghiệm và kênh báo lỗi nền tảng

### Phạm vi được phép và ngoài phạm vi

**Trong phạm vi được phép:** bạn chỉ được kiểm thử và khai thác trên địa chỉ URL của môi trường lab mở ra từ nút **Mở lab** trong tài khoản của chính mình.

**Ngoài phạm vi (không được làm):**

- **Không tấn công portal:** trang đăng nhập, danh sách lab, API nộp flag và khu vực giảng viên không phải mục tiêu thực hành.
- **Không quét hạ tầng hoặc tác động tài khoản khác:** không dò quét máy chủ, không can thiệp vào phiên hay dữ liệu của người học khác.
- **Không dùng kỹ thuật trên hệ thống bên ngoài:** mọi kỹ thuật học tại đây chỉ được áp dụng trên hệ thống bạn có sự cho phép rõ ràng.

### Kênh báo lỗi nền tảng

Nếu lab gặp lỗi kỹ thuật (không mở được, lỗi máy chủ, dữ liệu mẫu bị sai) hoặc bạn phát hiện lỗ hổng bảo mật trên chính portal, hãy dừng thử nghiệm thêm và báo riêng cho giảng viên phụ trách lớp. **Không** đăng chi tiết lỗi bảo mật công khai trong kênh chung để tránh ảnh hưởng tới dữ liệu và tiến độ của lớp học.

Khi gửi báo lỗi, bạn cung cấp mã lab (hoặc đường dẫn gặp lỗi), thời điểm xảy ra và các bước tái hiện ngắn gọn. Người học phát hiện và báo lỗi nền tảng có trách nhiệm sẽ được ghi nhận.
