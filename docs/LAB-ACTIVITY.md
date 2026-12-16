# Định nghĩa hoạt động trong lab (HNT-010)

Tài liệu quy định tín hiệu **hoạt động thực** trong bài lab để tính `activeMinutes` phục vụ mở khoá gợi ý (`core/hints.ts`), tránh việc mở tab rồi bỏ đó vẫn được tính thời gian.

## 1. Tín hiệu hoạt động hợp lệ

Một lần ghi nhận hoạt động (`touch` trên `Progress`) chỉ xảy ra khi có tín hiệu thực tế từ người học:

1. Người học tương tác trực tiếp với **app lab** (gửi yêu cầu HTTP tới route nghiệp vụ của lab) hoặc trang chi tiết lab gửi `POST /api/labs/:id/heartbeat` khi phiên làm việc đang mở và có tương tác.
2. Nộp flag (`POST /api/labs/:id/submit`) hoặc lưu ghi chú thực hành (`POST /api/labs/:id/notes`).

**Không tính là hoạt động liên tục:** mở tab lab rồi để yên (idle) mà không có tín hiệu mới.

## 2. Công thức đo lường (`core/hints.ts`)

Hàm `touch(progress, now)` tính khoảng thời gian cộng thêm vào `activeMinutes`:

- Lần chạm đầu tiên (`lastActivityAt` chưa có): đặt `firstOpenAt = now`, `lastActivityAt = now`, cộng `0` phút.
- Các lần chạm kế tiếp:
  $$\Delta = \min(\text{now} - \text{lastActivityAt},\; 5\text{ phút})$$
  $$\text{activeMinutes} \leftarrow \text{activeMinutes} + \frac{\Delta}{60\,000}$$
- **Chặn treo tab (idle cap):** nếu khoảng nghỉ giữa hai tín hiệu vượt quá **5 phút** (ví dụ mở tab bỏ đó 60 phút mới quay lại), hệ thống chỉ cộng tối đa **5 phút**, không cộng dồn thời gian treo máy.

## 3. Liên kết mở khoá gợi ý (`unlockedLevel`)

- `L2` mở khi `activeMinutes >= 30` (tương đương ít nhất 6 nhịp hoạt động thực trong cửa sổ 5 phút) hoặc `wrongSubmits >= 5`.
- `L3` mở khi đã mở `L2` và có ít nhất 1 ghi chú hợp lệ (`>= 3` dòng mỗi dòng `> 3` ký tự).
- `L4` mở khi đã giải xong (`solvedAt`) hoặc sau 7 ngày kể từ `firstOpenAt`.
