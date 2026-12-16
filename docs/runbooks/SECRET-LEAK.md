# Runbook: Nghi lộ Secret (`OBS-044`)

## 1. Dấu hiệu nhận biết

- Secret (`MASTER_SECRET`, `LAB_SECRET`, `INVITES`, file JSON Service Account) xuất hiện trong commit Git, log, hoặc cảnh báo GitHub Secret Scanning.

## 2. Kiểm tra nhanh

- Xác định loại secret bị lộ: `MASTER_SECRET` (toàn hệ thống), `LAB_SECRET` (một lab), hoặc `deploy/firebase.json` (quyền Firestore).

## 3. Khắc phục ngay

1. **Nếu lộ `deploy/firebase.json`:** vào Firebase Console / IAM thu hồi ngay key cũ của Service Account, tạo key mới (vai trò Cloud Datastore User) và cập nhật lại trên server.
2. **Nếu lộ `MASTER_SECRET`:** sinh `MASTER_SECRET` mới (`>= 32` bytes ngẫu nhiên), cập nhật `.env` trên Portal, khởi động lại Portal + các app lab (toàn bộ `psess`, `launchToken`, `labSecret` và flag cũ sẽ tự động vô hiệu).
3. **Nếu lộ `INVITES`:** thay mã mời mới trong cấu hình Portal và khởi động lại.
4. Nếu secret lỡ vào lịch sử Git public, dùng `git filter-repo` viết lại lịch sử và force-push sau khi đã xoay toàn bộ khoá.

## 4. Hậu kiểm

- Xác nhận cookie phiên cũ trả `401` và `GET /healthz` trả `200`.
