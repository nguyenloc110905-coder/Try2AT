# Hướng dẫn Onboarding Kỹ thuật (Try2AT)

Tài liệu giúp thành viên mới clone repo và chạy được môi trường phát triển cục bộ **không cần secret thật hay tài khoản Google/Firebase**.

## 1. Yêu cầu môi trường

- **Node.js 24 LTS** (dùng `nvm` / `fnm` khớp `.nvmrc`; `npm` 10+). Cần Node ≥ 24.12 vì `firebase@13` và test dùng `node:sqlite`.
- **Git** (khuyến nghị bật pre-commit hook nếu repo có `.githooks`).
- _(Tuỳ chọn)_ **Java 21+** và `firebase-tools` nếu chạy kiểm thử Firestore emulator (`npm run test:firestore`).

## 2. Cài đặt và biến môi trường mẫu

```bash
git clone https://github.com/nguyenloc110905-coder/Try2AT.git
cd Try2AT
npm install
npm run setup   # tự sinh .env với MASTER_SECRET ngẫu nhiên + mã mời staff
```

- Nếu chỉ cần cấu hình thủ công: sao chép `.env.example` thành `.env` (khi có `.env.example`), điền giá trị dev cục bộ bất kỳ cho `MASTER_SECRET`.
- Mặc định ở local dùng `STORE=memory` (lưu trong bộ nhớ), không cần kết nối Firebase thật.

## 3. Câu lệnh phát triển (Dev)

Chạy từng tiến trình ở các terminal riêng (nạp `.env` trước nếu shell chưa tự nạp):

```bash
npm run portal   # API portal tại http://127.0.0.1:3000
npm run web      # Giao diện Next.js tại http://127.0.0.1:3001
```

Hoặc chạy lab mẫu độc lập:

```bash
LAB_ID=ch01-orders-idor LAB_SECRET=<labSecret> PORT=4100 npx tsx apps/lab-shop/server.ts
```

## 4. Chạy kiểm tra & Test

```bash
npm run typecheck             # kiểm tra kiểu TypeScript (gốc + apps/web)
npm test                      # unit test portal + PortalStore (memory)
npx tsx cli/lab.ts lint       # kiểm tra schema lab.yaml
npm run verify                # chạy verify intended + negative cho mọi lab
npm run e2e                   # kiểm thử end-to-end portal
```

_(Nếu dùng Firestore emulator: `npm run emulator` ở terminal riêng, rồi `npm run test:firestore` / `npm run e2e:firestore`.)_

## 5. Gỡ lỗi (debug) portal và orchestrator

Portal và orchestrator chạy bằng `tsx` (biên dịch TypeScript lúc chạy qua esbuild), nên gỡ lỗi
cần nạp loader của `tsx` vào chính tiến trình Node đang bật inspector, không chạy qua CLI `tsx`:

```bash
npm run debug:portal          # bật inspector ở cổng 9229, dừng sẵn ở dòng đầu
npm run debug:orchestrator    # bật inspector ở cổng 9230, dừng sẵn ở dòng đầu
```

Gắn debugger vào bằng một trong hai cách:

- **Chrome/Edge DevTools**: mở `chrome://inspect`, mục "Remote Target" sẽ thấy tiến trình, bấm
  "inspect". Đặt điểm dừng trong tab Sources (file `.ts` gốc nhờ source map của `tsx`), bấm resume.
- **VS Code**: "Run and Debug" → "Attach to Node Process" (hoặc tự tạo cấu hình `attach`, `port`
  bằng 9229/9230, `restart: false`). Đặt điểm dừng ngay trong file `.ts` trong editor.

Đã kiểm chứng: đặt điểm dừng trong handler `/healthz` của cả hai tiến trình rồi gọi request thật —
tiến trình dừng đúng dòng, request treo tới khi resume.

## 6. Xử lý lỗi thường gặp

- **`better-sqlite3` lỗi biên dịch native khi `npm install`**: thường gặp khi máy chạy Node mới hơn bản có prebuild (ví dụ Node 26). Chuyển về **Node 24 LTS** (`nvm use`), hoặc chạy tạm `npm install --ignore-scripts` nếu chỉ cần kiểm tra `npm run typecheck`.
- **Lỗi thiếu `MASTER_SECRET` / `LAB_SECRET`**: chạy lại `npm run setup` hoặc kiểm tra đã nạp biến từ `.env` vào shell chưa.
- **Lỗi `EADDRINUSE` (cổng `3000`, `3001`, `4100` đã bị chiếm)**: kiểm tra tiến trình cũ đang chạy hoặc đổi `PORT` qua biến môi trường.
- **`test:firestore` báo lỗi `firebase` / Java**: cài `npm i -g firebase-tools` và đảm bảo `java -version` >= 21.
