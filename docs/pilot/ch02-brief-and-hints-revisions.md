# Chuẩn hoá đề bài và thang gợi ý Chương 2 theo kết quả rà soát

- **Mã task:** `LAB-054`
- **Nguồn đầu vào:** Báo cáo tổng hợp `LAB-053` (`docs/pilot/ch02-l3-notes-summary.md` trên nhánh `feat/LAB-053-tong-hop-ghi-chu-l3-chuong-2`)
- **Chuẩn tham chiếu Chương 1:** `L01-057` (`docs/pilot/ch01-brief-revisions.md`) và `L01-058` (`docs/pilot/ch01-hints-revisions.md`)
- **Quy ước đối chiếu:** `CONVENTIONS.md` §6.3, §6.4, §6.5, §7, §8.3, §9.3; các quyết định `QĐ-04`, `QĐ-08`, `QĐ-09`, `QĐ-10`; bộ hiển thị `apps/web/components/Markdown.tsx` và bộ phân tích `core/hints.ts`
- **Trạng thái áp dụng:** Chuẩn hoá nền tiền dạy thử cho sáu lab và bài thi cuối chương 2. Các thư mục `labs/ch02-*` chưa được khởi tạo trên nhánh nền và chưa có dữ liệu dạy thử thật từ `LAB-052`.

## 1. Bối cảnh và giới hạn phạm vi

Tài liệu này ánh xạ đầy đủ bảy hành động chỉnh sửa đề bài (`A54-B01`–`A54-B07`) và sáu hành động chỉnh sửa gợi ý (`A54-H01`–`A54-H06`) từ báo cáo `LAB-053`. Mục tiêu là cung cấp sẵn mẫu đoạn văn `brief.md` chuẩn, khung gợi ý `L0`–`L4` không lộ hướng và bảng kiểm duyệt để áp dụng đồng bộ ngay khi triển khai từng lab Chương 2.

Mọi mẫu câu trong tài liệu đều giữ giọng trung tính, xưng hô **bạn**, không dùng dấu chấm than và giới hạn mỗi đoạn tối đa ba câu theo `CONVENTIONS.md` §7 và §9.3.

### Những việc không làm trong `LAB-054`

- **Không tạo trước thư mục `labs/ch02-*`:** việc dựng mã nguồn, hạt giống dữ liệu và kiểm thử cho từng lab thuộc làn triển khai `LAB-009`–`LAB-046`.
- **Không sửa `core/`, `apps/portal/`, `apps/web/` hay `apps/lab-shop/`:** hai đề xuất tách cookie định danh `tenant` khỏi cookie nghiệp vụ và giữ nháp ghi chú mở `L3` đã được tách sang mục chuyển giao kỹ thuật của `LAB-053` (§6.3).
- **Không đổi ngưỡng mở gợi ý trong `core/hints.ts`:** mọi điều chỉnh ngưỡng thời gian hoạt động hay số lần nộp sai chỉ đặt ra khi có dữ liệu định lượng sau đợt dạy thử `LAB-052`.
- **Không đưa payload, tham số cụ thể, endpoint hay chuỗi bước khai thác vào `brief.md` và `L0`–`L3`:** giữ nghiêm ranh giới `CONVENTIONS.md` §6.3 và ràng buộc `LAB-038`.
- **Không tạo số liệu người học giả:** giữ trạng thái tiền dạy thử rõ ràng và bổ sung dữ liệu thật sau khi hoàn tất `LAB-052`.

## 2. Bảng ánh xạ đầy đủ hành động từ `LAB-053`

### 2.1 Ánh xạ hành động sửa đề bài (`brief.md`)

| Mã hành động | Phạm vi                          | Liên kết hiểu sai (`LAB-053`)                | Chuẩn hoá áp dụng trong tài liệu này                                                                                                                         | Ràng buộc không lộ hướng đã giữ                                                 |
| ------------ | -------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| `A54-B01`    | Lab 2.1–2.6, Bài thi cuối chương | `M2-01`, `M2-03` (`PLAT-AUTH`, `PLAT-RESET`) | Chuẩn hoá khối **Cách vào lab và làm lại từ đầu** tại Mục 3.1 và ghép thống nhất vào cả bảy mẫu ở Mục 3.2                                                    | Mỗi đoạn tối đa ba câu; không nhắc `reviewQueue` hay cấu trúc cookie nội bộ     |
| `A54-B02`    | Lab 2.1 (phiên và cookie)        | `M1-01` (`AUTH-SESS`)                        | Mẫu `brief.md` tại Mục 3.2.1 nêu rõ bối cảnh dùng chung máy hoặc luồng chuyển giao phiên và trạng thái mục tiêu                                              | Không nêu tên kỹ thuật cố định phiên và không nêu tên cookie mục tiêu           |
| `A54-B03`    | Lab 2.2, Lab 2.3 (JWT)           | `M1-02`, `M2-02` (`AUTH-JWT`, `PLAT-TENANT`) | Mẫu `brief.md` tại Mục 3.2.2 và 3.2.3 nêu ứng dụng dùng token tự mang danh tính; Lab 2.3 nhấn mạnh dữ liệu và cấu hình riêng theo từng người học             | Không phân loại trước lỗi của Lab 2.2 với Lab 2.3 và không nhắc từ điển dò khoá |
| `A54-B04`    | Lab 2.4 (OAuth 2.0 / OIDC)       | `M1-03` (`AUTH-OAUTH`)                       | Mẫu `brief.md` tại Mục 3.2.4 nêu tường minh hai thành phần (ứng dụng chính và dịch vụ đăng nhập liên kết) cùng lưu ý bật giữ nhật ký chuyển hướng            | Không nhắc tên tham số uỷ quyền hay đường dẫn callback cụ thể                   |
| `A54-B05`    | Lab 2.5 (MFA/2FA)                | `M1-04` (`AUTH-MFA`)                         | Mẫu `brief.md` tại Mục 3.2.5 nêu tài khoản khởi đầu có hai bước xác thực và mục tiêu truy cập tài nguyên mà không cần dò mã hàng loạt                        | Không nhắc tên trạng thái phiên nội bộ hay tuyến API bỏ qua kiểm tra            |
| `A54-B06`    | Lab 2.6 (điều kiện tranh chấp)   | `M1-05`, `M2-03` (`AUTH-RACE`, `PLAT-RESET`) | Mẫu `brief.md` tại Mục 3.2.6 nêu tài nguyên nghiệp vụ chỉ dùng một lần trong mỗi lượt và khuyến khích bấm **Làm lại từ đầu** để khôi phục mã                 | Không nhắc điều kiện tranh chấp, không nhắc số luồng hay công cụ gửi đồng thời  |
| `A54-B07`    | Bài thi cuối chương 2            | `M1-06` (`CAP-CHAIN`)                        | Mẫu `brief.md` tại Mục 3.2.7 nêu ngay đầu đề bài gồm ba bước liên hoàn chấm ở máy chủ, không có gợi ý theo cấp (`QĐ-09`) và nêu dấu hiệu nhận biết từng bước | Không tiết lộ lớp lỗ hổng của từng bước hay thứ tự kỹ thuật khai thác           |

### 2.2 Ánh xạ hành động sửa gợi ý (`hints.md` `L0`–`L4`)

