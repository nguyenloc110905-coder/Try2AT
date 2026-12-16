# Chuẩn hoá mô tả lab Chương 1 theo kết quả rà soát dạy thử

- **Mã task:** `L01-057`
- **Phụ thuộc đầu vào:** Báo cáo tổng hợp `L01-056` (`docs/pilot/ch01-l3-notes-summary.md` trên nhánh `feat/L01-056-tong-hop-ghi-chu-l3-chuong-1`)
- **Phạm vi áp dụng:** `labs/ch01-orders-idor/brief.md` (Lab 1) và chuẩn viết, rà soát `brief.md` cho bốn lab Chương 1 (Lab 1–4)
- **Quy ước đối chiếu:** `CONVENTIONS.md` §6, §7.6, §7.7, §9.3 và bộ hiển thị `apps/web/components/Markdown.tsx`

## 1. Bối cảnh và giới hạn phạm vi

Tài liệu này áp dụng đầy đủ năm nhóm hành động `A57-01` đến `A57-05` từ `L01-056` để loại bỏ các điểm gây hiểu sai trên mô tả lab Chương 1. Mọi chỉnh sửa tập trung vào việc làm rõ bối cảnh, ranh giới thao tác và cơ chế nền tảng mà không làm lộ hướng giải.

### Những việc không làm trong `L01-057`

- **Không sửa `hints.md` (`L0`–`L4`):** thuộc phạm vi `L01-058` để tách biệt việc chỉnh đề bài và việc chỉnh thang gợi ý.
- **Không sửa mã nguồn `core/`, `apps/portal/`, `apps/web/` hay `apps/lab-shop/`:** task chỉ xử lý nội dung mô tả và chuẩn hoá tài liệu, không đổi hành vi kỹ thuật của nền tảng.
- **Không tạo trước thư mục `labs/` cho Lab 2–4:** ba lab này có task triển khai riêng (`L01-017`–`L01-042`); tài liệu này chốt chuẩn bắt buộc khi viết và rà soát `brief.md` cho chúng.
- **Không nhắc cơ chế phát hiện thụ động (`reviewQueue`) hay chi tiết sinh dữ liệu nội bộ:** giữ nguyên bất biến phát hiện và tránh làm người học phân tâm khỏi mục tiêu kỹ thuật.

## 2. Bảng đối chiếu Trước → Sau cho Lab 1 (`labs/ch01-orders-idor/brief.md`)

Tất cả các mục `A57-01` đến `A57-04` từ `L01-056` đã được áp dụng trực tiếp vào `labs/ch01-orders-idor/brief.md`. Bảng dưới đây đối chiếu từng điểm hiểu sai trước và sau khi sửa.

