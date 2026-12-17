# Kiến trúc Hệ thống Flag (`core/crypto.ts`)

Tài liệu kiến trúc chuẩn cho toàn bộ hệ thống sinh, suy diễn, xác minh, chống gian lận và vận hành flag trong nền tảng **Try2AT Web Security Academy**.

---

## 1. Nguyên tắc bất biến

1. **Không bao giờ lưu flag:** Không đặt flag trong mã nguồn, `seed.ts`, HTML ban đầu, SQLite của lab, Firestore hay bất kỳ bộ nhớ đệm (cache) nào phía máy chủ hoặc trình duyệt.
2. **Suy diễn tại chỗ (Just-in-Time Derivation):** Flag được tính động bằng hàm mật mã một chiều có khoá ngay tại điểm tiết lộ trong lab và được tính lại trên Portal khi xác minh.
3. **Chỉ-server (`FLG-007`):** `core/crypto.ts` và `MASTER_SECRET` không bao giờ được import vào `apps/web` hoặc đóng gói vào client bundle.
4. **Phân tầng bí mật (Least Privilege):** App lab chỉ nhận `labSecret` riêng của mình, **không bao giờ** nhận `MASTER_SECRET`.

---

## 2. Sơ đồ phân tầng Secret và Ranh giới Tin cậy (`FLG-043`)

```text
                    ┌──────────────────────────────────────────┐
                    │       PORTAL SERVER (Trusted Root)       │
                    │  Giữ: MASTER_SECRET (>= 256-bit random)  │
                    │       PREVIOUS_MASTER_SECRETS (tuỳ chọn) │
                    │       LAB_KEY_VERSIONS (tuỳ chọn)        │
                    └────────────────────┬─────────────────────┘
                                         │
                  labSecret = HMAC-SHA256(MASTER_SECRET, "lab:" + labId [+ ":" + ver])
                                         │
           ┌─────────────────────────────┼──────────────────────────────┐
           ▼                             ▼                              ▼
┌──────────────────────┐   ┌──────────────────────────┐   ┌───────────────────────────┐
│ Lab Class A Runtime  │   │ Lab Class B Orchestrator │   │   Staff CLI (`cli/flag`)  │
│ (apps/lab-shop)      │   │ (apps/orchestrator)      │   │   Chỉ giảng viên / ops    │
│                      │   │                          │   │   Có audit JSONL bắt buộc │
│ Chỉ giữ: labSecret   │   │ Tính: flagFor(labSecret, │   └───────────────────────────┘
│ Cấm: MASTER_SECRET   │   │       uid)               │
│                      │   │ Truyền vào container qua │
│ Tính động:           │   │ ENV: FLAG=...            │
│ • flagFor(s, uid)    │   └──────────────────────────┘
│ • derive(s, ...)     │
└──────────────────────┘
                                         ✖ CẤM TUYỆT ĐỐI
                                ┌────────────────────────────┐
                                │ Client Bundle (`apps/web`) │
                                │ Không có MASTER_SECRET,    │
                                │ labSecret, hay flagFor     │
                                └────────────────────────────┘
```

### Ma trận phân quyền giữ bí mật ("Ai giữ gì")

