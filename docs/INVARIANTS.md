# Mười hai nguyên tắc bất biến của Try2AT

Tài liệu gốc về ranh giới bảo mật, kiến trúc và tính đúng đắn. Mọi PR chạm code nghiệp vụ hoặc bảo mật đều phải giữ nguyên 12 bất biến dưới đây (nếu đổi phải có ADR và 2 reviewer duyệt).

1. **Không lưu flag ở bất kỳ đâu:** Flag chỉ được tính tại chỗ tiết lộ bằng `flagFor(labSecret, uid)` (`core/crypto.ts`). Không ghi flag cứng vào repo, seed, HTML ban đầu hay Firestore.
2. **Tách biệt `MASTER_SECRET` và `labSecret`:** Chỉ portal giữ `MASTER_SECRET` và Firebase Admin key; app lab chỉ nhận `LAB_SECRET = labSecret(MASTER_SECRET, labId)` của chính nó.
3. **Cô lập theo tenant trên mọi đường dữ liệu:** Giá trị cần bảo vệ trong lab suy bằng `derive(secret, ...)`; Class A dùng SQLite riêng theo `(lab, tenant)`; mọi API portal lấy `uid` duy nhất từ phiên đăng nhập (`requireAuth`).
4. **Phân tách Class A và Class B:** Lab có thực thi code phải là Class B (container riêng); Class A chỉ chạy trên template multi-tenant.
5. **Tắt đúng một cơ chế bảo vệ:** Mỗi bài lab chỉ tắt đúng lỗ hổng cần thực hành, không mở rộng lỗ hổng sang endpoint khác hay sang portal.
6. **Không import module chỉ-server vào client:** `apps/web` không được import `core/`, `apps/portal/`, `apps/lab-shop/`, `apps/orchestrator/`, `cli/`, `firebase-admin`, `better-sqlite3`, `node:crypto`/`fs` (bị chặn bởi ESLint `no-restricted-imports`). Biến môi trường công khai cho trình duyệt phải có tiền tố `NEXT_PUBLIC_`; đọc biến khác bằng tên thẳng trong mã `apps/web` (app/components/lib/middleware) bị chặn bởi ESLint `no-restricted-syntax` (REP-039) — lỗi hiện lúc lint/build, không để tới lúc chạy.
7. **Mọi truy cập Firestore đi qua `PortalStore`:** Client không nói chuyện trực tiếp với Firestore; `firestore.rules` từ chối toàn bộ truy cập client; mọi đọc/ghi qua `PortalStore` và kiểm tra hình dạng dữ liệu.
8. **Chống CSRF & bảo vệ cookie phiên:** Cookie phiên là `HttpOnly`, `SameSite=Lax`; mọi request ghi tới `/api` phải qua kiểm tra header chống CSRF và `Origin`.
9. **Không tin dữ liệu từ client hay từ kho:** Mọi đầu vào API kiểm tra bằng Zod; mọi document đọc từ kho kiểm tra qua codec (`core/store-codec.ts`); Markdown render an toàn không dùng `dangerouslySetInnerHTML`.
10. **Ẩn lab chưa qua kiểm tra:** Portal chỉ hiển thị lab xanh trong `data/health.json` (trừ khi bật `ALLOW_UNVERIFIED=1` ở môi trường dev).
11. **Phát hiện nhưng không tự phạt:** Flag của người khác bị nộp lên vẫn trả "sai" như thường và đưa vào `reviewQueue` cho người đứng lớp xem xét, không tự khoá tài khoản.
12. **Verify xanh cả intended và negative:** Mọi lab phải qua `cli/lab.ts lint`, `verify.intended` và `verify.negative` (chứng minh không rò giữa tenant) trước khi merge.
