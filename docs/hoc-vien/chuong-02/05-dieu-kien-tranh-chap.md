# Điều kiện tranh chấp

> Tài liệu nguyên lý mức `L0` thuộc Chương 2 dành cho người học.
>
> Bạn nên đọc trước các bài về vòng đời phiên và yếu tố xác thực thứ hai trong Chương 2 để nắm cách máy chủ quản lý trạng thái người dùng trên nhiều yêu cầu nối tiếp.

---

## 1. Mở đầu từ chiếc ghế cuối cùng trong phòng chiếu phim

Hãy hình dung một phòng chiếu phim chỉ còn duy nhất một ghế trống là `C08`. Hai khách hàng đứng ở hai quầy bán vé cạnh nhau và cùng hỏi mua đúng chiếc ghế đó vào cùng một giây.

Cả hai nhân viên cùng mở bảng sơ đồ ghế chung và thấy `C08` vẫn đang trống. Trước khi nhân viên thứ nhất kịp gạch tên chiếc ghế trên bảng, nhân viên thứ hai cũng gật đầu xác nhận bán vé. Kết quả là cả hai khách hàng đều cầm trên tay tấm vé hợp lệ cho cùng một chỗ ngồi.

Trên ứng dụng web, tình huống tương tự xảy ra mỗi khi nhiều yêu cầu song song cùng đọc và thay đổi một trạng thái dùng chung mà không có cơ chế đồng bộ. Lớp lỗi này gọi là **điều kiện tranh chấp (Race Condition)**, và dạng phổ biến nhất trong ứng dụng web là **TOCTOU (Time-of-Check to Time-of-Use)**.

---

## 2. Vì sao máy chủ web tạo ra điều kiện tranh chấp

Khi viết mã xử lý một yêu cầu HTTP, bạn thường đọc từng dòng từ trên xuống dưới và dễ tưởng tượng máy chủ chạy xong trọn vẹn yêu cầu này rồi mới nhận yêu cầu tiếp theo. Thực tế vận hành của máy chủ web không diễn ra theo hàng một như vậy.

Để phục vụ nhiều người dùng cùng lúc, máy chủ web xử lý đồng thời qua nhiều luồng thực thi, vòng lặp sự kiện bất đồng bộ (async I/O) hoặc nhiều tiến trình chạy song song phía sau bộ cân bằng tải. Khi luồng thứ nhất tạm dừng vài mili giây để chờ cơ sở dữ liệu hoặc dịch vụ mạng phản hồi, máy chủ lập tức chuyển sang phục vụ luồng thứ hai.

**Điều kiện tranh chấp** xuất hiện khi kết quả cuối cùng của chương trình phụ thuộc vào thứ tự xen kẽ khó đoán trước giữa các luồng đang cùng truy cập một tài nguyên chung. Khi luồng xử lý tách bước kiểm tra điều kiện và bước cập nhật trạng thái thành hai thao tác rời nhau, khoảng thời gian xen giữa hai bước đó tạo thành cửa sổ **TOCTOU (Time-of-Check to Time-of-Use)**:

- **Thời điểm kiểm tra (Time-of-Check):** ứng dụng đọc trạng thái hiện tại từ kho dữ liệu và kiểm tra xem điều kiện nghiệp vụ có thoả mãn hay không.
- **Khoảng cửa sổ tranh chấp:** giữa lúc kiểm tra xong và lúc ghi dữ liệu mới, ứng dụng phải chờ xử lý logic, gọi mạng hoặc chờ lượt ghi xuống cơ sở dữ liệu.
- **Thời điểm sử dụng (Time-of-Use):** ứng dụng thực hiện hành động nghiệp vụ và ghi trạng thái mới dựa trên giả định rằng trạng thái lúc kiểm tra vẫn chưa hề thay đổi.

Nếu một yêu cầu thứ hai chen vào đọc đúng bản ghi đó trong khoảng cửa sổ tranh chấp, cả hai yêu cầu đều nhìn thấy trạng thái cũ chưa cập nhật. Cả hai đều vượt qua bước kiểm tra dù quy tắc nghiệp vụ chỉ cho phép một yêu cầu thành công.

