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

| Tiêu chí            | npm workspaces                                   | pnpm                                  | yarn (berry)             |
| ------------------- | ------------------------------------------------ | ------------------------------------- | ------------------------ |
| Tốc độ cài          | Trung bình                                       | Nhanh nhất (hard-link store)          | Nhanh                    |
| Hỗ trợ workspace    | Có, gắn sẵn trong npm ≥ 7                        | Có, mạnh (filter, `-r`)               | Có                       |
| Bộ nhớ đệm trong CI | `actions/setup-node` cache sẵn, `npm ci` ổn định | Cần `pnpm/action-setup` + cache store | Cần cấu hình cache riêng |
| Phụ thuộc thêm      | Không (đi kèm Node)                              | Phải cài corepack/pnpm                | Phải cài corepack/yarn   |
| Hiện trạng repo     | `package-lock.json` đã có sẵn                    | Phải chuyển lockfile                  | Phải chuyển lockfile     |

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

## REP-001 (cập nhật) · Node 24 LTS, thay cho Node 20

- **Trạng thái:** Đã chốt 2026-12-15, thay mục REP-001 ở trên về phiên bản Node
- **Người quyết định:** Lộc

Phiên bản Node là **Node 24 LTS** (`.nvmrc` = `24`, `engines.node` >= 24.12). Trình quản
lý gói vẫn là npm workspaces.

_Vì sao:_ `firebase@13` yêu cầu Node >= 24.12; các test lab-shop dùng `node:sqlite`
(Node >= 22.5). Giữ Node 20 làm `npm ci` hỏng và 3 test không chạy được. Ràng buộc
phiên bản Node của nhóm là thoải mái, không phải điều kiện cứng.

Cùng lúc hạ `eslint` về `^9.39.5` (và `@eslint/js` về `^9.39.5`) vì `eslint-plugin-react@7.37.5`
chưa hỗ trợ `eslint@10`; lockfile được tạo lại để khớp workspace.

---

## QĐ-14 · Chuyển sang mô hình tự học theo Topic kiểu PortSwigger, gỡ role Giảng viên khỏi luồng chính và mở đăng ký tự do

- **Ngày:** 2026-12-17 · **Trạng thái:** còn hiệu lực (thay thế định hướng chỉ-mời / lớp học ở QĐ cũ)

Tổ chức danh mục `/labs` theo chủ đề lỗ hổng (SQL injection, XSS, Access control, CSRF, Authentication, JWT, OAuth, SSRF, SSTI, OS command injection, Path traversal, File upload, CORS, Prototype pollution, Web cache, GraphQL & API…) kèm bộ lọc độ khó (`Cơ bản` / `Trung cấp` / `Nâng cao`) và trang chi tiết `/labs/[id]` gọn dạng accordion (Nguyên lý L0, Thang gợi ý L1–L3, Lời giải L4 chỉ mở sau khi giải xong). Gỡ mục **Người đứng lớp** khỏi thanh điều hướng chính (chỉ giữ `/admin` ẩn cho vận hành nội bộ) và bật đăng ký tự do qua `POST /api/register`.

_Vì sao:_ trải nghiệm tự học theo từng chủ đề thực dụng, dễ tìm đúng lỗ hổng cần luyện tập và giảm ma sát tiếp cận; vai trò giảng viên trong luồng chính không cần thiết cho nền tảng tự luyện mở.

_Đánh đổi:_ cần bảo vệ thêm tốc độ đăng ký tự do (rate limit theo IP) và đồng bộ dần danh sách lab thực tế với 20 chủ đề trong lộ trình.

---

## ORC-042 · Trang báo instance đã hết hạn (`/instance-expired` và fallback tĩnh cho proxy)

- **Ngày:** 2026-12-17
- **Trạng thái:** Đã chốt

Khi phiên lab hết hạn hoặc người học mở lại URL cũ của một instance đã dừng, hệ thống dùng hai lớp hiển thị đồng bộ:

1. **Trang Next.js tại `apps/web/app/instance-expired/page.tsx`** (route `/instance-expired`, nhận tuỳ chọn `?lab=<labId>&returnUrl=<internalPath>`): dùng khi portal hoặc reverse proxy chuyển hướng về web app; `lab` chỉ chấp nhận slug hợp lệ và `returnUrl` chỉ chấp nhận đường dẫn nội bộ bắt đầu bằng `/` (chặn open redirect và vòng lặp tự chuyển hướng).
2. **Trang HTML tĩnh độc lập tại `deploy/caddy/instance-expired.html`** (gắn vào `deploy/Caddyfile` cho `*.lab.example.com` qua fallback `handle` và `handle_errors` 502/503/504): dùng khi người học mở thẳng URL cũ của instance đã tắt, không phụ thuộc Next.js hay container upstream.

