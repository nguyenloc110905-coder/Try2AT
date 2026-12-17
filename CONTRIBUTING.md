# Hướng dẫn Đóng góp (Contributing Guide)

Cảm ơn bạn đã đóng góp cho **Try2AT Web Security Academy**. Trước khi sửa mã, hãy đọc [12 nguyên tắc bất biến](docs/INVARIANTS.md) và [Quy chuẩn kho mã nguồn](docs/repo-standards.md).

---

## 1. Quy trình làm việc

1. **Tạo hoặc nhận Issue:** Sử dụng mẫu phù hợp trong `.github/ISSUE_TEMPLATE/` (`Bug Report`, `New Lab Proposal`, hoặc `Feature Request`).
2. **Tạo nhánh từ `main`:** Đặt tên nhánh theo quy ước ở Mục 2. Không commit trực tiếp lên `main`.
3. **Cài đặt môi trường cục bộ:**
   ```bash
   npm install
   npm run setup
   ```
4. **Phát triển & viết test:** Mọi thay đổi logic ở `core/`, `apps/portal/`, `apps/lab-shop/` hoặc `labs/` bắt buộc đi kèm test tự động.
5. **Chạy đủ cổng kiểm chứng (Verification Gate)** ở Mục 4 trước khi đẩy nhánh.
6. **Mở Pull Request:** Điền đầy đủ các mục trong mẫu PR (`.github/pull_request_template.md`).

---

## 2. Quy ước đặt tên nhánh (`REP-027`)

Định dạng: `<prefix>/<scope>-<slug-kebab-case>` (chữ thường, không dấu, dùng `-`).

- `feat/<scope>-<slug>` — Tính năng mới (VD: `feat/core-flag-rotation`)
- `fix/<scope>-<slug>` — Sửa lỗi (VD: `fix/portal-submit-trim`)
- `security/<scope>-<slug>` — Vá bảo mật / tăng cường cách ly (VD: `security/iso-dockerignore`)
- `lab/<lab-id>` — Thêm hoặc sửa bài lab (VD: `lab/ch02-stored-xss-reviews`)
- `docs/<topic>` — Cập nhật tài liệu (VD: `docs/flag-architecture`)
- `chore/<topic>` — Công cụ, CI, nâng cấp phụ thuộc (VD: `chore/ci-flag-audit`)

---

## 3. Quy ước thông điệp commit (`REP-025`)

Áp dụng **Conventional Commits**:

```text
<type>(<scope>): <mô tả ngắn ở thì hiện tại, chữ thường, không dấu chấm cuối>
```

Các `<type>` hợp lệ: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `security`, `ci`, `perf`.

### 5 ví dụ ĐÚNG

1. `feat(core): add deriveInternalPath and deriveApiKey helpers`
2. `fix(portal): prevent flag leakage in errorHandler console logs`
3. `security(lab-shop): refuse boot when MASTER_SECRET is set in env`
4. `docs(flag): document HMAC-PRF one-wayness and rotation runbook`
5. `test(core): add comprehensive flag-system verification suite`

### 5 ví dụ SAI

1. `fix stuff` — Quá mơ hồ, thiếu `<scope>` và ngữ cảnh.
2. `Feat(Core): Updated Flag.` — Sai chữ hoa, dùng thì quá khứ, thừa dấu chấm cuối.
3. `add login fix hints update docker` — Gom nhiều thay đổi không liên quan vào một commit.
4. `temp commit` — Commit nháp chưa dọn dẹp.
5. `test: FLAG{example-leaked-secret} works now` — Đưa chuỗi giống flag vào thông điệp commit.

---

## 4. Quy ước đặt tên file, thư mục và mã nguồn (`REP-049`, `REP-050`)

- **File & thư mục:** `kebab-case` (`labs-service.ts`, `check-flag-security.ts`, `ch01-orders-idor/`); test đi kèm `<tên>.test.ts`.
- **Mã nguồn (tiếng Anh 100%):** `camelCase` cho biến/hàm, `PascalCase` cho kiểu/lớp/component, `UPPER_SNAKE_CASE` cho hằng số toàn cục và biến môi trường, tiền tố `is/has/can/should` cho boolean.
- **Nội dung:** giao diện học viên và bài lab mới dùng tiếng Anh chuyên ngành; tài liệu nội bộ dùng tiếng Việt chuẩn kèm thuật ngữ kỹ thuật trong backtick.

Chi tiết bảng ví dụ xem tại [docs/repo-standards.md](docs/repo-standards.md).

---

## 5. Cách chạy kiểm tra và test

Chạy toàn bộ các lệnh kiểm tra sau tại gốc repo trước khi mở PR:

```bash
npm run typecheck          # Kiểm tra kiểu TypeScript (monorepo + apps/web)
npm test                   # Unit & integration tests (core, portal, lab-shop)
npm run check:flags        # Quét bảo mật hệ thống flag (client, container, seed, repo)
npm run lint               # ESLint (gồm luật chặn import server-only vào apps/web)
npm run format:check       # Kiểm tra định dạng Prettier
npx tsx cli/lab.ts lint    # Kiểm tra lab.yaml và cấu trúc hints.md
npm run verify             # Chạy initial-flag-check + intended + negative cho mọi lab
```

