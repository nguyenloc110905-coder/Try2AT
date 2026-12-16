# Hợp đồng API Portal (`apps/portal`)

Tài liệu mô tả toàn bộ endpoint hiện hành của Portal (`apps/portal/app.ts`).

## Quy ước chung

- **Xác thực:** Cookie phiên `psess` (`HttpOnly`, `SameSite=Lax`, ký HMAC). Route yêu cầu đăng nhập trả `401 unauthenticated` nếu thiếu hoặc cookie không hợp lệ.
- **Chống CSRF:** Mọi request ghi (`POST`, `PUT`, `PATCH`, `DELETE`) tới `/api/*` bắt buộc có header `x-requested-with: fetch` và nếu có `Origin` phải khớp `WEB_ORIGIN` (vi phạm trả `403 csrf`).
- **Lỗi chuẩn:** `{ error: string, code: string }`.

## 1. Sức khoẻ & Xác thực

| Method | Path               | Auth  | Mô tả & Response chính                                                              |
| ------ | ------------------ | ----- | ----------------------------------------------------------------------------------- |
| `GET`  | `/healthz`         | Không | Trả `ok` (`200`)                                                                    |
| `GET`  | `/api/auth/config` | Không | `{ social: boolean, codeLogin: boolean }`                                           |
| `POST` | `/api/login`       | Không | Body `{ code }`; rate-limit 10/5p theo IP (`429`); đặt cookie `psess`, trả `User`   |
| `POST` | `/api/auth/social` | Không | Body `{ idToken, code? }`; rate-limit 20/5p theo IP; đặt cookie `psess`, trả `User` |
| `POST` | `/api/logout`      | Không | Xoá cookie `psess`, trả `{ ok: true }`                                              |
| `GET`  | `/api/me`          | Có    | Trả `User` hiện tại                                                                 |

## 2. Trang chủ & Bài thực hành

| Method | Path                      | Auth | Mô tả & Response chính                                                                 |
| ------ | ------------------------- | ---- | -------------------------------------------------------------------------------------- |
| `GET`  | `/api/home`               | Có   | Tiến độ tổng, tiến độ theo chương, bài gợi ý tiếp theo, `pendingReviews` (nếu `staff`) |
| `GET`  | `/api/labs`               | Có   | Danh sách lab hiển thị kèm `solved`, `started` theo người gọi                          |
| `GET`  | `/api/labs/:id`           | Có   | Chi tiết lab, mô tả (`brief`), trạng thái giải, gợi ý đã mở (`404` nếu không tồn tại)  |
| `POST` | `/api/labs/:id/launch`    | Có   | Ghi sự kiện `launch`, trả `{ url }` chứa launch token ký bằng `labSecret`              |
| `POST` | `/api/labs/:id/heartbeat` | Có   | Cập nhật `activeMinutes` (`touch`), trả `{ ok: true }`                                 |
| `POST` | `/api/labs/:id/submit`    | Có   | Body `{ flag }`; rate-limit 10/5p/lab (`429`); trả `{ correct, solved }`               |
| `GET`  | `/api/labs/:id/hints`     | Có   | Trả mức gợi ý đã mở và điều kiện mở các mức tiếp theo                                  |
| `GET`  | `/api/labs/:id/notes`     | Có   | Danh sách ghi chú của chính người gọi                                                  |
| `POST` | `/api/labs/:id/notes`     | Có   | Body `{ text }`; lưu ghi chú mới                                                       |

## 3. Khu giảng viên (`/api/staff/*` — yêu cầu `role === 'staff'`, ngược lại `403`)

| Method | Path                     | Auth  | Mô tả & Response chính                                  |
| ------ | ------------------------ | ----- | ------------------------------------------------------- |
| `GET`  | `/api/staff/reviews`     | Staff | Danh sách hàng chờ cờ đáng ngờ                          |
| `GET`  | `/api/staff/submissions` | Staff | Log các lần nộp flag (lọc theo `uid`, `labId`, `limit`) |
| `GET`  | `/api/staff/events`      | Staff | Nhật ký hoạt động (`login`, `launch`, `solve`)          |