| Mã hành động | Mã hiểu sai (`L01-056`) & nhóm phân loại     | Mô tả trước khi sửa                                                                                                                                                                   | Mô tả sau khi sửa (`labs/ch01-orders-idor/brief.md`)                                                                                                                                                                                                                                                                                       | Ràng buộc không lộ hướng đã giữ                                                         |
| ------------ | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| `A57-01`     | `M1-01`, `M1-03` (`BRIEF-GOAL`)              | Chỉ viết _"lấy được thông tin của một đơn hàng không thuộc về bạn. Thông tin đó chứa flag của bạn."_ Không nêu định dạng flag và dễ gây hiểu nhầm mọi đơn của người khác đều có flag. | Nêu rõ có nhiều đơn hàng thuộc người khác, nhưng chỉ một đơn hàng mục tiêu chứa flag có dạng `FLAG{...}`.                                                                                                                                                                                                                                  | Không nêu tên tài khoản nạn nhân, không nêu tên trường chứa flag, không chứa flag thật. |
| `A57-02`     | `M1-02` (`BRIEF-FLOW`)                       | Không giải thích giao diện tối giản của MiniMart; người học dễ tìm nút ẩn hoặc chuyển sang đoán mật khẩu.                                                                             | Làm rõ giao diện chỉ liệt kê đơn của `alice` qua nút **Đơn hàng của tôi** và không có nút ẩn; hướng dẫn quan sát lưu lượng HTTP trong công cụ trình duyệt hoặc làm việc trực tiếp với API của lab.                                                                                                                                         | Không nêu đường dẫn endpoint cụ thể, không nêu tham số hay phương thức khai thác.       |
| `A57-03`     | `M2-01`, `M2-02` (`PLAT-AUTH`, `PLAT-RESET`) | Chỉ ghi một dòng `Tài khoản của bạn: alice / alice123`. Không phân biệt tài khoản mẫu với phiên tenant và không giải thích nút **Làm lại từ đầu**.                                    | Phân biệt tài khoản mẫu `alice` / `alice123` với tài khoản portal; nhắc luôn bấm **Mở lab** từ portal (liên kết có hiệu lực trong hai phút) trước khi đăng nhập; nêu rõ **Làm lại từ đầu** chỉ đặt lại dữ liệu lab trong phiên hiện tại, đăng xuất tài khoản mẫu (cần đăng nhập lại) và không làm mất tiến độ hay gợi ý đã mở trên portal. | Giữ mỗi đoạn tối đa ba câu, ngôn ngữ phổ thông theo `CONVENTIONS.md` §7.7 và §9.3.      |
| `A57-04`     | `M2-03`, `M2-04` (`PLAT-TENANT`)             | Chỉ ghi ngắn `Phạm vi: chỉ ứng dụng MiniMart ở trang lab. Không tấn công portal.` Chưa nhắc dữ liệu riêng từng người học và ranh giới hai tab.                                        | Nêu rõ dữ liệu đơn hàng và flag được tạo riêng cho từng người học (mã đơn hay flag từ người khác không dùng được); nhấn mạnh chỉ kiểm tra trên URL của MiniMart ở tab lab vừa mở, phân biệt rõ tab lab với tab portal và không sửa yêu cầu gửi tới portal.                                                                                 | Không nhắc `reviewQueue`, không giải thích thuật toán sinh mã đơn hay cách tính flag.   |

## 3. Khung `brief.md` năm phần chuẩn cho Chương 1 (`A57-05`)

Mọi `brief.md` trong Chương 1 tuân theo một khung năm phần thống nhất để người học không phải đoán cách vận hành nền tảng ở mỗi lab mới.

### Lưu ý kỹ thuật về định dạng Markdown trên portal

Bộ hiển thị `apps/web/components/Markdown.tsx` chỉ hỗ trợ đoạn văn tách nhau bằng dòng trống, chữ đậm (`**...**`), mã nội tuyến (`` `...` ``) và liên kết `http(s)`. Vì vậy, trong mọi tệp `brief.md` hiển thị cho người học:

- Không dùng tiêu đề `#`/`##`, danh sách `- `, bảng Markdown hay chữ nghiêng `_..._` vì các ký tự đó sẽ hiển thị nguyên văn trên giao diện.
- Mở đầu mỗi phần bằng nhãn in đậm (ví dụ `**Mục tiêu:**`, `**Phạm vi:**`), mỗi đoạn tối đa ba câu ngắn và không dùng dấu chấm than.

### Cấu trúc năm phần chuẩn

| Thứ tự | Phần nội dung                               | Điểm bắt buộc phải có                                                                                                                                                                                                                                                    | Điều cấm đưa vào                                                               |
| ------ | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| 1      | Bối cảnh nghiệp vụ                          | Mô tả ứng dụng mục tiêu và quyền hợp lệ ban đầu của tài khoản mẫu (một đến hai câu).                                                                                                                                                                                     | Tên lỗ hổng, tên kỹ thuật tấn công.                                            |
| 2      | **Mục tiêu**                                | Trạng thái đích cần đạt, định dạng `FLAG{...}`, nêu rõ dữ liệu và flag riêng cho từng người học. Nếu nhiều đối tượng phụ không chứa flag thì phải nói rõ chỉ đối tượng mục tiêu có flag.                                                                                 | Tên tài khoản nạn nhân, tên trường chứa flag, flag thật, cơ chế `reviewQueue`. |
| 3      | **Tài khoản mẫu và cách vào lab**           | Tài khoản mẫu và trạng thái khởi đầu liên quan đến bài (vai trò hoặc số dư ví); phân biệt với tài khoản portal; nhắc luôn bấm **Mở lab** từ portal (liên kết có hiệu lực trong hai phút).                                                                                | Mật khẩu tài khoản khác hoặc gợi ý đoán mật khẩu.                              |
| 4      | **Quan sát ứng dụng** và **Làm lại từ đầu** | Nêu rõ giới hạn giao diện (nếu không có nút bấm cho thao tác đích), hướng dẫn quan sát lưu lượng HTTP/API của lab; nêu rõ nút **Làm lại từ đầu** chỉ đặt lại dữ liệu lab phiên hiện tại, cần đăng nhập lại tài khoản mẫu và không làm mất tiến độ hay gợi ý trên portal. | Endpoint khai thác, tham số, payload, trình tự bước giải.                      |
| 5      | **Phạm vi**                                 | Chỉ kiểm tra trên URL của ứng dụng lab ở tab vừa mở; phân biệt rõ tab ứng dụng lab với tab portal; không tấn công hay chỉnh sửa yêu cầu gửi tới portal.                                                                                                                  | Địa chỉ nội bộ của máy chủ hoặc cấu hình hạ tầng.                              |

