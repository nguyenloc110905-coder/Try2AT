# Đặc tả Mở rộng — Module, Tenant, Orchestrator, Admin Bot & HR Portal

Tài liệu tổng hợp đặc tả kỹ thuật khớp với hiện thực trên nhánh `integration/fullstack-v4`.

## 1. Hệ thống Module & Đa gian hàng (`MOD-054`, `DOC-023`, `SPL-015`, `SPL-030`)

- Khai báo module trong `lab.yaml` qua trường `modules` (`AVAILABLE_MODULES` trong `core/spec.ts`).
- Bộ nạp tại `apps/lab-shop/modules/registry.ts` (`loadModules`) chạy `migrate(db)` theo từng tenant và gọi `registerRoutes(app, deps)` lúc khởi động `apps/lab-shop/server.ts`.
- Thêm module mới: tạo file trong `apps/lab-shop/modules/<name>.ts` triển khai `LabModule`, đăng ký vào `REGISTRY` và `AVAILABLE_MODULES`, kèm test đơn vị bằng `node:sqlite`.
- `renderLabNav` / `renderLabLayout` tự ẩn liên kết của module đang tắt (`MOD-007`, `SHP-007`).

## 2. Theme mới (`THM-034`)

- Tạo theme qua `scaffoldTheme` (`cli/theme.ts`), lưu tại `apps/lab-shop/themes/<id>.json`.
- Token chuẩn tại `apps/lab-shop/themes/tokens.ts`: màu (`bg`, `fg`, `accent`), font hỗ trợ tiếng Việt (`hasVietnameseSafeFont`), tỷ lệ tương phản WCAG AA `>= 4.5` (`contrastRatio`), thang chữ, khoảng cách, bo góc và ảnh dự phòng.

## 3. Cô lập Tenant & Reset (`DOC-016`, `INT-007`)

- Mỗi `(lab, tenant)` dùng một tệp SQLite riêng trong `Tenants` (`apps/lab-shop/tenant.ts`), khóa tenant lấy từ cookie ký HMAC (`needTenant`), không lấy từ tham số request.
- `Tenants.reset(tenant)` đóng kết nối, xoá tệp `.db` / `-wal` / `-shm`, mở lại và chạy `SCHEMA` + migration + `seed`.

## 4. Orchestrator Class B & Gia hạn (`DOC-015`, `INT-018`, `ISO-008`)

- Triển khai tại `apps/orchestrator/index.ts`: giới hạn `maxConcurrent`, hàng đợi `maxQueue` ưu tiên người chờ lâu, ước lượng thời gian chờ, truyền `FLAG` qua `env`, gia hạn `extend(id)` có trần `maxExtensions`, dọn container mồ côi `cleanupOrphans()`.
- Đóng gói ảnh container Class B: build image tối giản non-root, không nhúng flag vào image (chỉ nhận `FLAG` qua biến môi trường lúc chạy).

## 5. Admin Bot (`INT-021`)

- Triển khai tại `apps/bot/index.ts` dùng Playwright (`BOT_ENGINE = 'playwright'`), `POST /visit` nhận URL `http/https`, ngắt bằng `AbortController` theo `timeoutMs`, ghi nhật ký `BotRunLog` tại `GET /logs`.

## 6. HR Portal, SSO giả lập & Xuất PDF (`HRP-044`, `SPL-020`, `SPL-021`, `SPL-022`)

- Triển khai tại `apps/hr-portal/index.ts`:
  - `POST /sso/token` phát hành assertion HMAC (`issueSsoAssertion`), `POST /api/sso/callback` xác minh (`verifySsoAssertion`).
  - `POST /api/hr/attendance/checkin`, `POST /api/hr/attendance/checkout`, `GET /api/hr/employees`, `POST /api/hr/import`.
  - `GET /api/hr/reports/attendance.pdf` xuất tệp `%PDF-1.4` (`renderAttendancePdf`).

## 7. Đặc tả Màn hình Portal (`DOC-011`)

- Trang chính (`/home`), danh sách bài (`/labs`), chi tiết bài + nộp flag + gợi ý (`/labs/:id`, ẩn toàn bộ khu gợi ý khi `capstone`), writeup (`/labs/:id/writeup`), hồ sơ + đổi tên + xuất JSON + xoá tài khoản (`/profile`), quản trị (`/admin`, `/staff`).
