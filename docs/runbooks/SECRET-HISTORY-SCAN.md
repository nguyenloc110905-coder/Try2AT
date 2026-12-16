# Báo cáo: Rà lịch sử Git tìm secret đã lỡ commit (`REP-034`)

## 1. Phạm vi

Quét toàn bộ lịch sử Git của repo (`git log --all`, mọi branch cục bộ, không
chỉ `HEAD` hay trạng thái hiện tại). Tại thời điểm chạy: 215 commit, phủ mọi
nhánh task song song (mô hình một task một nhánh).

## 2. Phương pháp

Không cài thêm công cụ ngoài (môi trường chạy không có mạng ra ngoài lúc rà
soát). Dùng `git log --all -p -G'<mẫu>'` để chỉ lấy ra các commit có dòng thêm
hoặc xoá khớp mẫu — đỡ phải đọc toàn bộ diff của 215 commit bằng mắt.

Đã quét:

- Tên file từng được thêm vào repo ở bất kỳ commit nào (kể cả file đã xoá sau
  đó): `.env`, `.env.local`, `*.pem`, `*.key`, `*.pfx`, `*.p12`, `id_rsa`,
  `id_ed25519`, `.npmrc`, `.netrc`, `*credentials*`, `*service-account*`,
  `*firebase-adminsdk*`, `*keystore*`.
- Nội dung diff khớp các mẫu: `MASTER_SECRET=`, `LAB_SECRET=`, `INVITES=`,
  `GOOGLE_APPLICATION_CREDENTIALS=`, khối `BEGIN ... PRIVATE KEY`, khoá AWS
  (`AKIA`/`ASIA`), token GitHub (`ghp_`/`gho_`/`github_pat_`), token Slack
  (`xoxb-`…), khoá API Google/Firebase (`AIza`), khoá Stripe (`sk_live_`/
  `sk_test_`), trường `"private_key"`/`service_account` trong JSON, và
  `password[:=]` kèm giá trị chuỗi.

## 3. Kết quả

Không có secret thật nào trong lịch sử.

Mọi khớp mẫu đều thuộc một trong các nhóm vô hại sau:

- Placeholder trong `.env.example` (`change-me-to-64-hex-chars`,
  `demo-1:u_demo1:Demo Một,…`) — giá trị mẫu, không dùng được.
- Dữ liệu test cố định trong unit/e2e test (`alice123`, `secret123`,
  `password: 'sai'`) — tài khoản giả lập trên Firebase Auth emulator hoặc bộ
  nhớ test, không tồn tại ở môi trường thật.
- Chuỗi mẫu bên trong chính công cụ quét secret (nhánh `chore/REP-035-secret-
scan`, file `cli/secret-scan.ts`): định nghĩa regex và chuỗi giả
  (`'AKIA' + 'ABCDEFGHIJKLMNOP'`) dùng để test công cụ tự nhận diện đúng mẫu —
  không phải khoá thật, và bị tách làm hai nửa chuỗi để không tự kích hoạt máy
  quét khác.
- Tài liệu (`docs/ENV.md`, `docs/INVARIANTS.md`) nhắc tên biến môi trường, path
  (`/run/secrets/firebase.json`), không kèm giá trị secret.

Không có file `.env`, `.env.local`, hay service account JSON nào từng được
`git add` ở bất kỳ commit nào, kể cả những commit đã bị ghi đè hay file đã xoá
sau đó.

## 4. Kết luận

Không phát hiện secret đã lỡ commit → **không cần xoay secret nào**. Giữ
nguyên `MASTER_SECRET`, `INVITES`, mọi key Firebase hiện có.

## 5. Nếu lần quét sau có phát hiện

Theo đúng thứ tự trong [SECRET-LEAK.md](SECRET-LEAK.md): xoay secret trước,
dọn lịch sử Git bằng `git filter-repo` sau. Không đảo thứ tự.

## 6. Tái chạy

Lặp lại phương pháp ở mục 2 trước khi phát hành repo công khai, hoặc định kỳ
sau mỗi vài tháng. Khi `REP-035` (quét secret trong pre-commit) đã merge vào
nhánh chính, ưu tiên chạy công cụ đó trên toàn bộ lịch sử thay vì lặp tay các
lệnh `git log -G` ở trên.