---

## 3. Sơ đồ xen kẽ hai luồng và dòng thời gian minh hoạ

### 3.1 Sơ đồ xen kẽ hai luồng đặt chiếc ghế cuối cùng

Xét hệ thống đặt vé phòng chiếu phim lưu trạng thái ghế `C08` ban đầu là `available`. Hàm đặt ghế ở máy chủ thực hiện ba bước tách rời: đọc trạng thái ghế, kiểm tra còn trống rồi mới cập nhật sang `booked` và xuất vé.

```text
Thời gian   Luồng A (khách thứ nhất)             Kho dữ liệu (Ghế C08)        Luồng B (khách thứ hai)
---------   ----------------------------------   --------------------------   ----------------------------------
   T1       Đọc trạng thái ghế C08  ---------->  [status = 'available']
   T2       Thấy 'available' -> hợp lệ                                        Đọc trạng thái ghế C08  <---------
   T3       (đang tạo mã vé, chờ ghi...)         [status = 'available']       Thấy 'available' -> hợp lệ
   T4       Ghi status = 'booked', xuất vé A ->  [status = 'booked', A]       (đang tạo mã vé, chờ ghi...)
   T5                                            [status = 'booked', B]  <--  Ghi status = 'booked', xuất vé B

Kết quả: cả hai luồng đều vượt qua bước kiểm tra và xuất hai vé cho một ghế duy nhất.
```

Điểm mấu chốt nằm giữa mốc `T1` và `T4`. Trong khoảng thời gian đó, luồng A đã kiểm tra xong nhưng chưa kịp ghi trạng thái mới, nên luồng B ở mốc `T2` vẫn đọc được giá trị cũ `available`. Khi luồng B ghi đè ở mốc `T5`, không chỉ hai vé bị cấp trùng mà thông tin người giữ ghế của luồng A còn bị ghi mất (hiện tượng **cập nhật bị mất — lost update**).

### 3.2 Bảng dòng thời gian với phiếu lượt tập thể dục

Một ví dụ trung lập khác là hệ thống quản lý thẻ thành viên phòng tập thể dục, trong đó tài khoản chỉ còn đúng một lượt tập (`remaining = 1`). Khi có hai yêu cầu đổi lượt tập đến cùng lúc, mẫu mã đọc giá trị cũ rồi tính `remaining - 1` ở bộ nhớ ứng dụng sẽ chạy xen kẽ như sau:

| Thời điểm | Yêu cầu 1                             | Yêu cầu 2                             | Giá trị `remaining` trong kho dữ liệu |
| --------- | ------------------------------------- | ------------------------------------- | ------------------------------------- |
| `T1`      | Đọc `remaining` nhận giá trị `1`      | Chưa bắt đầu                          | `1`                                   |
| `T2`      | Kiểm tra `1 >= 1` (đạt)               | Đọc `remaining` nhận giá trị `1`      | `1`                                   |
| `T3`      | Ghi `remaining = 0`, cấp lượt vào cửa | Kiểm tra `1 >= 1` (đạt)               | `0`                                   |
| `T4`      | Trả phản hồi thành công               | Ghi `remaining = 0`, cấp lượt vào cửa | `0`                                   |

Cả hai yêu cầu đều thấy `remaining` bằng một tại thời điểm kiểm tra nên cùng cấp lượt vào cửa. Giá trị cuối cùng trong cơ sở dữ liệu là `0` thay vì phản ánh đúng hai lượt đã cấp, khiến dấu vết bất thường khó bị phát hiện nếu hệ thống không lưu sổ nhật ký giao dịch riêng.

---

## 4. Các nhóm điều kiện kiểm tra một lần dễ bị phá vỡ

Bất kỳ quy tắc nghiệp vụ nào dựa trên việc đọc một trạng thái rồi quyết định cho phép hay từ chối đều có thể sụp đổ dưới điều kiện tranh chấp. Trong ứng dụng web thực tế, bốn nhóm tình huống dưới đây xuất hiện thường xuyên nhất.

