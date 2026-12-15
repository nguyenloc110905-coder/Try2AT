# Kiến trúc hệ thống Flag (`core/crypto.ts`)

1. **Nguyên tắc bất biến:** Không lưu flag trong repo, seed, HTML ban đầu hay Firestore. Flag luôn được suy ra tại chỗ tiết lộ và đối chiếu tại server.
2. **Phân tách bí mật:**
   - `MASTER_SECRET` chỉ nằm ở Portal.
   - Mỗi lab nhận riêng `labSecret = HMAC-SHA256(MASTER_SECRET, "lab:" + labId)`.
3. **Suy flag theo người dùng:**
   - `flagFor(labSecret, uid) = "FLAG{" + HMAC-SHA256(labSecret, "flag:" + uid).slice(0, 20) + "}"`.
   - Hai `uid` khác nhau trên cùng lab luôn cho hai flag khác nhau.
4. **Suy giá trị phụ (`derive`):** `derive(labSecret, ...parts)` tạo id nạn nhân, khoá API hoặc đường dẫn riêng theo tenant để ngăn sao chép payload giữa hai người học.
5. **Chống phát hiện gian lận thụ động:** Khi nộp flag của người khác (`u_other !== uid`), Portal vẫn trả `correct: false` và ghi bản ghi vào `reviewQueue` để giảng viên xem xét.