| Mã hành động | Phạm vi                            | Liên kết hiểu sai (`LAB-053`) | Chuẩn hoá áp dụng trong tài liệu này                                                                                                                                                                                                                    | Ràng buộc theo `CONVENTIONS.md` §6.3 và `LAB-038`                                            |
| ------------ | ---------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `A54-H01`    | Lab 2.1 · `L0`–`L4`                | `M1-01`, Nhóm 3               | Khung chi tiết tại Mục 4.3.1: `L0` bám `LAB-002`; `L1` trỏ luồng đăng nhập và cấp phiên; `L2` hỏi sự đổi mã phiên qua mốc đăng nhập; `L3` trỏ `WSTG-SESS-03`                                                                                            | Không nêu tên cookie, không hướng dẫn từng bước chèn hay gán cookie                          |
| `A54-H02`    | Lab 2.2 · `L0`–`L4`                | `M1-02`, Nhóm 3               | Khung chi tiết tại Mục 4.3.2: `L0` phân biệt Base64URL với chữ ký số (`LAB-003`); `L1` trỏ vùng mang token; `L2` hỏi giả định tin cậy khi xác minh; `L3` trỏ `WSTG-SESS-10`                                                                             | Không nêu tên hay giá trị trường header, không đưa token mẫu đã sửa                          |
| `A54-H03`    | Lab 2.3 · `L0`–`L4`                | `M1-02`, `M2-02`, Nhóm 3      | Khung chi tiết tại Mục 4.3.3: `L0` bám nguyên lý khoá ký đối xứng (`LAB-003`); `L1` trỏ vùng phát và xác minh token; `L2` hỏi điều gì bảo vệ chữ ký khi thuật toán kiểm tra đúng; `L3` trỏ `WSTG-SESS-10`                                               | Không nêu độ dài khoá, không nêu quy tắc sinh khoá theo `uid` hay lệnh chạy công cụ dò khoá  |
| `A54-H04`    | Lab 2.4 · `L0`–`L4`                | `M1-03`, Nhóm 3               | Khung chi tiết tại Mục 4.3.4: `L0` bám luồng uỷ quyền bốn bên (`LAB-004`); `L1` trỏ chuỗi chuyển hướng giữa hai máy chủ; `L2` hỏi cách đối chiếu địa chỉ quay lại và ngữ cảnh phiên; `L3` trỏ `WSTG-ATHZ-05`                                            | Không nêu đường dẫn callback, không nêu tên tham số cụ thể hay URL mẫu                       |
| `A54-H05`    | Lab 2.5 · `L0`–`L4`                | `M1-04`, Nhóm 3               | Khung chi tiết tại Mục 4.3.5: `L0` bám mô hình hai trạng thái phiên (`LAB-005`); `L1` trỏ vùng chuyển tiếp sau bước mật khẩu; `L2` hỏi nơi máy chủ phân biệt trạng thái trước và sau bước hai; `L3` trỏ `WSTG-ATHN-04`                                  | Không nêu tuyến API truy cập thẳng, không liệt kê chuỗi yêu cầu                              |
| `A54-H06`    | Lab 2.6 · `L0`–`L4`                | `M1-05`, Nhóm 3               | Khung chi tiết tại Mục 4.3.6: `L0` bám nguyên lý TOCTOU (`LAB-006`); `L1` trỏ luồng kiểm tra và tiêu thụ mã dùng một lần; `L2` hỏi chuyện gì xảy ra khi nhiều yêu cầu đọc trạng thái cùng lúc; `L3` nêu tên kỹ thuật và khái niệm công cụ gửi đồng thời | Tuân thủ `LAB-038`: không nêu cách cấu hình công cụ, không đưa kịch bản hay mã gửi song song |
| `QĐ-09`      | Bài thi cuối chương · `writeup.md` | `M1-06`                       | Chuẩn lời giải tại Mục 4.3.7: không có `L0`–`L3`, tập trung chuẩn hoá `writeup.md` (`LAB-046`) theo khung sáu phần §6.4 nối liền ba bước                                                                                                                | Không tạo tệp gợi ý theo cấp cho bài thi cuối chương; không ghi giá trị tĩnh phụ thuộc `uid` |

## 3. Chuẩn hoá đề bài (`brief.md`) cho toàn bộ Chương 2 (`A54-B01`–`A54-B07`)

### 3.1 Quy ước hiển thị trên portal và khung năm phần chuẩn

Bộ hiển thị `apps/web/components/Markdown.tsx` chỉ tách đoạn văn theo dòng trống và chỉ định dạng chữ đậm (`**...**`), mã nội tuyến (`` `...` ``) cùng liên kết `http(s)`. Vì vậy, trong mọi tệp `brief.md` dành cho người học, không dùng tiêu đề `#`/`##`, danh sách `- `, bảng Markdown hay chữ nghiêng `_..._`.

Mỗi `brief.md` Chương 2 tuân theo khung năm phần thống nhất để người học không phải đoán cách vận hành nền tảng giữa các lab. Khi dựng từng thư mục `labs/ch02-*`, thay thế các chỗ giữ chỗ `<...>` theo thông tin giao diện và tài khoản mẫu thật đã chốt ở `LAB-010`–`LAB-047`.

| Thứ tự | Phần nội dung                                       | Điểm bắt buộc phải có                                                                                                                                                                                                    | Điều cấm đưa vào                                                                                       |
| ------ | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| 1      | Bối cảnh nghiệp vụ                                  | Mô tả ứng dụng mục tiêu, kiến trúc bề mặt (một hay hai máy chủ, có bước xác thực hai lớp hay mã dùng một lần) và quyền ban đầu của tài khoản mẫu                                                                         | Tên lỗ hổng, tên kỹ thuật khai thác                                                                    |
| 2      | **Mục tiêu**                                        | Trạng thái đích cần đạt, định dạng `FLAG{...}` và ghi chú dữ liệu cùng flag riêng theo từng người học                                                                                                                    | Tên tài khoản nạn nhân nếu đề không cấp, tên trường chứa flag, flag thật, cơ chế `reviewQueue`         |
| 3      | **Tài khoản mẫu và cách vào lab** (`A54-B01`)       | Tài khoản mẫu tách biệt với tài khoản portal; nhắc luôn bấm **Mở lab** từ portal (liên kết có hạn hai phút) và tránh xoá toàn bộ kho cookie của trang làm mất phiên `tenant`                                             | Mật khẩu tài khoản khác hoặc gợi ý đoán mật khẩu                                                       |
| 4      | **Quan sát ứng dụng và làm lại từ đầu** (`A54-B01`) | Chỉ dẫn cách quan sát lưu lượng HTTP phù hợp (chẳng hạn bật giữ nhật ký chuyển hướng ở Lab 2.4); giải thích nút **Làm lại từ đầu** chỉ đặt lại dữ liệu lab hiện tại và không làm mất tiến độ hay gợi ý đã mở trên portal | Đường dẫn endpoint khai thác, tên tham số, tên cookie mục tiêu, cấu trúc payload hay công cụ khai thác |
| 5      | **Phạm vi**                                         | Chỉ kiểm tra trên URL của ứng dụng lab ở tab vừa mở; tách bạch với tab portal và không sửa yêu cầu gửi tới portal                                                                                                        | Địa chỉ nội bộ của máy chủ hoặc cấu hình hạ tầng                                                       |

#### Khối đoạn văn chuẩn dùng chung (`A54-B01`)

Hai đoạn chuẩn dưới đây giải quyết trực tiếp `M2-01` (xoá nhầm cookie `tenant` dẫn đến lỗi `401`) và `M2-03` (ngại bấm **Làm lại từ đầu**). Mọi lab trong Chương 2 đều đưa hai đoạn này vào phần ba và phần bốn của `brief.md`, chỉ điều chỉnh tên ứng dụng và tài khoản mẫu tương ứng.

```text
**Tài khoản mẫu và cách vào lab:** `<tai_khoan>` / `<mat_khau>`. Đây là tài khoản mẫu bên trong `<TenUngDung>`, tách biệt với tài khoản đăng nhập portal của bạn. Luôn bấm **Mở lab** từ portal (liên kết có hiệu lực trong hai phút) trước khi thao tác và tránh xoá toàn bộ kho cookie của trang để không làm mất phiên làm việc của lab.

**Làm lại từ đầu:** Nút **Làm lại từ đầu** chỉ khôi phục dữ liệu lab trong phiên hiện tại về trạng thái ban đầu và đăng xuất tài khoản mẫu. Sau khi bấm, bạn chỉ cần đăng nhập lại tài khoản mẫu để tiếp tục thử nghiệm. Thao tác này không làm mất tiến độ hay các mức gợi ý đã mở trên portal.
```

### 3.2 Mẫu đoạn văn `brief.md` chuẩn cho từng nhóm lab Chương 2

#### 3.2.1 Lab 2.1 · Phiên và cookie — Cố định phiên (`A54-B01`, `A54-B02`)

