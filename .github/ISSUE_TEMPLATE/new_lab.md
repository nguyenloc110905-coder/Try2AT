---
name: Đề xuất lab mới (New Lab Proposal)
about: Đề xuất một bài thực hành bảo mật web mới tuân thủ 12 nguyên tắc bất biến
title: '[Lab]: chNN-<slug> — '
labels: ['lab-proposal']
---

## Thông tin bài lab

- **Lab ID dự kiến:** `chNN-<kebab-slug>` (VD: `ch02-stored-xss-reviews`)
- **Chương / Độ khó:** Chapter `NN` · `apprentice` | `practitioner` | `expert`
- **Chế độ:** `guided` | `capstone`
- **Phân loại cách ly:** `Class A` (SQLite theo tenant, không có thực thi mã) | `Class B` (Container sandbox độc lập)

## Lớp lỗ hổng (Vulnerability Class)

- **Tên lớp lỗ hổng:** (VD: Stored Cross-Site Scripting — CWE-79 / OWASP A03)
- **Cơ chế bảo vệ duy nhất bị tắt có chủ đích:** (VD: không escape HTML ở phần nội dung bình luận sản phẩm; toàn bộ kiểm soát tenant, auth, CSRF vẫn giữ nguyên)

## Template & Module cần dùng

- **Template ứng dụng:** `shop` | `blog` | `hr` | `custom`
- **Theme thương hiệu:** (VD: `volttech`, `atelier`, `pageturn`, `tradehub`, `medibook`, `novacrm`)
- **Module bổ sung (nếu có):** (VD: `email-client`, `webhook-inspector`, `response-sandbox`, `comments`, `file-upload`)
- **Giá trị phụ cần suy qua `derive()`:** (VD: đường dẫn ẩn, khoá API nội bộ, ID nạn nhân — để ngăn dán nguyên payload giữa hai học viên)

## Chuỗi khai thác dự kiến (Intended Exploit Chain)

1. Học viên đăng nhập tài khoản mẫu `alice` (hoặc truy cập storefront).
2. Phát hiện điểm yếu tại `...`.
3. Thực hiện khai thác bằng cách `...`.
4. Hệ thống trả flag được tính động tại thời điểm tiết lộ qua `flagFor(ctx.secret, s.tenant)`.

## Kịch bản kiểm thử bắt buộc

- **`verify.intended.ts`:** Mô tả bước tự động tái hiện lời giải và xác nhận thu được đúng `ctx.flag(uid)`.
- **`verify.negative.ts`:** Mô tả kiểm tra:
  - Không có lỗ hổng vượt biên giữa hai tenant (`u1` vs `u2`).
  - Lỗ hổng chỉ mở đúng phạm vi bài tập (không rò ở trạng thái ban đầu, không lộ flag trong HTML đầu hay `seed.ts`).

## Checklist nguyên tắc bất biến

- [ ] Không hardcode flag trong repo, `seed.ts` hoặc HTML ban đầu
- [ ] Nếu có khả năng RCE / chạy mã tuỳ ý → bắt buộc `Class B`
- [ ] Đủ thang gợi ý `L0–L4` trong `hints.md` (`L3` không chứa payload sẵn)
