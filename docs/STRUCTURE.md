# Cấu trúc thư mục

Tài liệu này mô tả cây thư mục của repo, vai trò từng phần và **nơi đặt code mới**.
Mục đích: để người mới vào dự án tìm đúng chỗ, và để các task scaffold biết ranh giới.

## Tổng quan

```
.
├── core/            # Lõi dùng chung, không phụ thuộc framework web
├── apps/            # Các ứng dụng chạy được
│   ├── portal/        # API portal (Express) — đăng nhập, launch lab, nộp flag, gợi ý
│   ├── lab-shop/      # Template app cho lab Class A (Express + SQLite theo tenant)
│   ├── web/           # Giao diện người dùng (Next.js 15, App Router)
│   ├── orchestrator/  # Dịch vụ dựng/dọn container Class B (hàng đợi, TTL, dockerode)
│   ├── bot/           # Dịch vụ Admin Bot (Playwright) — lab dùng để mô phỏng admin ghé URL
│   └── hr-portal/     # Template app lab Class A thứ hai (nghiệp vụ nội bộ HR)
├── packages/        # Thư viện nội bộ dùng chung giữa các app (xem bên dưới)
├── labs/            # Mỗi lab một thư mục (lab.yaml, seed, verify, brief, hints)
├── cli/             # Công cụ dòng lệnh (dev, verify, setup, db, e2e…)
├── deploy/          # Hạ tầng triển khai (Caddy, Dockerfile, docker-compose)
├── docs/            # Tài liệu kiến trúc, dữ liệu, quyết định
└── .github/         # CI (GitHub Actions)
```

> `packages/` được giới thiệu ở Sprint 001 (REP-006, REP-007). Hiện có
> `@try2at/lab-contract` (kiểu/contract của lab) và `@try2at/shared` (hàm tiện ích
> thuần). Import qua alias `@try2at/*` cấu hình trong `tsconfig.base.json`.

## Chi tiết từng phần

### `core/`

Lõi nghiệp vụ, **không** import framework web. Dùng chung cho portal, lab-shop, cli.

| File          | Vai trò                                                              |
| ------------- | -------------------------------------------------------------------- |
| `crypto.ts`   | Flag HMAC, ký/verify token có hạn                                    |
| `spec.ts`     | Nạp `lab.yaml`, kiểu `LabSpec` (re-export từ `@try2at/lab-contract`) |
| `store.ts`    | `PortalStore` (Memory \| Firestore)                                  |
| `identity.ts` | Xác minh danh tính (Google/Facebook)                                 |
| `firebase.ts` | Khởi tạo Firestore                                                   |
| `hints.ts`    | Thang gợi ý                                                          |
| `schema.ts`   | Schema/validation dùng chung                                         |
| `*.test.ts`   | Test đơn vị cho lõi                                                  |

### `apps/portal/`

API portal (Express, chạy bằng `tsx`). Điểm vào: `server.ts`.

- `app.ts` — khởi tạo app, ráp middleware và route
- `config.ts` — đọc cấu hình/biến môi trường
- `http.ts` — middleware dùng chung (auth, CSRF, security headers, xử lý lỗi)
- `labs-service.ts` — nghiệp vụ lab cho portal
- `routes/` — nhóm route theo miền: `auth.ts`, `labs.ts`, `staff.ts`
- `portal.test.ts` — test tích hợp portal

### `apps/lab-shop/`

Template app cho lab **Class A**: Express + SQLite một file cho mỗi (lab, tenant),
theme nạp từ `themes/*.json`. Chỉ nhận `LAB_SECRET` của chính nó.

- `server.ts` — điểm vào
- `tenant.ts` — quản lý DB theo tenant
- `themes/*.json` — theme hiển thị (brand, màu, font)

### `apps/web/`

Giao diện người dùng (Next.js 15, App Router). Alias `@/*` trỏ về gốc app
(`apps/web/tsconfig.json`).

- `app/` — route theo App Router; nhóm `(app)/` là khu đã đăng nhập
- `components/` — component tái sử dụng
- `lib/` — client API, kiểu, hook (`use-api.ts`), firebase client
- `middleware.ts` — middleware Next.js
- `next.config.mjs` — cấu hình Next.js

### `apps/orchestrator/`

Dịch vụ quản lý instance lab **Class B** (mỗi phiên một container riêng, TTL
ngắn): hàng đợi giới hạn song song, gia hạn có trần, truyền `FLAG`/env vào
container, dọn container mồ côi. `dockerode`, không ai khác trong repo được
đụng `docker.sock`.

- `index.ts` — logic orchestrator (queue, lifecycle instance)
- `server.ts` — điểm vào HTTP
- `package.json` riêng — vì cần script `dev` chạy độc lập, không kéo theo
  phụ thuộc của app khác

### `apps/bot/`

Dịch vụ Admin Bot: trình duyệt headless (Playwright) ghé một URL do lab/người
học cung cấp, dùng cho các bài mô phỏng hành vi quản trị viên (vd. blind XSS).
Giới hạn timeout mỗi lượt, ghi log có cấu trúc. Không giữ secret của lab nào
ngoài thứ cần để chạy chính nó.

- `index.ts` — `BotService`, điểm vào Express