```text
`<TenUngDung>` là ứng dụng web nội bộ cho phép người dùng đăng nhập để truy cập khu vực tài khoản cá nhân trên trình duyệt. Trong môi trường làm việc thực tế, ứng dụng có thể được mở trước trên thiết bị dùng chung hoặc qua liên kết bàn giao phiên làm việc trước khi người dùng đăng nhập.

**Mục tiêu:** Đạt trạng thái truy cập vào khu vực dữ liệu mục tiêu của tài khoản đích để thu được flag có dạng `FLAG{...}`. Dữ liệu phiên và flag được tạo riêng cho từng người học, nên thông tin phiên hay flag từ người khác sẽ không dùng được.

**Tài khoản mẫu và cách vào lab:** `<tai_khoan>` / `<mat_khau>`. Đây là tài khoản mẫu bên trong `<TenUngDung>`, tách biệt với tài khoản đăng nhập portal của bạn. Luôn bấm **Mở lab** từ portal (liên kết có hiệu lực trong hai phút) và tránh xoá toàn bộ kho cookie của trang để không làm mất phiên `tenant` của lab.

**Quan sát ứng dụng và làm lại từ đầu:** Hãy dùng công cụ nhà phát triển của trình duyệt để theo dõi luồng đăng nhập, phản hồi HTTP và cách phiên được duy trì trước, trong và sau khi xác thực. Nút **Làm lại từ đầu** chỉ đặt lại dữ liệu phiên trong ứng dụng lab và đăng xuất tài khoản mẫu. Thao tác này không làm mất tiến độ hay các mức gợi ý đã mở trên portal.

**Phạm vi:** Chỉ kiểm tra trên URL của `<TenUngDung>` ở tab lab vừa mở. Phân biệt rõ tab ứng dụng lab với tab portal; không tấn công hay chỉnh sửa yêu cầu gửi tới portal.
```

- **Điểm cấm lộ đã giữ:** không nhắc thuật ngữ "cố định phiên", không nêu tên cookie nghiệp vụ hay cookie `tenant`, không nêu giá trị thuộc tính `HttpOnly`/`SameSite` của ứng dụng.

#### 3.2.2 Lab 2.2 · JWT — Xác minh chữ ký token sai cách (`A54-B01`, `A54-B03`)

```text
`<TenUngDung>` sử dụng token tự mang danh tính được cấp sau khi đăng nhập để xác thực các yêu cầu kế tiếp tới máy chủ. Tài khoản khởi đầu của bạn chỉ có quyền người dùng thường và không thể mở khu vực dành riêng cho vai trò cao hơn.

**Mục tiêu:** Truy cập được tài nguyên dành cho tài khoản có quyền cao hơn để thu được flag có dạng `FLAG{...}`. Dữ liệu tài khoản và flag được tạo riêng cho từng người học, nên token hay flag từ người khác sẽ không dùng được.

**Tài khoản mẫu và cách vào lab:** `<tai_khoan>` / `<mat_khau>`. Đây là tài khoản mẫu bên trong `<TenUngDung>`, tách biệt với tài khoản đăng nhập portal của bạn. Luôn bấm **Mở lab** từ portal (liên kết có hiệu lực trong hai phút) và tránh xoá toàn bộ kho cookie của trang để không làm mất phiên `tenant` của lab.

**Quan sát ứng dụng và làm lại từ đầu:** Sau khi đăng nhập, hãy quan sát lưu lượng HTTP trong công cụ trình duyệt để xem cách token được cấp, đính kèm và gửi lại ở các yêu cầu tiếp theo. Nút **Làm lại từ đầu** chỉ đặt lại dữ liệu lab trong phiên hiện tại và đăng xuất tài khoản mẫu. Thao tác này không làm mất tiến độ hay các mức gợi ý đã mở trên portal.

**Phạm vi:** Chỉ kiểm tra trên URL của `<TenUngDung>` ở tab lab vừa mở. Phân biệt rõ tab ứng dụng lab với tab portal; không tấn công hay chỉnh sửa yêu cầu gửi tới portal.
```

- **Điểm cấm lộ đã giữ:** không phân loại trước đây là lỗi xác minh chữ ký hay khoá yếu, không nêu tên trường trong phần đầu token, không nêu endpoint quản trị.

#### 3.2.3 Lab 2.3 · JWT — Khoá ký token đoán được (`A54-B01`, `A54-B03`)

```text
`<TenUngDung>` xác thực phiên làm việc bằng token tự mang danh tính và đối chiếu chữ ký ở phía máy chủ trước khi xử lý yêu cầu. Tài khoản khởi đầu của bạn chỉ có quyền người dùng thường trong hệ thống.

**Mục tiêu:** Đạt quyền truy cập hợp lệ vào tài nguyên mục tiêu để thu được flag có dạng `FLAG{...}`. Cả dữ liệu, cấu hình xác thực lẫn flag của lab này đều được tạo riêng cho từng người học, nên token hay thông tin xác thực từ người học khác sẽ không hoạt động.

**Tài khoản mẫu và cách vào lab:** `<tai_khoan>` / `<mat_khau>`. Đây là tài khoản mẫu bên trong `<TenUngDung>`, tách biệt với tài khoản đăng nhập portal của bạn. Luôn bấm **Mở lab** từ portal (liên kết có hiệu lực trong hai phút) và tránh xoá toàn bộ kho cookie của trang để không làm mất phiên `tenant` của lab.

**Quan sát ứng dụng và làm lại từ đầu:** Hãy kiểm tra cấu trúc token ứng dụng cấp sau khi đăng nhập và cách máy chủ phản hồi khi nội dung token thay đổi, thay vì dò mật khẩu đăng nhập trực tuyến. Nút **Làm lại từ đầu** chỉ đặt lại dữ liệu lab trong phiên hiện tại và đăng xuất tài khoản mẫu. Thao tác này không làm mất tiến độ hay các mức gợi ý đã mở trên portal.

**Phạm vi:** Chỉ kiểm tra trên URL của `<TenUngDung>` ở tab lab vừa mở. Phân biệt rõ tab ứng dụng lab với tab portal; không tấn công hay chỉnh sửa yêu cầu gửi tới portal.
```

- **Điểm cấm lộ đã giữ:** không nêu khoá yếu hay ký đối xứng, không nêu độ dài khoá, không nhắc từ điển hay công cụ dò khoá, không nhắc cách suy khoá theo `uid`.

#### 3.2.4 Lab 2.4 · OAuth 2.0 / OIDC — Cấu hình uỷ quyền bên thứ ba sai (`A54-B01`, `A54-B04`)

```text
`<TenUngDung>` hỗ trợ đăng nhập liên kết thông qua một dịch vụ định danh tách biệt chạy trong cùng môi trường lab. Quá trình đăng nhập đi qua chuỗi chuyển hướng giữa hai thành phần này để cấp quyền truy cập cho người dùng trên ứng dụng chính.

**Mục tiêu:** Giành quyền truy cập hợp lệ vào tài nguyên mục tiêu trên ứng dụng chính để thu được flag có dạng `FLAG{...}`. Dữ liệu phiên và flag được tạo riêng cho từng người học, nên mã uỷ quyền hay flag từ người khác sẽ không dùng được.

**Tài khoản mẫu và cách vào lab:** `<tai_khoan>` / `<mat_khau>`. Đây là tài khoản mẫu trong môi trường lab, tách biệt với tài khoản đăng nhập portal của bạn. Luôn bấm **Mở lab** từ portal (liên kết có hiệu lực trong hai phút) và tránh xoá toàn bộ kho cookie của trang để không làm mất phiên `tenant` của lab.

**Quan sát ứng dụng và làm lại từ đầu:** Khi mở thẻ Network của công cụ trình duyệt, hãy bật chế độ giữ nhật ký qua các lần chuyển hướng (Preserve log) để theo dõi trọn vẹn yêu cầu trao đổi giữa ứng dụng chính và dịch vụ đăng nhập liên kết. Nút **Làm lại từ đầu** chỉ đặt lại dữ liệu phiên trong lab hiện tại. Thao tác này không làm mất tiến độ hay các mức gợi ý đã mở trên portal.

**Phạm vi:** Chỉ kiểm tra trên URL của `<TenUngDung>` và dịch vụ đăng nhập liên kết thuộc tab lab vừa mở. Phân biệt rõ môi trường lab với tab portal; không tấn công hay chỉnh sửa yêu cầu gửi tới portal.
```

- **Điểm cấm lộ đã giữ:** không nhắc tên tham số `state`, `redirect_uri`, `code`, không nêu đường dẫn callback cụ thể hay tên kỹ thuật tấn công OAuth.

#### 3.2.5 Lab 2.5 · MFA/2FA — Bỏ qua yếu tố xác thực thứ hai (`A54-B01`, `A54-B05`)

