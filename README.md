# Try2AT Web Security Academy

> **English summary** · [Tiếng Việt bên dưới](#kiến-trúc-monorepo)

**Try2AT is an open-source (MIT), self-hostable web security academy.** Learners attack realistic, intentionally vulnerable apps in their own isolated instance, submit a flag, and get progressive hints when stuck. It is built Vietnamese-first, for learners who have few hands-on security resources in their own language.

- **Monorepo (TypeScript, Node.js 24, npm workspaces):** `apps/web` (Next.js 15 UI), `apps/portal` (Express API: auth, lab launch, flag checking, progress), `apps/lab-shop` (lab runtime), `apps/orchestrator` (container control plane), `core/` (server-only crypto, storage and lab specs), `labs/` (one folder per lab).
- **Class A isolation:** labs that never execute arbitrary code share a runtime, with a separate SQLite database per `(lab, tenant)`. The tenant comes only from an HMAC-signed session, never from a request parameter.
- **Class B isolation:** labs involving real code execution must run in a per-user hardened container (non-root, read-only root filesystem, all capabilities dropped, CPU/memory/PID limits, optional gVisor). The orchestrator and Docker driver are implemented and opt-in through `ORCHESTRATOR_RUNTIME=docker`; every lab currently in the repo is Class A.
- **Dynamic HMAC flags:** `MASTER_SECRET → per-lab secret → per-user flag`, derived with HMAC-SHA256 when needed. Plaintext flags are never stored, submissions are compared in constant time, and a lab runtime never receives `MASTER_SECRET`.
- **Self-verifying labs:** each lab ships an intended-solution script and a negative script, both run by `npm run verify`.

**Quick start** (Node.js ≥ 24.12, no cloud account needed):

```bash
git clone https://github.com/nguyenloc110905-coder/Try2AT.git
cd Try2AT
npm install
npm run setup   # creates .env with a random MASTER_SECRET and an invite code
npm run dev     # portal, web UI, orchestrator and lab hub
```

Open `http://localhost:3001` and sign in with the invite code from `INVITES` in `.env`.

The labs are vulnerable on purpose: run them locally or in isolation. See [SECURITY.md](SECURITY.md), [Architecture](docs/ARCHITECTURE.md) and [Contributing](CONTRIBUTING.md).

---

Nền tảng thực hành bảo mật web kiểu PortSwigger Web Security Academy với kiến trúc cách ly nhiều tầng (Class A per-tenant SQLite + Class B sandbox container), hệ thống flag mật mã suy diễn động không lưu trữ, thang gợi ý tiến bộ `L0–L4`, tiến độ chuyên sâu và xác minh tự động cho từng bài lab.

> Đọc [12 nguyên tắc bất biến](docs/INVARIANTS.md) trước khi sửa mã.
> Toàn bộ tài liệu dự án được lập chỉ mục tại [docs/README.md](docs/README.md); hướng dẫn đóng góp xem tại [CONTRIBUTING.md](CONTRIBUTING.md).

---

## Kiến trúc Monorepo

| Thư mục              | Vai trò                                                                                                                          |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `core/`              | Lõi dùng chung chỉ-server: flag HMAC (`crypto.ts`), `PortalStore` (Memory \| Firestore), `spec.ts`, `hints.ts`, `identity.ts`    |
| `apps/portal/`       | API Portal (Express): xác thực phiên/token, launch lab, nộp flag chống oracle, tiến độ, xếp hạng, chứng chỉ, quản trị            |
| `apps/web/`          | Giao diện học viện (Next.js 15 App Router): danh mục chủ đề, trang bài lab, tiến độ, hồ sơ, bảng xếp hạng                        |
| `apps/lab-shop/`     | Runtime cho lab Class A (Express + SQLite riêng theo từng `(lab, tenant)`), hỗ trợ chạy đơn lẻ, Multi-Lab Hub và Serverless      |
| `apps/orchestrator/` | Bộ điều phối instance cho lab Class B (hàng đợi, giới hạn tài nguyên, truyền `FLAG` qua biến môi trường)                         |
| `packages/`          | Thư viện nội bộ dùng chung: `@try2at/lab-contract` và `@try2at/shared`                                                           |
| `labs/`              | Mỗi bài lab một thư mục (`lab.yaml`, `seed.ts`, `routes.ts`, `brief.md`, `hints.md`, `verify.intended.ts`, `verify.negative.ts`) |
| `cli/`               | Công cụ dòng lệnh: `dev.ts`, `setup.ts`, `lab.ts`, `flag.ts`, `check-flag-security.ts`, `db.ts`, `e2e-portal.ts`                 |
| `deploy/`            | Cấu hình triển khai: `Dockerfile`, `docker-compose.yml`, `Caddyfile`                                                             |
| `docs/`              | Tài liệu kiến trúc, hợp đồng API, quy chuẩn repo và runbook ([mục lục](docs/README.md))                                          |

Chi tiết ranh giới thư mục và nơi đặt mã mới: [docs/STRUCTURE.md](docs/STRUCTURE.md).

---

## Cài đặt & Chạy từ đầu (Clone mới — không cần tài khoản Google/Firebase)

### 1. Yêu cầu môi trường

- **Node.js 24 LTS** (`>= 24.12`, khớp `.nvmrc`) và **npm `>= 10`**.
- _(Tuỳ chọn)_ **Java 21+** và `firebase-tools` chỉ cần khi chạy bộ test Firestore Emulator.

### 2. Khởi tạo dự án cục bộ

```bash
git clone https://github.com/nguyenloc110905-coder/Try2AT.git
cd Try2AT
npm install
npm run setup            # Tự sinh file .env với MASTER_SECRET ngẫu nhiên (>=32 ký tự) + mã mời mẫu
```

### 3. Chạy kiểm tra xác minh (Verification Gate)

```bash
npm run typecheck        # Kiểm tra kiểu TypeScript (monorepo gốc + apps/web)
npm test                 # Unit & integration tests (core, flag system, client boundary, portal, lab-shop)
npm run check:flags      # Quét bảo mật hệ thống flag (client bundle, Dockerfile, seed, toàn repo)
npx tsx cli/lab.ts lint  # Kiểm tra schema lab.yaml và cấu trúc hints.md
npm run verify           # Chạy initial-flag-check + intended + negative cho toàn bộ bài lab
```

### 4. Chạy toàn bộ hệ thống ở chế độ phát triển

Lệnh `npm run dev` tự nạp `.env` và khởi động đồng thời **Portal (`:3000`)**, **Web UI (`:3001`)**, **Orchestrator (`:4010`)** và **Multi-Lab Hub (`:4100`)** (tự cấp `LAB_SECRETS_JSON`, không truyền `MASTER_SECRET` sang runtime lab):

```bash
npm run dev
```

Sau khi khởi động, mở trình duyệt tại `http://localhost:3001` và đăng nhập bằng một trong các mã mời in ra trên terminal.

> **Chạy từng tiến trình riêng (tuỳ chọn):**
>
> - Linux/macOS: `set -a; . ./.env; set +a` rồi chạy `npm run portal`, `npm run web`.
> - Windows PowerShell: nạp biến từ `.env` hoặc dùng thẳng `npm.cmd run dev`.

---

## Firestore Emulator & Triển khai Production

### Chạy với Firestore Emulator (local)

```bash
npm run emulator         # Terminal 1: khởi động Firestore + Auth emulator
npm run test:firestore   # Terminal 2: chạy bộ test trên Firestore emulator
npm run e2e:firestore    # Kiểm thử end-to-end với STORE=firestore
```

### Triển khai Firebase thật (production)

Xem hướng dẫn đầy đủ tại [docs/FIREBASE-SETUP.md](docs/FIREBASE-SETUP.md):

1. Tạo project trên Firebase Console, bật **Firestore** (chế độ Native).
2. Triển khai rules (deny-all mọi truy cập trực tiếp từ client) và indexes: `firebase deploy --only firestore --project <id>`.
3. Tạo Service Account với vai trò **Cloud Datastore User**, lưu khoá ngoài Git (`deploy/firebase.json`, đã chặn trong `.gitignore` và `.dockerignore`).
4. Cấu hình biến môi trường production (`STORE=firestore`, `FIREBASE_PROJECT_ID=<id>`, `MASTER_SECRET` ngẫu nhiên ≥32 byte). Chỉ Portal được quyền truy cập `MASTER_SECRET` và khoá Service Account — tuyệt đối không mount vào container lab.

---

## Giấy phép

Phát hành theo giấy phép **MIT** — xem chi tiết tại [LICENSE](LICENSE).