### 4.1 Giới hạn dùng mã và tài nguyên một lần

Nhiều tính năng cho phép mỗi tài khoản dùng một mã ưu đãi duy nhất, đổi một phiếu mượn sách đặc biệt tại thư viện hoặc xác minh một mã dùng một lần (như mã dự phòng MFA ở bài trước). Nếu máy chủ kiểm tra cột `used = false` bằng một câu truy vấn đọc rồi mới chạy câu lệnh cập nhật `used = true` sau khi xử lý xong, hai yêu cầu song song đều thấy `used = false` và cùng tiêu thụ mã đó nhiều lần.

### 4.2 Kiểm tra số dư và hạn mức

Trong chức năng trừ điểm thưởng, trừ số dư ví điện tử hoặc kiểm tra hạn mức chi tiêu theo ngày, hệ thống phải đảm bảo tổng mức tiêu thụ không bao giờ vượt số dư hiện có. Nếu ứng dụng đọc số dư hiện tại vào biến cục bộ, kiểm tra `balance >= amount`, rồi gửi lệnh ghi `balance = balance - amount` tách rời, nhiều yêu cầu đồng thời có thể vượt qua bước kiểm tra trên cùng một số dư gốc và khiến tổng giá trị giải ngân vượt quá tiền thực có.

### 4.3 Giới hạn số lần thử

Các lớp chống dò mật khẩu hoặc mã xác thực thường đếm số lần nhập sai theo từng tài khoản hoặc phiên làm việc, ví dụ khoá tạm sau năm lần sai. Khi máy chủ đọc bộ đếm `failed_attempts`, so sánh với ngưỡng cho phép rồi mới cộng thêm một và ghi lại, loạt yêu cầu gửi đến đồng thời có thể cùng đọc một giá trị nhỏ hơn ngưỡng. Kết quả là hệ thống xử lý vượt quá số lần thử cho phép trước khi bộ đếm kịp tăng lên mức khoá.

### 4.4 Giới hạn suất và chuyển trạng thái một lần

Các tài nguyên khan hiếm như chiếc ghế cuối cùng trong phòng chiếu phim, suất đăng ký cuối cùng của buổi hội thảo hoặc thao tác duyệt một phiếu mượn thư viện từ `pending` sang `approved` đều đòi hỏi chỉ một yêu cầu được quyền chuyển trạng thái. Khi thiếu cơ chế đồng bộ, hai yêu cầu cùng đọc thấy trạng thái ban đầu hợp lệ sẽ cùng thực hiện hành động chuyển trạng thái và tạo ra bản ghi trùng lặp hoặc vượt quá sức chứa thực tế.

Bảng dưới đây tóm tắt bốn nhóm rủi ro thường gặp:

| Nhóm tình huống           | Điều kiện bất biến cần giữ                                 | Chỗ vỡ khi đọc và ghi tách rời                                     |
| ------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------ |
| Giới hạn dùng mã một lần  | Mỗi mã hoặc phiếu chỉ tiêu thụ tối đa `1` lần              | Nhiều luồng cùng đọc `used = false` trước khi luồng đầu ghi `true` |
| Số dư và hạn mức          | Tổng khấu trừ không vượt quá `balance` hiện có             | Nhiều luồng cùng thấy đủ số dư ban đầu và đều chấp nhận khấu trừ   |
| Giới hạn số lần thử       | Số lần thử sai không vượt quá ngưỡng khoá                  | Nhiều luồng cùng đọc bộ đếm cũ và vượt qua cổng kiểm tra ngưỡng    |
| Giới hạn suất, trạng thái | Số suất cấp không vượt sức chứa; chuyển trạng thái một lần | Nhiều luồng cùng thấy còn suất trống hoặc trạng thái chờ xử lý     |

---

## 5. Nguyên lý phòng tránh điều kiện tranh chấp

