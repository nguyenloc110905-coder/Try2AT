# Tiến độ hiện tại — Điểm dừng chuyển từ Linux sang Windows

- **Thời điểm tạo checkpoint:** 2026-12-17 03:17:09
- **Nhánh đang làm việc tại repo chính (`Try2AT`):** `main`
- **Tổng số task trong `BACKLOG-FULL.md`:** 1933
- **Tổng số task đã hoàn thành (`.done` trên cả 2 làn):** 121
  - Làn Gemini (`FE/CONTENT`): **80/375** xong · còn **295** (hiện mở khóa chạy tiếp ngay được **30** task)
  - Làn Claude (`BE/SEC/QA`): **41/1218** xong · còn **1177**
- **Task thất bại (`.failed`):** 0
- **Task đang đặt chỗ / chạy dở (`.claimed`):** 0 (không có)

## 1. Các task làn Gemini (FE/CONTENT) đã hoàn thành

`HNT-001`, `REP-017`, `REP-047`, `REP-048`, `DSN-010`, `DSN-011`, `DSN-012`, `DSN-013`, `DSN-014`, `DSN-015`, `DSN-016`, `DSN-017`, `DSN-018`, `DSN-019`, `DSN-020`, `DSN-021`, `DSN-022`, `DSN-023`, `DSN-024`, `DSN-025`, `DSN-026`, `DSN-027`, `DSN-028`, `DSN-029`, `DSN-030`, `DSN-031`, `DSN-032`, `DSN-033`, `DSN-034`, `DSN-036`, `DSN-037`, `DSN-038`, `DSN-039`, `DSN-040`, `DSN-042`, `DSN-043`, `DSN-044`, `DSN-045`, `DSN-046`, `DSN-047`, `DSN-048`, `DSN-049`, `DSN-050`, `DSN-052`, `DSN-053`, `DSN-054`, `DSN-055`, `DSN-057`, `DSN-058`, `PAG-003`, `PAG-004`, `PAG-005`, `PAG-006`, `PAG-007`, `PAG-009`, `PAG-010`, `PAG-011`, `PAG-012`, `PAG-015`, `PAG-022`, `PAG-023`, `PAG-024`, `PAG-036`, `PAG-037`, `PAG-052`, `PAG-060`, `PAG-061`, `PAG-062`, `PAG-063`, `PAG-064`, `PAG-066`, `PAG-067`, `PAG-075`, `VER-040`, `THM-015`, `THM-018`, `THM-021`, `THM-024`, `THM-029`, `THM-035`

## 2. Các task làn Claude (BE/SEC/QA) đã hoàn thành

`REP-001`, `REP-002`, `DAT-001`, `REP-021`, `INF-008`, `REP-022`, `REP-023`, `REP-005`, `REP-003`, `REP-004`, `REP-010`, `REP-008`, `DAT-016`, `REP-009`, `REP-011`, `REP-037`, `REP-006`, `REP-007`, `REP-012`, `REP-013`, `REP-014`, `REP-015`, `REP-016`, `REP-018`, `REP-019`, `REP-020`, `REP-024`, `REP-026`, `REP-033`, `REP-034`, `REP-035`, `REP-036`, `REP-038`, `REP-039`, `REP-040`, `REP-041`, `REP-042`, `REP-043`, `REP-044`, `REP-045`, `REP-046`

## 3. Các task làn Gemini đang mở khóa tiếp theo (chạy tiếp ngay trên Windows)

- [ ] **L01-001** — Đề cương tài liệu nguyên lý chương 1
- [ ] **L01-049** — Rà soát: không hai lab dùng cùng theme liền nhau
- [ ] **L01-056** — Đọc toàn bộ ghi chú L3 của đợt dạy thử
- [ ] **CAP-008** — Chọn theme cho capstone
- [ ] **ORC-042** — Trang báo instance đã hết hạn
- [ ] **LAB-001** — Đề cương tài liệu nguyên lý chương 2
- [ ] **LAB-053** — Đọc ghi chú L3 của đợt dạy thử
- [ ] **LAB-056** — Đề cương tài liệu nguyên lý chương 3
- [ ] **LAB-111** — Sửa đề và gợi ý theo kết quả
- [ ] **LAB-113** — Đề cương tài liệu nguyên lý chương 4
- [ ] **LAB-159** — Sửa đề và gợi ý theo kết quả
- [ ] **LAB-161** — Đề cương tài liệu nguyên lý chương 5
- [ ] **LAB-210** — Sửa đề và gợi ý theo kết quả
- [ ] **ADM-003** — Danh sách lab đang hỏng bộ kiểm
- [ ] **ADM-031** — Xem trạng thái bộ kiểm từng lab
- [ ] **ADM-041** — Nút tắt toàn bộ lab
- [ ] **ADM-042** — Bật chế độ bảo trì
- [ ] **DOC-031** — Hướng dẫn sử dụng nền tảng
- [ ] **LEG-009** — Trang chính sách riêng tư
- [ ] **LEG-016** — Trang nội quy trên portal
- [ ] **LEG-030** — Rà soát dữ liệu mẫu không chứa nội dung nhạy cảm
- [ ] **UXP-005** — Màn hình chào
- [ ] **UXP-013** — Hiện thời gian còn lại rõ ràng
- [ ] **UXP-014** — Cảnh báo trước khi hết hạn
- [ ] **UXP-022** — Mở gợi ý phải cố ý, không bấm nhầm được
- *(... và 5 task mở khóa khác trong `BACKLOG-GEMINI.md`)*

## 4. Ghi chú quan trọng khi tiếp tục trên Windows

1. **Khôi phục biến môi trường cục bộ:** giải nén file `/tmp/env-backup.tar.gz` (copy thủ công từ Linux) vào thư mục gốc repo `Try2AT/` để khôi phục `.env` và `apps/web/.env.local`.
2. **Nhánh công việc autopilot trên máy Linux:** có **136** nhánh local (`feat/*`, `chore/*`, `docs/*`) tương ứng các worktree trong `/home/nguyenloc/Documents/DuanCode/autopilot-worktrees/`.
   - Checkpoint này chỉ đẩy nhánh `main` lên `origin` theo yêu cầu.
   - Nếu muốn mang toàn bộ các nhánh `feat/*` của autopilot sang Windows, hãy push bổ sung từ Linux (ví dụ `git push origin --all`) hoặc merge các nhánh đã xong vào nhánh tích hợp trước khi chuyển máy.
3. **Trạng thái autopilot (`autopilot/state/*.done`):** nằm ở `/home/nguyenloc/Documents/DuanCode/Try2AT-autopilot/autopilot/state/` — cần mang thư mục `Try2AT-autopilot/autopilot/state/` sang Windows nếu muốn autopilot nhận diện lại các task đã xong.
