# Sổ quyết định (Decision Log)

Mỗi mục là một quyết định đã chốt cho nền tảng Try2AT. Thay đổi contract/kiến trúc
phải bổ sung một mục mới ở đây trước khi hiện thực.

---

## REP-001 · Trình quản lý gói và phiên bản Node

- **Mã task:** REP-001 (TR2-2036) · Sprint 001
- **Trạng thái:** Đã chốt
- **Ngày:** 2026-12-13
- **Người quyết định:** Tuấn (FullStack)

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

---

## REP-053 · Chọn giấy phép MIT cho kho mã nguồn

- **Mã task:** REP-053
- **Ngày:** 2026-12-17
- **Trạng thái:** Đã chốt

**Quyết định:** Phát hành kho mã nguồn nền tảng Try2AT theo giấy phép **MIT License** (file `LICENSE` ở thư mục gốc).

_Vì sao:_ MIT là giấy phép nguồn mở phổ biến nhất trong cộng đồng giảng dạy và công cụ bảo mật, ngắn gọn, dễ tuân thủ khi chia sẻ template lab, tài liệu học thuật hoặc tích hợp vào môi trường đào tạo nội bộ mà không tạo rào cản pháp lý phức tạp như copyleft mạnh (GPL/AGPL).

_Đánh đổi:_ Cho phép bên thứ ba tái sử dụng thương mại mà không bắt buộc mở lại mã nguồn sửa đổi; phù hợp với mục tiêu lan tỏa nền tảng thực hành chuẩn mở ở giai đoạn hiện tại.

---

## FLG-001 / FLG-002 · Thuật toán mật mã, độ dài cắt, bảng mã và định dạng hiển thị của Flag

- **Mã task:** FLG-001, FLG-002
- **Ngày:** 2026-12-17
- **Trạng thái:** Đã chốt

**Quyết định:**

1. **Hàm băm có khoá (Keyed PRF):** Dùng **`HMAC-SHA256`** theo cấu trúc phân tầng hai bước:
   - `labSecret = HMAC-SHA256(MASTER_SECRET, "lab:" + labId [+ ":" + keyVersion])` (giữ đủ 256 bit / 64 ký tự hex).
   - `flagFor(labSecret, uid) = "FLAG{" + HMAC-SHA256(labSecret, "flag:" + uid).slice(0, 20) + "}"`.
2. **Độ dài cắt:** **20 ký tự hex (80 bit entropy)**.
   - _Vì sao:_ Không gian $2^{80} \approx 1.2 \times 10^{24}$ hoàn toàn bất khả thi để dò vét trực tuyến (kết hợp giới hạn tốc độ 10 lần / 5 phút trên Portal) lẫn ngoại tuyến khi không có `labSecret`, đồng thời đủ ngắn gọn để học viên sao chép không nhầm lẫn.
3. **Bảng mã đầu ra:** **Hex viết thường (`[0-9a-f]`)**.
   - _Vì sao:_ Tránh hoàn toàn các ký tự dễ gây lỗi khi copy/paste hoặc truyền qua URL/shell/JSON như `+`, `/`, `=` của Base64 và tránh nhầm lẫn chữ hoa/thường (`O/0`, `I/l`).
4. **Định dạng hiển thị (`FLG-002`):** Tiền tố cố định `FLAG{` và hậu tố `}` — biểu thức chính quy `/^FLAG\{[0-9a-f]{20}\}$/`.
   - _Vì sao:_ Giúp học viên nhận diện ngay lập tức khi khai thác thành công trong HTML, JSON hoặc header HTTP, đồng thời cho phép hệ thống CI (`check:flags`) và bộ lọc log (`redactFlags`) phát hiện và che chắn chính xác mọi nguy cơ rò rỉ flag.

---

## QĐ-17 · Mở mọi lab cho mọi tài khoản và chạy máy chủ từ bản dựng sẵn

- **Ngày:** 2026-12-24
- **Trạng thái:** Đã chốt
- **Bối cảnh:** Tài khoản free bị khóa 136/141 lab do điều kiện capstone của chương trước. Trên Render Free, mỗi lần dịch vụ thức dậy phải biên dịch lại TypeScript nên khởi động chậm.
- **Quyết định:**
  1. Bỏ hẳn cơ chế khóa lab: không còn khóa theo chương, theo bài tiên quyết hay theo gói Pro, cũng không còn API mở khóa thủ công. Sáu lab `examOnly` là đề thi nên vẫn ẩn khỏi danh sách.
  2. Portal và Lab Hub trên Render chạy từ `dist/` do `npm run build:server` tạo ra.
  3. Các nhà cung cấp đăng nhập của cùng một tài khoản Firebase mở cùng một người học, dựa trên danh sách trong token đã ký.
- **Đánh đổi:** Người học có thể vào bài khó trước bài nền tảng. Lệnh build và start trên Render phải khớp `render.yaml`. Người đã lỡ có hai tài khoản từ trước không được tự gộp.

---

## Quy trình bổ sung quyết định mới (`DOC-005` / `TEA-032`)

- **Bất biến (Append-Only):** Không sửa nội dung các quyết định đã chốt trong quá khứ. Khi thay đổi hướng đi, thêm một mục mới ở cuối tệp và ghi rõ `Thay thế cho: <mã quyết định cũ>`.
- **Mẫu mục mới:**
  ```markdown
  ## <MÃ-TASK hoặc ADR-NN> · <Tiêu đề ngắn>

  - **Ngày:** YYYY-MM-DD
  - **Trạng thái:** Đã chốt (hoặc Thay thế cho `<ID>`)
  - **Bối cảnh:** Vấn đề kỹ thuật hoặc ranh giới tin cậy cần giải quyết.
  - **Quyết định:** Giải pháp đã chọn và lý do cụ thể.
  - **Đánh đổi:** Rủi ro hoặc chi phí chấp nhận được.
  ```
