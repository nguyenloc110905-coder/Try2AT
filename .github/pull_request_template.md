## Task / Jira

- Mã Jira: `TR2-XXXX`
- Nhánh gốc: `main` (hoặc PR nền nếu stack)

## Tiêu chí nghiệm thu ("Xong khi")

- [ ] Đạt đủ tiêu chí "Xong khi" trên card Jira
- [ ] Tuân thủ [12 nguyên tắc bất biến](docs/INVARIANTS.md)
- [ ] Không chứa secret, key hoặc dữ liệu thật

## Thay đổi chính

-

## Bằng chứng kiểm tra

- [ ] `npm run typecheck`
- [ ] `npm run lint` / `npm run format:check` (nếu áp dụng)
- [ ] `npx tsx cli/lab.ts lint` / `npm run verify` (nếu chạm `labs/`)

## Bảo mật (bắt buộc đánh dấu nếu chạm `core/`, `firestore.rules`, `apps/portal/`, `apps/lab-shop/`, `labs/`)

- [ ] Cần **2 reviewer** duyệt (có Security Lead `@nguyenloc110905-coder`) trước khi merge vào `main`