Cách giải quyết triệt để điều kiện tranh chấp không nằm ở việc cố viết mã ứng dụng chạy nhanh hơn để thu hẹp khoảng trễ. Bạn cần loại bỏ hoàn toàn khoảng hở giữa bước kiểm tra và bước cập nhật bằng các cơ chế đồng bộ có bảo chứng từ tầng kho dữ liệu.

### 5.1 Kiểm tra ở tầng kho dữ liệu thay vì bộ nhớ ứng dụng

Một ứng dụng web hiện đại thường chạy nhiều tiến trình hoặc nhiều máy chủ song song để chịu tải. Mỗi tiến trình có vùng bộ nhớ RAM riêng biệt, nên biến cờ hay bộ khoá đặt trong bộ nhớ ứng dụng không thể đồng bộ các yêu cầu đi vào hai tiến trình khác nhau.

Cơ sở dữ liệu hoặc kho lưu trữ trạng thái dùng chung là điểm hội tụ duy nhất nhìn thấy toàn bộ yêu cầu từ mọi tiến trình. Do đó, mọi điều kiện bất biến về số dư, số suất còn lại hay trạng thái dùng một lần phải được thực thi trực tiếp tại tầng kho dữ liệu.

### 5.2 Cập nhật có điều kiện nguyên tử

Với các thao tác chỉ đụng một bản ghi, giải pháp gọn và hiệu quả nhất là gộp bước kiểm tra điều kiện và bước ghi cập nhật vào **một câu lệnh nguyên tử duy nhất**. Động cơ cơ sở dữ liệu đảm bảo điều kiện ở mệnh đề `WHERE` được đánh giá cùng lúc với thao tác ghi dưới khoá ghi nội bộ của dòng dữ liệu đó.

Ví dụ với bài toán trừ số dư ví điểm thưởng:

```sql
UPDATE wallets
SET balance = balance - :amount
WHERE account_id = :accountId
  AND balance >= :amount;
```

Tương tự với bài toán đặt chiếc ghế cuối cùng trong phòng chiếu phim:

```sql
UPDATE seats
SET status = 'booked', holder_id = :holderId
WHERE seat_id = :seatId
  AND status = 'available';
```

Khi hai yêu cầu chạy câu lệnh trên cùng một khoảnh khắc, cơ sở dữ liệu tuần tự hoá thao tác ghi trên cùng dòng dữ liệu. Yêu cầu đến trước cập nhật thành công và nhận về **một** dòng bị ảnh hưởng (`affected rows = 1`), còn yêu cầu đến sau thấy điều kiện `WHERE` không còn thoả mãn nên nhận về **không** dòng nào (`affected rows = 0`). Ứng dụng chỉ cần kiểm tra đúng số dòng bị ảnh hưởng để quyết định cấp vé hay từ chối, không còn cửa sổ TOCTOU.

### 5.3 Giao dịch nguyên tử kết hợp khoá dòng

Nhiều quy trình nghiệp vụ cần cập nhật đồng thời nhiều bảng trong một chỉnh thể thống nhất, chẳng hạn vừa trừ số dư ví, vừa ghi bản ghi phiếu mượn thư viện, vừa tạo dòng lịch sử giao dịch. Khi đó, một câu lệnh `UPDATE` đơn lẻ chưa đủ mà cần gom toàn bộ chuỗi thao tác vào một **giao dịch cơ sở dữ liệu (transaction)** kèm cơ chế khoá dòng ghi.

Trong SQL chuẩn (như PostgreSQL hay MySQL InnoDB), mẫu phổ biến là đọc bản ghi mục tiêu bằng **`SELECT ... FOR UPDATE`** ngay bên trong giao dịch:

```sql
BEGIN;

SELECT balance
FROM wallets
WHERE account_id = :accountId
FOR UPDATE;

-- Kiểm tra balance >= :amount ngay trên dữ liệu đã được khoá dòng
-- Nếu đạt: cập nhật số dư và chèn bản ghi giao dịch, sau đó COMMIT
-- Nếu không đạt: huỷ bằng ROLLBACK

COMMIT;
```

