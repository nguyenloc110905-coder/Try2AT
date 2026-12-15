# CI/CD và triển khai

## CI (`.github/workflows/verify.yml`)

Chạy trên mọi PR, mỗi lần đẩy vào `main`, mỗi tuần một lần và khi gọi tay. Bốn job
độc lập, chạy song song:

| Job | Làm gì |
|---|---|
| `check` | `typecheck`, `npm test`, `cli/lab.ts lint` |
| `firestore` | `test:firestore` và `e2e:firestore` trên Firebase emulator |
| `labs` | `verify` (intended + negative cho mọi lab) và `e2e` |
| `secrets` | gitleaks quét toàn bộ lịch sử |

Không job nào dùng secret, nên PR từ fork chạy được an toàn (TASKS P4-02). Lab fail
thì CI đỏ; việc tự ẩn lab khỏi portal nằm ở `data/health.json` (P1-13).

## CD (`.github/workflows/deploy.yml`)

Sau khi `verify-labs` xanh trên `main`, tự triển khai Firestore rules và indexes. Chỉ
chạy khi đã đặt đủ:

1. Biến repo `FIREBASE_PROJECT_ID`.
2. Secret `FIREBASE_SERVICE_ACCOUNT` (JSON service account, vai trò Cloud Datastore
   User và Firebase Rules Admin), đặt trong environment `production`.

Chưa đặt thì workflow bỏ qua, không lỗi. Chưa có: triển khai portal lên Hosting và lab
lên VPS, vì Firebase project (INF-001, INF-002) và VPS (P1-01) chưa dựng.

Lưu ý: ghi chú trong `docs/DATA-MODEL.md` nói database Enterprise của dự án từ chối
upload rules. Nếu bước deploy lỗi vì lý do đó, rules vẫn có hiệu lực bằng việc client
bị chặn mặc định; xử lý ở task INF.

## Quay về bản trước

- Code: `git revert <commit>` trên `main` (squash merge nên một commit một task); CI chạy
  lại và deploy lại.
- Rules: chạy lại workflow `deploy` bằng tay (`workflow_dispatch`) sau khi revert.
- Secret nghi lộ: xoay trước, theo `docs/runbooks/SECRET-LEAK.md` nếu có trên nhánh.

## Chưa xác minh

Chưa chạy workflow nào trên GitHub; mới kiểm cú pháp YAML cục bộ.
