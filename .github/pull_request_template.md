## Làm gì (What)

- Mô tả ngắn gọn các thay đổi chính trong PR này.
- Mã task / issue liên quan (nếu có): `...`

## Vì sao (Why)

- Bối cảnh và lý do cần thay đổi này (sửa lỗi gì, đáp ứng yêu cầu nào, hoặc cải thiện điều gì).

## Đã test thế nào (How Tested)

- [ ] `npm run typecheck`
- [ ] `npm test`
- [ ] `npm run check:flags`
- [ ] `npm run lint` / `npm run format:check`
- [ ] `npx tsx cli/lab.ts lint` & `npm run verify` (bắt buộc nếu chạm `labs/` hoặc `apps/lab-shop/`)
- [ ] `npm run web:build` (nếu chạm `apps/web/`)

Ghi chú kết quả chạy thực tế (số test pass/fail, kịch bản đã kiểm thủ công):
-

## Có đụng nguyên tắc bất biến nào không (Invariant Check)

Đối chiếu với [12 nguyên tắc bất biến](docs/INVARIANTS.md):

- [ ] **Không** hardcode flag, `MASTER_SECRET`, `LAB_SECRET` hay credential trong repo/seed/HTML đầu
- [ ] **Không** import module chỉ-server (`core/`, `firebase-admin`, `node:crypto`) vào `apps/web/`
- [ ] **Không** nới lỏng cách ly tenant (Class A SQLite) hoặc sandbox/container (Class B)
- [ ] Nếu có thay đổi contract hoặc kiến trúc: đã ghi mục mới trong `docs/04-DECISIONS.md`
- [ ] **Đồng bộ tài liệu & Spec (`DOC-039` / `TEA-034`):** Spec trước, mã sau — đã cập nhật tài liệu (`docs/`, `docs/API-CONTRACT.md`, `docs/ENV.md`, runbook) trong cùng PR, hoặc xác nhận PR không thay đổi hành vi cần tài liệu hoá
- [ ] **Kích thước PR (`TEA-012`):** PR gọn (`<= 400 LOC` không tính lockfile/snapshot) hoặc đã tách rõ theo từng lớp
- [ ] Chạm phạm vi bảo mật trọng yếu (`core/`, `firestore.rules`, `apps/portal/`, `apps/lab-shop/`, `apps/orchestrator/`, `deploy/`, `labs/`): đánh dấu rõ để kiểm duyệt kỹ trước khi merge

## Checklist rà soát gợi ý & chống spoiler (`HNT-009` — bắt buộc nếu chạm `hints.md` hoặc `labs/`)

Đối chiếu với [docs/HINT-SYSTEM.md](docs/HINT-SYSTEM.md):

- [ ] `hints.md` đủ 5 mức `L0..L4` và vượt qua `npx tsx cli/lab.ts lint`
- [ ] **L0** chỉ nêu nguyên lý lớp lỗ hổng chung, không nhắc tên app/endpoint cụ thể của bài
- [ ] **L1** chỉ vùng chức năng cần quan sát, không lộ tên lỗ hổng hay đáp án
- [ ] **L2** là câu hỏi dẫn (`?`), không phải câu trả lời trực tiếp
- [ ] **L3** chỉ nêu tên kỹ thuật + 1 đường dẫn tham khảo ngoài, **tuyệt đối không có payload khai thác hay chuỗi flag**
- [ ] **L4** đủ 5 phần: bối cảnh, quan sát, suy luận, khai thác, cách vá
- [ ] Bài **capstone** không trả gợi ý L0–L3, không lộ `tags`/`class` và chỉ mở L4 sau khi giải xong
