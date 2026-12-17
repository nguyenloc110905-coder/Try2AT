# Quy chuẩn kho mã nguồn Try2AT (Repository Standards)

Tài liệu này định nghĩa các quy ước bắt buộc về tên nhánh, thông điệp commit, đặt tên file/thư mục, đặt tên mã nguồn và cấu hình công cụ chất lượng trên toàn monorepo Try2AT.

---

## 1. Quy ước thông điệp commit (`REP-025`)

Kho mã sử dụng chuẩn **Conventional Commits 1.0**:

```text
<type>(<scope>): <mô tả ngắn ở thì hiện tại, chữ thường, không dấu chấm cuối>
```

- **Các `<type>` hợp lệ:** `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `security`, `ci`, `perf`.
- **Các `<scope>` phổ biến:** `core`, `portal`, `web`, `lab-shop`, `orchestrator`, `labs`, `cli`, `deploy`, `docs`, `repo`.
- **Độ dài tiêu đề:** tối đa 72 ký tự; nội dung thân commit (nếu có) giải thích **vì sao** thay đổi.

### 5 ví dụ ĐÚNG

1. `feat(core): add constant-time verifyFlag and cross-lab detection`
2. `fix(portal): redact flag strings before logging server errors`
3. `security(deploy): add .dockerignore to prevent .env baking into images`
4. `docs(repo): document file and identifier naming standards`
5. `test(labs): verify zero flag leakage on initial unauthenticated routes`

### 5 ví dụ SAI

1. `update code` — Thiếu `<type>`, quá mơ hồ, không nêu rõ thay đổi gì.
2. `Feat(Portal): Add Flag Submit.` — Sai chữ hoa ở `<type>`/`<scope>` và thừa dấu chấm cuối câu.
3. `fixed bug in login and also refactored hints and updated readme` — Gom nhiều việc rời rạc vào một commit, thiếu `<type>`, dùng thì quá khứ.
4. `wip` — Không mô tả ngữ cảnh, không được merge vào nhánh chính.
5. `fix: FLAG{example-leaked-secret} not working` — Vi phạm nguyên tắc bảo mật khi đưa giá trị flag/secret vào lịch sử Git.

---

## 2. Quy ước đặt tên nhánh (`REP-027`)

Định dạng chuẩn:

```text
<prefix>/<scope-hoặc-chủ-đề>-<mô-tả-kebab-case>
```

- Toàn bộ chữ thường, phân tách bằng dấu gạch ngang (`-`), không dấu tiếng Việt, không khoảng trắng.
- Các tiền tố hợp lệ: `feat/`, `fix/`, `security/`, `lab/`, `docs/`, `chore/`, `refactor/`, `demo/`.

### Ví dụ tên nhánh hợp lệ

- `feat/core-flag-verification`
- `fix/portal-rate-limit-window`
- `security/iso-dockerignore-secrets`
- `lab/ch02-stored-xss-reviews`
- `docs/repo-standards-and-toc`
- `chore/ci-flag-security-scan`

---

## 3. Quy ước đặt tên file và thư mục (`REP-049`)

| Phạm vi                                                   | Quy ước                                                               | Ví dụ tuân thủ trong repo                                                                              |
| --------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Thư mục ứng dụng, gói, thư viện                           | `kebab-case`                                                          | `apps/lab-shop/`, `packages/lab-contract/`, `apps/portal/routes/`                                      |
| Thư mục từng bài lab                                      | `ch<NN>-<slug>` (`kebab-case`)                                        | `labs/ch01-orders-idor/`, `labs/ch05-api-docs/`                                                        |
| File mã nguồn TypeScript / TSX                            | `kebab-case.ts` / `kebab-case.tsx`                                    | `apps/portal/labs-service.ts`, `core/store-codec.ts`, `cli/check-flag-security.ts`                     |
| File kiểm thử đơn vị & tích hợp                           | `<tên-module>.test.ts` (đặt cùng cấp)                                 | `core/crypto.test.ts`, `core/flag-system.test.ts`, `apps/portal/portal.test.ts`                        |
| File cố định trong mỗi thư mục lab                        | Tên chuẩn theo contract                                               | `lab.yaml`, `seed.ts`, `routes.ts`, `brief.md`, `hints.md`, `verify.intended.ts`, `verify.negative.ts` |
| Tài liệu kiến trúc / vận hành (`docs/`, `docs/runbooks/`) | `UPPER-KEBAB.md` hoặc `kebab-case.md` (không dấu, không khoảng trắng) | `docs/FLAG-SYSTEM.md`, `docs/INVARIANTS.md`, `docs/runbooks/SECRET-LEAK.md`, `docs/repo-standards.md`  |
| Tài liệu hướng dẫn học viên (`docs/hoc-vien/`)            | `kebab-case.md` (tiếng Việt không dấu)                                | `docs/hoc-vien/flag-la-gi-va-nop-o-dau.md`                                                             |
| Mẫu GitHub (`.github/`)                                   | Theo quy ước GitHub                                                   | `.github/CODEOWNERS`, `.github/pull_request_template.md`, `.github/ISSUE_TEMPLATE/bug_report.md`       |

> **Kiểm tra tuân thủ hiện tại:** Toàn bộ cây thư mục `core/`, `apps/`, `packages/`, `labs/`, `cli/`, `deploy/`, `docs/` hiện tại tuân thủ đúng bảng quy ước trên (không dùng khoảng trắng, không dấu tiếng Việt trong tên file, test đặt theo hậu tố `.test.ts`).

---

## 4. Quy ước đặt tên biến, hàm, kiểu và ngôn ngữ nội dung (`REP-050`)

### 4.1 Định danh trong mã nguồn (100% tiếng Anh kỹ thuật)

Mọi tên biến, hàm, lớp, kiểu, tham số API, khóa JSON và tên cột cơ sở dữ liệu **bắt buộc dùng tiếng Anh** để nhất quán giữa backend, frontend, TypeScript và công cụ phân tích tĩnh:

| Loại định danh                                | Quy ước                                            | Ví dụ đúng                                                   | Ví dụ tránh dùng                        |
| --------------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------ | --------------------------------------- |
| Biến cục bộ, tham số, thuộc tính              | `camelCase`                                        | `labId`, `submitterUid`, `activeMinutes`                     | `lab_id`, `maBaiLab`, `ActiveMinutes`   |
| Hàm, phương thức                              | `camelCase` (động từ đứng đầu)                     | `verifyFlag`, `deriveApiKey`, `loadLab`                      | `FlagVerify`, `kiemTraFlag`             |
| Biến / hàm trả về `boolean`                   | Tiền tố `is`, `has`, `can`, `should`, `allow`      | `isValidFlagFormat`, `hasFirebaseConfig`, `allowUnverified`  | `validFlag`, `checkFlagBool`            |
| `interface`, `type`, `class`, React Component | `PascalCase`                                       | `LabsService`, `PortalStore`, `VerifyFlagOptions`, `LabCard` | `labsService`, `IUserData`              |
| Hằng số toàn cục & biến môi trường            | `UPPER_SNAKE_CASE`                                 | `FLAG_HEX_LENGTH`, `MASTER_SECRET`, `LAB_KEY_VERSIONS`       | `flagHexLength` (khi là hằng top-level) |
| Kiểu enum / union literal                     | `snake_case` hoặc `kebab-case` nhất quán theo miền | `'other_user' \| 'wrong_lab'`, `'guided' \| 'capstone'`      | Trộn lẫn `'OtherUser'` và `'wrong-lab'` |

### 4.2 Quy ước tiếng Việt và tiếng Anh trong nội dung & tài liệu

- **Giao diện học viên (`apps/web`) & bài lab thương mại mới (theo QĐ-15):** sử dụng **tiếng Anh chuyên ngành bảo mật web** (`Access the lab`, `Submit flag`, `Apprentice / Practitioner / Expert`, `Progressive hints`, `Solution`).
- **Tài liệu kỹ thuật nội bộ (`docs/`, `CONTRIBUTING.md`, comment giải thích nguyên tắc bất biến):** viết bằng **tiếng Việt rõ ràng, chính xác**, giữ nguyên các thuật ngữ kỹ thuật chuẩn bằng tiếng Anh trong dấu backtick (VD: `MASTER_SECRET`, `labSecret`, `tenant`, `HMAC-SHA256`, `rate limit`, `pull request`).
- **Thông báo lỗi hướng về học viên / API:** ngắn gọn, không tiết lộ chi tiết nội bộ máy chủ hoặc tạo oracle bảo mật (VD: mọi trường hợp nộp flag sai đều trả chung `{ correct: false, solved }`).

---

## 5. Git hooks và kịch bản kiểm tra chất lượng

Repo dùng `.githooks/` (kích hoạt tự động qua `npm run prepare` khi `npm install`):

- `npm run typecheck` — Kiểm tra kiểu TypeScript cho toàn bộ monorepo (root + `apps/web`).
- `npm run lint` — Chạy ESLint (bao gồm luật cấm import module chỉ-server vào `apps/web`).
- `npm run format:check` — Kiểm tra định dạng Prettier.
- `npm run check:flags` — Quét bảo mật hệ thống flag (client bundle, Dockerfile, seed, toàn repo).
- `npm test` — Chạy bộ test đơn vị và tích hợp.
- `npx tsx cli/lab.ts lint` & `npm run verify` — Kiểm tra spec, hints và chạy `initial-flag-check` + `intended` + `negative` cho mọi bài lab.
