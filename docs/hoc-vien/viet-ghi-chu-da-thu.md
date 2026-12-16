# Hướng dẫn viết ghi chú đã thử gì

Trước khi mở gợi ý mức `L3` trong một lab, bạn cần đạt điều kiện mở `L2` (30 phút hoạt động hoặc năm lần nộp sai) và lưu một ghi chú về những gì đã thử. Ghi chú hợp lệ gồm tối thiểu ba dòng không trống, mỗi dòng dài từ bốn ký tự trở lên.

## Vì sao cần viết ghi chú trước khi mở L3

Viết lại quá trình làm lab tốn khoảng một đến hai phút, nhưng giúp ích trực tiếp cho chính bạn trong lúc đang bế tắc.

- **Hệ thống hoá quan sát:** Khi tách riêng những gì đã thấy và những gì đã thử, bạn dễ nhận ra giả thuyết nào chưa được kiểm chứng. Nhiều người học tự phát hiện chỗ hổng trong suy luận ngay ở bước viết này.
- **Tránh thử mù quáng:** Ghi chú ngắn giúp bạn không lặp lại cùng một phép thử theo nhiều cách khác nhau. Bạn cũng có điểm tựa rõ ràng để đọc tiếp gợi ý `L3` và ghép vào những gì mình đang có.
- **Giúp cải thiện lab:** Giảng viên có thể xem lại các chỗ người học thường vướng để điều chỉnh đề bài hoặc gợi ý khi mô tả dễ gây hiểu sai.

## Khung ba dòng dễ áp dụng

Bạn không cần viết dài hay trình bày như báo cáo hoàn chỉnh. Chỉ cần điền đúng ba dòng theo khung dưới đây.

1. **Đã quan sát thấy gì:** Ghi rõ tính năng đang xem, request và response đáng chú ý, hoặc tham số đi qua trình duyệt.
2. **Đã đặt giả thuyết và thử gì:** Nêu ngắn gọn bạn nghi ngờ điều gì và đã thay đổi tham số, header hay dữ liệu đầu vào ra sao.
3. **Kết quả trả về và chỗ đang vướng:** Ghi lại mã trạng thái HTTP, nội dung phản hồi nhận được và câu hỏi bạn chưa giải đáp được.

Nếu đã thử nhiều hướng, bạn có thể thêm dòng cho từng phép thử thay vì gộp hết vào một câu dài. Mỗi dòng nên mô tả một ý cụ thể.

## Ví dụ ghi chú tốt

Ba ví dụ dưới đây lấy từ các tình huống ứng dụng web minh hoạ để bạn tham khảo cách ghi chép.

### Ví dụ 1 · Tham số sắp xếp trên trang danh sách

```text
Quan sát: Trang danh sách bài viết gọi GET /articles?sort=date&limit=20, phản hồi JSON trả về đúng thứ tự ngày đăng.
Đã thử: Đặt giả thuyết tham số sort được nối vào truy vấn, thử đổi thành sort=title và sort=date,id rồi gửi lại qua DevTools.
Kết quả và chỗ vướng: Giá trị sort=title hoạt động bình thường, còn sort=date,id trả về HTTP 400 với thông báo "invalid sort" nên chưa rõ server kiểm tra danh sách cho phép hay lọc ký tự.
```

### Ví dụ 2 · Cập nhật thông tin hồ sơ

```text
Quan sát: Biểu mẫu đổi tên hiển thị gửi PATCH /profile với thân JSON gồm hai trường displayName và theme.
Đã thử: Nghi ngờ endpoint nhận thêm trường khác ngoài giao diện nên thử thêm trường plan và verified vào JSON gửi lên.
Kết quả và chỗ vướng: Server vẫn trả về HTTP 200 nhưng tải lại trang thấy chỉ displayName đổi, chưa rõ các trường thêm vào bị bỏ qua hay cần gửi ở endpoint khác.
```

### Ví dụ 3 · Tải tệp báo cáo theo tên

```text
Quan sát: Nút tải báo cáo gửi GET /reports/download?file=summary.pdf và trả về tệp PDF cùng header Content-Disposition.
Đã thử: Giả thuyết tham số file trỏ trực tiếp tới hệ thống tệp nên thử đổi sang tên tệp không tồn tại và thử thêm chuỗi chuyển thư mục cơ bản.
Kết quả và chỗ vướng: Tên tệp không tồn tại trả về HTTP 404, còn chuỗi chuyển thư mục trả về HTTP 403, chưa chắc đường dẫn bị chặn bởi máy chủ web hay bởi mã ứng dụng.
```

Điểm chung của ba ghi chú trên là đều có dữ kiện cụ thể từ request và response, nêu rõ phép thử đã chạy và chỉ ra đúng điểm đang vướng. Nhờ vậy, khi mở gợi ý `L3`, bạn có thể đối chiếu ngay với kết quả vừa thu được.

## Ví dụ ghi chú chưa hữu ích và điều không nên làm

Hệ thống kiểm tra số dòng tối thiểu ở mức cơ bản để tránh bấm nhầm, nhưng giá trị của ghi chú phụ thuộc vào cách bạn viết. Các kiểu ghi chú dưới đây không giúp ích cho việc giải lab.

| Kiểu ghi chú chưa hữu ích          | Ví dụ                                                                      | Vì sao không nên viết                                                                                                 |
| ---------------------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Quá chung chung                    | `Không biết làm`<br>`Đã thử hết rồi`<br>`Bí quá cho xin gợi ý`             | Không có dữ kiện nào để bạn rà lại hướng đi hay biết mình đã bỏ sót bước nào.                                         |
| Gõ ký tự vô nghĩa để qua điều kiện | `aaaa`<br>`bbbb`<br>`cccc`                                                 | Mở được `L3` nhanh hơn vài chục giây nhưng bỏ lỡ bước tự sắp xếp suy luận, dễ tiếp tục bế tắc ngay sau khi đọc gợi ý. |
| Chỉ chép lại đề bài                | `Mục tiêu lấy flag`<br>`Tài khoản đăng nhập được`<br>`Chưa thấy lỗi ở đâu` | Không ghi lại bất kỳ quan sát kỹ thuật hay phép thử thực tế nào trên ứng dụng.                                        |

Ngoài ra, bạn không nên dán toàn bộ HTML hay phản hồi dài hàng trăm dòng vào ô ghi chú. Hãy tóm tắt đúng đường dẫn, tham số, mã trạng thái và phần thông báo khác thường để đọc lại nhanh hơn.

## Kiểm tra nhanh trước khi bấm Lưu ghi chú

Trước khi lưu, bạn có thể rà nhanh ba điểm sau:

- Ghi chú có đủ ba dòng có nội dung, mỗi dòng dài từ bốn ký tự trở lên.
- Người khác đọc vào hiểu được bạn đang nhìn ở tính năng nào và đã gửi thử gì.
- Bạn đã nêu rõ kết quả nhận được thay vì chỉ ghi "không chạy" hay "bị lỗi".

Lưu ghi chú xong, nếu đã đủ điều kiện của `L2`, gợi ý mức `L3` sẽ mở ngay trên cùng màn hình lab. Trong lúc đang gõ, bản nháp của bạn cũng được trình duyệt tự giữ lại để tránh mất chữ khi tải lại trang.