> Trên Windows PowerShell 5.1, chạy từng lệnh hoặc ngăn cách bằng `;` (không dùng `&&`) và dùng `npm.cmd` nếu cần.

---

## 6. Đóng góp một bài lab mới

Một bài lab mới là một PR thêm thư mục `labs/<chNN-slug>/` gồm: `lab.yaml`, `seed.ts`, `routes.ts` (nếu có route riêng), `brief.md`, `hints.md` (`L0–L4`), `verify.intended.ts`, `verify.negative.ts`. Lab mẫu: `labs/ch01-orders-idor`.

### Quy tắc bắt buộc cho người viết lab

- **Định dạng flag chuẩn (`FLG-002`):** `FLAG{<20 ký tự hex viết thường>}` (80-bit HMAC-SHA256). Không bao giờ tự tạo chuỗi flag thủ công.
- **Không lưu flag:** Không đặt flag trong repo, `seed.ts`, cơ sở dữ liệu hay HTML ban đầu. Luôn tính động tại điểm tiết lộ bằng `flagFor(ctx.secret, s.tenant)`.
- **Giá trị phụ theo tenant (`FLG-032`):** Dùng `derive`, `deriveInternalPath`, `deriveApiKey`, `deriveVictimRecordId`, `deriveHiddenAdminEndpoint` từ `core/crypto.ts` cho các mục tiêu khai thác riêng (ID nạn nhân, khoá API nội bộ, đường dẫn ẩn) để ngăn dán nguyên payload giữa hai học viên. Xem hướng dẫn chi tiết tại [docs/FLAG-SYSTEM.md](docs/FLAG-SYSTEM.md).
- **Cách ly Class A:** Mọi dữ liệu nằm trong SQLite của tenant (`Tenants`). Không đọc tenant từ tham số request.
- **Phân loại Class B:** Bất kỳ lab nào có khả năng thực thi mã tuỳ ý (RCE/OS command/SSTI/sandbox) bắt buộc là **Class B**.
- **Một lỗ hổng chủ đích:** Chỉ tắt đúng một cơ chế bảo vệ tại vị trí bài tập; giữ nguyên mọi lớp phòng thủ khác.
- **Negative test thực chất:** `verify.negative.ts` phải kiểm chứng không có rò giữa hai tenant và lỗ hổng không mở ngoài phạm vi.

### Checklist review bài lab

- [ ] `npx tsx cli/lab.ts lint` và `npm run verify` xanh hoàn toàn
- [ ] Không có flag trong repo, `seed.ts`, DB khởi tạo hoặc HTML ban đầu
- [ ] Phân loại Class A / Class B đúng bản chất lỗ hổng
- [ ] `hints.md` đủ `L0–L4`, trong đó `L3` không chứa payload sẵn
- [ ] Seed lại từ trạng thái trắng vẫn tái lập chính xác và tất định

---

## 7. Cách gửi Pull Request

1. Đẩy nhánh của bạn lên remote fork/origin và mở PR vào nhánh đích (`main` hoặc nhánh tích hợp được chỉ định).
2. Điền đầy đủ 4 phần trong mẫu PR: **Làm gì**, **Vì sao**, **Đã test thế nào**, và **Có đụng nguyên tắc bất biến nào không**.
3. Đảm bảo toàn bộ CI workflow (`.github/workflows/verify.yml`, `security-audit.yml`) đều xanh.
4. PR chạm các phạm vi bảo mật trọng yếu (`core/`, `apps/portal/`, `apps/lab-shop/`, `apps/orchestrator/`, `deploy/`, `firestore.rules`, `labs/`) sẽ tự động gắn chủ sở hữu theo `.github/CODEOWNERS` để duyệt kỹ trước khi merge.

---

## 8. Quyền sở hữu nội dung đóng góp & Quản trị (`LEG-025`, `TEA-029`)

- **Giấy phép Inbound = Outbound (MIT):** Mọi mã nguồn, bài lab, gợi ý, theme và tài liệu gửi qua Pull Request đều được phát hành theo giấy phép **MIT** của dự án ([LICENSE](LICENSE)). Người đóng góp giữ bản quyền tác phẩm gốc của mình và xác nhận nội dung hoàn toàn tự biên soạn, không sao chép từ nền tảng thương mại khác ([docs/legal/LICENSES-AND-ATTRIBUTION.md](docs/legal/LICENSES-AND-ATTRIBUTION.md)).
- **Quy trình làm việc & đề xuất lab:** Xem thêm [docs/governance/ENGINEERING-WORKFLOW.md](docs/governance/ENGINEERING-WORKFLOW.md), [docs/governance/CONTENT-GOVERNANCE.md](docs/governance/CONTENT-GOVERNANCE.md) và [docs/guides/LAB-AUTHORING-GUIDE.md](docs/guides/LAB-AUTHORING-GUIDE.md).
