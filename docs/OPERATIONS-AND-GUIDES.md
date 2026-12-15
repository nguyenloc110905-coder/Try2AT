# Sổ tay Vận hành, Đặc tả Nghiệp vụ & Hướng dẫn Tác giả Lab

Tài liệu hợp nhất cho toàn bộ quy trình phát triển, kiểm thử, vận hành và ứng cứu sự cố của hệ thống Try2AT.

## 1. Thuật ngữ dùng chung (`DOC-006`)

- **Portal**: cổng học tập trung tâm (`apps/portal`, `apps/web`), giữ `MASTER_SECRET` và kết nối Firestore.
- **Tenant**: không gian dữ liệu cô lập của một người học trên một bài lab (`(labId, uid)`).
- **Lab Class A**: ứng dụng đa-tenant dùng SQLite theo tệp riêng từng tenant (`apps/lab-shop`).
- **Lab Class B**: môi trường container cô lập hoàn toàn do `apps/orchestrator` điều phối.
- **Capstone**: bài tổng hợp cuối chương (`mode: capstone`), không có gợi ý, mở khoá chương kế tiếp.

## 2. Hướng dẫn viết Gợi ý, Writeup, Kịch bản kiểm & Theme (`DOC-019`, `DOC-020`, `DOC-021`, `DOC-022`)

- **Bốn mức gợi ý (`hints.md`)**: `## L0` (khái niệm), `## L1` (vùng cần nhìn), `## L2` (câu hỏi gợi mở sau 30 phút hoặc 5 lần sai), `## L3` (kỹ thuật sau 3 dòng ghi chú thực nghiệm), `## L4` (writeup chính thức & cách vá). Kiểm tra bằng `npx tsx cli/lab.ts lint`.
- **Kịch bản kiểm (`verify.intended.ts`, `verify.negative.ts`)**: dùng `Ctx` từ `cli/harness.ts` và `deriveTenantAccount` (`VER-004`). `intended` chứng minh khai thác lấy đúng `ctx.flag(uid)`; `negative` chứng minh ẩn danh bị 401, trang đầu không lộ flag và hai tenant không đọc chéo được nhau.
- **Theme (`cli/theme.ts`)**: chạy `scaffoldTheme`, đảm bảo `contrastRatio(fg, bg) >= 4.5` và `hasVietnameseSafeFont`.

## 3. Mô hình Tenant & Bề mặt Ứng dụng (`DOC-013`, `TEN-050`, `SHP-060`, `MOD-053`, `HRP-045`, `SPL-013/014/016/018/019/025/027/028`, `INT-019`)

- **Shop & Module (`apps/lab-shop`)**: hỗ trợ 4 module bật/tắt qua `lab.yaml`: `wallet` (ví, nạp/trừ/hoàn tiền, đối soát `MOD-026/027`), `shop` (danh mục, giỏ hàng, thanh toán 3 bước, đánh giá sao), `marketplace` (nhiều gian hàng, 4 vai trò `customer/seller/approver/admin`), `approvals` (hạn mức đại lý & hàng chờ duyệt đơn).
- **HR Portal (`apps/hr-portal`)**: bề mặt doanh nghiệp nội bộ gồm cây tổ chức `managerId`, 4 vai trò `employee/manager/hr/hr_admin`, bảng công tháng, đơn nghỉ phép & mua sắm có uỷ quyền duyệt, danh bạ nội bộ, SSO HMAC và xuất báo cáo PDF.
- **Tín hiệu hoạt động & Flag (`SPL-025`, `SPL-027`, `INT-019`)**: lab lấy flag qua `flagFor(LAB_SECRET, tenant)` (Class A) hoặc biến môi trường `FLAG` (Class B); báo bước qua `POST /api/labs/:id/steps`; orchestrator báo trạng thái qua `/instances`.

## 4. Triển khai, Theo dõi & Runbook Sự cố (`DOC-028`, `DOC-030`, `DOC-045`, `ISO-057`, `ISO-059`, `OBS-046`, `SEC-060`)

- **Triển khai**: yêu cầu Node.js `>=24`, `firestore.rules` khoá toàn bộ truy cập client trực tiếp (`allow read, write: if false`).
- **Theo dõi**: `/healthz` trên mọi dịch vụ, `GET /api/version`, `GET /api/admin/metrics` (số request, độ trễ trung bình, lượt mở, lượt giải).
- **Runbook nghi container hoặc máy chủ bị chiếm (`ISO-057`, `OBS-046`)**:
  1. Kích hoạt `POST /api/admin/system/stop-all` và `POST /api/admin/system/maintenance` để cô lập tức thì.
  2. Thu hồi instance liên quan qua `Orchestrator.cancel(id)` / `cleanupOrphans()`, trích xuất log JSON có cấu trúc.
  3. Xoay vòng `MASTER_SECRET` (tự động vô hiệu toàn bộ `labSecret`, cookie phiên và token đang sống).

## 5. Quy trình Kiểm thử & Phát hành (`QAT-054`, `QAT-055`, `QAT-058`)

- Trước phát hành: chạy `npm run typecheck`, `npm run lint`, `npx tsx cli/lab.ts lint`, toàn bộ `*.test.ts` và kiểm tra chế độ sáng/tối + bàn phím.
- Rà soát định kỳ các test `SKIP` (như `firebaseVerifier` khi không bật Auth Emulator) và kiểm tra tính tất định khi chạy lặp kịch bản.