### `apps/hr-portal/`

Template app lab Class A **thứ hai**, nghiệp vụ nội bộ (chấm công, quản lý
nhân sự, import dữ liệu, SSO giả lập, xuất PDF). Cùng vai trò với `lab-shop`
nhưng khác nghiệp vụ — dùng khi một lớp lỗ hổng không sống được trong nghiệp
vụ shop. Chỉ giữ `LAB_SECRET` của chính nó, không giữ `MASTER_SECRET`.

- `index.ts` — `HrStore` và route nghiệp vụ

### `packages/`

Thư viện nội bộ, mỗi package một thư mục, `package.json` đặt tên `@try2at/<tên>`,
`tsconfig.json` kế thừa `tsconfig.base.json`.

- `lab-contract/` — kiểu và contract của lab (`LabSpec`, `LabClass`…), không phụ thuộc runtime
- `shared/` — hằng số/kiểu/hàm tiện ích thuần dùng chung giữa các app

### `labs/`

Mỗi lab một thư mục (ví dụ `ch01-orders-idor/`):

- `lab.yaml` — khai báo lab (id, chapter, class, template, theme, flag, verify…)
- `seed.ts` — dữ liệu khởi tạo tenant
- `verify.intended.ts` / `verify.negative.ts` — kịch bản kiểm tra lời giải đúng/sai
- `brief.md`, `hints.md` — mô tả và gợi ý

### `cli/`

Công cụ dòng lệnh (chạy bằng `tsx`): `dev.ts`, `lab.ts` (`verify`), `setup.ts`,
`db.ts`, `e2e-portal.ts`, `harness.ts`.

### `deploy/`

Hạ tầng triển khai: `Caddyfile`, `Dockerfile`, `docker-compose.yml`.

### `docs/`

- `STRUCTURE.md` — tài liệu này
- `04-DECISIONS.md` — sổ quyết định kiến trúc (ADR)
- `DATA-MODEL.md`, `FLAG-SYSTEM.md`, `HINTS-SYSTEM.md`, `API-CONTRACT.md`,
  `INVARIANTS.md`, `ARCHITECTURE-EXTENDED.md`, `ENV.md`, `LAB-SPEC.md`,
  `LAB-ACTIVITY.md`, `BRANCH-PROTECTION.md`, `ONBOARDING.md` — tài liệu theo
  chủ đề, tên file tự giải thích
- `runbooks/` — hướng dẫn vận hành, xử lý sự cố

## Cái gì KHÔNG để vào đâu

- `core/`, `packages/` — **không** import `express`, `next`, `node:http` hay DOM;
  không gắn với một app cụ thể. Logic web thuộc về `apps/`.
- `packages/shared/` — **không** chứa thứ phụ thuộc runtime (fs, http, biến môi
  trường của một app). Chỉ hàm/kiểu/hằng thuần.
- `apps/web/` — **không** đặt logic nghiệp vụ hay secret ở client; gọi qua API
  portal. Secret và truy cập dữ liệu nằm ở `apps/portal/` / `core/`.
- `apps/portal/`, `apps/lab-shop/`, `apps/hr-portal/` — **không** nhúng dữ
  liệu/đáp án của lab; nội dung lab thuộc `labs/`. Các template lab chỉ giữ
  `LAB_SECRET` của chính nó, không giữ `MASTER_SECRET`.
- `apps/orchestrator/` — chỉ nơi này được đụng `docker.sock` (qua `dockerode`),
  nhưng cũng **không** chứa nghiệp vụ lab hay flag; chỉ dựng/dọn/giới hạn vòng
  đời container. Container lab tự nó không bao giờ thấy `docker.sock`.
- `apps/bot/` — **không** giữ `MASTER_SECRET` hay flag của bất kỳ lab nào;
  chỉ ghé URL được truyền vào và ghi log kết quả.
- `labs/` — **không** để code hạ tầng/chung; mỗi thư mục chỉ là một lab.
- `cli/` — **không** để nghiệp vụ dùng lại (đưa vào `core/`); chỉ là lớp vỏ dòng lệnh.
- Mọi nơi — **không** commit secret hay dữ liệu thật (dùng `.env`, xem `.env.example`).

## Nơi đặt code mới

- **Logic nghiệp vụ không gắn web** → `core/` (hoặc `packages/` nếu nhiều app dùng chung).
- **Hàm/kiểu tiện ích thuần dùng ở ≥2 app** → `packages/shared/`.
- **Kiểu/contract của lab** → `packages/lab-contract/`.
- **Endpoint/route mới của portal** → `apps/portal/routes/`, ráp trong `app.ts`.
- **Trang/giao diện mới** → `apps/web/app/…`; component dùng lại → `apps/web/components/`.
- **Lab mới** → `labs/<chương-slug>/` theo mẫu `ch01-orders-idor`.
- **Logic quản lý container Class B** (queue, TTL, gia hạn) → `apps/orchestrator/`.
- **Logic dịch vụ Admin Bot** → `apps/bot/`.
- **Nghiệp vụ template lab HR** → `apps/hr-portal/`.
- **Lệnh dòng lệnh mới** → `cli/`.
- **Tài liệu** → `docs/`.