## 4. Chuẩn mực tránh hiểu sai cho bốn lab Chương 1

Bảng sau cụ thể hoá khung năm phần và xử lý riêng mục `M1-04` từ `L01-056` cho từng lab Chương 1.

| Lab                                                                | Trạng thái & đặc tả        | Hiểu sai trọng tâm cần chặn                                                                                                                                                 | Điểm bắt buộc trong `brief.md`                                                                                                                                                                                                                                                                                                                                                       | Điểm cấm lộ trong `brief.md`                                                                                    |
| ------------------------------------------------------------------ | -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| Lab 1 (`ch01-orders-idor`)                                         | Đã sửa trong `L01-057`     | Nhầm mọi đơn của người khác đều có flag; tìm nút xem chi tiết trên giao diện; nhầm phiên tenant với tài khoản `alice`; hiểu sai nút **Làm lại từ đầu**.                     | Đủ năm phần như bảng đối chiếu ở Mục 2.                                                                                                                                                                                                                                                                                                                                              | Tên nạn nhân, trường `note`, `/api/orders/:id`, tên lỗ hổng IDOR.                                               |
| Lab 2 (`L01-017`–`L01-024`, tự nâng vai trò khi cập nhật hồ sơ)    | Chờ triển khai thư mục lab | Nhầm sang dò mật khẩu tài khoản quản trị của ứng dụng vì không rõ vai trò khởi đầu và không thấy chức năng đổi quyền trên giao diện.                                        | Nêu rõ tài khoản mẫu khởi đầu với vai trò khách hàng thường trên ứng dụng nhiều gian hàng; chỉ rõ mục tiêu là đạt quyền cao hơn qua ứng dụng để nhận `FLAG{...}` (không cần đoán mật khẩu tài khoản khác); giữ đủ khối cách vào, quan sát HTTP/API, làm lại từ đầu và phạm vi.                                                                                                       | Tên trường dữ liệu nhạy cảm (`role`, `isAdmin`), tên lỗ hổng (mass assignment), endpoint hay thân JSON cần sửa. |
| Lab 3 (`L01-025`–`L01-033`, vào khu quản trị không qua điều hướng) | Chờ triển khai thư mục lab | Chạy công cụ quét từ điển đường dẫn công cộng nhưng thất bại vì đường dẫn khu quản trị được suy riêng theo từng người học; hoặc mượn đường dẫn từ máy người khác.           | Nêu rõ mục tiêu là tìm và truy cập khu vực quản trị không hiển thị trên thanh điều hướng để nhận `FLAG{...}`; nhấn mạnh manh mối nằm ngay trong ứng dụng (phản hồi hoặc tài nguyên trình duyệt tải về), không cần quét từ điển mù; nhấn mạnh đường dẫn và flag là riêng cho từng người học; giữ đủ khối cách vào, làm lại từ đầu và phạm vi.                                         | Tiền tố đường dẫn khu quản trị, tệp cụ thể chứa manh mối, cách tính đường dẫn theo `uid`.                       |
| Lab 4 (`L01-034`–`L01-042`, lấy hàng không qua bước thanh toán)    | Chờ triển khai thư mục lab | Đặt hàng theo luồng thường (chẳng hạn COD) hoặc tìm cách nạp tiền hợp lệ rồi thắc mắc vì sao không có flag; ngại bấm **Làm lại từ đầu** khi làm lệch số dư ví hay giỏ hàng. | Nêu rõ tài khoản mẫu có ví nội bộ với số dư ban đầu thấp hơn giá sản phẩm mục tiêu; làm rõ mua theo đường thường không đủ điều kiện và mục tiêu là sở hữu sản phẩm mục tiêu để nhận `FLAG{...}`; nhấn mạnh nút **Làm lại từ đầu** khôi phục sạch số dư ví, giỏ hàng và tồn kho trong phiên hiện tại mà không mất tiến độ portal; giữ đủ khối cách vào, quan sát HTTP/API và phạm vi. | Trình tự gọi API để bỏ qua thanh toán, giá trị đầu vào gian lận, tên kỹ thuật khai thác luồng nghiệp vụ.        |