| Thành phần                         | `MASTER_SECRET` | `labSecret` (1 lab) |       `FLAG` (1 user, 1 lab)        | Ghi chú bảo vệ                                                      |
| ---------------------------------- | :-------------: | :-----------------: | :---------------------------------: | ------------------------------------------------------------------- |
| Portal API (`apps/portal`)         |       Có        |      Tính động      |        Tính động khi verify         | Không ghi flag vào console log (`redactFlags`)                      |
| Lab Class A (`apps/lab-shop`)      |    **KHÔNG**    |    Có (qua env)     |     Tính động tại điểm tiết lộ      | Tự từ chối khởi động nếu thấy `MASTER_SECRET` trong env (`FLG-021`) |
| Container Class B                  |    **KHÔNG**    |      **KHÔNG**      | Có (chỉ của 1 `uid` qua `ENV FLAG`) | Mất container chỉ lộ tối đa 1 flag của chính user đó (`FLG-023`)    |
| Next.js Client (`apps/web`)        |    **KHÔNG**    |      **KHÔNG**      |  Chỉ hiển thị do học viên tự nhập   | Chặn ở ESLint, `client-boundary.test.ts`, và CI `check:flags`       |
| Image Docker (`deploy/Dockerfile`) |    **KHÔNG**    |      **KHÔNG**      |              **KHÔNG**              | `.dockerignore` chặn `.env*`; secret chỉ cấp lúc chạy (`FLG-036`)   |

---

## 3. Thuật toán, Định dạng và Phân tích Bảo mật (`FLG-001`, `FLG-002`, `FLG-013`)

### 3.1 Công thức mật mã

- **Khoá cấp lab (`FLG-003`):**
  - Phiên bản mặc định (`v1`): `labSecret = HMAC-SHA256(MASTER_SECRET, "lab:" + labId)` (64 ký tự hex, 256 bit).
  - Khi xoay riêng 1 lab (`v2`, `v3`...): `labSecret = HMAC-SHA256(MASTER_SECRET, "lab:" + labId + ":" + keyVersion)`.
- **Flag theo người học (`FLG-004`):**
  - `flagFor(labSecret, uid) = "FLAG{" + HMAC-SHA256(labSecret, "flag:" + uid).slice(0, 20) + "}"`
  - Định dạng chính quy: `/^FLAG\{[0-9a-f]{20}\}$/` (80 bit entropy, bảng mã hex chữ thường).
- **Lý do lựa chọn:** xem mục quyết định `FLG-001 / FLG-002` trong [docs/04-DECISIONS.md](04-DECISIONS.md).

### 3.2 Phân tích mật mã: `labSecret` không thể suy ngược ra `MASTER_SECRET` (`FLG-013`)

Giả sử kẻ tấn công chiếm được một hoặc nhiều `labSecret_i = HMAC-SHA256(MASTER_SECRET, "lab:" || labId_i)` (ví dụ do một lỗ hổng RCE ngoài dự kiến trên container lab):

1. **Tính giả ngẫu nhiên (PRF) của HMAC-SHA256:** Theo chứng minh chuẩn của Bellare (CRYPTO 2006 / RFC 2104), khi hàm nén của SHA-256 là PRF thì HMAC-SHA256 là một hàm giả ngẫu nhiên an toàn. Với khoá bí mật `MASTER_SECRET` có độ dài tối thiểu 256 bit (≥32 ký tự ngẫu nhiên), việc khôi phục `MASTER_SECRET` từ tập hữu hạn các cặp `(input_i, HMAC(K, input_i))` đòi hỏi độ phức tạp tương đương duyệt vét không gian khoá (~$2^{256}$ phép toán), bất khả thi về mặt tính toán.
2. **Tách miền (Domain Separation):** Tiền tố `"lab:"` tách biệt hoàn toàn không gian đầu vào giữa việc dẫn xuất `labSecret` với việc ký token phiên (`"tok:"`) hay suy flag (`"flag:"`). Do đó, lộ `labSecret` của `lab_A` không cho phép kẻ tấn công tính được `labSecret` của `lab_B`, không giả mạo được cookie phiên `psess` của Portal, và không giải mã ngược được `MASTER_SECRET`.
3. **Phạm vi thiệt hại (Blast Radius) bị cô lập:** Thiệt hại khi lộ một `labSecret` bị giới hạn chặt trong đúng bài lab đó và có thể xử lý bằng cách nâng `LAB_KEY_VERSIONS` cho riêng lab đó (xem [docs/runbooks/SECRET-LEAK.md](runbooks/SECRET-LEAK.md)).