```text
`<TenUngDung>` bảo vệ tài khoản bằng quy trình xác thực hai bước gồm đăng nhập mật khẩu và xác minh mã ở bước thứ hai. Tài khoản khởi đầu được kích hoạt sẵn quy trình hai bước theo thiết kế của hệ thống.

**Mục tiêu:** Truy cập vào tài nguyên sau xác thực của tài khoản mục tiêu để thu được flag có dạng `FLAG{...}` mà không cần dò mã ngẫu nhiên hàng loạt. Dữ liệu phiên và flag được tạo riêng cho từng người học, nên phiên hay flag từ người khác sẽ không dùng được.

**Tài khoản mẫu và cách vào lab:** `<tai_khoan>` / `<mat_khau>`. Đây là tài khoản mẫu bên trong `<TenUngDung>`, tách biệt với tài khoản đăng nhập portal của bạn. Luôn bấm **Mở lab** từ portal (liên kết có hiệu lực trong hai phút) và tránh xoá toàn bộ kho cookie của trang để không làm mất phiên `tenant` của lab.

**Quan sát ứng dụng và làm lại từ đầu:** Hãy theo dõi các yêu cầu và phản hồi HTTP ở thời điểm chuyển tiếp giữa bước nhập mật khẩu và màn hình xác minh thứ hai. Nút **Làm lại từ đầu** chỉ khôi phục trạng thái tài khoản và phiên trong lab hiện tại. Thao tác này không làm mất tiến độ hay các mức gợi ý đã mở trên portal.

**Phạm vi:** Chỉ kiểm tra trên URL của `<TenUngDung>` ở tab lab vừa mở. Phân biệt rõ tab ứng dụng lab với tab portal; không tấn công hay chỉnh sửa yêu cầu gửi tới portal.
```

- **Điểm cấm lộ đã giữ:** không nhắc tên trạng thái phiên nội bộ (`pending_mfa`, `authenticated`), không nêu tuyến API bỏ qua kiểm tra hay cách vượt bước hai.

#### 3.2.6 Lab 2.6 · Điều kiện tranh chấp trên mã dùng một lần (`A54-B01`, `A54-B06`)

```text
`<TenUngDung>` cung cấp một tài nguyên nghiệp vụ dạng mã dùng một lần cho mỗi tài khoản. Theo quy định của ứng dụng, mỗi mã chỉ được áp dụng một lần duy nhất và không đủ để đạt điều kiện nhận phần thưởng nếu dùng theo luồng thông thường.

**Mục tiêu:** Vượt qua giới hạn sử dụng của mã để đạt trạng thái đích trong ứng dụng và thu được flag có dạng `FLAG{...}`. Dữ liệu tài khoản, mã sử dụng và flag được tạo riêng cho từng người học, nên mã hay flag từ người khác sẽ không dùng được.

**Tài khoản mẫu và cách vào lab:** `<tai_khoan>` / `<mat_khau>`. Đây là tài khoản mẫu bên trong `<TenUngDung>`, tách biệt với tài khoản đăng nhập portal của bạn. Luôn bấm **Mở lab** từ portal (liên kết có hiệu lực trong hai phút) và tránh xoá toàn bộ kho cookie của trang để không làm mất phiên `tenant` của lab.

**Quan sát ứng dụng và làm lại từ đầu:** Hãy quan sát kỹ yêu cầu gửi đi khi áp dụng mã và phản hồi của máy chủ trước và sau khi mã được tiêu thụ. Nếu mã đã chuyển sang trạng thái đã dùng trong quá trình thử nghiệm, bạn có thể bấm **Làm lại từ đầu** bất kỳ lúc nào để khôi phục mã cho lượt thử mới. Thao tác này không làm mất tiến độ hay các mức gợi ý đã mở trên portal.

**Phạm vi:** Chỉ kiểm tra trên URL của `<TenUngDung>` ở tab lab vừa mở. Phân biệt rõ tab ứng dụng lab với tab portal; không tấn công hay chỉnh sửa yêu cầu gửi tới portal.
```

- **Điểm cấm lộ đã giữ:** không nhắc "điều kiện tranh chấp" hay TOCTOU, không nhắc gửi song song, số luồng hay công cụ gửi đồng thời.

#### 3.2.7 Bài thi cuối chương 2 · Chuỗi ba bước liên hoàn (`A54-B01`, `A54-B07`)

```text
Bài thi cuối chương 2 tổng hợp kiến thức xác thực, quản lý phiên và xử lý trạng thái trên `<TenUngDung>` theo một chuỗi ba bước liên hoàn. Kết quả của mỗi bước được máy chủ ghi nhận tuần tự và không thể bỏ qua bước trước để nhảy thẳng tới bước cuối. Theo quy định của nền tảng, bài thi cuối chương không có gợi ý theo cấp trong quá trình làm bài.

**Mục tiêu:** Hoàn thành lần lượt cả ba bước trên cùng một phiên làm việc để mở quyền nhận flag cuối cùng có dạng `FLAG{...}`. Khi vượt qua bước một và bước hai, ứng dụng sẽ phản hồi rõ trạng thái xác nhận hoàn thành bước (hoặc mở quyền truy cập phần chức năng kế tiếp) để bạn biết chuỗi đã nối đúng. Dữ liệu và flag được tạo riêng cho từng người học.

**Tài khoản mẫu và cách vào lab:** `<tai_khoan>` / `<mat_khau>`. Đây là tài khoản mẫu bên trong `<TenUngDung>`, tách biệt với tài khoản đăng nhập portal của bạn. Luôn bấm **Mở lab** từ portal (liên kết có hiệu lực trong hai phút) và tránh xoá toàn bộ kho cookie của trang để không làm mất phiên `tenant`.

**Quan sát ứng dụng và làm lại từ đầu:** Hãy lập bản đồ đầy đủ các luồng xác thực, token, liên kết hoặc tài nguyên trong ứng dụng và ghi chép kết quả từng bước trước khi chuyển sang bước tiếp theo. Nút **Làm lại từ đầu** chỉ đặt lại dữ liệu ứng dụng trong phiên hiện tại. Thao tác này không làm mất tiến độ đã ghi nhận trên portal.

**Phạm vi:** Chỉ kiểm tra trên URL của `<TenUngDung>` ở tab vừa mở. Phân biệt rõ tab ứng dụng bài thi với tab portal; không tấn công hay chỉnh sửa yêu cầu gửi tới portal.
```

- **Điểm cấm lộ đã giữ:** không tiết lộ lớp lỗ hổng của từng bước, không nêu thứ tự kỹ thuật khai thác, không nhắc tên hàm chấm bước nội bộ (`recordCapstoneStep`).

## 4. Chuẩn hoá thang gợi ý `L0`–`L4` không spoiler cho Chương 2 (`A54-H01`–`A54-H06`)

### 4.1 Ranh giới bắt buộc theo `CONVENTIONS.md` §6.3 và §6.4

Mọi tệp `hints.md` của sáu lab Chương 2 phải giữ đúng năm tiêu đề cấp hai (`## L0` đến `## L4`) và có nội dung không rỗng ở cả năm mức để vượt qua `parseHints` (`core/hints.ts`) và `assertHintsValid` (`cli/lab-hints-lint.ts`). Trong văn bản gợi ý, luôn đặt khoảng trắng sau URL trần và không đặt dấu chấm câu sát cuối URL để `apps/web/components/Markdown.tsx` tách liên kết sạch.

| Mức  | Điều kiện mở (`core/hints.ts`)                                      | Được nói (`CONVENTIONS.md` §6.3)                                                                                                    | Cấm tuyệt đối nói                                                                                                                                                  |
| ---- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `L0` | Luôn mở sẵn                                                         | Nguyên lý lớp lỗ hổng nói chung khớp chuỗi bài `01`–`05` trong `docs/hoc-vien/chuong-02/`                                           | Bất cứ chi tiết nào về lab này, tên ứng dụng, hay tên biến thể lỗi cụ thể của bài                                                                                  |
| `L1` | Luôn mở sẵn                                                         | Vùng chức năng, màn hình hoặc nhóm yêu cầu HTTP **thật sự tồn tại** trên giao diện lab                                              | Tên lỗ hổng, tên kỹ thuật, đường dẫn endpoint cụ thể, nút bấm không có thật                                                                                        |
| `L2` | `activeMinutes >= 30` hoặc `wrongSubmits >= 5`                      | Đúng một câu hỏi dẫn mở, nối trực tiếp từ vùng quan sát ở `L1`                                                                      | Câu trả lời cho chính câu hỏi đó, câu hỏi đóng lộ sẵn hướng trả lời, payload                                                                                       |
| `L3` | Đã mở `L2` và có ghi chú hợp lệ (`>= 3` dòng, mỗi dòng `> 3` ký tự) | Tên kỹ thuật chuẩn và một đường dẫn tới đúng mục tài liệu ngoài (riêng Lab 2.6 thêm khái niệm công cụ gửi đồng thời theo `LAB-038`) | **Lỗi chặn merge:** payload, tên trường header/JSON, tên tham số, đường dẫn endpoint, tên cookie, lệnh công cụ, cách cấu hình công cụ hay danh sách bước khai thác |
| `L4` | Đã giải (`solvedAt`) hoặc sau bảy ngày từ `firstOpenAt`             | Lời giải đầy đủ sáu phần chuẩn (`CONVENTIONS.md` §6.4), đặt trọng tâm vào **Suy luận**                                              | Giá trị tĩnh phụ thuộc `uid`/`tenant` (khoá ký cụ thể, mã người học cố định, chuỗi `FLAG{...}` thật)                                                               |