Mệnh đề `FOR UPDATE` giữ khoá độc quyền trên dòng ví đó cho tới khi giao dịch kết thúc bằng `COMMIT` hoặc `ROLLBACK`. Nếu một giao dịch thứ hai gọi `SELECT ... FOR UPDATE` trên cùng tài khoản, cơ sở dữ liệu sẽ buộc giao dịch thứ hai chờ cho đến khi giao dịch thứ nhất hoàn tất, rồi mới đọc được số dư mới nhất đã cập nhật.

Cần lưu ý rằng mức cô lập mặc định của nhiều hệ quản trị cơ sở dữ liệu (thường là `READ COMMITTED`) chỉ ngăn đọc dữ liệu chưa xác nhận, không tự ngăn hai giao dịch đọc cùng một giá trị cũ rồi lần lượt ghi đè nếu bạn không dùng khoá dòng `FOR UPDATE` hoặc mức cô lập cao hơn như `SERIALIZABLE`.

### 5.4 Ràng buộc duy nhất và khoá chống trùng lặp

Ngay cả khi logic ứng dụng có sơ suất, **ràng buộc duy nhất (`UNIQUE`)** ở tầng cơ sở dữ liệu vẫn đóng vai trò lưới an toàn cuối cùng không thể bị vượt qua bởi hai luồng chạy song song. Ví dụ, đặt ràng buộc `UNIQUE(showtime_id, seat_id)` trên bảng đặt vé phòng chiếu phim hoặc `UNIQUE(account_id, voucher_code)` trên bảng sử dụng phiếu thư viện đảm bảo hệ quản trị cơ sở dữ liệu tự động từ chối mọi bản ghi trùng thứ hai.

Bên cạnh đó, các thao tác tạo đơn, trừ tiền hay xác nhận phiếu cần kết hợp **khoá chống trùng lặp (idempotency key)**. Mỗi yêu cầu từ phía khách mang theo một mã duy nhất cho hành động đó, được lưu cùng ràng buộc `UNIQUE` tại máy chủ. Nếu cùng một hành động bị gửi lặp lại do mạng chập chờn hoặc gửi đồng thời nhiều lần, máy chủ chỉ thực thi đúng một lần duy nhất và trả lại kết quả đã lưu của lần xử lý đầu tiên.

Bảng dưới đây đối chiếu bốn cơ chế phòng tránh ở tầng dữ liệu:

| Cơ chế phòng tránh                         | Phù hợp nhất khi nào                                       | Lưu ý bắt buộc khi áp dụng                                          |
| ------------------------------------------ | ---------------------------------------------------------- | ------------------------------------------------------------------- |
| Cập nhật có điều kiện (`UPDATE ... WHERE`) | Kiểm tra và cập nhật gọn trên một dòng dữ liệu             | Bắt buộc kiểm tra số dòng bị ảnh hưởng (`affected rows = 1`)        |
| Giao dịch + `SELECT ... FOR UPDATE`        | Nghiệp vụ nhiều bước chạm nhiều bảng cần nhất quán         | Giữ giao dịch ngắn gọn, tránh gọi mạng bên ngoài khi đang giữ khoá  |
| Ràng buộc `UNIQUE` ở cơ sở dữ liệu         | Chống tạo bản ghi trùng (đặt ghế, dùng mã một lần)         | Bắt mã lỗi vi phạm ràng buộc duy nhất và trả phản hồi nghiệp vụ gọn |
| Khoá idempotency (`idempotency key`)       | Chống thực thi trùng khi gửi lặp hoặc mạng thử lại yêu cầu | Lưu khoá kèm ràng buộc `UNIQUE` và gắn chặt với đúng danh tính gọi  |

---

## 6. Những hiểu nhầm thường gặp và điều không nên làm

Hiểu rõ các cách xử lý sai dưới đây giúp bạn không vô tình để lại cửa sổ tranh chấp khi thiết kế hoặc đánh giá ứng dụng:

