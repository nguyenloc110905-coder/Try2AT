# Hệ thống gợi ý và định dạng `hints.md`

Tài liệu này chốt cơ chế mở gợi ý (`core/hints.ts`) và định dạng chuẩn của file `labs/<lab-id>/hints.md` để bộ phân tích, bộ kiểm tra CI và người viết lab dùng chung một quy ước.

## 1. Cơ chế hệ thống gợi ý (`core/hints.ts`)

1. **Năm mức nội dung (`L0`–`L4`):** gồm bốn mức gợi ý (`L0` Nguyên lý, `L1` Vùng cần nhìn, `L2` Câu hỏi dẫn, `L3` Kỹ thuật và tài liệu) cùng `L4` (tóm tắt lời giải mở khi hoàn thành).
2. **Quy tắc mở khoá (`unlockedLevel`):**
   - `L0`, `L1`: luôn mở.
   - `L2`: mở khi `activeMinutes >= 30` hoặc `wrongSubmits >= 5`.
   - `L3`: mở khi đã mở `L2` và có ít nhất một ghi chú hợp lệ (`noteIsValid`: ít nhất 3 dòng, mỗi dòng hơn 3 ký tự).
   - `L4`: mở khi đã giải xong (`solvedAt`) hoặc sau 7 ngày kể từ `firstOpenAt`.
3. **Đo thời gian hoạt động (`touch`):** xem chi tiết tại [docs/LAB-ACTIVITY.md](LAB-ACTIVITY.md) (chặn khoảng nghỉ dài hơn 5 phút).
4. **Bảo vệ nội dung khoá:** `GET /api/labs/:id/hints` chỉ trả nội dung của các mức đã mở ở server; các mức chưa mở chỉ trả điều kiện còn thiếu.
5. **Ngoại lệ bài thi cuối chương (`capstone`):** không hiển thị khu gợi ý; chỉ mở writeup sau khi giải xong.

## 2. Định dạng file `hints.md`

- **Vị trí:** `labs/<lab-id>/hints.md`, mã hoá UTF-8, định dạng Markdown.
- **Tiêu đề mức:** mỗi mức bắt đầu bằng một dòng heading cấp 2 khớp chính xác biểu thức `/^##\s*L([0-4])\s*$/m`:
  - `## L0`
  - `## L1`
  - `## L2`
  - `## L3`
  - `## L4`
- **Không viết thêm chữ trên dòng tiêu đề:** `## L1: Gợi ý` hoặc `## L1 - Vùng cần nhìn` đều **không hợp lệ** vì bộ phân tích chỉ tách theo `## L0` đến `## L4`.
- **Không để trống mức nào:** `cli/lab-hints-lint.ts` kiểm tra đủ cả năm phần `L0`–`L4` có nội dung khác rỗng sau khi cắt khoảng trắng.
- **Không chứa flag thật:** không bao giờ viết flag cố định hay secret trong `hints.md`.
- **Giọng văn:** tiếng Việt bình thường, trung tính, hỗ trợ người học đang bế tắc; không dùng ngôn ngữ phán xét hay châm biếm.

## 3. Quy chuẩn nội dung từng mức

| Mức  | Mục đích             | Được nói                                                          | Không được nói                                                 |
| ---- | -------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------- |
| `L0` | Nguyên lý            | Khái niệm chung của lớp lỗ hổng và tài liệu nền                   | Bất cứ chi tiết nào về bài hiện tại                            |
| `L1` | Vùng cần nhìn        | Tính năng, luồng nghiệp vụ hoặc nhóm màn hình nên quan sát        | Tên lỗ hổng, tên endpoint nhạy cảm cụ thể                      |
| `L2` | Câu hỏi dẫn          | Một câu hỏi giúp người học tự đặt giả thuyết về kiểm tra ở server | Câu trả lời cho chính câu hỏi đó                               |
| `L3` | Kỹ thuật và tài liệu | Tên kỹ thuật chuẩn và một đường dẫn tài liệu tham khảo ngoài      | Payload cụ thể, tên tham số khai thác, chuỗi bước bấm chi tiết |
| `L4` | Tóm tắt lời giải     | Luồng khai thác ngắn gọn và nguyên tắc vá đúng                    | Không thay thế writeup đầy đủ ở `writeup.md`                   |

> **Lưu ý chặn merge:** mức `L3` chứa payload hoặc chỉ từng bước khai thác là lỗi chặn merge.

## 4. Ví dụ đầy đủ

```markdown
## L0

Tham chiếu đối tượng trực tiếp không an toàn (IDOR) xảy ra khi ứng dụng dùng định danh do phía trình duyệt gửi lên để truy xuất tài nguyên mà không kiểm tra người gọi có quyền sở hữu tài nguyên đó hay không. Đọc thêm tài liệu OWASP về Broken Access Control.

## L1

Hãy quan sát luồng xem chi tiết đơn hàng sau khi bạn đặt mua và chú ý cách ứng dụng xác định đơn hàng cần hiển thị.

## L2

Khi bạn yêu cầu xem một đơn hàng, máy chủ đang kiểm tra đơn hàng đó có thuộc tài khoản của bạn không, hay chỉ kiểm tra mã đơn có tồn tại?

## L3

Kỹ thuật: kiểm thử tham chiếu đối tượng trực tiếp không an toàn bằng cách thay đổi định danh đối tượng giữa các tài khoản. Tài liệu tham khảo: https://owasp.org/www-project-web-security-testing-guide/

## L4

Đăng nhập bằng tài khoản thử nghiệm, xem danh sách đơn hàng của chính mình để nắm cấu trúc mã đơn, sau đó truy cập mã đơn lân cận của tài khoản khác để đọc ghi chú chứa flag. Cách vá: luôn đối chiếu chủ sở hữu bản ghi với tài khoản đã xác thực ở tầng truy cập dữ liệu.
```

## 5. Checklist rà soát trước khi merge

- File nằm đúng tại `labs/<lab-id>/hints.md` và vượt qua kiểm tra `assertHintsValid`.
- Các tiêu đề tuân thủ đúng `## L0` đến `## L4`, không kèm phụ đề trên cùng dòng.
- Mức `L0` không nhắc riêng bài hiện tại; mức `L1` không lộ tên lỗ hổng.
- Mức `L2` kết thúc bằng câu hỏi mở, không tự trả lời.
- Mức `L3` không chứa payload, đường dẫn khai thác nội bộ hay danh sách bước làm.
- Không có flag hay dữ liệu bí mật trong file.