### 4.2 Ma trận tổng quan `L0`–`L3` và vùng cấm lộ cho sáu lab Chương 2

| Lab                 | Nguồn nguyên lý `L0`               | Vùng chức năng ở `L1` (phải khớp UI thật)                                 | Hướng câu hỏi ở `L2`                                                                                                             | Mục tài liệu ngoài khuyến nghị ở `L3`                        | Nội dung **cấm lộ** ở `L3`                                                              |
| ------------------- | ---------------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| Lab 2.1 (`A54-H01`) | `LAB-002` (vòng đời phiên)         | Luồng đăng nhập và phiên trình duyệt mang theo trước và sau khi xác thực  | Mã định danh phiên trước và sau thời điểm đăng nhập có thay đổi hay được giữ nguyên?                                             | `WSTG-SESS-03` — Testing for Session Fixation                | Tên cookie, thuộc tính cookie cụ thể, bước gán hay chèn cookie                          |
| Lab 2.2 (`A54-H02`) | `LAB-003` (Base64URL và chữ ký số) | Luồng cấp token sau đăng nhập và nơi token được gửi kèm trong yêu cầu     | Khi nhận token từ trình duyệt, máy chủ đang kiểm chứng chữ ký theo cấu hình cố định hay tin vào phần khai báo trong chính token? | `WSTG-SESS-10` — Testing JSON Web Tokens                     | Tên hay giá trị trường header, token mẫu đã sửa, endpoint quản trị                      |
| Lab 2.3 (`A54-H03`) | `LAB-003` (khoá ký đối xứng)       | Luồng phát token và phản hồi của máy chủ khi xác minh chữ ký              | Nếu máy chủ kiểm tra đúng thuật toán và chữ ký, điều gì quyết định một bên ngoài không thể tự tạo chữ ký hợp lệ?                 | `WSTG-SESS-10` — Testing JSON Web Tokens                     | Độ dài khoá, quy tắc sinh khoá theo `uid`, từ điển hay lệnh chạy công cụ                |
| Lab 2.4 (`A54-H04`) | `LAB-004` (uỷ quyền bốn bên)       | Chuỗi chuyển hướng giữa ứng dụng chính và dịch vụ đăng nhập liên kết      | Trong chuỗi chuyển hướng uỷ quyền, máy chủ đối chiếu tính hợp lệ của địa chỉ quay lại và ngữ cảnh phiên khởi tạo bằng cách nào?  | `WSTG-ATHZ-05` — Testing for OAuth Weaknesses                | Đường dẫn callback, tên tham số truy vấn, URL chuyển hướng mẫu                          |
| Lab 2.5 (`A54-H05`) | `LAB-005` (hai trạng thái phiên)   | Bước chuyển tiếp ngay sau khi gửi mật khẩu sang màn hình xác minh thứ hai | Máy chủ đang phân biệt trạng thái mới qua bước mật khẩu với trạng thái đã hoàn tất bước hai ở tầng nào?                          | `WSTG-ATHN-04` — Testing for Bypassing Authentication Schema | Tuyến API truy cập thẳng, tên trạng thái phiên nội bộ, chuỗi yêu cầu mẫu                |
| Lab 2.6 (`A54-H06`) | `LAB-006` (TOCTOU)                 | Luồng kiểm tra tính hợp lệ và đánh dấu tiêu thụ mã dùng một lần           | Điều gì xảy ra nếu nhiều yêu cầu chạm vào bước kiểm tra trạng thái mã trước khi yêu cầu đầu tiên kịp ghi nhận đã dùng?           | PortSwigger Web Security Academy — Race conditions           | Cách cấu hình công cụ, số luồng cụ thể, kịch bản hay mã nguồn gửi song song (`LAB-038`) |

### 4.3 Khung gợi ý `L0`–`L4` chi tiết cho từng nhóm lab Chương 2

Khi triển khai `labs/ch02-*/hints.md`, biên tập viên dùng trực tiếp mẫu `L0`–`L3` dưới đây và đối chiếu `L1` với tên nút bấm hoặc luồng thật của ứng dụng vừa seed. Với `L4`, viết đầy đủ sáu phần chuẩn dựa trên mã nguồn thật của từng lab.

#### 4.3.1 Lab 2.1 · Cố định phiên (`A54-H01`)

```markdown
## L0

HTTP không lưu trạng thái nên ứng dụng web cần cơ chế phiên để nhận diện cùng một người dùng qua nhiều yêu cầu. Một vòng đời phiên an toàn gồm tạo mã định danh ngẫu nhiên đủ mạnh, xoay mới mã phiên tại mọi mốc thay đổi quyền như đăng nhập, đặt thời hạn hợp lý và thu hồi triệt để khi đăng xuất. Các thuộc tính bảo mật cookie giúp bảo vệ cách trình duyệt lưu và gửi cookie, nhưng không thay thế được việc quản lý vòng đời phiên ở phía máy chủ.

## L1

Sau khi mở ứng dụng lab, hãy bật thẻ Network hoặc kho lưu trữ phiên trong công cụ nhà phát triển của trình duyệt. Quan sát cách ứng dụng cấp và duy trì định danh phiên trước khi đăng nhập, trong yêu cầu đăng nhập tài khoản mẫu và ngay sau khi đăng nhập thành công.

## L2

Khi tài khoản chuyển từ trạng thái chưa đăng nhập sang đã đăng nhập, máy chủ đang cấp một mã phiên mới hoàn toàn hay giữ nguyên mã phiên đã có từ trước?

## L3

Tên kỹ thuật: **Session Fixation** (cố định phiên) — máy chủ không xoay mới mã định danh phiên sau khi xác thực thành công. Tham khảo: https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/06-Session_Management_Testing/03-Testing_for_Session_Fixation (mục WSTG-SESS-03: Testing for Session Fixation).
```

- **Khung `## L4` bắt buộc (sáu phần `CONVENTIONS.md` §6.4):**
  - **Bối cảnh:** mô tả ứng dụng, luồng phiên trên thiết bị dùng chung và cô lập dữ liệu theo `tenant`.
  - **Quan sát ban đầu:** ghi nhận định danh phiên được cấp trước khi đăng nhập và giá trị vẫn giữ nguyên sau khi đăng nhập thành công.
  - **Suy luận:** giải thích vì sao thuộc tính bảo mật cookie không chặn được việc tái sử dụng mã phiên cũ nếu máy chủ không xoay mã tại mốc xác thực.
  - **Khai thác:** trình bày chuỗi thao tác theo phiên động của từng người học, không ghi cứng giá trị mã phiên hay `FLAG{...}` thật.
  - **Vì sao lỗ hổng tồn tại:** chỉ đúng điểm gài đánh dấu `VULN(` nơi handler đăng nhập bỏ bước tạo mới và huỷ phiên cũ.
  - **Cách vá:** xoay mới mã phiên ngay sau khi xác thực thành công và huỷ hoàn toàn mã phiên tiền xác thực ở phía máy chủ.

#### 4.3.2 Lab 2.2 · Xác minh chữ ký token sai cách (`A54-H02`)

```markdown
## L0

Token tự mang danh tính thường gồm phần mô tả cấu trúc, phần dữ liệu tuyên bố và phần chữ ký số tách nhau bằng dấu chấm. Mã hoá Base64URL chỉ nhằm biểu diễn dữ liệu an toàn khi truyền qua HTTP, hoàn toàn không phải mã hoá bảo mật để giấu nội dung. Tính toàn vẹn của token phụ thuộc hoàn toàn vào bước máy chủ xác minh chữ ký bằng thuật toán và khoá tin cậy đã định sẵn.

## L1

Đăng nhập bằng tài khoản mẫu rồi mở thẻ Network trong công cụ trình duyệt để quan sát phản hồi đăng nhập và các yêu cầu tiếp theo tới máy chủ. Chú ý vị trí lưu trữ, cách đính kèm và cấu trúc các phần của token được ứng dụng gửi đi trong mỗi yêu cầu.

## L2

Khi xác minh một token do trình duyệt gửi lên, máy chủ đang ép buộc quy trình kiểm tra chữ ký cố định ở phía máy chủ hay đang tin vào thông tin khai báo nằm ngay trong token?

## L3

Tên kỹ thuật: **JWT Signature Verification Bypass** (lỗi xác minh chữ ký JSON Web Token ở phía máy chủ). Tham khảo: https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/06-Session_Management_Testing/10-Testing_JSON_Web_Tokens (mục WSTG-SESS-10: Testing JSON Web Tokens).
```

