# Sổ quyết định (Decision Log)

Mỗi mục là một quyết định đã chốt cho nền tảng Try2AT. Thay đổi contract/kiến trúc
phải bổ sung một mục mới ở đây trước khi hiện thực.

---

## REP-001 · Trình quản lý gói và phiên bản Node

- **Mã task:** REP-001 (TR2-2036) · Sprint 001
- **Trạng thái:** Đã chốt
- **Ngày:** 2026-12-13
- **Người quyết định:** Tuấn (FullStack) · reviewer đề xuất: Anh

### Bối cảnh

Repo là một monorepo nhiều phần (`apps/portal`, `apps/web`, `apps/lab-shop`,
`core/`, `cli/`, `labs/`) chạy trên Node.js + TypeScript. Cần chốt **một** trình
quản lý gói và **một** phiên bản Node dùng chung cho mọi máy dev và CI, để tránh
lệch lockfile và lệch runtime giữa các thành viên.

### Các lựa chọn đã cân nhắc

| Tiêu chí | npm workspaces | pnpm | yarn (berry) |
|---|---|---|---|
| Tốc độ cài | Trung bình | Nhanh nhất (hard-link store) | Nhanh |
| Hỗ trợ workspace | Có, gắn sẵn trong npm ≥ 7 | Có, mạnh (filter, `-r`) | Có |
| Bộ nhớ đệm trong CI | `actions/setup-node` cache sẵn, `npm ci` ổn định | Cần `pnpm/action-setup` + cache store | Cần cấu hình cache riêng |
| Phụ thuộc thêm | Không (đi kèm Node) | Phải cài corepack/pnpm | Phải cài corepack/yarn |
| Hiện trạng repo | `package-lock.json` đã có sẵn | Phải chuyển lockfile | Phải chuyển lockfile |

### Quyết định

1. **Trình quản lý gói: `npm` (npm workspaces).**
   - Lý do: repo đã dùng `package-lock.json`, chuyển sang pnpm/yarn tốn công và
     rủi ro lệch lockfile mà không đổi lại lợi ích đáng kể ở quy mô đội 5 người.
   - npm đi kèm Node nên không cần công cụ ngoài; CI dùng `npm ci` tái lập chính xác.
   - Lợi thế tốc độ của pnpm chưa đủ để bù chi phí di cư ở giai đoạn này; nếu sau này
     số package tăng mạnh và thời gian cài CI thành nút cổ chai, sẽ mở một quyết định
     mới để xét lại pnpm.

2. **Phiên bản Node: Node 20 LTS ("Iron").**
   - Lý do: khớp `@types/node ^20` đang dùng; là bản LTS được hỗ trợ dài hạn, ổn định
     cho cả Next.js 15 và các script `tsx`.
   - Khoá bằng `.nvmrc` (giá trị `20`) ở gốc repo; trường `engines` trong
     `package.json` chặn chạy trên phiên bản thấp hơn.

### Bằng chứng / bàn giao

- `.nvmrc` ở gốc repo (giá trị `20`).
- `engines` trong `package.json`: `node >= 20`, `npm >= 10`.
- Cài đặt chuẩn trên máy mới: `nvm use` rồi `npm ci`.

### Mở tiếp

- REP-002 · Khởi tạo workspace gốc (dùng npm workspaces theo quyết định này).

---

## FLG-001 · Thuật toán, độ dài và bảng mã của flag

- **Mã task:** FLG-001 · Sprint 002
- **Trạng thái:** Đã chốt 2026-12-15
- **Người quyết định:** Lộc

### Quyết định

```
flag(labId, uid) = "FLAG{" + hex( HMAC-SHA256( labSecret(labId), "flag:" + uid ) )[0..20) + "}"
```

| Lựa chọn | Giá trị | Lý do |
|---|---|---|
| Hàm | HMAC-SHA256 | Cần **khoá bí mật** để không ai tính trước được flag từ `uid`; có sẵn trong `node:crypto`, không thêm phụ thuộc |
| Không dùng | SHA-256 thuần | Không có khoá nên ai biết `uid` cũng tự tính được flag |
| Không dùng | MD5, SHA-1 | Hàm cũ, không có lý do chọn |
| Không dùng | bcrypt, argon2 | Làm chậm để chống dò mật khẩu; flag đã có giới hạn tần suất nộp và đầu vào có entropy cao |
| Độ dài cắt | 20 ký tự hex (80 bit) | Đoán mò cần khoảng 2^79 lần thử, trong khi mỗi người chỉ được nộp 10 lần mỗi 5 phút mỗi lab. Va chạm giữa hai người trong 10.000 người dùng cỡ 10^-16, bỏ qua được. Dài hơn không tăng an toàn thực tế và khó dán |
| Bảng mã | hex chữ thường | Chỉ gồm `0-9a-f`: không lẫn ký tự dễ nhầm, không cần escape trong URL, JSON hay shell |
| Bao ngoài | `FLAG{...}` | Dễ nhận diện khi người học dán, dễ quét tự động để phát hiện flag lọt vào repo hay log |
| Nội dung | Không chứa `uid` hay `labId` | Không lộ cấu trúc, không để suy ngược |
| Tiền tố thông điệp | `flag:` | Tách miền với các giá trị khác cùng suy từ `labSecret` (ví dụ `derive`, khoá nội bộ), tránh dùng lẫn |

### Ràng buộc đi kèm

- So sánh bằng hàm chống đo thời gian (`safeEqual`), không dùng `===`.
- Flag không bao giờ được lưu (QĐ-04, PLN-003).
- Đổi công thức làm đổi toàn bộ flag đã phát hành; chỉ làm khi có QĐ mới. Xoay riêng một lab
  dùng `secretVersion` (PLN-003).
