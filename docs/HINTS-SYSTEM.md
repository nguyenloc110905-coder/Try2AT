# Cơ chế hệ thống gợi ý (`core/hints.ts`)

1. **5 mức gợi ý (`L0`–`L4`):** `L0` Nguyên lý, `L1` Vùng cần nhìn, `L2` Câu hỏi dẫn, `L3` Kỹ thuật và tài liệu, `L4` Lời giải.
2. **Quy tắc mở khoá (`unlockedLevel`):**
   - `L0`, `L1`: luôn mở.
   - `L2`: mở khi `activeMinutes >= 30` hoặc `wrongSubmits >= 5`.
   - `L3`: mở khi đã mở `L2` và có ít nhất 1 ghi chú hợp lệ (`noteIsValid`: `>= 3` dòng, mỗi dòng `> 3` ký tự).
   - `L4`: mở khi đã giải xong (`solvedAt`) hoặc sau `7` ngày kể từ `firstOpenAt`.
3. **Đo thời gian hoạt động (`touch`):** xem chi tiết tại [docs/LAB-ACTIVITY.md](LAB-ACTIVITY.md) (chặn khoảng idle > 5 phút).
4. **Bảo vệ nội dung khoá:** `GET /api/labs/:id/hints` chỉ trả nội dung của các mức đã mở ở server; các mức chưa mở chỉ trả điều kiện còn thiếu.