- **Khung `## L4` bắt buộc (sáu phần `CONVENTIONS.md` §6.4):**
  - **Bối cảnh:** mô tả cơ chế xác thực không trạng thái bằng JWT và phân quyền theo vai trò trong ứng dụng.
  - **Quan sát ban đầu:** giải mã Base64URL phần cấu trúc và phần dữ liệu của token cấp cho tài khoản mẫu, đối chiếu phản hồi khi sửa dữ liệu nhưng giữ nguyên chữ ký cũ.
  - **Suy luận:** phân tích ranh giới tin cậy giữa phần đầu do client gửi lên và cấu hình danh sách trắng thuật toán ở máy chủ.
  - **Khai thác:** mô tả cách tạo token hợp lệ theo lỗi xác minh đã gài và thu nhận `FLAG{...}` động của phiên hiện tại.
  - **Vì sao lỗ hổng tồn tại:** chỉ rõ điểm `VULN(` trong hàm xác minh token nơi máy chủ chấp nhận cấu hình không an toàn hoặc bỏ qua bước kiểm tra chữ ký.
  - **Cách vá:** khoá cứng danh sách thuật toán cho phép ở phía máy chủ, luôn xác minh chữ ký trước khi đọc dữ liệu tuyên bố và dùng thư viện chuẩn ở chế độ chặt.

#### 4.3.3 Lab 2.3 · Khoá ký token đoán được (`A54-H03`)

```markdown
## L0

Với token ký bằng thuật toán đối xứng, máy chủ dùng cùng một khoá bí mật cho cả bước ký và bước xác minh. Ngay cả khi mã nguồn kiểm tra đúng thuật toán và không bỏ sót bước xác minh chữ ký, cơ chế bảo vệ vẫn sụp đổ nếu khoá bí mật quá yếu hoặc dễ đoán. Bất kỳ ai sở hữu một token hợp lệ đều có thể kiểm chứng ngoại tuyến xem một khoá ứng viên có khớp chữ ký hay không.

## L1

Đăng nhập bằng tài khoản mẫu rồi theo dõi thẻ Network để thu nhận token mà ứng dụng cấp cho phiên của bạn. Quan sát cấu trúc token và phản hồi của máy chủ khi bạn sửa thử dữ liệu nhưng giữ chữ ký cũ, qua đó nhận diện rằng máy chủ đang xác minh chữ ký đầy đủ.

## L2

Khi máy chủ đã kiểm tra chữ ký đúng quy trình đối xứng, yếu tố nào còn lại quyết định khả năng một bên khác tự ký lại token với nội dung mới?

## L3

Tên kỹ thuật: **Weak JWT Signing Secret** (khoá ký đối xứng yếu có thể kiểm chứng ngoại tuyến trên JSON Web Token). Tham khảo: https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/06-Session_Management_Testing/10-Testing_JSON_Web_Tokens (mục WSTG-SESS-10: Testing JSON Web Tokens).
```

- **Khung `## L4` bắt buộc (sáu phần `CONVENTIONS.md` §6.4):**
  - **Bối cảnh:** mô tả ứng dụng dùng JWT ký đối xứng với khoá suy riêng theo `uid` (`LAB-019`) để bảo đảm kết quả không chia sẻ được giữa các người học.
  - **Quan sát ban đầu:** xác nhận sửa nội dung token bị từ chối, cho thấy máy chủ vẫn kiểm tra chữ ký chặt hơn bài trước.
  - **Suy luận:** giải thích vì sao kiểm chứng chữ ký đối xứng có thể thực hiện ngoại tuyến trên bản sao token đã có mà không cần gửi yêu cầu dò mật khẩu trực tuyến.
  - **Khai thác:** trình bày quy trình tìm khoá yếu của riêng phiên người học, ký lại token với vai trò mục tiêu và lấy `FLAG{...}` động; không ghi khoá thật hay flag cố định.
  - **Vì sao lỗ hổng tồn tại:** chỉ rõ điểm `VULN(` nơi khoá ký được sinh từ không gian giá trị nhỏ và dễ đoán.
  - **Cách vá:** dùng khoá ngẫu nhiên mật mã đủ độ dài tối thiểu theo tiêu chuẩn thuật toán (hoặc chuyển sang cặp khoá bất đối xứng quản lý chặt) và có kế hoạch xoay khoá.

#### 4.3.4 Lab 2.4 · Cấu hình uỷ quyền bên thứ ba sai (`A54-H04`)

```markdown
## L0

Trong luồng uỷ quyền bên thứ ba như OAuth 2.0 và OpenID Connect, người dùng xác thực tại máy chủ định danh rồi được chuyển hướng quay về ứng dụng khách kèm chứng từ uỷ quyền tạm thời. Độ an toàn của luồng phụ thuộc vào việc máy chủ định danh chỉ chấp nhận đúng địa chỉ quay lại đã đăng ký và ứng dụng khách ràng buộc chặt phản hồi quay lại với phiên trình duyệt đã khởi tạo yêu cầu. Chỉ cần lỏng một điểm đối chiếu trong chuỗi chuyển hướng, chứng từ uỷ quyền có thể bị chuyển nhầm đích hoặc gắn vào sai phiên.

## L1

Bật chế độ giữ nhật ký chuyển hướng (Preserve log) trong thẻ Network của trình duyệt rồi thực hiện trọn vẹn một lượt đăng nhập liên kết. Phân biệt rõ các yêu cầu gửi tới ứng dụng chính với các yêu cầu gửi tới dịch vụ đăng nhập liên kết, đồng thời quan sát mọi tham số đi kèm trên chuỗi chuyển hướng.

## L2

Khi chuỗi chuyển hướng chạy qua lại giữa hai máy chủ, máy chủ định danh đang đối chiếu địa chỉ quay lại chặt tới mức nào và ứng dụng chính đang kiểm chứng mối liên kết với phiên khởi tạo ra sao?

## L3

Tên kỹ thuật: **OAuth 2.0 Misconfiguration** (cấu hình sai kiểm tra địa chỉ chuyển hướng hoặc ràng buộc ngữ cảnh phiên trong luồng uỷ quyền). Tham khảo: https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/05-Authorization_Testing/05-Testing_for_OAuth_Weaknesses (mục WSTG-ATHZ-05: Testing for OAuth Weaknesses).
```

- **Khung `## L4` bắt buộc (sáu phần `CONVENTIONS.md` §6.4):**
  - **Bối cảnh:** mô tả hai vai trò trong môi trường lab gồm ứng dụng chính và máy chủ định danh giả lập chạy cùng instance (`HRP-030`).
  - **Quan sát ban đầu:** liệt kê đúng trình tự chuyển hướng quan sát được trong thẻ Network khi bật Preserve log.
  - **Suy luận:** chỉ rõ vai trò của từng điểm kiểm tra trong luồng uỷ quyền và giả thuyết về chỗ đối chiếu bị nới lỏng ở máy chủ.
  - **Khai thác:** trình bày chuỗi tái lập với dữ liệu phiên động của người học, không ghi cứng mã uỷ quyền hay `FLAG{...}`.
  - **Vì sao lỗ hổng tồn tại:** chỉ rõ điểm `VULN(` làm sai lệch kiểm tra địa chỉ quay lại hoặc thiếu đối chiếu ràng buộc phiên.
  - **Cách vá:** so khớp chính xác tuyệt đối địa chỉ quay lại với danh sách đăng ký sẵn, bắt buộc sinh và kiểm chứng giá trị chống giả mạo theo từng phiên dùng một lần (kèm PKCE cho luồng mã uỷ quyền).

#### 4.3.5 Lab 2.5 · Bỏ qua yếu tố xác thực thứ hai (`A54-H05`)

