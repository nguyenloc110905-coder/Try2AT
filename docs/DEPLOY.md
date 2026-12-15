# CI/CD và triển khai

## CI (`.github/workflows/verify.yml`)

GitHub Actions dùng máy `ubuntu-latest` tiêu chuẩn, miễn phí cho repository Public.
Khi đẩy vào `ci/pipeline`, GitHub chỉ chạy job `check` để nhóm xác nhận máy chạy CI
khởi động và ứng dụng build được. PR, lần đẩy vào `main`, lịch hằng tuần và lần chạy
thủ công vẫn chạy đủ bốn job song song.

| Job | Làm gì |
|---|---|
| `check` | Chạy `npm run ci:check` để kiểm tra kiểu, chạy test portal và bộ lưu trữ, kiểm tra cấu hình lab và build Next.js |
| `firestore` | `test:firestore` và `e2e:firestore` trên Firebase emulator |
| `labs` | `verify` (intended + negative cho mọi lab) và `e2e` |
| `secrets` | Gitleaks lấy toàn bộ lịch sử để quét các commit theo sự kiện GitHub |

CI dùng token GitHub chỉ đọc. Job Gitleaks tắt bình luận và tải báo cáo lên GitHub để
phù hợp với quyền của PR từ fork.

Có thể chạy job `check` trên máy thành viên bằng Node.js 24 (từ 24.12).

```sh
npm ci
npm run ci:check
```

Job emulator dùng Java 21 và Firebase CLI 15.40.0.

## CD (`.github/workflows/deploy.yml`)

Workflow tự triển khai Firestore rules và indexes sau khi CI của một lần push
lên `main` trong chính repository này thành công. Có thể chạy thủ công từ `main`.
Để bật triển khai, cần tạo hai mục sau.

1. Biến repo `FIREBASE_PROJECT_ID`.
2. Secret `FIREBASE_SERVICE_ACCOUNT` (JSON service account, vai trò Cloud Datastore
   User và Firebase Rules Admin), đặt trong environment `production`.

Thiếu biến dự án thì job được bỏ qua. Khi biến đã đặt, bước xác thực cần secret
của environment `production`. Workflow này chỉ triển khai Firestore rules và indexes.

Lưu ý: ghi chú trong `docs/DATA-MODEL.md` nói database Enterprise của dự án từ chối
upload rules. Nếu bước deploy lỗi vì lý do đó, rules vẫn có hiệu lực bằng việc client
bị chặn mặc định; xử lý ở task INF.

## Quay về bản trước

- Revert commit trên `main` bằng `git revert <commit>`. Workflow triển khai lại sau
  khi CI của commit revert thành công.
- Nếu cần retry riêng việc triển khai, dùng **Run workflow** trong workflow `deploy`
  và chọn `main`.
- Xoay secret nghi lộ theo `docs/runbooks/SECRET-LEAK.md` nếu có trên nhánh.

## Kiểm tra GitHub Actions hoạt động

Mở tab **Actions** và chọn lần chạy mới nhất của nhánh `ci/pipeline`. Nếu job `check`
có các bước cài thư viện và kiểm tra code, GitHub đã cấp máy chạy. Nếu lần chạy mới
vẫn báo **Startup failure** do Billing, chủ repository cần kiểm tra **Billing & Licensing**.
