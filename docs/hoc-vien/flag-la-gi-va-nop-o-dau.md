# Flag là gì và nộp ở đâu

![Sơ đồ ba bước tìm và nộp flag trên Try2AT](../../apps/web/public/images/flag-submission-guide.svg)

## Flag là gì

Flag là chuỗi ký tự chứng minh bạn đã khai thác đúng lỗ hổng mục tiêu của một lab. Chuỗi luôn bắt đầu bằng `FLAG{`, kết thúc bằng `}`, và có phần ruột gồm 20 ký tự chữ thường hoặc chữ số.

Ví dụ định dạng minh hoạ (không phải flag thật):

```text
FLAG{vi-du-minh-hoa-khong-phai-flag-that}
```

Flag không nằm sẵn trong mã nguồn hay trang ban đầu của lab. Chuỗi chỉ xuất hiện tại vị trí dữ liệu mục tiêu khi bạn thực hiện đúng bước khai thác.

## Vì sao mỗi người học có flag riêng

Hệ thống không lưu sẵn danh sách flag cố định. Khi bạn nộp, portal tự tính lại flag dựa trên mã lab và tài khoản của chính bạn.

Hai người học làm cùng một lab luôn nhận hai chuỗi flag khác nhau. Vì vậy, bạn không thể dùng flag lấy từ người khác để hoàn thành lab.

Nếu bạn nộp flag thuộc về một người học khác, hệ thống vẫn báo chưa đúng. Sự kiện đó đồng thời được ghi nhận vào hàng chờ để giảng viên kiểm tra.

## Nộp flag ở đâu

Mỗi lab có ô nộp ngay trên trang chi tiết lab của portal. Bạn thực hiện theo ba bước sau:

1. Sao chép trọn chuỗi `FLAG{...}` bạn tìm được trong tab **Môi trường lab**.
2. Quay lại trang chi tiết lab trên portal và cuộn tới khung **Nộp flag** nằm ngay dưới khung **Môi trường lab**.
3. Dán chuỗi vào ô nhập (ô tự cắt khoảng trắng thừa ở hai đầu khi bạn dán) rồi bấm **Nộp**.

Khi chuỗi khớp, portal đổi trạng thái sang **Đã hoàn thành** và ghi lại mốc thời gian giải. Với lab thông thường, mục lời giải chi tiết **L4** trong khung **Thang gợi ý** sẽ tự động mở để bạn đối chiếu cách làm và cách vá.

Với bài thi cuối chương, thao tác nộp và xác nhận flag hoàn toàn giống nhau. Khác biệt duy nhất là bài thi cuối chương không có thang gợi ý trung gian.

## Giới hạn nộp và những điều không nên làm

Mỗi lab cho phép nộp tối đa **10 lần trong 5 phút**. Quy định này nhằm ngăn việc thử đoán liên tục thay vì phân tích lỗ hổng. Nếu chạm giới hạn, bạn đợi hết khung 5 phút rồi nộp lại.

| Không làm                           | Vì sao                                                                                                                |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Tấn công hoặc dò quét trang portal  | Portal chỉ dùng để quản lý tiến độ và nộp flag. Bạn chỉ thực hành trên tab **Môi trường lab** mở riêng.               |
| Dùng flag của người học khác        | Mỗi tài khoản có flag riêng theo từng lab nên flag của người khác không hợp lệ và sẽ được báo cho giảng viên xem xét. |
| Bỏ bớt `FLAG{` hoặc dấu `}` khi dán | Hệ thống đối chiếu trọn chuỗi nên thiếu khung bao sẽ bị tính là nộp sai.                                              |