```markdown
## L0

Xác thực đa yếu tố bổ sung một lớp kiểm chứng độc lập sau bước mật khẩu nhằm bảo vệ tài khoản khi mật khẩu bị lộ. Để cơ chế này có hiệu lực, máy chủ phải tách rõ hai trạng thái phiên là mới vượt qua bước một và đã hoàn tất đủ hai bước, đồng thời chặn mọi tài nguyên chính khi phiên chưa hoàn tất bước hai. Nếu việc chuyển sang màn hình nhập mã chỉ dựa vào điều hướng giao diện mà không khoá quyền ở phía máy chủ, bước hai có thể bị bỏ qua.

## L1

Mở thẻ Network rồi đăng nhập tài khoản mẫu ở bước nhập mật khẩu và dừng lại ngay tại màn hình yêu cầu xác minh bước hai. Quan sát cookie hoặc token phiên được cấp ngay sau bước một cùng cách ứng dụng điều hướng giữa màn hình nhập mã và các khu vực chức năng chính.

## L2

Ngay sau khi vượt qua bước mật khẩu nhưng chưa hoàn thành bước xác minh thứ hai, máy chủ đang dựa vào đâu để biết phiên hiện tại đã được phép truy cập các chức năng chính hay chưa?

## L3

Tên kỹ thuật: **Multi-Factor Authentication (MFA) Bypass** (bỏ qua bước xác thực thứ hai do quản lý trạng thái phiên hoặc kiểm soát truy cập phía máy chủ chưa chặt). Tham khảo: https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/04-Authentication_Testing/04-Testing_for_Bypassing_Authentication_Schema (mục WSTG-ATHN-04: Testing for Bypassing Authentication Schema).
```

- **Khung `## L4` bắt buộc (sáu phần `CONVENTIONS.md` §6.4):**
  - **Bối cảnh:** mô tả quy trình đăng nhập hai bước và giới hạn tần suất chặn dò mã ngẫu nhiên.
  - **Quan sát ban đầu:** đối chiếu phiên được cấp ngay sau bước mật khẩu với hành vi chuyển hướng sang màn hình nhập mã.
  - **Suy luận:** phân tích sự khác biệt giữa chuyển hướng trên giao diện với việc tách trạng thái phiên ở middleware phía máy chủ.
  - **Khai thác:** trình bày cách kiểm chứng giả thuyết trên phiên động của người học để lấy `FLAG{...}` mà không dò mã OTP.
  - **Vì sao lỗ hổng tồn tại:** chỉ rõ điểm `VULN(` nơi tuyến tài nguyên chính chỉ kiểm tra đã có phiên đăng nhập mà không kiểm tra trạng thái đã hoàn tất bước hai.
  - **Cách vá:** tách hẳn hai trạng thái phiên ở máy chủ, chỉ cấp phiên truy cập tài nguyên chính sau khi xác minh bước hai thành công và xoay mới mã phiên tại thời điểm hoàn tất.

#### 4.3.6 Lab 2.6 · Điều kiện tranh chấp trên mã dùng một lần (`A54-H06`)

```markdown
## L0

Điều kiện tranh chấp dạng kiểm tra trước rồi mới dùng (TOCTOU) xảy ra khi hai thao tác đọc trạng thái và cập nhật trạng thái không nằm trong một giao dịch nguyên tử. Khi nhiều yêu cầu hợp lệ chạm tới máy chủ gần như cùng một thời điểm, cả nhóm có thể cùng đọc thấy điều kiện vẫn hợp lệ trước khi bất kỳ yêu cầu nào kịp đánh dấu tài nguyên đã tiêu thụ. Thử nghiệm tuần tự từng yêu cầu một sẽ không bao giờ kích hoạt được cửa sổ thời gian này.

## L1

Thực hiện một lượt áp dụng mã dùng một lần và quan sát yêu cầu HTTP tương ứng trong thẻ Network, cùng phản hồi của máy chủ ở lần đầu và lần thử lại. Sau khi quan sát xong, bạn có thể bấm **Làm lại từ đầu** để khôi phục mã về trạng thái chưa sử dụng trước khi kiểm chứng giả thuyết tiếp theo.

## L2

Nếu nhiều yêu cầu dùng cùng một mã chạm vào máy chủ trong cùng một khoảnh khắc trước khi trạng thái đã dùng kịp được ghi xuống kho dữ liệu, máy chủ sẽ xử lý từng yêu cầu đó ra sao?

## L3

Tên kỹ thuật: **Race Condition / Limit Overrun (TOCTOU)** — khai thác cửa sổ kiểm tra trước khi cập nhật bằng kỹ thuật gửi nhiều yêu cầu HTTP đồng thời (thường dùng khái niệm công cụ gửi yêu cầu song song hoặc đồng bộ gói tin). Tham khảo: https://portswigger.net/web-security/race-conditions (mục Race conditions trên PortSwigger Web Security Academy).
```

- **Tuân thủ `LAB-038`:** `L3` chỉ nêu tên kỹ thuật và khái niệm công cụ gửi yêu cầu đồng thời cùng một đường dẫn tài liệu ngoài. Tuyệt đối không nêu cách cấu hình công cụ, không nêu số lượng luồng hay đưa đoạn mã gửi song song.
- **Khung `## L4` bắt buộc (sáu phần `CONVENTIONS.md` §6.4):**
  - **Bối cảnh:** mô tả quy tắc nghiệp vụ mã dùng một lần và cơ chế cách ly theo `tenant` (`LAB-034`).
  - **Quan sát ban đầu:** ghi nhận lần áp dụng đơn lẻ đầu tiên thành công và lần gọi tuần tự thứ hai bị từ chối.
  - **Suy luận:** giải thích cửa sổ thời gian giữa bước đọc trạng thái mã và bước ghi đánh dấu đã dùng khi các yêu cầu đến đồng thời, đồng thời nhắc vai trò của nút **Làm lại từ đầu** giữa các lần thử.
  - **Khai thác:** trình bày phương pháp đồng bộ nhiều yêu cầu song song trên mã mới của phiên hiện tại để vượt giới hạn và nhận `FLAG{...}` động.
  - **Vì sao lỗ hổng tồn tại:** chỉ rõ điểm `VULN(` nơi thao tác kiểm tra và cập nhật tách rời nhau, thiếu khoá đồng bộ hay cập nhật nguyên tử theo điều kiện.
  - **Cách vá:** thực hiện cập nhật có điều kiện trong một giao dịch nguyên tử ở tầng cơ sở dữ liệu (hoặc dùng khoá độc quyền theo `tenant_id` và mã tài nguyên) rồi kiểm tra số dòng bị ảnh hưởng trước khi cộng quyền lợi.

#### 4.3.7 Bài thi cuối chương 2 · Chuẩn lời giải (`QĐ-09`, `LAB-046`)

Theo `QĐ-09`, bài thi cuối chương không dùng thang gợi ý `L0`–`L3` và chỉ mở lời giải sau khi người học giải xong hoặc hết thời hạn mặc định. Do đó, khi triển khai `LAB-039`–`LAB-046`:

- Không tạo tệp gợi ý theo cấp `L0`–`L3` cho bài thi cuối chương để tránh xung đột với quy định hiển thị trên portal.
- Tập trung toàn bộ chất lượng hướng dẫn sau bài vào tệp `writeup.md` (`LAB-046`) theo đủ sáu phần của `CONVENTIONS.md` §6.4.
- Phần **Suy luận** bắt buộc giải thích rõ mạch nối giữa ba bước (dữ liệu hoặc quyền thu được ở bước một làm đầu vào cho bước hai, kết quả bước hai mở đường sang bước ba) và lý do không thể bỏ qua bước nào khi máy chủ chấm tuần tự bằng `recordCapstoneStep`.
- Phần **Khai thác** không ghi cứng giá trị phụ thuộc `uid`/`tenant` hay chuỗi `FLAG{...}` cố định.

## 5. Bảng kiểm duyệt trước khi merge PR của từng lab Chương 2

Người biên soạn và người duyệt dùng đủ ba danh sách dưới đây trước khi merge PR của bất kỳ lab nào trong phạm vi `LAB-009`–`LAB-046` hoặc PR cập nhật sau dạy thử `LAB-054`.

### 5.1 Kiểm duyệt `brief.md`

