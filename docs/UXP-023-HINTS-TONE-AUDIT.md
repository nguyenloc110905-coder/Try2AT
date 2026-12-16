# UXP-023 · Báo cáo rà soát ngôn ngữ trung tính khi mở gợi ý

- **Mã task:** `UXP-023` (`CONTENT/S`, phụ thuộc `UXP-022`)
- **Mục tiêu:** Mọi thông điệp liên quan tới gợi ý trong giao diện `apps/web/` sử dụng ngôn ngữ trung tính, thực tế, coi việc mở gợi ý là một phần bình thường của quá trình học; không dùng từ ngữ phán xét, cảnh cáo, trừ điểm hay gây cảm giác xấu hổ cho người học.
- **Tài liệu tham chiếu:** [docs/HINTS-SYSTEM.md](HINTS-SYSTEM.md), nhánh tiền đề `feat/UXP-022-mo-goi-y-phai-co-y:apps/web/components/hint-confirm.ts`.

---

## 1. Các vị trí UI và tài liệu đã rà soát

| Tệp / vị trí                                                                                    | Phạm vi chữ liên quan gợi ý                                                                                                                       | Kết quả rà soát                                                                                                                                      | Hành động                                                                                                                                                                                          |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/app/(app)/labs/[id]/page.tsx`                                                         | Chỉ số `Mức gợi ý đang mở`, khối `HintsPanel` (`Thang gợi ý`, điều kiện mở khoá `Mở khi: ...`, hướng dẫn ghi chú mở `L3`, thông báo bài tổng hợp) | Không có từ phán xét; tuy nhiên phần đầu `Thang gợi ý` còn thiếu câu trấn an trung tính về việc mở gợi ý và ghi nhận tiến độ.                        | Bổ sung 1 dòng ngắn gọn, trung tính ngay dưới tiêu đề `Thang gợi ý`: _"Mở gợi ý là một phần bình thường của quá trình học; mức gợi ý đã xem được ghi nhận để bạn và giảng viên theo dõi tiến độ."_ |
| `apps/web/app/(app)/labs/[id]/writeup/page.tsx`                                                 | Tiêu đề writeup (`L4`), thông báo điều kiện mở khoá                                                                                               | Đạt — nêu trực tiếp điều kiện mở khoá, không phán xét.                                                                                               | Giữ nguyên.                                                                                                                                                                                        |
| `apps/web/app/(app)/home/page.tsx`                                                              | Khối `Nguyên tắc nhanh` (mục nói về thang gợi ý và `L3`)                                                                                          | Câu cũ _"Bế tắc thì mở thang gợi ý..."_ gợi khung bị kẹt mới được mở.                                                                                | Đổi thành: _"Khi cần hướng đi, mở thang gợi ý là việc bình thường. Viết ra bạn đã thử gì sẽ mở mức L3."_                                                                                           |
| `apps/web/app/page.tsx`                                                                         | Thẻ `Gợi ý theo tiến độ`, đoạn mô tả hero, mục `#goi-y` (`Thang gợi ý`), mục `#an-toan`                                                           | Các cụm cũ _"không có cửa sau"_, _"để không bỏ cuộc, nhưng không đủ để khỏi phải nghĩ"_, _"trừng phạt"_ mang sắc thái phòng thủ / phán xét / răn đe. | Chỉnh sang ngôn ngữ trung tính: _"Thang gợi ý theo từng bước"_, _"Mở gợi ý là một phần bình thường của quá trình học..."_, _"không tự động khoá tài khoản"_.                                       |
| `apps/web/app/(app)/profile/page.tsx`                                                           | Bảng tiến độ cá nhân (`Chương`, `Bài lab`, `Trạng thái`, `Phút hoạt động`, `Nộp sai`)                                                             | Đạt — chỉ hiển thị số liệu trung tính; chưa có cột gợi ý và không dùng từ phán xét.                                                                  | Giữ nguyên; nếu bổ sung cột gợi ý sau này, đặt tiêu đề `Mức gợi ý đã xem`.                                                                                                                         |
| `apps/web/app/(app)/staff/page.tsx`                                                             | Hàng chờ xem xét, lần nộp gần đây, hoạt động gần đây                                                                                              | Đạt — tách bạch hàng chờ trùng flag với việc xem gợi ý; không gắn nhãn tiêu cực lên gợi ý.                                                           | Giữ nguyên.                                                                                                                                                                                        |
| `apps/web/app/(app)/admin/page.tsx`, `stats/page.tsx`, `users/page.tsx`, `users/[uid]/page.tsx` | Tổng quan giảng viên, thống kê độ khó lab, danh sách & chi tiết người học                                                                         | Đạt — dùng nhãn thống kê khách quan (`Đã mở`, `Đã giải`, `Phút hoạt động`, `Nộp sai`), không phán xét việc dùng gợi ý.                               | Giữ nguyên; mọi cột gợi ý bổ sung sau này phải dùng nhãn trung tính (`Mức gợi ý đã xem`).                                                                                                          |
| `apps/web/components/hint-confirm.ts` _(nhánh `UXP-022`)_                                       | Hộp thoại xác nhận cố ý khi mở `L1`–`L3` (`Mở gợi ý mức Lx?`, thông báo ghi nhận hành trình học)                                                  | Đạt — đồng bộ với tiêu chuẩn trung tính (_"Dùng gợi ý khi cần là bình thường"_, không dấu chấm than).                                                | Khớp ngôn ngữ khi tích hợp cùng `UXP-022`.                                                                                                                                                         |
| `docs/HINTS-SYSTEM.md`                                                                          | Mô tả 5 mức gợi ý `L0`–`L4` và quy tắc mở khoá                                                                                                    | Đạt — văn phong kỹ thuật, khách quan.                                                                                                                | Giữ nguyên.                                                                                                                                                                                        |