### 3.3 Hệ quả khi xoay `MASTER_SECRET` (`FLG-012`)

Khi thay đổi `MASTER_SECRET`:

- **Toàn bộ** `labSecret` của mọi bài lab đổi ngay lập tức.
- **Toàn bộ** flag chưa nộp của mọi học viên trên mọi bài lab đều đổi và flag cũ trở nên không hợp lệ.
- Toàn bộ cookie phiên `psess` và launch token đang lưu hành cũng bị vô hiệu hoá.
- Các bài lab **đã giải xong** vẫn giữ trạng thái `solvedAt` trong `PortalStore` / Firestore (vì tiến độ lưu trạng thái hoàn thành, không lưu flag). Trong trường hợp xoay có kế hoạch, Portal hỗ trợ biến `PREVIOUS_MASTER_SECRETS` cho một cửa sổ chuyển tiếp ngắn (xem runbook `SECRET-LEAK.md`).

---

## 4. Xác minh Flag, Chống Oracle và Chống Chia sẻ (`FLG-015`..`FLG-020`)

Luồng xử lý tại `POST /api/labs/:id/submit` (`apps/portal/labs-service.ts`):

1. **Giới hạn tần suất (Rate Limit):** Tối đa **10 lần / 5 phút** cho mỗi cặp `(uid, labId)`; vượt ngưỡng trả HTTP `429`.
2. **Chuẩn hoá đầu vào (`FLG-019`):** `normalizeFlag(raw)` loại bỏ khoảng trắng, ký tự xuống dòng, tab và ký tự độ rộng bằng 0 (`\u200B-\u200D\uFEFF`) ở đầu/cuối chuỗi.
3. **So sánh chống đo thời gian (`FLG-016`):** `safeEqual(a, b)` băm SHA-256 cố định 32 byte rồi so sánh bằng `crypto.timingSafeEqual` kết hợp kiểm tra bằng nhau theo byte UTF-8, loại trừ kênh bên đo thời gian (kể cả khi độ dài chuỗi khác nhau).
4. **Phát hiện flag của lab khác (`FLG-018`):** Khi nộp sai nhưng đúng định dạng `FLAG{<20-hex>}`, `detectCrossLabFlag()` kiểm tra toàn bộ các lab khác của cùng `uid` (không ngắt vòng lặp sớm) và gắn `mismatchReason: 'wrong_lab'`, `matchedLabId` vào bản ghi nộp nội bộ.
5. **Phát hiện flag của người học khác (`FLG-017`):** `detectCrossUserFlag()` ưu tiên kiểm tra trên tập `activeLabUids` (chỉ lưu `uid` đang tham gia lab — **0 truy vấn DB**, **không lưu flag**), chỉ fallback về `store.listUsers()` khi cần. Nếu khớp `ownerUid !== uid`, ghi vào `reviewQueue` để giảng viên xem xét và gắn `mismatchReason: 'other_user'` trên bản ghi nộp.
6. **Phản hồi không rò rỉ (Anti-Oracle — `FLG-020`):** Flag sai ngẫu nhiên, flag của người học khác và flag của bài lab khác đều trả về **cùng mã HTTP `200` và cùng thân JSON `{ correct: false, solved }`**, không để lộ bất kỳ tín hiệu nào cho người nộp.
7. **Không ghi flag vào log (`FLG-024`, `FLG-025`):** Bộ lọc `redactFlags()` / `redactSecrets()` thay thế mọi chuỗi `FLAG{...}` bằng `FLAG{[REDACTED]}` trong các bộ xử lý lỗi của cả Portal và Lab runtime.

---

## 5. Hướng dẫn Người viết Lab dùng Giá trị Phụ (`FLG-005`, `FLG-028`..`FLG-032`)

Để học viên không thể sao chép nguyên xi payload khai thác từ bạn cùng lớp, `core/crypto.ts` cung cấp các hàm suy giá trị phụ theo từng tenant (`uid`):

