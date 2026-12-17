# Runbook: Xử lý Sự cố Nghi lộ Secret (`OBS-044` / `FLG-044` / `FLG-045`)

Tài liệu quy trình phản ứng sự cố khi phát hiện hoặc nghi ngờ lộ bí mật mật mã trong hệ thống Try2AT.

---

## 1. Dấu hiệu nhận biết & Phân loại mức độ

- Secret (`MASTER_SECRET`, `LAB_SECRET`, `INVITES`, `deploy/firebase.json`) xuất hiện trong commit Git, log container, ảnh chụp màn hình, báo cáo bug, hoặc cảnh báo GitHub Secret Scanning.
- Xuất hiện hàng loạt lượt giải bất thường trên một lab hoặc trên toàn bộ nền tảng trong thời gian ngắn (phản ánh qua `/api/admin/metrics` hoặc `reviewQueue`).

| Loại bí mật bị lộ                      |            Mức độ            | Phạm vi ảnh hưởng (Blast Radius)                                                                                                                          |
| -------------------------------------- | :--------------------------: | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LAB_SECRET` của 1 bài lab (`FLG-044`) |         **P1 (Cao)**         | Chỉ ảnh hưởng **duy nhất 1 bài lab** đó. Không ảnh hưởng `MASTER_SECRET`, không ảnh hưởng các lab khác, không ảnh hưởng phiên đăng nhập Portal (`psess`). |
| `MASTER_SECRET` (`FLG-045`)            | **P0 (Nghiêm trọng tối đa)** | Toàn hệ thống: mọi `labSecret`, mọi flag chưa nộp, mọi cookie phiên `psess`, mọi launch token của mọi lab đều mất tính tin cậy.                           |
| `deploy/firebase.json`                 | **P0 (Nghiêm trọng tối đa)** | Quyền đọc/ghi trực tiếp cơ sở dữ liệu Firestore của nền tảng.                                                                                             |
| `INVITES`                              |     **P2 (Trung bình)**      | Cho phép đăng ký trái phép bằng mã mời bị lộ; không lộ dữ liệu hay flag.                                                                                  |

---

## 2. Quy trình xử lý khi nghi lộ `labSecret` của 1 bài lab (`FLG-044`)

### 2.1 Phạm vi ảnh hưởng đã xác định

- Nhờ tính chất PRF một chiều của `HMAC-SHA256` (xem `docs/FLAG-SYSTEM.md` §3.2), kẻ tấn công có `labSecret` của `lab_X` **không thể** suy ngược ra `MASTER_SECRET` hay tính được `labSecret` của bất kỳ `lab_Y` nào khác.
- Kẻ tấn công chỉ có thể tự tính `flagFor(labSecret_X, uid)` và giả mạo cookie phiên cục bộ trong phạm vi riêng `lab_X`.

### 2.2 Các bước xử lý ngay

1. **Khoanh vùng:** Ghi nhận mốc thời gian bắt đầu nghi lộ (`T_leak`) và tên bài lab bị ảnh hưởng (`<labId>`). Tạm tắt hoặc tách instance `lab_X` đang rò rỉ nếu cần.
2. **Xoay phiên bản khoá cho riêng bài lab (không cần đổi `MASTER_SECRET`):**
   - Cập nhật biến môi trường trên Portal:
     ```env
     LAB_KEY_VERSIONS=<labId>:v2
     ```
     (Nếu đã có nhiều lab xoay phiên bản, ngăn cách bằng dấu phẩy: `ch01-orders-idor:v2,ch05-api-docs:v2`.)
   - Tính lại `LAB_SECRET` mới cho riêng `<labId>` theo phiên bản mới (`labSecret(MASTER_SECRET, labId, 'v2')`) và cập nhật biến môi trường cho runtime `lab-shop` / `docker-compose` / Cloud Run của lab đó.
   - Khởi động lại Portal và runtime của riêng `<labId>`.
3. **Vô hiệu hoá phiên lab cũ:** Cookie phiên tenant của `<labId>` ký bằng `labSecret` cũ tự động bị từ chối (`401`); học viên bấm **Access the lab** lại sẽ nhận phiên mới.
4. **Xử lý tiến độ học viên & Hậu kiểm:**
   - Học viên **đã giải xong trước `T_leak`**: giữ nguyên trạng thái `solvedAt`.
   - Rà soát `GET /api/staff/submissions?lab=<labId>` trong khoảng `[T_leak, T_rotate]` đối chiếu với `events` (`launch` → `solve` quá nhanh hoặc không có sự kiện `launch`) để phát hiện lượt nộp bất thường.
   - Thông báo ngắn cho học viên đang làm dở `<labId>` khởi chạy lại bài để lấy flag mới.

---

## 3. Quy trình xử lý khi nghi lộ `MASTER_SECRET` (`FLG-045`)

> **CẢNH BÁO:** Xoay `MASTER_SECRET` làm **toàn bộ flag đang lưu hành mất hiệu lực**, toàn bộ `labSecret` thay đổi, và toàn bộ cookie phiên `psess` cùng launch token hết hiệu lực ngay lập tức.

### 3.1 Các bước xử lý khẩn cấp

1. **Sinh `MASTER_SECRET` mới:** Tạo chuỗi ngẫu nhiên mật mã tối thiểu 32 byte (64 ký tự hex):
   ```bash
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```
2. **Cập nhật bí mật & triển khai đồng bộ:**
   - Thay `MASTER_SECRET` mới trong secret manager / `.env` của Portal.
   - Dẫn xuất lại toàn bộ `LAB_SECRET` / `LAB_SECRETS_JSON` cho mọi runtime Class A (`apps/lab-shop`) và cập nhật lại dịch vụ `apps/orchestrator` (Class B).
   - Khởi động lại đồng bộ **Portal**, **Lab Hub / các container Class A**, và **dừng toàn bộ container Class B đang chạy** (vì biến môi trường `FLAG` bên trong container Class B cũ chứa flag suy từ `MASTER_SECRET` cũ).
3. **Đóng cửa nguồn rò rỉ:**
   - Nếu `MASTER_SECRET` lỡ vào lịch sử Git, chạy `git filter-repo` loại bỏ khỏi lịch sử và xoay khoá **trước** khi khôi phục dịch vụ.
   - Kiểm tra `.dockerignore`, CI logs và tệp `.env` trên máy chủ vận hành.

### 3.2 Cách xử lý tiến độ học viên đã có

1. **Bài đã giải xong (`solvedAt != null`):**
   - **Không bị mất.** Tiến độ lưu trong `PortalStore` / Firestore chỉ ghi mốc `solvedAt` và không phụ thuộc vào việc tính lại flag cũ.
2. **Học viên đang làm dở (đã lấy được flag ngay trước khi xoay nhưng chưa kịp nộp):**
   - **Chế độ an toàn tuyệt đối (khuyến nghị khi chắc chắn bị kẻ xấu khai thác):** KHÔNG bật `PREVIOUS_MASTER_SECRETS`. Thông báo bảo trì bảo mật để học viên đăng nhập lại, mở lại lab và nộp flag mới (các bước khai thác không đổi, chỉ giá trị flag thay đổi).
   - **Chế độ chuyển tiếp có kiểm soát (chỉ áp dụng khi xoay định kỳ hoặc rò nội bộ chưa bị khai thác):** Có thể đặt tạm `PREVIOUS_MASTER_SECRETS=<old_master>` trên Portal tối đa 15–30 phút để chấp nhận flag cũ còn dang dở, sau đó gỡ bỏ ngay lập tức và khởi động lại Portal.
3. **Rà soát gian lận trong cửa sổ phơi nhiễm (`[T_leak, T_rotate]`):**
   - Truy vấn `submissions` và `events` trong khoảng thời gian bị lộ; kiểm tra các tài khoản có nhiều lượt `solve` mà không có `launch` tương ứng hoặc thời gian giải `< 15s`.
   - Mọi xử lý điểm số/tiến độ đều do đội vận hành xem xét thủ công, không tự động xoá tiến độ hàng loạt.

---

## 4. Xử lý khi lộ `deploy/firebase.json` hoặc `INVITES`

1. **Lộ `deploy/firebase.json`:** Vào Firebase Console / Google Cloud IAM thu hồi (Revoke/Delete) ngay private key cũ của Service Account, tạo key mới (chỉ cấp vai trò **Cloud Datastore User**), cập nhật mount secret trên Portal và khởi động lại.
2. **Lộ `INVITES`:** Thay danh sách mã mời mới trong cấu hình Portal (hoặc thu hồi mã mời trong `/api/admin/invites`) và kiểm tra danh sách tài khoản mới tạo trong cửa sổ phơi nhiễm.

---

## 5. Checklist hậu kiểm bắt buộc

- [ ] Cookie phiên `psess` cũ trả về `401 Unauthorized`
- [ ] `GET /healthz` trên Portal, Lab Hub và Orchestrator đều trả về `200`
- [ ] `npm run check:flags` chạy xanh (không có secret/flag trong repo, client bundle hay Dockerfile)
- [ ] Gửi một lượt kiểm tra đầu-cuối (launch lab → lấy flag mới → submit trên Portal → nhận `{ correct: true, solved: true }`)
- [ ] Ghi biên bản sự cố nội bộ (thời điểm phát hiện, nguyên nhân gốc, thời điểm hoàn tất xoay khoá, hành động phòng ngừa)
