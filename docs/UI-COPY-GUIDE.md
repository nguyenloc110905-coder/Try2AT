# Quy ước viết chữ trong giao diện (`DSN-057`)

Tài liệu này quy định thống nhất cách viết toàn bộ chữ hiển thị trên portal Try2AT (đồng bộ với `CONVENTIONS.md` mục 7) để giao diện rõ ràng, bình tĩnh và tôn trọng người học.

## 1. Giọng văn và xưng hô

- Gọi người dùng là **bạn**. Không xưng "chúng tôi", không nhân hoá hệ thống, không giảng đạo hay đùa cợt.
- Câu ngắn, tối đa ba câu một đoạn. Không đổ lỗi cho người học khi xảy ra sự cố.

| Đúng                                             | Sai                                                                           |
| ------------------------------------------------ | ----------------------------------------------------------------------------- |
| Không mở được lab. Thử lại sau vài phút.         | Chúng tôi rất tiếc, hệ thống của chúng tôi hiện không thể mở bài lab cho bạn! |
| Chưa đúng. Kiểm tra lại chuỗi flag bạn lấy được. | Bạn đã nhập sai rồi! Hãy cố gắng hơn nhé!                                     |

## 2. Viết hoa và dấu câu

- Chỉ viết hoa chữ cái đầu câu và danh từ riêng (sentence case). Không viết hoa mỗi đầu từ kiểu Title Case tiếng Anh.
- Không dùng dấu chấm than (`!`) trong thông báo lỗi hay nhãn nút.
- Nhãn nút, tiêu đề ngắn, mục điều hướng không đặt dấu chấm cuối câu. Câu đầy đủ trong mô tả và thông báo lỗi có dấu chấm cuối câu.

| Đúng             | Sai                   |
| ---------------- | --------------------- |
| Danh sách lab    | Danh Sách Các Bài Lab |
| Mở lab           | Mở Lab!               |
| Lưu tên hiển thị | Lưu Tên Hiển Thị.     |

## 3. Cách viết thông báo lỗi (cấu trúc ba phần)

Mọi thông báo lỗi theo tối đa ba phần (bỏ phần không cần thiết):

1. Chuyện gì xảy ra.
2. Vì sao, nếu người học cần biết.
3. Làm gì tiếp.

Tuyệt đối không hiển thị mã lỗi kỹ thuật thô (`RATE_LIMITED`, `403`, vết ngăn xếp) cho người dùng.

| Đúng                                                                             | Sai                                 |
| -------------------------------------------------------------------------------- | ----------------------------------- |
| Bạn đã nộp 10 lần trong 5 phút. Thử lại sau 3 phút nữa.                          | Lỗi: RATE_LIMITED (429)             |
| Không tải được danh sách lab do mất kết nối mạng. Kiểm tra mạng rồi bấm Thử lại. | Đã có lỗi xảy ra.                   |
| Email hoặc mật khẩu chưa đúng. Kiểm tra lại thông tin đăng nhập.                 | Email không tồn tại trong hệ thống. |

## 4. Nhãn nút và hộp thoại xác nhận

- Dùng động từ nêu rõ hành động sẽ xảy ra. Tránh "OK", "Xác nhận", "Gửi" chung chung.
- Nút đóng hộp thoại xác nhận ghi rõ "Để sau" hoặc "Không xoá" thay vì "Huỷ" khi dễ nhầm với huỷ tác vụ đang chạy.

| Đúng                                            | Sai                            |
| ----------------------------------------------- | ------------------------------ |
| Mở lab · Nộp flag · Lưu ghi chú · Xoá tài khoản | OK · Xác nhận · Gửi · Tiếp tục |
| Không xoá (trong hộp thoại xoá tài khoản)       | Huỷ                            |

## 5. Trạng thái rỗng, chữ số và đơn vị

- Trạng thái rỗng phải giải thích vì sao trống và gợi ý một bước tiếp theo, không để bảng trắng.
- Số dưới mười viết chữ trong câu văn thường; viết bằng chữ số trong bảng, bộ đếm và thông số.
- Thời lượng ghi đầy đủ đơn vị: `45 phút`, không viết tắt `45p` hay `45'`. Thời điểm hiển thị theo giờ địa phương của người xem.

| Đúng                                                                           | Sai                         |
| ------------------------------------------------------------------------------ | --------------------------- |
| Bạn cần thêm 15 phút hoạt động hoặc năm lần nộp sai.                           | Cần thêm 15p hoặc 5 lần sai |
| Chưa có ghi chú nào. Viết ít nhất ba dòng về những gì bạn đã thử để mở mức L3. | (trống)                     |

## 6. Bảng thuật ngữ thống nhất

| Dùng trong giao diện | Không dùng                         |
| -------------------- | ---------------------------------- |
| lab                  | bài lab, phòng lab, challenge      |
| flag                 | cờ, đáp án                         |
| gợi ý                | hint                               |
| bài thi cuối chương  | capstone (chỉ dùng trong mã nguồn) |
| người học            | học viên, sinh viên, user          |
| giảng viên           | admin, quản trị viên               |
| hàng chờ xem xét     | danh sách gian lận                 |

## 7. Ngôn ngữ trung tính cho gợi ý và tín hiệu bất thường

- Mở gợi ý là thao tác học tập bình thường: không dùng từ mang ý phán xét hay gây xấu hổ.
- Ở khu giảng viên, không dùng từ kết tội như "gian lận" hay "copy bài"; dùng từ trung tính ("mục cần xem xét", "flag thuộc về tài khoản khác").

| Đúng                                                                                       | Sai                                            |
| ------------------------------------------------------------------------------------------ | ---------------------------------------------- |
| Mục cần xem xét: flag trùng với tài khoản khác. Hãy trao đổi trực tiếp trước khi kết luận. | Phát hiện học viên gian lận flag!              |
| Mở gợi ý mức L2 sẽ được ghi lại trong tiến độ của bạn.                                     | Cảnh báo: mở gợi ý sẽ bị giảng viên phạt điểm. |