| Hàm                                                  | Mục đích                                                                             | Ví dụ đầu ra         |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------ | -------------------- |
| `derive(secret, ...parts)`                           | Hàm tổng quát theo nhãn tuỳ biến                                                     | Chuỗi hex 64 ký tự   |
| `deriveInternalPath(secret, uid, prefix)`            | Đường dẫn nội bộ / debug / telemetry riêng theo tenant (`FLG-028`)                   | `/diag-4a91f0c2e81b` |
| `deriveApiKey(secret, uid, prefix)`                  | Khoá API nội bộ / token dịch vụ riêng theo tenant (`FLG-029`)                        | `t2a_lab_9f2a...`    |
| `deriveVictimRecordId(secret, uid, label, min, max)` | ID bản ghi nạn nhân (đơn hàng, hồ sơ, tài khoản) ổn định theo tenant (`FLG-030`)     | `4821`               |
| `deriveHiddenAdminEndpoint(secret, uid, namespace)`  | Endpoint quản trị ẩn (lộ qua `robots.txt` / JS bundle) riêng theo tenant (`FLG-031`) | `/admin-c81f3a90e2`  |

### Khi nào NÊN dùng giá trị phụ?

- **Nên dùng** cho mọi định danh mục tiêu mà payload khai thác phải trỏ tới trực tiếp: ID bản ghi nạn nhân trong bài IDOR, đường dẫn quản trị ẩn, đường dẫn diagnostics nội bộ, API key bị rò, mật khẩu tài khoản mẫu nạn nhân (`bob`, `ops`, `admin`).
- **Không cần dùng** cho các đường dẫn UI công khai cố định của storefront (`/`, `/products`, `/cart`, `/checkout`, `/account`) hoặc tài khoản đăng nhập khởi đầu đã ghi rõ trong `brief.md` (`alice`).

### Ví dụ viết lab sử dụng giá trị phụ

```ts
import {
  deriveApiKey,
  deriveHiddenAdminEndpoint,
  deriveVictimRecordId,
  flagFor,
} from '../../core/crypto.ts';

// Trong seed.ts — ổn định cho cùng tenant, khác nhau giữa hai tenant:
const victimOrderId = deriveVictimRecordId(secret, tenant, 'orders', 1000, 9999);
const internalKey = deriveApiKey(secret, tenant, 't2a_ops');

// Trong routes.ts — đường dẫn quản trị ẩn riêng theo tenant:
router.get('/robots.txt', ctx.needTenant, (req, res) => {
  const { s } = req as LabReq;
  const hiddenAdmin = deriveHiddenAdminEndpoint(ctx.secret, s.tenant, 'console');
  res.type('text/plain').send(`User-agent: *\nDisallow: ${hiddenAdmin}\n`);
});

router.get('/:adminSlug', ctx.needTenant, ctx.needActor, (req, res, next) => {
  const { s } = req as LabReq;
  const expected = deriveHiddenAdminEndpoint(ctx.secret, s.tenant, 'console');
  if (`/${req.params.adminSlug}` !== expected) return next();
  res.json({ auditToken: flagFor(ctx.secret, s.tenant) });
});
```

---

## 6. Kết quả Rà soát Bảo mật Hệ thống Flag (`FLG-026`, `FLG-027`, `FLG-033`)

### 6.1 Rà soát lưu trữ CSDL (`FLG-026`)

- **SQLite bài lab (`apps/lab-shop/tenant.ts`, `labs/*/seed.ts`):** Đã rà toàn bộ schema và toàn bộ 5 file `seed.ts`. Không có bảng hoặc bản ghi nào lưu flag; bảng `lab_meta` chỉ lưu cờ trạng thái `solved = '1'` và mốc thời gian `updated_at`.
- **PortalStore / Firestore (`core/store.ts`):** Không lưu flag kỳ vọng của học viên hay của bài lab ở bất kỳ collection nào (`users`, `progress`, `events`, `notes`, `bookmarks`, `certificates`). Các collection `submissions` và `reviewQueue` chỉ lưu chuỗi học viên gửi lên cho mục đích đối soát gian lận của staff, nằm sau `firestore.rules` deny-all.