_Vì sao:_ Người học truy cập lại URL instance cũ thường gặp lỗi `502/503` thô của reverse proxy nếu không có fallback tĩnh ở lớp proxy; đồng thời portal vẫn cần một route `/instance-expired` có ngữ cảnh bài lab (`?lab=...&returnUrl=...`) để đưa người học bấm **Mở lại lab** trong một bước.

_Đánh đổi:_ Cần duy trì hai mẫu giao diện (Next.js và HTML tĩnh cho Caddy) có cùng thông điệp 3 phần tiếng Việt. Đổi lại, trang báo hết hạn hoạt động ổn định cả khi upstream lab lẫn dịch vụ web gặp sự cố tạm thời và không phụ thuộc tài nguyên bên ngoài.

---

## QĐ-15 · Chuyển giao diện sang tiếng Anh, mở rộng 31 chủ đề chuẩn mở OWASP/CWE và bổ sung Mystery Lab

- **Ngày:** 2026-12-17 · **Trạng thái:** còn hiệu lực (cập nhật QĐ-14 và quy ước ngôn ngữ UI ở CONVENTIONS.md §2.1)

Chuyển toàn bộ giao diện người học (`apps/web`) sang tiếng Anh chuyên ngành (`All labs`, `Apprentice` / `Practitioner` / `Expert`, `Access the lab`, `Submit flag`, `Progressive hints`, `Solution`), mở rộng danh mục lên 31 chủ đề theo các chuẩn mở quốc tế (OWASP Top 10, OWASP WSTG 4.2/5.0, OWASP API Top 10, OWASP LLM Top 10 2026, CWE Top 25 và MCP Server Security) với nội dung tự biên soạn hoàn toàn (không sao chép nguyên văn nguồn ngoài), và bổ sung chế độ **Mystery Lab Challenge** (`?mystery=1`) ẩn tiêu đề, chủ đề và độ khó cho tới khi hoàn thành.

_Vì sao:_ thuật ngữ bảo mật web bằng tiếng Anh ngắn gọn, nhất quán với tài liệu chuẩn quốc tế và tự nhiên hơn nhiều cho người học kỹ thuật; danh mục 31 chủ đề + Mystery Lab bao phủ cả các lớp lỗ hổng cổ điển lẫn hiện đại (API, GraphQL, LLM, MCP).

_Đánh đổi:_ cần giữ đồng bộ các tệp mô tả/gợi ý lab mới viết bằng tiếng Anh khi triển khai thêm lab thực tế.

### QĐ-16 — Mở rộng nền tảng thương mại: Hall of Fame, Progress Analytics, Certificates, Firebase đầy đủ và Multi-Lab Hub cục bộ (2026-12-17)

**Quyết định:**

1. Mở rộng nền tảng Try2AT thành sản phẩm học viện bảo mật web hoàn chỉnh: bổ sung Hall of Fame / Leaderboard (`/leaderboard`, có công tắc opt-in `showOnLeaderboard` trong hồ sơ), bảng theo dõi tiến độ chuyên sâu (`/progress` với heatmap 84 ngày, chuỗi ngày học, phân tách độ khó, Learning Paths, Badges và Certificates), trang hồ sơ & cài đặt đầy đủ (`/account`, `/profile`, lưu dấu lab yêu thích `bookmarks`), và Daily Featured Lab + Mystery Lab Challenge. (Cập nhật QĐ-11 theo yêu cầu mới của chủ dự án về tính năng Ranking & Processing.)
2. Hoàn thiện toàn bộ cấu hình Firebase (Auth đa nhà cung cấp Google/GitHub/Facebook/Email+Password, Firestore `firestore.rules` deny-all mọi collection, `firestore.indexes.json` kèm TTL, `firebase.json` Hosting + Emulators, hỗ trợ `FIREBASE_SERVICE_ACCOUNT_JSON` và tài liệu `docs/FIREBASE-SETUP.md`).
3. Nâng cấp `apps/lab-shop` thành Multi-Lab Hub (`MULTI_LAB=1` phục vụ đồng thời toàn bộ lab Class A trên `/lab/<labId>` mà không cần VPS/Docker, vẫn giữ nguyên chế độ đơn lẻ `LAB_ID=<id>` cho `cli/harness.ts` và `npm run verify`) với 6 giao diện ứng dụng web thương mại khác nhau.

_Vì sao:_ đáp ứng định hướng phát triển Try2AT thành học viện bảo mật web thương mại chuyên nghiệp, cho phép học viên chạy hàng chục lab thực chiến ngay tại máy cục bộ mà không phụ thuộc VPS/Docker, đồng thời sẵn sàng triển khai lên Firebase/Cloud Run bất cứ lúc nào.

_Đánh đổi:_ tăng nhẹ bề mặt dữ liệu trong `PortalStore` (thêm `bookmarks`, `certificates`, `listAllProgress`) và cần đảm bảo mọi lab Class A mới đều tuân thủ nghiêm 12 nguyên tắc bất biến (1 lỗ hổng chủ đích, cách ly SQLite theo tenant, không hardcode flag, đủ `verify.intended` + `verify.negative`).