---

## 2. Bảng từ nên dùng vs từ cần tránh

| Từ / cụm từ cần tránh                                               | Vì sao cần tránh                                                    | Từ / cụm từ nên dùng thay thế                                        |
| ------------------------------------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `đã dùng tới Lx`, `phải dùng tới gợi ý`                             | Tạo cảm giác người học "bị hạ bậc" hay phải viện đến phương án cuối | `mức gợi ý đã xem: Lx`, `mức gợi ý đang mở: Lx`                      |
| `bị phạt`, `trừng phạt`, `trừ điểm`                                 | Gợi cơ chế kỷ luật hoặc thiệt hại điểm số khi xem gợi ý             | _(không dùng — nêu đúng bản chất: ghi nhận vào tiến độ học)_         |
| `gian lận`, `lạm dụng`, `cửa sau`, `đường tắt` _(khi nói về gợi ý)_ | Đồng nhất hành vi xem gợi ý hợp lệ với hành vi sai phạm             | `mở gợi ý mức Lx`, `thang gợi ý theo từng bước`                      |
| `đầu hàng`, `bỏ cuộc`, `thua cuộc`, `thất bại`                      | Gắn việc mở gợi ý với thua kém hoặc bỏ dở bài làm                   | `cần thêm hướng đi`, `xem gợi ý mức Lx`, `kiểm chứng giả thuyết`     |
| `yếu`, `kém`, `lười`, `khỏi phải nghĩ`                              | Phán xét năng lực hoặc thái độ cá nhân của người học                | _(chỉ mô tả trạng thái bài làm và điều kiện mở khoá khách quan)_     |
| `xấu hổ`, `đáng tiếc`, `ngại`                                       | Khơi gợi hoặc mặc định cảm giác tự ti khi bấm mở gợi ý              | `mở gợi ý là một phần bình thường của quá trình học`                 |
| `cảnh báo`, `cảnh cáo`, `đừng mở`                                   | Tạo sắc thái hù doạ, cản trở người học dùng đúng công cụ học tập    | `Lượt mở gợi ý được ghi nhận để bạn và giảng viên theo dõi tiến độ.` |

---

## 3. Nguyên tắc viết chữ trung tính cho gợi ý

1. **Bình thường hoá việc mở gợi ý:** Nêu rõ gợi ý là công cụ hỗ trợ học tập chuẩn theo từng mức (`L0`–`L4`), không phải ngoại lệ hay dấu hiệu yếu kém.
2. **Mô tả sự kiện, không phán xét con người:** Ưu tiên cụm từ khách quan như `mức gợi ý đã xem`, `mở gợi ý mức Lx`, `mở khi đủ điều kiện`.
3. **Minh bạch mà không răn đe:** Khi giải thích việc hệ thống ghi nhận lịch sử mở gợi ý, chỉ nói đúng mục đích là giúp người học và giảng viên theo dõi tiến độ; không ghép từ ngữ mang sắc thái phạt hay trừ điểm.
4. **Ngắn gọn, không giảng đạo, không dấu chấm than:** Tránh câu dài kiểu khuyên bảo đạo đức hoặc giọng cảm thán; mỗi thông báo trên giao diện gợi ý chỉ cần 1 câu ngắn, rõ ràng.
5. **Nhất quán giữa góc nhìn người học và giảng viên:** Các màn hình `/labs/[id]`, `/profile`, `/staff`, `/admin/*` đều dùng cùng bộ nhãn trung tính để dữ liệu gợi ý phục vụ việc hỗ trợ học tập, không phục vụ việc xếp hạng hay gắn nhãn tiêu cực.

---

## 4. Kiểm chứng tự động

Tệp kiểm thử `apps/web/lib/hints-tone-audit.test.ts` tự động quét các tệp UI gợi ý trong `apps/web/` để xác nhận:

- Không có từ ngữ phán xét, cảnh cáo hoặc trừng phạt trong bảng mục 2 xuất hiện trong các tệp UI đã rà.
- Khối `Thang gợi ý` trong `apps/web/app/(app)/labs/[id]/page.tsx` có câu trấn an trung tính (không dùng dấu chấm than).

Chạy kiểm thử độc lập:

```bash
npx tsx --test apps/web/lib/hints-tone-audit.test.ts
```
