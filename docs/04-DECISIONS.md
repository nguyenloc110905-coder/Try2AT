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

## PLN-004 · Phương án cách ly Class A và Class B

- **Mã task:** PLN-004 · Sprint 001
- **Trạng thái:** Đã chốt 2026-12-15
- **Ngày:** 2026-12-15
- **Người quyết định:** Lộc

### Bối cảnh

QĐ-02 đã chia lab hai lớp: Class A (nhiều người dùng chung một container, cách ly ở
tầng ứng dụng theo tenant) và Class B (mỗi phiên một container, TTL ngắn). Chưa có
văn bản nào chốt ranh giới tenant, runtime, mạng và điều kiện phát hành cho từng lớp.

### Quyết định

**Quy tắc phân lớp (bất biến 4):** lab có khả năng thực thi mã thì **phải** là
Class B. Class A chỉ chạy trên template multi-tenant, không có đường thực thi mã.

| | Class A | Class B |
|---|---|---|
| Đơn vị cách ly | Tenant: một SQLite riêng cho mỗi `(lab, tenant)`; `tenant` lấy từ phiên ký HMAC, không bao giờ từ tham số request | Một container riêng cho mỗi phiên, TTL 45 phút |
| Runtime | Docker, user thường, rootfs read-only, không `--privileged` | Docker đã siết chặt: `cap_drop: ALL`, `no-new-privileges`, rootfs read-only + tmpfs cho `/tmp`, user thường, giới hạn `pids`, `mem`, `cpus`. gVisor là tuỳ chọn, thêm sau (P3-10) |
| Mạng | Không cần egress; không thấy Postgres, orchestrator, mạng nội bộ VPS, metadata endpoint | Network riêng cho từng instance; chặn toàn bộ egress bằng firewall ở **mức host**; dịch vụ nội bộ của bài SSRF nằm trong chính network của instance |
| Tuyệt đối cấm | `docker.sock`, secret của lab khác | `docker.sock`, `/var/run`, instance của người khác, metadata endpoint |
| Dữ liệu | Mọi bảng có `tenant_id`, truy vấn qua repository bắt buộc filter | Không có dữ liệu dùng chung; flag chỉ qua biến môi trường `FLAG` lúc chạy, không nhúng vào image |

**Điều kiện phát hành.**
- **Class A:** `verify.intended` và `verify.negative` xanh, và test cách ly tenant
  chạy cho **mọi** lab Class A (không để từng lab tự viết), xanh trong CI.
- **Class B:** như Class A, cộng test cách ly mạng và container xanh (từ trong
  container thử với tới metadata, Postgres, orchestrator API và instance khác đều
  thất bại), và đã **diễn tập sự cố ít nhất một lần** (P3-11) trước khi phát hành lab
  Class B đầu tiên.

### Đánh đổi

- Docker siết chặt không cô lập bằng gVisor. Chấp nhận ở giai đoạn đầu vì lab RCE
  chưa có; mở một QĐ mới khi sắp phát hành lab thực thi mã thật.
- Chặn egress hoàn toàn nghĩa là lab nào cần gọi ra ngoài phải tự bao gói dịch vụ
  giả trong network của nó.
- Rò giữa tenant ở Class A là rủi ro thường trực; test cách ly là điều kiện chặn merge.

### Mở tiếp

V4-008, ISO-001, TEN-001, TEN-025, TEN-028, TEN-017, TEN-018, TEN-041, ISO-029,
ISO-021, ISO-020, ISO-024.