- **Không dùng biến cờ hoặc khoá trong bộ nhớ ứng dụng làm hàng rào bảo vệ duy nhất.** Khoá trong RAM chỉ có tác dụng trong phạm vi một tiến trình đơn lẻ và hoàn toàn mất tác dụng khi hệ thống chạy nhiều tiến trình hoặc nhiều máy chủ song song.
- **Không chèn độ trễ nhân tạo hoặc làm chậm phản hồi để né va chạm.** Việc thêm thời gian chờ không đóng cửa sổ TOCTOU mà thậm chí còn kéo dài khoảng thời gian dễ bị chen ngang và làm giảm hiệu năng hệ thống.
- **Không chỉ khoá nút bấm trên giao diện trình duyệt sau lần nhấn đầu tiên.** Vô hiệu hoá nút bấm giúp tránh thao tác nhấp đúp vô tình của người dùng bình thường, nhưng hoàn toàn không ngăn được nhiều yêu cầu đồng thời đi thẳng tới máy chủ.
- **Không đọc dữ liệu trước khi mở giao dịch rồi mới đưa vào giao dịch để ghi.** Nếu giá trị dùng để kiểm tra được đọc ngoài phạm vi khoá dòng, cửa sổ tranh chấp vẫn tồn tại nguyên vẹn như khi không có giao dịch.
- **Không gọi mạng ra dịch vụ bên ngoài trong lúc đang giữ khoá dòng cơ sở dữ liệu.** Giữ khoá quá lâu khiến các yêu cầu khác phải chờ dây chuyền, dễ gây cạn kiệt kết nối cơ sở dữ liệu hoặc bế tắc khoá (deadlock).
- **Không quên kiểm tra số dòng bị ảnh hưởng sau câu lệnh `UPDATE ... WHERE`.** Một câu lệnh cập nhật có điều kiện không khớp dòng nào vẫn hoàn tất mà không ném lỗi truy vấn; nếu bỏ qua bước kiểm tra này, ứng dụng vẫn tiếp tục cấp tài nguyên dù việc khấu trừ đã không diễn ra.

---

## 7. Tóm tắt và bước tiếp theo

Bạn có thể ghi nhớ nguyên lý điều kiện tranh chấp và cách phòng tránh trong năm điểm cốt lõi sau:

1. **Điều kiện tranh chấp (Race Condition)** xảy ra khi nhiều yêu cầu song song cùng đọc và ghi một trạng thái chia sẻ mà không được đồng bộ hoá đúng cách.
2. Cửa sổ **TOCTOU (Time-of-Check to Time-of-Use)** hình thành giữa thời điểm kiểm tra điều kiện và thời điểm cập nhật trạng thái, làm nhiều yêu cầu cùng nhìn thấy trạng thái cũ hợp lệ.
3. Bốn nhóm điều kiện dễ bị phá vỡ nhất là **giới hạn dùng mã một lần**, **kiểm tra số dư và hạn mức**, **giới hạn số lần thử** và **giới hạn suất hoặc chuyển trạng thái một lần**.
4. Mọi điều kiện bất biến phải được thực thi ở **tầng kho dữ liệu** thông qua **cập nhật có điều kiện nguyên tử (`UPDATE ... WHERE`)**, **giao dịch kết hợp khoá dòng (`SELECT ... FOR UPDATE`)**, **ràng buộc `UNIQUE`** và **khoá idempotency**.
5. Không dựa vào khoá bộ nhớ cục bộ, độ trễ nhân tạo hay chặn nút ở trình duyệt để phòng tranh chấp, và luôn kiểm tra số dòng bị ảnh hưởng sau mỗi lệnh cập nhật có điều kiện.

Đến đây, bạn đã nắm trọn nguyên lý của cả năm nhóm vấn đề lớn trong Chương 2: phiên làm việc, token có chữ ký, uỷ quyền bên thứ ba, yếu tố xác thực thứ hai và điều kiện tranh chấp. Ở bài cuối cùng của Chương 2, bạn sẽ chuyển các nguyên lý này thành mẫu cài đặt cụ thể kèm đoạn mã phòng tránh hoàn chỉnh cho từng loại.
