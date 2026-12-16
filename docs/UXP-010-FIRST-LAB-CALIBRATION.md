# UXP-010 · Hiệu chuẩn độ khó lab đầu tiên (`ch01-orders-idor`)

## 1. Mục tiêu

Lab đầu tiên của Chương 1 — **`ch01-orders-idor` (Đơn hàng của người khác)** — được thiết kế với mục đích giúp người mới **làm quen toàn bộ cơ chế của nền tảng Try2AT**, không phải để đánh đố kỹ thuật.

- **Luồng cần làm quen:** mở lab từ portal → đăng nhập tài khoản mẫu → quan sát request/response trong trình duyệt → phát hiện bất thường và tìm flag → quay lại portal nộp flag (và biết cách đặt lại dữ liệu phiên hoặc đọc gợi ý khi cần).
- **Tiêu chí _Xong khi_:** người mới chưa có kinh nghiệm CTF vẫn có thể tự giải trọn vẹn trong **một buổi** (thời lượng mục tiêu **15–30 phút**).

## 2. Xác nhận hiện trạng `labs/ch01-orders-idor/`

Đối chiếu trực tiếp với `labs/ch01-orders-idor/lab.yaml`, `seed.ts`, `brief.md`, `hints.md`, `verify.intended.ts` và `apps/lab-shop/server.ts`:

| Hạng mục                                                | Hiện trạng xác nhận                                                                                                                                     | Ý nghĩa cho người mới                                                                                |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Phân loại & hạ tầng (`lab.yaml`)                        | `chapter: 1`, `class: A`, `mode: guided`, `template: shop`, `theme: minimart`, `modules: []`                                                            | Chạy multi-tenant SQLite tức thì, không phải chờ khởi tạo container; không bật module phụ gây nhiễu. |
| Tài khoản mẫu (`seed.ts`, `server.ts`)                  | `alice` / `alice123` (`role: customer`), điền sẵn trên form đăng nhập của MiniMart                                                                      | Vào lab là đăng nhập được ngay trong 1 lần bấm, không tạo rào cản ở bước xác thực.                   |
| Cấu trúc dữ liệu (`seed.ts`)                            | 10 đơn hàng liên tiếp `base..base+9`; `alice` có 3 đơn tại `+0`, `+2`, `+6`; đơn mục tiêu (`note_kind = 'flag'`) của `bob` nằm tại `+7`                 | Đơn mục tiêu cách đơn lớn nhất của `alice` đúng `+1`, chỉ cần quan sát và thử vài định danh lân cận. |
| Cô lập tenant & flag (`seed.ts`, `server.ts`)           | `base` nằm trong `1000..9999` tính theo `(secret, tenant)`; cột `note` để `null` khi `note_kind = 'flag'`, flag tính động qua `flagFor(SECRET, tenant)` | Vẫn giữ nguyên tắc chống chép payload/flag giữa học viên mà không làm tăng độ khó thao tác.          |
| Kiểm chứng (`verify.intended.ts`, `verify.negative.ts`) | Chuỗi khai thác gồm đúng 1 bước quan sát (`GET /api/orders` → duyệt `GET /api/orders/:id` quanh dải của `alice` với biên `±3`)                          | Khẳng định đường giải ngắn, nhất quán và không phụ thuộc may mắn.                                    |

## 3. Năm tiêu chí chuẩn hoá độ khó lab nhập môn

Mọi thay đổi sau này đối với `ch01-orders-idor` (hoặc bài nhập môn tương đương) phải bảo toàn đủ **5 tiêu chí** sau:

### Tiêu chí 1 · Thời gian mục tiêu ≤ 30 phút (trọng tâm 15–30 phút)

- Tổng thời gian từ lúc bấm mở lab trên portal đến lúc nộp được flag hợp lệ phải gọn trong một buổi thực hành ngắn (15–30 phút cho người mới).
- Giữ `class: A` (mở ngay không chờ cấp phát container) và `modules: []` (không phát sinh màn hình hay API ngoài phạm vi bài học).

### Tiêu chí 2 · Tài khoản mẫu sẵn có, không đánh đố đăng nhập

- Tài khoản thực hành `alice` / `alice123` được nêu rõ trong `brief.md` và điền sẵn trong biểu mẫu đăng nhập của `apps/lab-shop/server.ts`.
- Không đặt yêu cầu tự đăng ký, quên mật khẩu, OTP hay brute-force đăng nhập ở bài đầu tiên.

