# Cơ chế gợi ý trên Try2AT

Khi gặp bế tắc trong lúc làm lab, việc mở gợi ý là hoàn toàn bình thường trong quá trình học. Try2AT chia thang gợi ý thành năm mức từ `L0` đến `L4` với độ cụ thể tăng dần. Cách chia này giúp bạn nhận đúng phần định hướng đang thiếu mà không bị lộ lời giải quá sớm.

## 1. Năm mức gợi ý từ L0 đến L4

Mỗi lab có hướng dẫn đều đi kèm mục **Thang gợi ý** ở cột bên phải trang chi tiết lab. Các mức chưa đạt điều kiện chỉ hiển thị yêu cầu còn thiếu; máy chủ chỉ gửi nội dung gợi ý khi bạn đạt đủ điều kiện mở.

| Mức  | Tên mức              | Cung cấp thông tin gì                                         | Không cung cấp gì                                | Điều kiện mở                                                                        |
| ---- | -------------------- | ------------------------------------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------- |
| `L0` | Nguyên lý            | Nguyên lý chung của lớp lỗ hổng và tài liệu nền tảng          | Bất kỳ chi tiết nào về lab hiện tại              | Luôn mở sẵn                                                                         |
| `L1` | Vùng cần nhìn        | Vùng chức năng hoặc luồng thao tác cần tập trung quan sát     | Tên lỗ hổng cụ thể hay cách khai thác            | Luôn mở sẵn                                                                         |
| `L2` | Câu hỏi dẫn          | Một câu hỏi định hướng giúp bạn kiểm tra giả thuyết           | Câu trả lời trực tiếp cho câu hỏi đó             | Đạt 30 phút hoạt động thực hoặc 5 lần nộp flag sai                                  |
| `L3` | Kỹ thuật và tài liệu | Tên kỹ thuật cần áp dụng và một liên kết tài liệu ngoài       | Payload, tham số cụ thể hoặc từng bước khai thác | Đã mở `L2` và lưu ít nhất 1 ghi chú hợp lệ (tối thiểu 3 dòng, mỗi dòng hơn 3 ký tự) |
| `L4` | Lời giải             | Toàn bộ lời giải: suy luận, khai thác, nguyên nhân và cách vá | —                                                | Đã nộp đúng flag, hoặc sau 7 ngày kể từ lần mở lab đầu tiên                         |

Hai mức `L0` và `L1` luôn mở sẵn để bạn nắm kiến thức nền và khoanh vùng chỗ cần kiểm thử ngay từ đầu. Mức `L3` dừng ở tên kỹ thuật và tài liệu tham khảo để bạn vẫn tự dựng payload và hiểu bản chất lỗ hổng.

## 2. Cách hệ thống tính điều kiện mở

### Điều kiện mở L2: thời gian hoạt động thực hoặc số lần thử

`L2` tự mở khi bạn đạt một trong hai điều kiện: tích luỹ đủ 30 phút hoạt động thực hoặc có năm lần nộp flag sai. Hệ thống tính thời gian hoạt động khi bạn tương tác trực tiếp với ứng dụng lab, nộp flag, lưu ghi chú hoặc giữ tab chi tiết lab hiển thị. Nếu khoảng nghỉ giữa hai lần tương tác dài hơn năm phút, hệ thống chỉ cộng tối đa năm phút cho khoảng đó.

**Không** mở tab lab rồi bỏ đó để chờ đủ 30 phút. Thời gian treo máy không được cộng dồn, nên cách hiệu quả nhất vẫn là kiểm thử trực tiếp trên ứng dụng.

### Điều kiện mở L3: viết ghi chú những gì bạn đã thử

Khi `L2` đã mở, khung ghi chú xuất hiện ngay phía dưới danh sách gợi ý. Bạn viết tối thiểu ba dòng, mỗi dòng dài hơn ba ký tự, rồi bấm **Lưu ghi chú** để mở `L3`. Bản nháp chưa lưu được trình duyệt giữ tạm nên không mất khi bạn chuyển tab.

Một ghi chú rõ ràng nên tóm tắt thao tác đã thử, kết quả quan sát được và suy luận hiện tại của bạn. Ví dụ ghi chú hợp lệ:

```text
Đã thử đăng nhập bằng tài khoản thường và gọi yêu cầu xem chi tiết đơn hàng của chính mình.
Khi đổi mã đơn hàng sang một số khác, máy chủ vẫn trả dữ liệu thay vì từ chối truy cập.
Tôi cho rằng máy chủ chỉ kiểm tra đơn hàng có tồn tại chứ chưa kiểm tra quyền sở hữu.
```

**Không** gõ ba dòng ký tự lặp hoặc câu vô nghĩa chỉ để vượt bộ đếm. Việc tự tóm tắt lại quá trình kiểm thử thường giúp bạn phát hiện giả thuyết còn bỏ sót trước cả khi đọc `L3`.

### Điều kiện mở L4: lời giải đầy đủ

`L4` mở ngay khi bạn nộp đúng flag, hoặc tự mở sau bảy ngày kể từ lần mở lab đầu tiên để bạn không bị kẹt vô thời hạn. Bạn có thể đọc lời giải ngay trong mục **Thang gợi ý** hoặc xem bản toàn trang tại `/labs/<mã-lab>/writeup`.

Ngay cả khi đã tự tìm ra flag, bạn vẫn nên đọc phần nguyên nhân gốc và cách vá trong `L4`. Phần này giúp bạn thấy rõ vì sao lỗ hổng xuất hiện và cách phòng tránh khi viết mã thực tế.

## 3. Lưu ý với bài thi cuối chương

Bài thi cuối chương (gắn thẻ **Bài tổng hợp** trên giao diện) **không** có gợi ý `L0`–`L3` và không có đề bài hướng dẫn chi tiết. Mục tiêu của dạng bài này là giúp bạn tự rà soát ứng dụng, nhận diện lỗ hổng và kết nối kiến thức đã luyện trong chương. Bạn chỉ đối chiếu lời giải sau khi đã hoàn thành.

Trên trang bài thi cuối chương, cột **Thang gợi ý** không hiển thị và đó là thiết kế mặc định, không phải lỗi giao diện. Nếu cần ôn lại kiến thức nền, bạn có thể quay lại xem `L0` hoặc lời giải của các lab trước trong cùng chương.

## 4. Ghi nhận lịch sử gợi ý và đánh giá

Hệ thống ghi nhận mức gợi ý bạn đã mở, thời gian hoạt động, số lần nộp sai và ghi chú thực hành. Dữ liệu này chỉ phục vụ theo dõi hành trình học của bạn và giúp giảng viên nhận ra chỗ nhiều người học thường vướng để hỗ trợ kịp thời hoặc cải thiện lab.

Try2AT **không** trừ điểm khi bạn mở gợi ý và **không** có bảng xếp hạng giữa các người học. Hai người học hoàn thành cùng một lab đều có trạng thái **Đã giải** như nhau, dù một người chỉ đọc `L0` và người kia mở tới `L3`.

## Tài liệu liên quan

- [Hướng dẫn sử dụng nền tảng](huong-dan-su-dung.md)
- [Cơ chế hệ thống gợi ý](../HINTS-SYSTEM.md)
- [Định nghĩa hoạt động trong lab](../LAB-ACTIVITY.md)