### 6.2 Rà soát bộ nhớ đệm / Cache (`FLG-027`)

- **`apps/portal/http.ts`:** Gắn `Cache-Control: no-store` cho mọi phản hồi API portal.
- **`apps/portal/labs-service.ts`:** `activeLabUids` chỉ lưu tập `uid` (chuỗi ID người dùng), tuyệt đối không lưu hay cache bất kỳ giá trị flag nào.
- **`apps/lab-shop/`:** `Tenants` chỉ cache kết nối SQLite theo tenant (LRU/TTL), không lưu hoặc cache flag trong RAM hay HTTP cache.

### 6.3 Rà soát giá trị cố định trên toàn bộ các lab hiện có (`FLG-033`)

| Lab ID                   | Giá trị đã dùng `derive()`                                                                | Giá trị còn cố định                                                   | Đánh giá & hành động tiếp theo                                                                                 |
| ------------------------ | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `ch01-orders-idor`       | Mật khẩu `bob`/`carol`/`admin`, ID đơn hàng nạn nhân (`derive(secret, 'orders', tenant)`) | Không có mục tiêu khai thác tĩnh                                      | Đạt chuẩn hoàn toàn                                                                                            |
| `ch01-checkout-workflow` | Mật khẩu tài khoản `stylist`                                                              | Route UI công khai `/checkout`, `/checkout/confirm`                   | Phù hợp (route luồng mua hàng công khai, không cần đổi)                                                        |
| `ch01-admin-access`      | Mật khẩu tài khoản `ops`                                                                  | Đường dẫn ẩn `/admin-console` (lộ qua `robots.txt`)                   | Ghi nhận cải tiến: chuyển sang `deriveHiddenAdminEndpoint()` theo tenant khi nâng cấp chương 1                 |
| `ch01-info-errors`       | Mật khẩu tài khoản `curator`                                                              | Đường dẫn `/diagnostics` trong header `X-Diagnostics-Path`            | Ghi nhận cải tiến: chuyển sang `deriveInternalPath(secret, tenant, 'diag')` khi nâng cấp chương 1              |
| `ch05-api-docs`          | Mật khẩu tài khoản `partner`                                                              | Đường dẫn `/api/v2/internal/settlement-key` trong `/api/openapi.json` | Ghi nhận cải tiến: chuyển sang `deriveInternalPath(secret, tenant, 'settlement')` sinh động trong OpenAPI spec |

---

## 7. Công cụ Dòng lệnh cho Giảng viên / Vận hành (`FLG-041`, `FLG-042`)

Chỉ dùng cho nhân sự vận hành có quyền truy cập `MASTER_SECRET` khi cần hỗ trợ xử lý sự cố:

```bash
# Tính flag cho một học viên (mọi lần gọi đều ghi audit JSONL vào data/flag-cli-audit.jsonl)
npm run flag -- compute --lab ch01-orders-idor --uid u_student_1 --operator staff_an --reason "Ticket #102 debug"

# Xác minh một chuỗi flag
npm run flag -- verify --lab ch01-orders-idor --uid u_student_1 --flag "FLAG{...}" --operator staff_an --reason "Ticket #102 verify"
```

> **Lưu ý kiểm toán:** File `data/flag-cli-audit.jsonl` ghi lại ai (`operator`), làm hành động gì (`compute`/`verify`), cho học viên nào (`targetUid`), bài lab nào (`labId`), lý do (`reason`), và thời điểm (`ts`), nhưng **không bao giờ ghi giá trị flag hay `MASTER_SECRET`**.
