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

## PLN-002 · Ranh giới giao tiếp Portal và Lab

- **Mã task:** PLN-002 · Sprint 001
- **Trạng thái:** Đã chốt 2026-12-15
- **Ngày:** 2026-12-15
- **Người quyết định:** Lộc

### Bối cảnh

`TASKS.md` mục 2 ghi "chiều gọi duy nhất qua ranh giới là portal → lab, không có chiều
ngược lại". Nhưng `SPEC-PORTAL.md` có ba endpoint nội bộ do lab và orchestrator gọi
vào portal: `EP-24` (activity), `EP-25` (steps), `EP-26` (instance-state). Hai tài
liệu mâu thuẫn; cần đồng bộ và chốt quyền của từng dịch vụ.

### Quyết định

**1. Chiều gọi.** Chiều chính là portal → lab (cấp tenant, dựng container qua
orchestrator). Lab và orchestrator chỉ được gọi **ngược** vào đúng ba endpoint
`EP-24`, `EP-25`, `EP-26`. Không endpoint nào khác của portal mở cho lab.
`TASKS.md` mục 2 sửa theo câu này.

**2. Xác thực lab → portal.** Header `X-Internal-Key`. Mỗi lab có khoá riêng suy từ
`labSecret`: `internalKey = derive(labSecret, "internal-key")`. Portal tính lại và so
sánh chống đo thời gian. Khoá của lab nào chỉ hợp lệ cho `labId` của lab đó:

- `EP-24`, `EP-25`: portal từ chối nếu `labId` trong body khác lab sở hữu khoá.
- Lab bị chiếm chỉ ghi được activity và steps cho chính nó.

**3. Orchestrator** dùng khoá riêng, khác khoá lab, chỉ hợp lệ cho `EP-26`.

**4. Xác thực portal → lab.** `LAB_API_KEY`, khác nhau giữa dev và prod. Lab không
nhận và không cần credential Firebase nào.

**5. Quyền của từng dịch vụ.**

| Dịch vụ | Gọi được | Không gọi được |
|---|---|---|
| Portal | API cấp tenant của lab; API orchestrator | — |
| App lab | `EP-24`, `EP-25` (chỉ cho chính nó) | Mọi endpoint portal khác, Firestore |
| Orchestrator | `EP-26`; Docker daemon | Firestore, `EP-24`, `EP-25` |
| Container Class B | Không gọi ra ngoài | Portal, orchestrator, mạng nội bộ |

**6. Kênh.** Endpoint `/api/internal/` không bao giờ được proxy ra internet và không
nhận token người dùng. Sai hoặc thiếu khoá: `401 INTERNAL_AUTH_FAILED`.

**7. Tính an toàn khi gọi lại.** `EP-24` chống dồn: tối đa một lần mỗi 30 giây mỗi
cặp uid và lab. `EP-25` ghi nhận một lần, gọi lại cùng bước không tăng số đếm.

**8. Kiểm thử ranh giới** (điều kiện xong, phải có trước khi coi PLN-002 là hoàn tất ở
mức mã):
- khoá của lab A gọi `EP-24` với `labId` của lab B: bị từ chối;
- không có khoá hoặc sai khoá: `401`;
- lab gọi một endpoint portal ngoài ba endpoint trên: bị từ chối;
- khoá orchestrator gọi `EP-24`: bị từ chối.

### Đánh đổi

- Khoá suy từ `labSecret` nghĩa là xoay `secretVersion` (PLN-003) cũng đổi khoá nội bộ
  của lab đó; chấp nhận vì là hành vi mong muốn khi nghi lộ.
- Portal phải tính khoá cho mỗi request nội bộ; chi phí HMAC không đáng kể.

### Mở tiếp

V4-008, INT-001, INT-008, INT-012, INT-010, INT-025, INT-007, INT-016, INT-006,
INT-019, INT-021, INT-011, INT-022, INT-015, INT-017.

### Việc kéo theo (chưa làm)

- [ ] Sửa `TASKS.md` mục 2 theo mục 1 ở trên
- [ ] Cài khoá `internalKey` riêng mỗi lab trong portal và lab-shop
- [ ] Viết bốn test ranh giới ở mục 8