- [ ] Đủ năm phần theo khung chuẩn ở Mục 3.1 và áp dụng đúng hành động tương ứng trong `A54-B01`–`A54-B07`.
- [ ] Có định dạng `FLAG{...}` và khẳng định dữ liệu cùng flag được tạo riêng cho từng người học.
- [ ] Phân biệt rõ tài khoản mẫu trong lab với tài khoản portal, nhắc bấm **Mở lab** từ portal (liên kết có hạn hai phút) và nhắc tránh xoá toàn bộ kho cookie làm mất phiên `tenant`.
- [ ] Giải thích rõ nút **Làm lại từ đầu** chỉ đặt lại dữ liệu lab hiện tại và không làm mất tiến độ hay gợi ý đã mở trên portal.
- [ ] Nêu đúng lưu ý đặc thù của từng lab (bối cảnh dùng chung ở Lab 2.1; token tự mang danh tính ở Lab 2.2–2.3; hai máy chủ và bật Preserve log ở Lab 2.4; hai bước xác thực không dò mã hàng loạt ở Lab 2.5; khôi phục mã dùng một lần ở Lab 2.6; ba bước liên hoàn và không có gợi ý theo cấp ở bài thi cuối chương).
- [ ] Giữ ranh giới phạm vi chỉ trên URL ứng dụng lab ở tab vừa mở, phân biệt rõ với tab portal.
- [ ] Không lộ tên lỗ hổng, tên kỹ thuật, endpoint, tên cookie mục tiêu, tên tham số (`state`, `redirect_uri`), payload, công cụ khai thác, flag thật hay cơ chế `reviewQueue`.
- [ ] Tương thích `apps/web/components/Markdown.tsx`: chỉ dùng đoạn văn tách bởi dòng trống, `**đậm**`, `` `code` `` và liên kết `http(s)`; không dùng `#`, `- `, bảng hay `_..._`.
- [ ] Tuân thủ `CONVENTIONS.md` §7 và §9.3: giọng trung tính, xưng hô **bạn**, không dấu chấm than, mỗi đoạn tối đa ba câu, số dưới mười viết chữ trong câu văn, dùng đúng thuật ngữ `lab`, `flag`, `gợi ý`, `bài thi cuối chương`, `người học`, `giảng viên`.

### 5.2 Kiểm duyệt `hints.md` (`L0`–`L4`) và `writeup.md` bài thi cuối chương

- [ ] Với sáu lab chuyên đề: giữ đúng năm tiêu đề `## L0` đến `## L4` và không có mức nào rỗng để qua `parseHints` và `assertHintsValid`.
- [ ] Với bài thi cuối chương: không có gợi ý `L0`–`L3` (`QĐ-09`); `writeup.md` đủ sáu phần chuẩn và phần **Suy luận** nối trọn vẹn ba bước.
- [ ] **Chống lộ sớm (`L0` + `L1`):** đọc riêng `L0` và `L1` theo góc nhìn người mới, bảo đảm chưa suy ra ngay tên lỗ hổng, tham số hay payload.
- [ ] **Khớp giao diện thật (`L1`):** mở ứng dụng lab ngay sau khi seed, xác nhận mọi nút bấm, màn hình và luồng nhắc ở `L1` đều tồn tại đúng tên.
- [ ] **Đúng một câu hỏi dẫn (`L2`):** chỉ có một câu hỏi mở nối từ `L1`, không chứa câu trả lời hay câu hỏi đóng lộ sẵn hướng trả lời.
- [ ] **Chặn tuyệt đối spoiler ở `L3` (`CONVENTIONS.md` §6.3, `LAB-038`, `LAB-050`):** không payload, không tham số cụ thể, không tên trường header/JSON, không endpoint, không tên cookie, không lệnh hay cách cấu hình công cụ; đường dẫn tài liệu ngoài mở đúng mục cụ thể và có khoảng trắng phía sau URL trần.
- [ ] **Đủ sáu phần ở `L4` (`CONVENTIONS.md` §6.4):** có đủ **Bối cảnh**, **Quan sát ban đầu**, **Suy luận**, **Khai thác**, **Vì sao lỗ hổng tồn tại**, **Cách vá**; phần suy luận sâu hơn phần khai thác; không ghi giá trị cố định phụ thuộc `uid`/`tenant` hay `FLAG{...}` tĩnh.

### 5.3 Cổng kỹ thuật tự động trước khi merge (`CONVENTIONS.md` §6.5 và `LAB-055`)

- [ ] `npx tsx cli/lab.ts lint` xanh (đủ năm mức gợi ý không rỗng và hợp lệ cấu trúc lab).
- [ ] `npm run typecheck` và `npm run test` đều xanh.
- [ ] `npm run verify` xanh (`verify.intended` và `verify.negative` đạt, gồm khẳng định ổn định song song ở Lab 2.6 theo `LAB-036`–`LAB-037` và không bỏ qua bước ở bài thi cuối chương theo `LAB-044`–`LAB-045`).
- [ ] Đối chiếu hoàn tất với `LAB-048` (chỉ tắt đúng một cơ chế bảo vệ), `LAB-049` (flag không lộ ở trạng thái đầu) và `LAB-050` (`L3` không chứa payload).

## 6. Quy trình cập nhật tiếp khi có dữ liệu dạy thử thật (`LAB-052`)

### 6.1 Trích xuất, làm sạch và phân loại dữ liệu thật

Ngay khi kết thúc đợt dạy thử Chương 2 với người học bên ngoài (`LAB-052`), người phụ trách nội dung thực hiện bốn bước sau trước khi mở đợt chỉnh sửa hậu dạy thử:

1. Trích xuất toàn bộ ghi chú từ `progress/{userId}_{labId}/notes` và đối chiếu với `activeMinutes`, `wrongSubmits`, `solvedAt` và `submissions`. Với bài thi cuối chương, gom thêm nhật ký quan sát chỗ tắc theo từng bước.
2. Ẩn danh và làm sạch dữ liệu theo `CONVENTIONS.md` §8.3: thay `userId` bằng mã ẩn danh (`P01`, `P02`...), xoá sạch mọi chuỗi `FLAG{...}`, cookie phiên, chuỗi JWT, mã OTP hoặc thông tin cá nhân nếu người học dán vào ghi chú.
3. Gắn mã phân loại theo hệ taxonomy Chương 2 đã chốt ở `LAB-053` §7.2 (`AUTH-SESS`, `AUTH-JWT`, `AUTH-OAUTH`, `AUTH-MFA`, `AUTH-RACE`, `CAP-CHAIN`, `PLAT-AUTH`, `PLAT-RESET`, `PLAT-TENANT`, `HINT-VAGUE`, `HINT-SPOIL`, `TECH-GAP`).
4. Cập nhật bảng biểu mẫu tại `docs/pilot/ch02-l3-notes-summary.md` (§7.4) trước khi quyết định phạm vi sửa đổi ở vòng kế tiếp.

### 6.2 Tiêu chí kích hoạt chỉnh sửa và đóng vòng kiểm chứng

- **Bắt buộc cập nhật ngay `brief.md` hoặc `hints.md`:** một mã hiểu sai lặp lại từ hai người học trở lên trên cùng một lab, hoặc làm một người học tắc trên 15 phút vì câu chữ đề bài, gợi ý lệch giao diện thật hay thiếu mô tả luồng chuyển hướng và làm lại. Sau mỗi lần sửa nội dung, chạy lại đầy đủ bộ kiểm ở Mục 5.3 (`LAB-055`).
- **Chuyển xử lý kỹ thuật ngoài phạm vi nội dung:** cửa sổ tranh chấp ở Lab 2.6 thiếu ổn định giữa các lần thử, hoặc thao tác trên cookie nghiệp vụ vô tình xoá mất cookie định danh `tenant`.
- **Chuyển vào tài liệu nền chung:** lỗi thuộc nhóm `TECH-GAP` chỉ xuất hiện đơn lẻ ở một người học thì bổ sung vào tài liệu hướng dẫn công cụ chung thay vì kéo dài `brief.md`.

### 6.3 Lịch sử rà soát đề bài và gợi ý Chương 2

| Đợt rà soát              | Phạm vi áp dụng                      | Nguồn dữ liệu                                                    | Thay đổi chính đã chốt                                                                                                                      |
| ------------------------ | ------------------------------------ | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Tiền dạy thử (`LAB-054`) | Lab 2.1–2.6 và bài thi cuối chương 2 | Rà soát nền `LAB-053` (`A54-B01`–`A54-B07`, `A54-H01`–`A54-H06`) | Ban hành khung năm phần và mẫu `brief.md`, khung gợi ý `L0`–`L4` không spoiler, bảng kiểm duyệt merge PR và quy trình cập nhật sau dạy thử. |
| _(Chờ dạy thử thật)_     | Lab 2.1–2.6 và bài thi cuối chương 2 | Nhật ký ghi chú L3 và quan sát thực tế từ `LAB-052`              | Chưa phát sinh đợt chỉnh sửa sau dạy thử.                                                                                                   |
