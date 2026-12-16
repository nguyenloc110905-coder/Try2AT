# Nền tảng thực hành bảo mật web (v2.1)

Một chương hoàn chỉnh trước. Thiết kế đầy đủ: xem bản v2 + v2.1 (dữ liệu). Đọc [12 nguyên tắc bất biến](docs/INVARIANTS.md) trước khi sửa code; hướng dẫn cài đặt chi tiết cho người mới: [docs/ONBOARDING.md](docs/ONBOARDING.md).

- `core/` flag HMAC, token, spec lab.yaml, thang gợi ý, `PortalStore` (Memory | Firestore)
- `apps/portal/` API portal (đăng nhập mời, launch, nộp flag, gợi ý, ghi chú). UI Next.js: chưa làm.
- `apps/lab-shop/` template shop, Class A, SQLite một file cho mỗi (lab, tenant), theme theo `themes/*.json`
- `labs/` mỗi lab một thư mục; `labs/ch01-orders-idor` là lab đầu
- `cli/lab.ts` `lab verify`, ghi `data/health.json` để portal ẩn lab fail
- `deploy/` Caddy + compose (chưa kiểm thử)

Chi tiết cây thư mục và nơi đặt code mới: [docs/STRUCTURE.md](docs/STRUCTURE.md).

## Chạy dev (không cần tài khoản Google)

```
npm install
npm run setup            # tạo .env với MASTER_SECRET ngẫu nhiên + mã mời staff
npm run verify           # intended + negative cho mọi lab
npm test                 # test portal + PortalStore (bộ nhớ)
npm run db -- init       # khởi tạo/kiểm tra Firestore (xem docs/DATA-MODEL.md)
npm run test:firestore   # cùng bộ test trên Firestore emulator (cần: npm i -g firebase-tools, Java 21+)
```

Chạy ba tiến trình (mỗi cái một terminal), nạp `.env` trước (`set -a; . ./.env; set +a`):

```
npm run portal                                   # :3000
npm run web                                      # :3001
LAB_ID=ch01-orders-idor LAB_SECRET=<labSecret> PORT=4100 npx tsx apps/lab-shop/server.ts
```

`labSecret` = `labSecret(MASTER_SECRET, labId)` trong `core/crypto.ts` (compose sẽ tự truyền).
Dùng Firestore emulator: `npm run emulator`, rồi `STORE=firestore FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 npm run portal`.

## Firebase thật (production)

1. Tạo project trên console.firebase.google.com, bật **Firestore** (chế độ Native, chọn region gần VPS).
2. Triển khai rules và indexes: `firebase deploy --only firestore --project <id>` (rules từ chối mọi truy cập client).
3. Project settings → Service accounts → tạo khoá. Gán vai trò **Cloud Datastore User** (không cần Owner). Lưu `deploy/firebase.json`, không commit.
4. `.env`: `STORE=firestore`, `FIREBASE_PROJECT_ID=<id>`. Chỉ service portal được mount khoá này, không bao giờ vào container lab.
5. Đặt ngân sách cảnh báo trên Google Cloud để phòng chi phí bất ngờ.

## Liên hệ

Vướng mắc khi cài đặt, lỗi phát hiện được, hay PR chạm `TEN`, `ISO`, `FLG` hoặc security rules: mở issue trên GitHub repo này, hoặc nhắn `@nguyenloc110905-coder` (Security Lead, người giữ topic kiến trúc — xem [docs/04-DECISIONS.md](docs/04-DECISIONS.md)).
