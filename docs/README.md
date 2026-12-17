# Mục lục Tài liệu Try2AT (`docs/`)

Mọi tài liệu kiến trúc, quy chuẩn phát triển, mô hình dữ liệu, hướng dẫn học viên và sổ tay xử lý sự cố (runbook) của nền tảng **Try2AT Web Security Academy** đều tập trung tại thư mục này.

---

## 1. Bắt đầu & Quy chuẩn Kho mã

- [ONBOARDING.md](ONBOARDING.md) — Hướng dẫn cài đặt môi trường cục bộ cho thành viên mới (không cần tài khoản Google/Firebase)
- [STRUCTURE.md](STRUCTURE.md) — Cây thư mục monorepo, ranh giới từng package và nơi đặt mã mới
- [repo-standards.md](repo-standards.md) — Quy ước commit (Conventional Commits), đặt tên nhánh, đặt tên file/thư mục, đặt tên mã nguồn và kiểm tra chất lượng
- [BRANCH-PROTECTION.md](BRANCH-PROTECTION.md) — Thiết lập bảo vệ nhánh chính và quy trình merge
- [ENV.md](ENV.md) — Danh mục đầy đủ các biến môi trường và cấu hình vận hành
- [04-DECISIONS.md](04-DECISIONS.md) — Sổ quyết định kiến trúc & kỹ thuật (Decision Log / ADR)

## 2. Kiến trúc, Bảo mật & Dữ liệu

- [INVARIANTS.md](INVARIANTS.md) — **12 nguyên tắc bất biến** bắt buộc đọc trước khi sửa mã
- [ARCHITECTURE-EXTENDED.md](ARCHITECTURE-EXTENDED.md) — Kiến trúc tổng thể mở rộng (Portal, Web, Multi-Lab Hub, Orchestrator, Serverless)
- [FLAG-SYSTEM.md](FLAG-SYSTEM.md) — Kiến trúc hệ thống Flag: phân tầng secret, phân tích mật mã HMAC-PRF, xác minh chống oracle, hướng dẫn `derive()` và kết quả rà soát bảo mật
- [API-CONTRACT.md](API-CONTRACT.md) — Hợp đồng API REST giữa `apps/web` và `apps/portal`
- [DATA-MODEL.md](DATA-MODEL.md) — Mô hình dữ liệu `PortalStore` (Memory & Firestore) và schema các collection
- [FIREBASE-SETUP.md](FIREBASE-SETUP.md) — Cấu hình Firebase Auth, Firestore Rules/Indexes và Emulators

## 3. Thiết kế & Tác giả Lab

- [LAB-SPEC.md](LAB-SPEC.md) — Đặc tả `lab.yaml`, template, module và cấu trúc một bài lab
- [HINTS-SYSTEM.md](HINTS-SYSTEM.md) — Thang gợi ý tiến bộ `L0–L4`, điều kiện mở khoá và ghi chú học tập
- [LAB-ACTIVITY.md](LAB-ACTIVITY.md) — Cơ chế ghi nhận thời lượng hoạt động (`heartbeat`), tiến độ và thống kê học tập

## 4. Hướng dẫn Học viên (`docs/hoc-vien/`)

- [hoc-vien/nen-tang-hoat-dong-the-nao.md](hoc-vien/nen-tang-hoat-dong-the-nao.md) — Giải thích cách hoạt động của nền tảng và phiên thực hành cô lập
- [hoc-vien/flag-la-gi-va-nop-o-dau.md](hoc-vien/flag-la-gi-va-nop-o-dau.md) — Flag là gì, cách nhận biết và cách nộp flag trên cổng thực hành

## 5. Sổ tay Vận hành & Sự cố (`docs/runbooks/`)

- [runbooks/README.md](runbooks/README.md) — Tổng quan danh mục Runbook vận hành
- [runbooks/SECRET-LEAK.md](runbooks/SECRET-LEAK.md) — Quy trình xử lý sự cố khi nghi lộ `labSecret`, `MASTER_SECRET`, `firebase.json` hoặc `INVITES`
- [runbooks/DISK-FULL.md](runbooks/DISK-FULL.md) — Quy trình xử lý khi đầy ổ đĩa lưu trữ dữ liệu lab

---

> Xem thêm ở gốc repo: [README.md](../README.md) · [CONTRIBUTING.md](../CONTRIBUTING.md) · [LICENSE](../LICENSE)