### Tiêu chí 3 · Chỉ một bước quan sát rõ ràng, không chuỗi nhiều lỗ hổng

- Ứng dụng chỉ tắt **duy nhất một cơ chế bảo vệ**: `GET /api/orders/:id` kiểm tra sự tồn tại của đơn hàng nhưng bỏ qua kiểm tra chủ sở hữu (`order.user_id`).
- Không kết hợp thêm CSRF, XSS, mã hoá/giải mã, đoán đường dẫn ẩn hay chuỗi nhiều lỗ hổng nối tiếp.
- Tập dữ liệu seed nhỏ gọn (≤ 15 đơn hàng; hiện tại 10 đơn) và đơn chứa flag nằm ngay sát dải đơn của `alice` (khoảng cách ≤ 3 ID; hiện tại là `+1` so với đơn lớn nhất của `alice`).

### Tiêu chí 4 · `brief.md` dẫn rõ nhịp làm quen portal ↔ lab và cách đặt lại dữ liệu

- `labs/ch01-orders-idor/brief.md` nêu rõ 4 bước nhịp làm quen: (1) mở lab từ portal, (2) đăng nhập `alice` / `alice123` và nhấn **Đơn hàng của tôi**, (3) tìm `FLAG{...}` và quay lại portal nộp flag, (4) dùng nút **Làm lại từ đầu** (`POST /api/reset`) để khôi phục dữ liệu phiên bất cứ lúc nào.
- Ghi rõ ranh giới phạm vi (_chỉ ứng dụng MiniMart ở trang lab, không tấn công portal_) và không tiết lộ endpoint khai thác hay từ khoá spoiler.

### Tiêu chí 5 · Thang gợi ý L0–L2 đủ gần nhưng giữ ranh giới không spoiler (`CONVENTIONS.md` §6.3)

- **`L0` (mở sẵn — Nguyên lý):** giải thích khái niệm IDOR ngắn gọn, dễ tiếp cận cho người mới, kèm hướng đọc OWASP Broken Access Control.
- **`L1` (mở sẵn — Vùng cần nhìn):** hướng sự chú ý vào luồng xem chi tiết đơn hàng và cách client chỉ tới một đơn cụ thể, **không** nêu đường dẫn API hay tham số khai thác.
- **`L2` (mở khi `activeMinutes >= 30` hoặc `wrongSubmits >= 5` — Câu hỏi dẫn):** đặt câu hỏi trực tiếp về việc máy chủ đang kiểm tra quyền sở hữu hay chỉ kiểm tra đơn tồn tại — đủ gần để người mới tự bật ra phép thử mà vẫn tôn trọng ranh giới không spoiler theo `CONVENTIONS.md` §6.3.
- **`L3` / `L4`:** giữ đúng cơ chế khoá ở server (`L3` chỉ mở khi đã mở `L2` và có ghi chú hợp lệ ≥ 3 dòng; `L4` chỉ mở khi đã giải xong hoặc sau 7 ngày) để không phá kỷ luật tự học.

## 4. Kiểm chứng tự động

Gói hiệu chuẩn này được khoá bằng kiểm thử tự động tại [`cli/first-lab-calibration.test.ts`](../cli/first-lab-calibration.test.ts) (chạy song song cùng `npm run verify` cho `verify.intended.ts` và `verify.negative.ts`):

1. Xác nhận `labs/ch01-orders-idor/lab.yaml` tồn tại, thuộc Chương 1 (`chapter: 1`), `class: A`, `mode: guided`, `modules: []`, `flag: hmac` và có đủ `brief`, `hints`, `verify.intended`, `verify.negative`.
2. Xác nhận `brief.md` hướng dẫn nhịp portal ↔ lab, tài khoản mẫu `alice` / `alice123`, thao tác **Làm lại từ đầu** và không chứa spoiler kỹ thuật; xác nhận `hints.md` đủ 5 mức `L0..L4` và `L0`–`L2` giữ ranh giới không spoiler.
3. Chạy trực tiếp `labs/ch01-orders-idor/seed.ts` trên SQLite trong bộ nhớ để xác nhận tài khoản `alice`/`alice123`, quy mô dữ liệu nhỏ gọn, đơn mục tiêu nằm ngay sát dải đơn của `alice`, không lưu plaintext `FLAG{` trong DB và giữ tách biệt dải ID giữa các tenant.
