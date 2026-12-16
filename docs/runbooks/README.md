# Runbook vận hành sự cố (`docs/runbooks/`)

Khung chuẩn cho mọi runbook vận hành Try2AT:

1. **Dấu hiệu nhận biết:** triệu chứng / cảnh báo / mã lỗi quan sát được.
2. **Kiểm tra nhanh:** câu lệnh chẩn đoán để khoanh vùng nguyên nhân.
3. **Khắc phục ngay:** các bước xử lý an toàn, không mất dữ liệu học tập.
4. **Hậu kiểm & phòng ngừa:** xác minh hệ thống xanh lại và ghi rút kinh nghiệm.

Danh sách runbook:

- [SECRET-LEAK.md](SECRET-LEAK.md) — Xử lý khi nghi lộ `MASTER_SECRET`, `LAB_SECRET` hoặc khoá Firebase Service Account.
- [SECRET-HISTORY-SCAN.md](SECRET-HISTORY-SCAN.md) — Báo cáo rà toàn bộ lịch sử Git tìm secret đã lỡ commit (`REP-034`).
- [DISK-FULL.md](DISK-FULL.md) — Xử lý khi hết đĩa trên VPS.