## 5. Danh sách kiểm tra trước khi duyệt `brief.md`

Người viết nội dung và người review kiểm tra đủ các mục sau trước khi merge `brief.md` của bất kỳ lab nào trong Chương 1:

- [ ] Đủ năm phần theo khung chuẩn ở Mục 3, áp dụng đúng lưu ý đặc thù của từng lab ở Mục 4.
- [ ] Có định dạng `FLAG{...}` và không cam kết mọi đối tượng phụ đều chứa flag.
- [ ] Phân biệt rõ tài khoản mẫu trong lab với tài khoản portal và phiên tenant (nhắc bấm **Mở lab** từ portal, liên kết có hạn hai phút).
- [ ] Nêu rõ dữ liệu và flag riêng cho từng người học, không dùng lại mã định danh, đường dẫn hay flag từ người khác.
- [ ] Giải thích đúng tác dụng của nút **Làm lại từ đầu** (đặt lại dữ liệu phiên hiện tại, cần đăng nhập lại tài khoản mẫu, không mất tiến độ hay gợi ý đã mở trên portal).
- [ ] Giữ ranh giới phạm vi chỉ trên URL của ứng dụng lab ở tab vừa mở, phân biệt rõ với tab portal.
- [ ] Không lộ tên lỗ hổng, kỹ thuật, endpoint khai thác, tên trường nhạy cảm, tên tài khoản nạn nhân, payload, flag thật hay cơ chế `reviewQueue`.
- [ ] Tương thích bộ hiển thị `apps/web/components/Markdown.tsx` (chỉ dùng đoạn văn, `**đậm**`, `` `code` ``, liên kết `http(s)`).
- [ ] Tuân thủ `CONVENTIONS.md` §7.6, §7.7, §9.3: giọng trung tính, xưng hô **bạn**, không dấu chấm than, mỗi đoạn tối đa ba câu, số dưới mười viết chữ trong câu văn, dùng đúng thuật ngữ `lab`, `flag`, `gợi ý`, `người học`, `giảng viên`.

## 6. Cập nhật sau đợt dạy thử thực tế (`L01-052`–`L01-055`)

Sau khi có ghi chú L3 thật từ đợt dạy thử, đối chiếu theo tiêu chí kích hoạt ở `L01-056` mục 7.3:

- Nếu một mã thuộc nhóm `BRIEF-*` hoặc `PLAT-*` lặp lại từ hai người học trở lên trên cùng một lab, hoặc làm người học tắc trên 15 phút do câu chữ đề bài, cập nhật ngay `brief.md` tương ứng và bổ sung một dòng lịch sử vào bảng dưới.
- Nếu lỗi chỉ xuất hiện đơn lẻ và thuộc nhóm `TECH-GAP`, giữ gọn `brief.md` và chuyển nội dung bổ sung sang tài liệu hướng dẫn nền cho người học.

| Đợt rà soát              | Lab áp dụng                                 | Nguồn dữ liệu                              | Thay đổi chính đã chốt                                                                   |
| ------------------------ | ------------------------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------------- |
| Tiền dạy thử (`L01-057`) | Lab 1 (`ch01-orders-idor`) và chuẩn Lab 2–4 | Rà soát tĩnh `L01-056` (`A57-01`–`A57-05`) | Cập nhật `labs/ch01-orders-idor/brief.md` và ban hành khung chuẩn năm phần cho Chương 1. |
| _(Chờ dạy thử thật)_     | Lab 1–4                                     | Nhật ký ghi chú L3 (`L01-052`–`L01-055`)   | Chưa phát sinh đợt chỉnh sửa sau dạy thử.                                                |
