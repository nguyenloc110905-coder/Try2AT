# BACKLOG-FULL.md — Backlog chi tiết

> Nền tảng thực hành bảo mật web. Tên: **Try2AT**.
>
> Bản chi tiết của `BACKLOG.md`. Mỗi task ở độ mịn 2–4 tiếng, có mô tả và điều
> kiện xong. Đây là bản dùng để giao việc thật và ước lượng.
>
> **Đợt 1 — topic 01 đến 11 (phần portal).** Topic 12–32 ở đợt sau.

---

## Cách đọc

```
- [ ] **REP-003** · Tiêu đề · `BE` `S` ⟵ REP-001
  Mô tả việc phải làm, đủ để người nhận không phải hỏi lại.
  *Xong khi:* điều kiện kiểm chứng được.
```

**Vai trò:** `FE` frontend · `BE` backend · `INFRA` hạ tầng · `SEC` bảo mật ·
`CONTENT` nội dung · `QA` kiểm thử · `DESIGN` thiết kế · `PM` điều phối

**Cỡ:** `XS` dưới 1 tiếng · `S` 1–3 tiếng · `M` nửa ngày đến 1 ngày ·
`L` 2–3 ngày

**Quy ước:** task không ghi phụ thuộc là nhận được ngay. Mã task không đổi sau
khi đã phát hành, kể cả khi task bị huỷ — đánh dấu huỷ chứ không tái sử dụng mã.

---

## 01 · Repo, chuẩn code, công cụ — `REP` (55 task)

### 1.1 Dựng khung workspace

- [ ] **REP-001** · Chọn trình quản lý gói và phiên bản Node · `BE` `S`
  So sánh npm workspaces, pnpm, yarn theo tiêu chí: tốc độ cài, hỗ trợ
  workspace, bộ nhớ đệm trong CI. Ghi lựa chọn và lý do vào sổ quyết định.
  *Xong khi:* có một trang ghi quyết định, `.nvmrc` đã commit.

- [ ] **REP-002** · Khởi tạo workspace gốc · `BE` `S` ⟵ REP-001
  Tạo `package.json` gốc khai báo workspace, khoá phiên bản trình quản lý gói.
  *Xong khi:* cài phụ thuộc từ gốc chạy được, không cảnh báo.

- [ ] **REP-003** · Tạo `apps/portal` · `BE` `M` ⟵ REP-002
  Khởi tạo Next.js App Router + TypeScript. Xoá sạch mã mẫu mặc định.
  *Xong khi:* chạy dev lên được trang trắng có tiêu đề đúng.

- [ ] **REP-004** · Tạo `apps/lab-shop` rỗng · `BE` `S` ⟵ REP-002
  Khung app Node/TS, mới chỉ có server khởi động và một route sức khoẻ.
  *Xong khi:* chạy được, trả 200 ở `/healthz`.

- [ ] **REP-005** · Tạo `apps/orchestrator` rỗng · `BE` `S` ⟵ REP-002
  Khung dịch vụ Node/TS, chưa có logic Docker.
  *Xong khi:* chạy được, trả 200 ở `/healthz`.

- [ ] **REP-006** · Tạo `packages/lab-contract` · `BE` `S` ⟵ REP-002
  Package chứa schema `lab.yaml` và kiểu dùng chung giữa portal và công cụ.
  *Xong khi:* portal import được một kiểu từ package này.

- [ ] **REP-007** · Tạo `packages/shared` · `BE` `S` ⟵ REP-002
  Hằng số, kiểu, hàm tiện ích dùng chung. Không chứa gì phụ thuộc runtime cụ thể.
  *Xong khi:* có ít nhất một hàm được dùng ở hai app khác nhau.

- [ ] **REP-008** · Tạo `labs/` và `infra/` · `BE` `XS` ⟵ REP-002
  Hai thư mục kèm README một đoạn giải thích chúng chứa gì.
  *Xong khi:* thư mục tồn tại trong git, không rỗng.

- [ ] **REP-009** · Tài liệu cấu trúc thư mục · `DOC` `S` ⟵ REP-008
  Một trang giải thích mỗi thư mục chứa gì và cái gì **không** được để vào đó.
  *Xong khi:* người mới đọc xong biết đặt file mới vào đâu.

### 1.2 TypeScript

- [ ] **REP-010** · `tsconfig` gốc với `strict: true` · `BE` `S` ⟵ REP-002
  Bật đầy đủ nhóm strict. Không tắt `noImplicitAny`.
  *Xong khi:* file tồn tại và các package kế thừa được.

- [ ] **REP-011** · `tsconfig` cho từng package · `BE` `S` ⟵ REP-010
  Mỗi package kế thừa cấu hình gốc, chỉ ghi đè thứ thật sự khác.
  *Xong khi:* không package nào lặp lại tuỳ chọn đã có ở gốc.

- [ ] **REP-012** · Đường dẫn import tuyệt đối · `BE` `S` ⟵ REP-011
  Cấu hình alias thống nhất giữa các app, tránh `../../..`.
  *Xong khi:* không còn import đi lên quá hai cấp trong toàn repo.

- [ ] **REP-013** · Bật `noUncheckedIndexedAccess` · `BE` `M` ⟵ REP-010
  Sửa hết lỗi phát sinh thay vì tắt luật. Đây là tuỳ chọn hay bị bỏ qua nhưng
  bắt được nhiều lỗi truy cập mảng.
  *Xong khi:* typecheck xanh với tuỳ chọn bật.

- [ ] **REP-014** · Script typecheck toàn workspace · `BE` `S` ⟵ REP-011
  Một lệnh chạy typecheck cho mọi package, dừng ở lỗi đầu tiên.
  *Xong khi:* chạy được từ thư mục gốc.

- [ ] **REP-015** · Kiểm tra phụ thuộc vòng · `BE` `S` ⟵ REP-014
  Thêm công cụ phát hiện import vòng, chạy trong script kiểm tra.
  *Xong khi:* báo lỗi khi cố tình tạo một vòng để thử.

### 1.3 Lint và định dạng

- [ ] **REP-016** · Cấu hình ESLint gốc · `BE` `M` ⟵ REP-010
  Bộ luật chung cho mọi package, tích hợp luật TypeScript.
  *Xong khi:* lint chạy sạch trên repo hiện tại.

- [ ] **REP-017** · Luật ESLint cho React và Next · `FE` `S` ⟵ REP-016
  Thêm bộ luật hooks và Next, bật luật về key và dependency array.
  *Xong khi:* lint bắt được một lỗi hooks cố tình tạo ra.

- [ ] **REP-018** · Luật cấm import module chỉ-server vào client · `SEC` `M` ⟵ REP-016
  Đánh dấu thư mục server-only, viết luật chặn import từ component client.
  Đây là hàng rào bảo vệ `MASTER_SECRET` và Admin SDK.
  *Xong khi:* cố import module server vào một component client → lint đỏ.

- [ ] **REP-019** · Luật cấm truy vấn cơ sở dữ liệu ngoài lớp repository · `SEC` `M` ⟵ REP-016
  Chuẩn bị sẵn cho topic 13. Chặn import client cơ sở dữ liệu thô ngoài thư mục
  repository.
  *Xong khi:* luật đã viết, có test cố tình vi phạm và bị bắt.

- [ ] **REP-020** · Ngưỡng độ phức tạp · `BE` `S` ⟵ REP-016
  Bật luật giới hạn độ phức tạp vòng và độ dài hàm, đặt ngưỡng thoải mái trước,
  siết dần.
  *Xong khi:* ngưỡng đã đặt, không có vi phạm tồn đọng.

- [ ] **REP-021** · Prettier và `.editorconfig` · `BE` `S`
  Thống nhất thụt lề, dấu nháy, ký tự xuống dòng. Tắt luật định dạng của ESLint
  để hai công cụ không đánh nhau.
  *Xong khi:* định dạng lại toàn repo cho kết quả ổn định ở lần chạy thứ hai.

- [ ] **REP-022** · Script định dạng và kiểm tra định dạng · `BE` `XS` ⟵ REP-021
  Hai lệnh: một lệnh sửa, một lệnh chỉ kiểm tra cho CI.
  *Xong khi:* lệnh kiểm tra trả mã lỗi khác 0 khi có file chưa định dạng.

### 1.4 Hook và quy ước git

- [ ] **REP-023** · Cài pre-commit hook · `BE` `S` ⟵ REP-022
  *Xong khi:* commit có lỗi lint bị chặn tại máy, không cần đợi CI.

- [ ] **REP-024** · Chỉ kiểm file đã thay đổi trong hook · `BE` `S` ⟵ REP-023
  Hook chạy toàn repo sẽ chậm và người ta sẽ bỏ qua nó.
  *Xong khi:* commit một file mất dưới mười giây.

- [ ] **REP-025** · Quy ước thông điệp commit · `PM` `S`
  Chọn một quy ước, viết năm ví dụ đúng và năm ví dụ sai.
  *Xong khi:* quy ước nằm trong `CONTRIBUTING`.

- [ ] **REP-026** · Hook kiểm thông điệp commit · `BE` `S` ⟵ REP-025
  *Xong khi:* commit sai quy ước bị chặn, báo rõ sai chỗ nào.

- [ ] **REP-027** · Quy ước đặt tên nhánh · `PM` `XS` ⟵ REP-025
  *Xong khi:* quy ước đã ghi, có ví dụ.

- [ ] **REP-028** · Mẫu pull request · `PM` `S` ⟵ REP-027
  Gồm: làm gì, vì sao, đã test thế nào, có đụng nguyên tắc bất biến nào không.
  *Xong khi:* mở PR mới thấy mẫu tự điền sẵn.

- [ ] **REP-029** · Mẫu issue báo lỗi · `PM` `S`
  *Xong khi:* mẫu có đủ: bước tái hiện, kỳ vọng, thực tế, môi trường.

- [ ] **REP-030** · Mẫu issue đề xuất lab mới · `PM` `S` ⟵ REP-029
  Gồm: lớp lỗ hổng, template, module cần, chuỗi khai thác dự kiến.
  *Xong khi:* mẫu dùng được cho một đề xuất thật.

- [ ] **REP-031** · Mẫu issue đề xuất tính năng · `PM` `XS` ⟵ REP-029
  *Xong khi:* mẫu tồn tại.

- [ ] **REP-032** · File `CODEOWNERS` · `PM` `S` ⟵ REP-008
  Gắn chủ sở hữu theo topic, đặc biệt cho thư mục của `TEN` và `ISO`.
  *Xong khi:* PR chạm thư mục đó tự động gắn người review.

### 1.5 Secret và biến môi trường

- [ ] **REP-033** · `.gitignore` đầy đủ · `SEC` `S`
  Bao gồm mọi dạng file môi trường, khoá, chứng chỉ, thư mục build.
  *Xong khi:* tạo thử một file `.env.local` và nó không xuất hiện trong git.

- [ ] **REP-034** · Rà lịch sử git tìm secret đã lỡ commit · `SEC` `M` ⟵ REP-033
  Quét toàn bộ lịch sử, không chỉ trạng thái hiện tại.
  *Xong khi:* có báo cáo kết quả; nếu có phát hiện thì secret đã bị xoay.

- [ ] **REP-035** · Công cụ quét secret trong pre-commit · `SEC` `M` ⟵ REP-023
  *Xong khi:* cố commit một chuỗi giống khoá riêng → bị chặn.

- [ ] **REP-036** · Danh sách ngoại lệ cho công cụ quét · `SEC` `S` ⟵ REP-035
  Có file cố tình chứa chuỗi giống secret (dữ liệu test). Khai báo tường minh.
  *Xong khi:* không còn cảnh báo giả, và danh sách ngoại lệ có chú thích lý do.

- [ ] **REP-037** · `.env.example` đầy đủ · `BE` `S`
  Liệt kê mọi biến, đánh dấu biến nào là secret, biến nào công khai.
  *Xong khi:* mỗi biến có một dòng chú thích nói nó dùng làm gì.

- [ ] **REP-038** · Kiểm tra biến môi trường lúc khởi động · `BE` `M` ⟵ REP-037
  App từ chối khởi động nếu thiếu biến bắt buộc, báo rõ thiếu biến nào.
  *Xong khi:* xoá một biến → app không chạy và thông báo nêu đúng tên biến.

- [ ] **REP-039** · Phân tách biến công khai và biến bí mật trong mã · `SEC` `M` ⟵ REP-038
  Biến công khai có tiền tố rõ ràng, biến bí mật chỉ đọc được ở server.
  *Xong khi:* đọc biến bí mật từ code client → lỗi lúc build, không phải lúc chạy.

- [ ] **REP-040** · Tài liệu biến môi trường · `DOC` `S` ⟵ REP-037
  *Xong khi:* bảng liệt kê: tên, dùng ở đâu, lấy giá trị từ đâu, ai cấp.

### 1.6 Script và trải nghiệm người phát triển

- [ ] **REP-041** · Script chạy mọi app cùng lúc · `BE` `M` ⟵ REP-005
  Một lệnh khởi động portal, lab-shop, orchestrator và emulator.
  *Xong khi:* người mới chạy một lệnh là có môi trường đầy đủ.

- [ ] **REP-042** · Script test toàn workspace · `QA` `S` ⟵ REP-014
  *Xong khi:* chạy được từ gốc, gom kết quả của mọi package.

- [ ] **REP-043** · Script dọn sản phẩm build · `BE` `XS` ⟵ REP-041
  *Xong khi:* xoá sạch, lần chạy sau vẫn build được.

- [ ] **REP-044** · Khoá phiên bản phụ thuộc · `BE` `S` ⟵ REP-002
  Commit file khoá, cấu hình cài đặt theo khoá trong CI.
  *Xong khi:* cài hai lần ở hai máy cho cùng cây phụ thuộc.

- [ ] **REP-045** · Đề xuất tiện ích mở rộng cho trình soạn thảo · `BE` `XS` ⟵ REP-021
  *Xong khi:* mở repo thì trình soạn thảo gợi ý cài đúng bộ.

- [ ] **REP-046** · Cấu hình gỡ lỗi cho portal và orchestrator · `BE` `S` ⟵ REP-041
  *Xong khi:* đặt điểm dừng trong code server và dừng được thật.

- [ ] **REP-047** · Script phân tích kích thước bundle · `FE` `S` ⟵ REP-003
  *Xong khi:* chạy ra báo cáo, biết package nào nặng nhất.

- [ ] **REP-048** · Ngưỡng cảnh báo kích thước bundle · `FE` `S` ⟵ REP-047
  *Xong khi:* vượt ngưỡng thì cảnh báo, chưa cần chặn.

### 1.7 Quy ước và tài liệu nền

- [ ] **REP-049** · Quy ước đặt tên file và thư mục · `PM` `S` ⟵ REP-009
  *Xong khi:* quy ước đã ghi, repo hiện tại tuân thủ.

- [ ] **REP-050** · Quy ước đặt tên biến, hàm, kiểu · `PM` `S` ⟵ REP-049
  Gồm cả quy ước cho tên tiếng Việt trong nội dung và tên tiếng Anh trong mã.
  *Xong khi:* quy ước đã ghi, có ví dụ cho từng loại.

- [ ] **REP-051** · README gốc · `DOC` `M` ⟵ REP-041
  Dự án là gì, chạy cục bộ thế nào, đọc gì trước, liên hệ ai.
  *Xong khi:* người mới làm theo README là chạy được, không phải hỏi ai.

- [ ] **REP-052** · Khung `CONTRIBUTING.md` · `PM` `M` ⟵ REP-028
  *Xong khi:* có đủ mục: quy trình, quy ước, cách chạy test, cách gửi PR.

- [ ] **REP-053** · Chọn và thêm giấy phép · `PM` `S`
  *Xong khi:* file `LICENSE` tồn tại, lựa chọn có ghi lý do.

- [ ] **REP-054** · Thư mục `docs/` và mục lục · `DOC` `S` ⟵ REP-009
  *Xong khi:* mọi tài liệu có một chỗ, có mục lục dẫn tới từng trang.

- [ ] **REP-055** · Rà soát khép kín: clone mới · `QA` `M` ⟵ REP-051
  Trên một máy sạch, clone và làm theo README từ đầu.
  *Xong khi:* chạy được mà không cần bước nào không ghi trong README.

---

## 02 · Hạ tầng và triển khai — `INF` (70 task)

### 2.1 Firebase

- [ ] **INF-001** · Tạo Firebase project cho môi trường dev · `INFRA` `S`
  *Xong khi:* project tồn tại, đã bật Firestore và Auth.

- [ ] **INF-002** · Tạo Firebase project cho môi trường prod · `INFRA` `S` ⟵ INF-001
  Tách hoàn toàn, không dùng chung database.
  *Xong khi:* project tồn tại, cấu hình giống dev.

- [ ] **INF-003** · Chọn vùng đặt Firestore · `INFRA` `S` ⟵ INF-001
  Vùng không đổi được sau khi tạo. Chọn vùng gần người học nhất.
  *Xong khi:* vùng đã chọn, lý do ghi vào sổ quyết định.

- [ ] **INF-004** · Tạo service account riêng cho từng môi trường · `SEC` `S` ⟵ INF-002
  *Xong khi:* hai khoá riêng, không dùng chung.

- [ ] **INF-005** · Cắt quyền service account xuống mức tối thiểu · `SEC` `M` ⟵ INF-004
  Mặc định service account có nhiều quyền hơn cần. Rà và cắt.
  *Xong khi:* danh sách quyền đã ghi lại, app vẫn chạy đủ chức năng.

- [ ] **INF-006** · Nạp service account qua biến môi trường · `SEC` `S` ⟵ INF-004
  Không commit file khoá, không để trong image.
  *Xong khi:* xoá file khoá khỏi máy, app vẫn chạy nhờ biến môi trường.

- [ ] **INF-007** · Cấu hình Firebase CLI cho hai môi trường · `INFRA` `S` ⟵ INF-002
  *Xong khi:* đổi môi trường bằng một tham số, không sửa file cấu hình.

- [ ] **INF-008** · Dựng Firebase emulator cục bộ · `BE` `M` ⟵ INF-007
  Auth và Firestore. Đây là nền để test security rules.
  *Xong khi:* chạy một lệnh là có emulator, portal nối vào được.

- [ ] **INF-009** · Dữ liệu seed cho emulator · `BE` `M` ⟵ INF-008
  Vài tài khoản mẫu và vài lab mẫu, dựng lại được từ đầu.
  *Xong khi:* khởi động emulator là có sẵn dữ liệu để bấm thử.

- [ ] **INF-010** · Chặn dev ghi nhầm vào prod · `SEC` `M` ⟵ INF-007
  Kiểm tra lúc khởi động: môi trường dev mà trỏ vào project prod thì dừng.
  *Xong khi:* cố tình trỏ sai → app từ chối khởi động.

### 2.2 Triển khai portal

- [ ] **INF-011** · Cấu hình Firebase Hosting cho portal · `INFRA` `M` ⟵ INF-002
  *Xong khi:* triển khai thủ công lên được, trang mở được qua URL.

- [ ] **INF-012** · Gắn tên miền tuỳ chỉnh cho portal · `INFRA` `S` ⟵ INF-011
  *Xong khi:* portal mở được qua domain riêng, TLS hợp lệ.

- [ ] **INF-013** · Triển khai tự động khi đẩy nhánh chính · `INFRA` `M` ⟵ INF-011
  *Xong khi:* đẩy một commit nhỏ, mười phút sau thấy trên live, không thao tác tay.

- [ ] **INF-014** · Bản xem trước cho mỗi pull request · `INFRA` `M` ⟵ INF-013
  *Xong khi:* mở PR là có URL riêng, đóng PR thì URL thu hồi.

- [ ] **INF-015** · Chặn triển khai khi CI đỏ · `INFRA` `S` ⟵ INF-013
  *Xong khi:* làm hỏng một test, đẩy lên, và không có gì lên live.

- [ ] **INF-016** · Quy trình quay về bản trước · `INFRA` `S` ⟵ INF-013
  *Xong khi:* quay về bản trước bằng một lệnh, đã thử thật một lần.

- [ ] **INF-017** · Hiển thị phiên bản đang chạy trên portal · `BE` `S` ⟵ INF-013
  Mã commit ở chân trang hoặc trong một endpoint.
  *Xong khi:* nhìn là biết live đang chạy commit nào.

- [ ] **INF-018** · Triển khai security rules bằng lệnh · `INFRA` `S` ⟵ INF-007
  Không sửa tay trong console — sửa tay là mất đồng bộ với repo.
  *Xong khi:* rules trong repo là nguồn sự thật, triển khai bằng một lệnh.

- [ ] **INF-019** · Triển khai chỉ mục Firestore bằng lệnh · `INFRA` `S` ⟵ INF-018
  *Xong khi:* chỉ mục khai báo trong repo, triển khai tự động.

### 2.3 VPS

- [ ] **INF-020** · Chọn và thuê VPS · `INFRA` `S`
  4 GB RAM cho giai đoạn đầu. Ghi lại nhà cung cấp và cấu hình.
  *Xong khi:* máy chạy, truy cập được.

- [ ] **INF-021** · Tạo người dùng không phải root · `INFRA` `S` ⟵ INF-020
  *Xong khi:* đăng nhập bằng user thường, nâng quyền khi cần.

- [ ] **INF-022** · Chỉ cho đăng nhập bằng khoá, tắt mật khẩu · `SEC` `S` ⟵ INF-021
  *Xong khi:* thử đăng nhập bằng mật khẩu → bị từ chối.

- [ ] **INF-023** · Đổi cổng quản trị và giới hạn nguồn truy cập · `SEC` `S` ⟵ INF-022
  *Xong khi:* chỉ truy cập được từ nguồn đã cho phép.

- [ ] **INF-024** · Cài công cụ chặn đăng nhập dò mật khẩu · `SEC` `S` ⟵ INF-022
  *Xong khi:* thử sai nhiều lần → bị chặn tạm thời.

- [ ] **INF-025** · Cấu hình firewall mặc định chặn hết · `INFRA` `M` ⟵ INF-021
  Chỉ mở cổng thật sự cần. Đây là nền cho việc chặn egress của container.
  *Xong khi:* quét cổng từ ngoài chỉ thấy cổng đã mở có chủ ý.

- [ ] **INF-026** · Bật cập nhật bảo mật tự động · `INFRA` `S` ⟵ INF-021
  *Xong khi:* cập nhật tự chạy, có log kiểm tra được.

- [ ] **INF-027** · Đồng bộ thời gian hệ thống · `INFRA` `XS` ⟵ INF-021
  Lệch giờ làm log khó đối chiếu và làm hỏng kiểm tra TTL.
  *Xong khi:* giờ đúng, múi giờ đã đặt tường minh.

- [ ] **INF-028** · Cấu hình xoay log hệ thống · `INFRA` `S` ⟵ INF-021
  *Xong khi:* log không làm đầy đĩa sau một tháng.

- [ ] **INF-029** · Cài Docker và Docker Compose · `INFRA` `S` ⟵ INF-021
  *Xong khi:* chạy được container thử, user thường dùng được.

- [ ] **INF-030** · Cấu hình giới hạn log của Docker · `INFRA` `S` ⟵ INF-029
  Mặc định log container không giới hạn kích thước.
  *Xong khi:* log mỗi container có trần, tự xoay.

### 2.4 Mạng và domain

- [ ] **INF-031** · Mua domain · `PM` `S`
  *Xong khi:* domain đã về tài khoản của nhóm, không phải tài khoản cá nhân ai đó.

- [ ] **INF-032** · Cấu hình DNS cơ bản · `INFRA` `S` ⟵ INF-031
  *Xong khi:* domain gốc trỏ đúng, phân giải được từ nhiều nơi.

- [ ] **INF-033** · Bật wildcard DNS cho `*.labs.<domain>` · `INFRA` `S` ⟵ INF-032
  *Xong khi:* một tên bất kỳ dưới `labs` phân giải về VPS.

- [ ] **INF-034** · Tách domain portal và domain lab · `SEC` `S` ⟵ INF-032
  Hai domain khác nhau, không phải hai subdomain của cùng một gốc, để cookie
  không bao giờ đi nhầm.
  *Xong khi:* quyết định đã ghi, DNS đã cấu hình theo.

- [ ] **INF-035** · Cài Caddy làm reverse proxy · `INFRA` `M` ⟵ INF-029
  *Xong khi:* truy cập một tên thử, về đúng container.

- [ ] **INF-036** · Cấu hình TLS tự động cho wildcard · `INFRA` `M` ⟵ INF-035
  Wildcard cần xác thực qua DNS, không phải qua HTTP.
  *Xong khi:* một subdomain bất kỳ có chứng chỉ hợp lệ ngay lần đầu truy cập.

- [ ] **INF-037** · Kiểm tra mỗi subdomain là một origin riêng · `SEC` `S` ⟵ INF-036
  Đặt cookie ở subdomain A, kiểm tra subdomain B không đọc được.
  *Xong khi:* đã thử thật và ghi lại kết quả.

- [ ] **INF-038** · Đặt security header ở mức proxy · `SEC` `M` ⟵ INF-035
  Header chung cho mọi lab, không phụ thuộc app lab có đặt hay không.
  *Xong khi:* kiểm tra response của một lab thấy đủ header.

- [ ] **INF-039** · Giới hạn tần suất ở mức proxy · `SEC` `M` ⟵ INF-035
  Lớp bảo vệ thứ nhất, trước khi tới app.
  *Xong khi:* gửi dồn dập → bị chặn ở proxy, app không nhận request.

- [ ] **INF-040** · Cấu hình Caddy nằm trong repo · `INFRA` `S` ⟵ INF-036
  *Xong khi:* không còn chỉnh sửa trực tiếp trên máy.

### 2.5 Compose và cấu hình dưới dạng mã

- [ ] **INF-041** · Compose cho nền tảng: Caddy và orchestrator · `INFRA` `M` ⟵ INF-035
  *Xong khi:* một lệnh dựng được cả hai, có phụ thuộc khởi động đúng thứ tự.

- [ ] **INF-042** · Tách network của nền tảng và network của lab · `SEC` `M` ⟵ INF-041
  *Xong khi:* container lab không nằm chung network với orchestrator.

- [ ] **INF-043** · Biến môi trường cho compose, tách theo môi trường · `INFRA` `S` ⟵ INF-041
  *Xong khi:* đổi môi trường bằng file biến, không sửa compose.

- [ ] **INF-044** · Chính sách khởi động lại cho dịch vụ nền tảng · `INFRA` `S` ⟵ INF-041
  *Xong khi:* khởi động lại máy thì mọi dịch vụ tự lên.

- [ ] **INF-045** · Kiểm tra sức khoẻ cho từng dịch vụ trong compose · `INFRA` `S` ⟵ INF-044
  *Xong khi:* dịch vụ hỏng thì trạng thái phản ánh đúng, không báo xanh giả.

- [ ] **INF-046** · Toàn bộ cấu hình hạ tầng nằm trong `infra/` · `INFRA` `M` ⟵ INF-040
  Rà soát: còn thao tác tay nào chưa ghi lại không.
  *Xong khi:* danh sách thao tác tay còn lại bằng không, hoặc đã ghi vào runbook.

- [ ] **INF-047** · Runbook dựng lại máy từ đầu · `DOC` `M` ⟵ INF-046
  *Xong khi:* làm theo runbook trên máy mới, bấm giờ, dưới một tiếng.

- [ ] **INF-048** · Diễn tập dựng lại máy thật một lần · `INFRA` `L` ⟵ INF-047
  Runbook chưa thử là runbook sai.
  *Xong khi:* đã dựng lại thành công, runbook đã sửa theo chỗ vấp.

### 2.6 Sao lưu và secret

- [ ] **INF-049** · Sao lưu Firestore định kỳ · `INFRA` `M` ⟵ INF-002
  *Xong khi:* bản sao lưu tự tạo hằng ngày, kiểm tra được bản mới nhất.

- [ ] **INF-050** · Lưu bản sao lưu ở nơi khác với Firebase project · `INFRA` `M` ⟵ INF-049
  *Xong khi:* mất quyền truy cập project vẫn còn bản sao lưu.

- [ ] **INF-051** · Diễn tập khôi phục từ bản sao lưu · `INFRA` `M` ⟵ INF-050
  *Xong khi:* khôi phục vào môi trường dev thành công, đã ghi thời gian mất bao lâu.

- [ ] **INF-052** · Sinh `MASTER_SECRET` đủ mạnh · `SEC` `S`
  Sinh bằng nguồn ngẫu nhiên an toàn, không phải gõ tay.
  *Xong khi:* secret đã sinh, độ dài và nguồn ghi vào tài liệu.

- [ ] **INF-053** · Lưu `MASTER_SECRET` ngoài hệ thống · `SEC` `S` ⟵ INF-052
  Mất nó là mất toàn bộ khả năng xác nhận flag đã cấp.
  *Xong khi:* có bản lưu ngoài, ít nhất hai người tiếp cận được.

- [ ] **INF-054** · Kiểm kê toàn bộ secret · `SEC` `M` ⟵ INF-053
  Bảng: secret nào, ở đâu, ai chạm được, xoay thế nào, lần xoay gần nhất.
  *Xong khi:* bảng đầy đủ, không còn secret nào không có trong bảng.

- [ ] **INF-055** · Quy trình xoay secret · `SEC` `M` ⟵ INF-054
  Gồm cả hệ quả: xoay `MASTER_SECRET` thì flag cũ không còn xác nhận được.
  *Xong khi:* quy trình ghi vào runbook, đã thử xoay một secret ít rủi ro.

- [ ] **INF-056** · Phân quyền truy cập hạ tầng theo người · `SEC` `M` ⟵ INF-021
  *Xong khi:* mỗi người một tài khoản riêng, không dùng chung một khoá.

- [ ] **INF-057** · Quy trình thu hồi quyền khi một người rời nhóm · `SEC` `S` ⟵ INF-056
  *Xong khi:* danh sách việc phải làm đã ghi, đủ cả Firebase, VPS, domain, repo.

### 2.7 Chi phí và giám sát hạ tầng

- [ ] **INF-058** · Đặt cảnh báo chi phí Firebase · `INFRA` `S` ⟵ INF-002
  *Xong khi:* vượt ngưỡng thì có thông báo tới người vận hành.

- [ ] **INF-059** · Đặt trần chi tiêu nếu nền tảng hỗ trợ · `INFRA` `S` ⟵ INF-058
  *Xong khi:* trần đã đặt, biết rõ điều gì xảy ra khi chạm trần.

- [ ] **INF-060** · Theo dõi tài nguyên VPS · `INFRA` `M` ⟵ INF-021
  CPU, RAM, đĩa, số container đang chạy.
  *Xong khi:* xem được số liệu hiện tại và xu hướng bảy ngày.

- [ ] **INF-061** · Cảnh báo khi sắp hết đĩa · `INFRA` `S` ⟵ INF-060
  *Xong khi:* giả lập đầy đĩa → nhận được cảnh báo.

- [ ] **INF-062** · Cảnh báo khi sắp hết RAM · `INFRA` `S` ⟵ INF-060
  *Xong khi:* giả lập cạn RAM → nhận được cảnh báo.

- [ ] **INF-063** · Bảng theo dõi tài nguyên · `INFRA` `M` ⟵ INF-060
  *Xong khi:* một trang xem được mọi số liệu quan trọng.

- [ ] **INF-064** · Ghi lại chi phí thực tế hằng tháng · `PM` `XS` ⟵ INF-058
  *Xong khi:* có bảng theo tháng để so với dự toán.

### 2.8 Môi trường tạm cho kiểm thử

- [ ] **INF-065** · Môi trường tạm dựng theo yêu cầu cho CI · `INFRA` `L` ⟵ INF-041
  Dùng để chạy bộ kiểm lab mà không đụng môi trường thật.
  *Xong khi:* CI dựng được môi trường và huỷ sạch sau khi chạy.

- [ ] **INF-066** · Dọn sạch môi trường tạm kể cả khi CI thất bại · `INFRA` `M` ⟵ INF-065
  *Xong khi:* cố tình làm CI lỗi giữa chừng, không container nào sót lại.

- [ ] **INF-067** · Giới hạn tài nguyên cho môi trường tạm · `INFRA` `S` ⟵ INF-065
  *Xong khi:* môi trường tạm không làm chậm dịch vụ đang chạy thật.

- [ ] **INF-068** · Tách dữ liệu môi trường tạm khỏi dữ liệu thật · `SEC` `M` ⟵ INF-065
  *Xong khi:* môi trường tạm không có credential nào của prod.

- [ ] **INF-069** · Cân nhắc runner tự dựng trên VPS · `INFRA` `M` ⟵ INF-065
  Chỉ làm khi chạm trần gói CI miễn phí. Ghi lại đánh đổi về bảo mật.
  *Xong khi:* có quyết định kèm lý do, chưa cần triển khai.

- [ ] **INF-070** · Rà soát hạ tầng trước mỗi cửa giai đoạn · `INFRA` `M` ⟵ INF-046
  *Xong khi:* checklist rà soát đã viết và chạy một lượt.

---

## 03 · Xác thực và phân quyền — `AUT` (60 task)

### 3.1 Nền xác thực

- [ ] **AUT-001** · Chọn phương thức đăng nhập duy nhất · `PM` `S` ⟵ INF-001
  Nhóm chỉ-mời thì email và mật khẩu là đủ. Thêm nhà cung cấp bên ngoài làm
  tăng bề mặt mà không thêm giá trị.
  *Xong khi:* quyết định ghi vào sổ, kèm lý do không dùng các phương thức khác.

- [ ] **AUT-002** · Bật Firebase Auth với phương thức đã chọn · `BE` `S` ⟵ AUT-001
  *Xong khi:* tạo được một tài khoản thử từ console.

- [ ] **AUT-003** · Tắt mọi phương thức đăng nhập không dùng · `SEC` `XS` ⟵ AUT-002
  *Xong khi:* console chỉ còn bật đúng một phương thức.

- [ ] **AUT-004** · Cấu hình SDK client, tách biến theo môi trường · `FE` `S` ⟵ AUT-002
  *Xong khi:* chạy dev nối vào emulator, chạy prod nối vào project thật.

- [ ] **AUT-005** · Đặt chính sách mật khẩu tối thiểu · `SEC` `S` ⟵ AUT-002
  *Xong khi:* mật khẩu quá ngắn bị từ chối, thông báo nói rõ yêu cầu.

- [ ] **AUT-006** · Bật chặn đăng nhập dò mật khẩu ở mức Firebase · `SEC` `S` ⟵ AUT-002
  *Xong khi:* thử sai liên tục → bị chặn tạm thời.

- [ ] **AUT-007** · Tắt tự đăng ký từ phía client · `SEC` `M` ⟵ AUT-002
  Nền tảng chỉ-mời. Không được tạo tài khoản bằng SDK client.
  *Xong khi:* gọi hàm tạo tài khoản từ client → bị từ chối.

### 3.2 Giao diện đăng nhập

- [ ] **AUT-008** · Dựng trang đăng nhập · `FE` `M` ⟵ AUT-004
  *Xong khi:* nhập đúng thì vào được, nhập sai thì báo lỗi.

- [ ] **AUT-009** · Trạng thái đang xử lý khi bấm đăng nhập · `FE` `S` ⟵ AUT-008
  Chặn bấm hai lần.
  *Xong khi:* bấm liên tục không tạo nhiều yêu cầu.

- [ ] **AUT-010** · Thông báo lỗi đăng nhập viết cho người · `FE` `S` ⟵ AUT-008
  Không hiện mã lỗi thô của SDK.
  *Xong khi:* mọi nhánh lỗi có câu tiếng Việt rõ nghĩa.

- [ ] **AUT-011** · Không tiết lộ email có tồn tại hay không · `SEC` `S` ⟵ AUT-010
  Sai email và sai mật khẩu phải cho cùng một thông báo.
  *Xong khi:* hai trường hợp cho phản hồi giống hệt, kể cả thời gian trả lời.

- [ ] **AUT-012** · Kiểm tra định dạng đầu vào phía client · `FE` `S` ⟵ AUT-008
  *Xong khi:* email sai định dạng báo ngay, không gọi mạng.

- [ ] **AUT-013** · Hỗ trợ trình quản lý mật khẩu · `FE` `S` ⟵ AUT-008
  Đặt đúng thuộc tính tự điền cho ô email và mật khẩu.
  *Xong khi:* trình quản lý mật khẩu điền và lưu được.

- [ ] **AUT-014** · Nút hiện và ẩn mật khẩu · `FE` `XS` ⟵ AUT-008
  *Xong khi:* bấm chuyển được, có nhãn cho trình đọc màn hình.

- [ ] **AUT-015** · Chuyển hướng về trang người dùng định vào trước đó · `FE` `M` ⟵ AUT-008
  Vào thẳng một lab khi chưa đăng nhập thì sau khi đăng nhập phải về đúng lab đó.
  *Xong khi:* thử với ba đường dẫn khác nhau đều về đúng chỗ.

- [ ] **AUT-016** · Chặn chuyển hướng tới địa chỉ bên ngoài · `SEC` `M` ⟵ AUT-015
  Tham số chuyển hướng là chỗ kinh điển để chèn địa chỉ lạ.
  *Xong khi:* truyền địa chỉ ngoài vào tham số → bị bỏ qua, về trang mặc định.

- [ ] **AUT-017** · Trang đăng nhập chạy đúng trên màn hình hẹp · `FE` `S` ⟵ AUT-008
  *Xong khi:* kiểm trên máy thật, bàn phím ảo không che ô nhập.

### 3.3 Phiên và token

- [ ] **AUT-018** · Giữ phiên qua lần tải lại trang · `FE` `S` ⟵ AUT-008
  *Xong khi:* tải lại trang không phải đăng nhập lại.

- [ ] **AUT-019** · Helper server xác minh ID token · `BE` `M` ⟵ AUT-002
  Một hàm duy nhất, mọi route dùng chung. Không lặp logic xác thực.
  *Xong khi:* có hàm, có test cho token hợp lệ, hỏng, hết hạn.

- [ ] **AUT-020** · Helper `requireUser()` cho server route · `BE` `S` ⟵ AUT-019
  *Xong khi:* route không có token → 401 trước khi chạm logic nghiệp vụ.

- [ ] **AUT-021** · Trả 401 đúng chuẩn cho token thiếu hoặc hỏng · `BE` `S` ⟵ AUT-020
  *Xong khi:* ba trường hợp thiếu, sai định dạng, chữ ký sai đều trả 401.

- [ ] **AUT-022** · Client tự làm mới token khi hết hạn và thử lại một lần · `FE` `M` ⟵ AUT-021
  Thử lại đúng một lần, tránh vòng lặp vô tận.
  *Xong khi:* để token hết hạn rồi thao tác, người dùng không thấy lỗi.

- [ ] **AUT-023** · Đăng xuất xoá sạch trạng thái client · `FE` `S` ⟵ AUT-018
  Không còn dữ liệu người dùng trong bộ nhớ hay bộ nhớ trình duyệt.
  *Xong khi:* đăng xuất rồi bấm nút lùi không thấy lại dữ liệu cũ.

- [ ] **AUT-024** · Đăng xuất khỏi mọi thiết bị · `BE` `M` ⟵ AUT-023
  *Xong khi:* thu hồi token, phiên trên thiết bị khác hết hiệu lực.

- [ ] **AUT-025** · Thuộc tính cookie đúng chuẩn nếu dùng cookie phiên · `SEC` `M` ⟵ AUT-018
  *Xong khi:* kiểm tra thấy đủ cờ bảo mật, không gửi sang domain khác.

- [ ] **AUT-026** · Đặt thời hạn phiên hợp lý · `SEC` `S` ⟵ AUT-018
  Đủ dài để không phiền khi làm lab, đủ ngắn để máy chung không rủi ro.
  *Xong khi:* thời hạn đã chọn và ghi lý do.

- [ ] **AUT-027** · Middleware chặn trang cần đăng nhập · `FE` `M` ⟵ AUT-020
  *Xong khi:* vào trang cần đăng nhập khi chưa đăng nhập → về `/login`.

- [ ] **AUT-028** · Tránh nháy nội dung trước khi middleware chạy · `FE` `M` ⟵ AUT-027
  *Xong khi:* không thấy nội dung riêng tư hiện thoáng rồi biến mất.

### 3.4 Vai trò và phân quyền

- [ ] **AUT-029** · Định nghĩa tập vai trò · `PM` `S`
  Hai vai trò: `student`, `admin`. Ghi rõ mỗi vai trò làm được gì.
  *Xong khi:* bảng quyền đã viết, không có vai trò thứ ba "để dành".

- [ ] **AUT-030** · Đặt vai trò bằng custom claims qua Admin SDK · `BE` `M` ⟵ AUT-029
  Không bao giờ lưu vai trò thành field client ghi được.
  *Xong khi:* đặt được claim, đọc lại từ token thấy đúng.

- [ ] **AUT-031** · Script CLI đặt và gỡ vai trò · `BE` `S` ⟵ AUT-030
  *Xong khi:* chạy một lệnh với uid là đổi được vai trò.

- [ ] **AUT-032** · Xử lý độ trễ lan truyền claim · `BE` `M` ⟵ AUT-030
  Claim mới chỉ vào token ở lần cấp sau. Cần ép làm mới token.
  *Xong khi:* đổi vai trò xong, người dùng thấy hiệu lực mà không phải đăng nhập lại.

- [ ] **AUT-033** · Helper `requireRole()` cho server route · `BE` `S` ⟵ AUT-030
  *Xong khi:* route của quản trị viên gọi bằng tài khoản học viên → 403.

- [ ] **AUT-034** · Hook client đọc vai trò từ token · `FE` `S` ⟵ AUT-032
  *Xong khi:* component biết vai trò hiện tại mà không gọi thêm mạng.

- [ ] **AUT-035** · Ẩn mục điều hướng của quản trị viên với học viên · `FE` `S` ⟵ AUT-034
  Đây là tiện lợi, không phải bảo mật. Bảo mật nằm ở `AUT-033`.
  *Xong khi:* học viên không thấy mục quản trị trên thanh điều hướng.

- [ ] **AUT-036** · Test: gọi thẳng API quản trị bằng tài khoản học viên · `SEC` `M` ⟵ AUT-033
  Bỏ qua giao diện, gọi thẳng bằng công cụ dòng lệnh.
  *Xong khi:* mọi endpoint quản trị đều trả 403, không endpoint nào lọt.

- [ ] **AUT-037** · Test: client tự đặt claim · `SEC` `S` ⟵ AUT-030
  *Xong khi:* không có đường nào từ client đổi được vai trò.

- [ ] **AUT-038** · Test: ghi field `role` vào Firestore · `SEC` `S` ⟵ AUT-030
  Kể cả khi vai trò không lưu ở đó, vẫn phải chặn để tránh nhầm lẫn sau này.
  *Xong khi:* rules từ chối, có test tự động.

- [ ] **AUT-039** · Rà soát: không nơi nào đọc vai trò từ dữ liệu client gửi lên · `SEC` `M` ⟵ AUT-036
  *Xong khi:* đã rà toàn bộ endpoint, danh sách rà soát ghi lại.

### 3.5 Mời và quản lý tài khoản

- [ ] **AUT-040** · Thiết kế luồng mời tài khoản · `PM` `M` ⟵ AUT-007
  Ai mời được, mời bằng gì, hết hạn bao lâu, kích hoạt thế nào.
  *Xong khi:* sơ đồ luồng đã vẽ và được duyệt.

- [ ] **AUT-041** · Sinh mã mời có thời hạn · `BE` `M` ⟵ AUT-040
  Mã ngẫu nhiên đủ mạnh, dùng một lần, có hạn.
  *Xong khi:* mã dùng lại lần hai → bị từ chối.

- [ ] **AUT-042** · Gửi lời mời · `BE` `M` ⟵ AUT-041
  *Xong khi:* người được mời nhận được đường dẫn kích hoạt.

- [ ] **AUT-043** · Trang kích hoạt tài khoản từ lời mời · `FE` `M` ⟵ AUT-042
  *Xong khi:* đặt mật khẩu và vào thẳng được nền tảng.

- [ ] **AUT-044** · Tạo document `users` khi kích hoạt · `BE` `S` ⟵ AUT-043
  *Xong khi:* có bản ghi, lưu ai mời và thời điểm.

- [ ] **AUT-045** · Đặt vai trò mặc định `student` khi kích hoạt · `BE` `S` ⟵ AUT-044
  *Xong khi:* tài khoản mới không có quyền quản trị.

- [ ] **AUT-046** · Thu hồi lời mời chưa dùng · `BE` `S` ⟵ AUT-041
  *Xong khi:* thu hồi xong thì mã không kích hoạt được nữa.

- [ ] **AUT-047** · Danh sách lời mời đang chờ · `FE` `S` ⟵ AUT-046
  *Xong khi:* thấy ai được mời, mời lúc nào, còn hiệu lực không.

- [ ] **AUT-048** · Giới hạn số lời mời mỗi người · `SEC` `S` ⟵ AUT-042
  *Xong khi:* vượt giới hạn → bị từ chối.

- [ ] **AUT-049** · Vô hiệu hoá tài khoản · `BE` `M` ⟵ AUT-024
  *Xong khi:* tài khoản bị vô hiệu không đăng nhập được, phiên đang mở bị thu hồi.

- [ ] **AUT-050** · Kích hoạt lại tài khoản đã vô hiệu · `BE` `S` ⟵ AUT-049
  *Xong khi:* đăng nhập lại được, tiến độ cũ còn nguyên.

- [ ] **AUT-051** · Xoá tài khoản và dữ liệu liên quan · `BE` `M` ⟵ AUT-049
  Gồm cả tiến độ, ghi chú, lần nộp flag.
  *Xong khi:* xoá xong không còn bản ghi nào trỏ tới uid đó.

### 3.6 Khôi phục và bảo vệ tài khoản

- [ ] **AUT-052** · Luồng quên mật khẩu · `FE` `M` ⟵ AUT-008
  *Xong khi:* nhận được liên kết đặt lại, đặt lại thành công.

- [ ] **AUT-053** · Không tiết lộ email có tồn tại ở luồng quên mật khẩu · `SEC` `S` ⟵ AUT-052
  *Xong khi:* email tồn tại và không tồn tại cho cùng thông báo.

- [ ] **AUT-054** · Giới hạn tần suất gửi lại liên kết đặt lại · `SEC` `S` ⟵ AUT-052
  *Xong khi:* gửi dồn dập → bị chặn.

- [ ] **AUT-055** · Đổi mật khẩu trong trang hồ sơ · `FE` `M` ⟵ AUT-018
  Yêu cầu nhập mật khẩu hiện tại.
  *Xong khi:* không nhập đúng mật khẩu cũ thì không đổi được.

- [ ] **AUT-056** · Thu hồi phiên khác sau khi đổi mật khẩu · `SEC` `M` ⟵ AUT-055
  *Xong khi:* đổi mật khẩu trên máy A thì máy B bị đăng xuất.

- [ ] **AUT-057** · Thông báo cho người dùng khi có đăng nhập từ nơi lạ · `SEC` `M` ⟵ AUT-019
  Cân nhắc mức độ: có thể chỉ ghi log và cho người dùng xem lịch sử.
  *Xong khi:* người dùng xem được lịch sử đăng nhập của mình.

### 3.7 Kiểm thử phân quyền

- [ ] **AUT-058** · Bộ test tự động cho toàn bộ ma trận quyền · `QA` `L` ⟵ AUT-036
  Mỗi endpoint × mỗi vai trò × có token và không token.
  *Xong khi:* bảng kết quả đầy đủ, không ô nào bỏ trống.

- [ ] **AUT-059** · Test đầu cuối luồng đăng nhập và đăng xuất · `QA` `M` ⟵ AUT-023
  *Xong khi:* chạy trong CI, không cần thao tác tay.

- [ ] **AUT-060** · Test đầu cuối luồng mời và kích hoạt · `QA` `M` ⟵ AUT-043
  *Xong khi:* chạy trong CI từ mời tới đăng nhập được.

---

## 04 · Mô hình dữ liệu và security rules — `DAT` (55 task)

### 4.1 Thiết kế sơ đồ

- [ ] **DAT-001** · Chốt danh sách collection · `BE` `M`
  `users`, `labs`, `progress`, `submissions`, `hint_notes`, `invites`.
  *Xong khi:* danh sách đã duyệt, không collection nào "để dành dùng sau".

- [ ] **DAT-002** · Thiết kế document `users` · `BE` `S` ⟵ DAT-001
  Không có field vai trò. Chỉ thông tin hiển thị và siêu dữ liệu tạo tài khoản.
  *Xong khi:* sơ đồ ghi lại, mỗi field có lý do tồn tại.

- [ ] **DAT-003** · Thiết kế document `labs` · `BE` `S` ⟵ DAT-001
  Phản chiếu từ `lab.yaml`, không phải nguồn sự thật.
  *Xong khi:* sơ đồ khớp với schema của `lab.yaml`.

- [ ] **DAT-004** · Thiết kế document `progress` · `BE` `M` ⟵ DAT-001
  Trạng thái, thời điểm mở, thời điểm giải, mức gợi ý, số lần sai, số bước đạt.
  *Xong khi:* sơ đồ đủ cho cả lab thường và capstone.

- [ ] **DAT-005** · Dùng id ghép `uid_labId` cho `progress` · `BE` `S` ⟵ DAT-004
  Đọc thẳng không cần truy vấn, và rules viết ngắn hơn.
  *Xong khi:* quyết định ghi vào sổ, hàm sinh id đã viết.

- [ ] **DAT-006** · Thiết kế document `submissions` · `BE` `S` ⟵ DAT-001
  *Xong khi:* lưu đủ uid, labId, giá trị, đúng sai, đáng ngờ, thời điểm.

- [ ] **DAT-007** · Thiết kế document `hint_notes` · `BE` `S` ⟵ DAT-001
  *Xong khi:* lưu nội dung ghi chú và thời điểm viết.

- [ ] **DAT-008** · Thiết kế document `invites` · `BE` `S` ⟵ AUT-041
  *Xong khi:* lưu mã băm, người mời, hạn, trạng thái.

- [ ] **DAT-009** · Quyết định cái gì **không** lưu · `SEC` `M` ⟵ DAT-006
  Flag không lưu. Mật khẩu không chạm tới. Dữ liệu cá nhân thừa không thu thập.
  *Xong khi:* danh sách "không lưu" đã viết và dán vào tài liệu mô hình dữ liệu.

- [ ] **DAT-010** · Tài liệu mô hình dữ liệu · `DOC` `M` ⟵ DAT-009
  *Xong khi:* một trang có sơ đồ và giải thích từng collection.

### 4.2 Kiểu và lớp truy cập

- [ ] **DAT-011** · Kiểu TypeScript cho mọi document · `BE` `M` ⟵ DAT-010
  *Xong khi:* không chỗ nào đọc Firestore mà nhận kiểu lỏng.

- [ ] **DAT-012** · Một nơi duy nhất khai báo tên collection · `BE` `S` ⟵ DAT-011
  *Xong khi:* không còn chuỗi tên collection rải rác trong mã.

- [ ] **DAT-013** · Hàm sinh đường dẫn document · `BE` `S` ⟵ DAT-012
  *Xong khi:* không chỗ nào tự ghép chuỗi đường dẫn.

- [ ] **DAT-014** · Hàm chuyển đổi dữ liệu khi đọc và ghi · `BE` `M` ⟵ DAT-011
  Kiểm tra hình dạng dữ liệu đọc lên, không tin dữ liệu trong kho.
  *Xong khi:* document sai hình dạng bị bắt, ghi log, không làm sập trang.

- [ ] **DAT-015** · Xử lý giá trị thời gian thống nhất · `BE` `S` ⟵ DAT-014
  Chọn một dạng duy nhất cho thời điểm, dùng khắp nơi.
  *Xong khi:* không còn trộn lẫn hai dạng khác nhau.

### 4.3 Security rules

- [ ] **DAT-016** · Khung file rules và cấu trúc chung · `SEC` `M` ⟵ DAT-001
  Mặc định từ chối hết, mở dần theo từng collection.
  *Xong khi:* rules mặc định chặn mọi thứ, triển khai được.

- [ ] **DAT-017** · Rules `labs`: client chỉ đọc · `SEC` `S` ⟵ DAT-016
  *Xong khi:* đọc được, ghi bị từ chối.

- [ ] **DAT-018** · Rules `labs`: ẩn lab chưa xuất bản với học viên · `SEC` `M` ⟵ DAT-017
  *Xong khi:* học viên không đọc được document có cờ chưa xuất bản.

- [ ] **DAT-019** · Rules `progress`: chỉ đọc document của chính mình · `SEC` `M` ⟵ DAT-005
  *Xong khi:* đọc document của người khác → bị từ chối.

- [ ] **DAT-020** · Rules `progress`: cấm mọi ghi từ client · `SEC` `S` ⟵ DAT-019
  *Xong khi:* mọi thao tác tạo, sửa, xoá từ client đều bị từ chối.

- [ ] **DAT-021** · Rules `submissions`: client không đọc không ghi · `SEC` `S` ⟵ DAT-016
  *Xong khi:* cả đọc và ghi đều bị từ chối.

- [ ] **DAT-022** · Rules `users`: đọc document của mình · `SEC` `S` ⟵ DAT-002
  *Xong khi:* đọc được của mình, không đọc được của người khác.

- [ ] **DAT-023** · Rules `users`: chỉ cho ghi vài field cho phép · `SEC` `M` ⟵ DAT-022
  Danh sách trắng, không phải danh sách đen.
  *Xong khi:* ghi field ngoài danh sách → bị từ chối.

- [ ] **DAT-024** · Rules `hint_notes`: đọc của mình, ghi qua server · `SEC` `S` ⟵ DAT-007
  *Xong khi:* client ghi trực tiếp bị từ chối.

- [ ] **DAT-025** · Rules `invites`: client không chạm · `SEC` `S` ⟵ DAT-008
  *Xong khi:* đọc và ghi đều bị từ chối.

- [ ] **DAT-026** · Rules cho vai trò quản trị viên · `SEC` `M` ⟵ AUT-030
  Đọc dữ liệu toàn nhóm dựa trên claim, không dựa trên field trong kho.
  *Xong khi:* quản trị viên đọc được, học viên không.

- [ ] **DAT-027** · Rules chặn ghi document có kích thước bất thường · `SEC` `M` ⟵ DAT-023
  *Xong khi:* ghi chuỗi rất dài vào field cho phép → bị từ chối.

- [ ] **DAT-028** · Rules kiểm kiểu dữ liệu của field được ghi · `SEC` `M` ⟵ DAT-023
  *Xong khi:* ghi sai kiểu → bị từ chối.

### 4.4 Test rules

- [ ] **DAT-029** · Dựng khung test rules trên emulator · `QA` `L` ⟵ INF-008
  *Xong khi:* chạy bằng một lệnh, kết quả rõ ràng.

- [ ] **DAT-030** · Tiện ích tạo ngữ cảnh người dùng giả trong test · `QA` `M` ⟵ DAT-029
  Có uid, có claim, hoặc không đăng nhập.
  *Xong khi:* viết một case test mới mất dưới năm phút.

- [ ] **DAT-031** · Case: khách chưa đăng nhập đọc `labs` · `QA` `S` ⟵ DAT-030
  *Xong khi:* bị từ chối.

- [ ] **DAT-032** · Case: học viên đọc `labs` đã xuất bản · `QA` `S` ⟵ DAT-030
  *Xong khi:* được phép.

- [ ] **DAT-033** · Case: học viên đọc `labs` chưa xuất bản · `QA` `S` ⟵ DAT-030
  *Xong khi:* bị từ chối.

- [ ] **DAT-034** · Case: học viên ghi `labs` · `QA` `S` ⟵ DAT-030
  *Xong khi:* bị từ chối.

- [ ] **DAT-035** · Case: học viên đọc `progress` của mình · `QA` `S` ⟵ DAT-030
  *Xong khi:* được phép.

- [ ] **DAT-036** · Case: học viên đọc `progress` người khác · `QA` `S` ⟵ DAT-030
  *Xong khi:* bị từ chối.

- [ ] **DAT-037** · Case: học viên tạo `progress` của mình · `QA` `S` ⟵ DAT-030
  Trường hợp hay bị bỏ sót vì nghe có vẻ vô hại.
  *Xong khi:* bị từ chối.

- [ ] **DAT-038** · Case: học viên sửa `progress` thành đã giải · `QA` `S` ⟵ DAT-030
  Đây là đường gian lận trực tiếp nhất.
  *Xong khi:* bị từ chối.

- [ ] **DAT-039** · Case: học viên xoá `progress` của mình · `QA` `S` ⟵ DAT-030
  *Xong khi:* bị từ chối.

- [ ] **DAT-040** · Case: học viên đọc `submissions` · `QA` `S` ⟵ DAT-030
  *Xong khi:* bị từ chối.

- [ ] **DAT-041** · Case: học viên ghi `submissions` · `QA` `S` ⟵ DAT-030
  *Xong khi:* bị từ chối.

- [ ] **DAT-042** · Case: học viên ghi field ngoài danh sách trắng ở `users` · `QA` `S` ⟵ DAT-030
  *Xong khi:* bị từ chối.

- [ ] **DAT-043** · Case: học viên tự thêm field vai trò vào `users` · `QA` `S` ⟵ DAT-030
  *Xong khi:* bị từ chối.

- [ ] **DAT-044** · Case: quản trị viên đọc dữ liệu toàn nhóm · `QA` `S` ⟵ DAT-026
  *Xong khi:* được phép.

- [ ] **DAT-045** · Case: học viên giả claim quản trị viên trong token giả · `SEC` `M` ⟵ DAT-026
  *Xong khi:* token không do Firebase cấp thì bị từ chối ngay.

- [ ] **DAT-046** · Case: ghi document quá lớn · `QA` `S` ⟵ DAT-027
  *Xong khi:* bị từ chối.

- [ ] **DAT-047** · Chạy toàn bộ test rules trong CI · `INFRA` `M` ⟵ DAT-029
  *Xong khi:* CI đỏ khi một case thất bại.

### 4.5 Chỉ mục, di trú, vận hành dữ liệu

- [ ] **DAT-048** · Liệt kê truy vấn thực tế của ứng dụng · `BE` `M` ⟵ DAT-014
  *Xong khi:* bảng truy vấn đã viết, mỗi truy vấn biết dùng ở trang nào.

- [ ] **DAT-049** · Tạo chỉ mục theo truy vấn thực tế · `BE` `M` ⟵ DAT-048
  Chỉ tạo khi có truy vấn cần, không tạo trước cho vui.
  *Xong khi:* không truy vấn nào báo thiếu chỉ mục.

- [ ] **DAT-050** · Khai báo chỉ mục trong repo · `INFRA` `S` ⟵ DAT-049
  *Xong khi:* triển khai chỉ mục bằng lệnh, không bấm trong console.

- [ ] **DAT-051** · Khung script di trú dữ liệu · `BE` `M` ⟵ DAT-011
  Chạy lại nhiều lần cho cùng kết quả.
  *Xong khi:* chạy hai lần không làm hỏng dữ liệu.

- [ ] **DAT-052** · Ghi nhận script di trú đã chạy · `BE` `S` ⟵ DAT-051
  *Xong khi:* biết môi trường nào đã chạy script nào.

- [ ] **DAT-053** · Quy trình đổi sơ đồ dữ liệu · `PM` `M` ⟵ DAT-051
  *Xong khi:* quy trình ghi lại: đổi kiểu, viết di trú, cập nhật rules, cập nhật tài liệu.

- [ ] **DAT-054** · Script xoá dữ liệu quá hạn · `BE` `M` ⟵ DAT-009
  Ghi chú và lần nộp flag có thời hạn giữ.
  *Xong khi:* chạy được, có chế độ chạy thử không xoá thật.

- [ ] **DAT-055** · Script xuất toàn bộ dữ liệu của một người dùng · `BE` `M` ⟵ DAT-011
  *Xong khi:* xuất ra tệp đọc được, đủ mọi collection liên quan.

---

## 05 · API phía server của portal — `API` (60 task)

### 5.1 Nền tảng

- [ ] **API-001** · Khởi tạo Admin SDK một lần duy nhất · `BE` `M` ⟵ INF-006
  Tránh khởi tạo lại mỗi request, đặt trong module chỉ-server.
  *Xong khi:* nhiều request liên tiếp không tạo thêm kết nối.

- [ ] **API-002** · Đánh dấu thư mục chỉ-server · `SEC` `S` ⟵ API-001
  *Xong khi:* import nhầm vào client thì lỗi lúc build, không phải lúc chạy.

- [ ] **API-003** · Kiểm tra tự động Admin SDK không lọt bundle client · `SEC` `M` ⟵ API-002
  Quét sản phẩm build tìm dấu vết.
  *Xong khi:* chạy trong CI, cố tình import sai thì CI đỏ.

- [ ] **API-004** · Lớp truy cập dữ liệu tập trung · `BE` `L` ⟵ DAT-014
  Mọi ghi đi qua đây, không rải lệnh ghi khắp nơi.
  *Xong khi:* không file nào ngoài lớp này gọi thẳng lệnh ghi.

- [ ] **API-005** · Mọi hàm ghi nhận uid đã xác thực làm tham số · `SEC` `M` ⟵ API-004
  Hàm không tự đọc uid từ request, người gọi phải truyền vào sau khi xác thực.
  *Xong khi:* rà soát toàn bộ hàm ghi, không hàm nào tự lấy uid.

- [ ] **API-006** · Chuẩn hình dạng response thành công · `BE` `S`
  *Xong khi:* mọi endpoint trả cùng một khung.

- [ ] **API-007** · Chuẩn hình dạng response lỗi và bảng mã lỗi · `BE` `M` ⟵ API-006
  *Xong khi:* bảng mã lỗi đã viết, client dịch được sang câu tiếng Việt.

- [ ] **API-008** · Xử lý lỗi tập trung · `BE` `M` ⟵ API-007
  *Xong khi:* lỗi không bắt được vẫn trả đúng khung, không lộ vết ngăn xếp.

- [ ] **API-009** · Không lộ chi tiết nội bộ trong thông báo lỗi · `SEC` `S` ⟵ API-008
  *Xong khi:* gây lỗi cơ sở dữ liệu, response không chứa tên collection hay truy vấn.

- [ ] **API-010** · Kiểm tra đầu vào bằng schema cho mọi endpoint · `BE` `M` ⟵ API-007
  *Xong khi:* gửi dữ liệu sai hình dạng → 400 với mã lỗi rõ.

- [ ] **API-011** · Giới hạn kích thước thân request · `SEC` `S` ⟵ API-010
  *Xong khi:* gửi thân rất lớn → bị từ chối sớm, không đọc hết vào bộ nhớ.

- [ ] **API-012** · Hạ tầng giới hạn tần suất dùng chung · `BE` `L` ⟵ API-001
  Theo uid và theo địa chỉ mạng, cấu hình được cho từng endpoint.
  *Xong khi:* áp được cho một endpoint thử, trả 429 kèm thời gian chờ.

- [ ] **API-013** · Lưu trạng thái giới hạn tần suất bền vững · `BE` `M` ⟵ API-012
  Lưu trong bộ nhớ sẽ mất khi khởi động lại, và sai khi có nhiều phiên bản chạy.
  *Xong khi:* khởi động lại dịch vụ, giới hạn vẫn còn hiệu lực.

- [ ] **API-014** · Ghi log có cấu trúc cho mọi request · `BE` `M` ⟵ API-008
  Kèm uid, labId, thời gian xử lý, mã kết quả.
  *Xong khi:* đọc log là dựng lại được một phiên làm việc.

- [ ] **API-015** · Mã theo dõi xuyên suốt một request · `BE` `M` ⟵ API-014
  *Xong khi:* một mã duy nhất xuất hiện ở mọi dòng log của cùng request.

- [ ] **API-016** · Không ghi secret, token, flag vào log · `SEC` `M` ⟵ API-014
  *Xong khi:* có bộ lọc, và có test gửi flag vào request rồi kiểm log.

- [ ] **API-017** · Endpoint kiểm tra sức khoẻ · `BE` `XS`
  *Xong khi:* trả 200 kèm phiên bản đang chạy.

- [ ] **API-018** · Đặt thời gian chờ cho mọi lệnh gọi ra ngoài · `BE` `S` ⟵ API-004
  *Xong khi:* dịch vụ ngoài treo thì request vẫn kết thúc, không treo theo.

### 5.2 Endpoint danh sách và chi tiết lab

- [ ] **API-019** · `GET /api/labs` trả danh sách theo quyền người gọi · `BE` `M` ⟵ API-004
  *Xong khi:* học viên không thấy lab chưa xuất bản.

- [ ] **API-020** · Gộp tiến độ của người gọi vào danh sách lab · `BE` `M` ⟵ API-019
  Một lần gọi, không bắt client gọi thêm cho từng lab.
  *Xong khi:* response có trạng thái từng lab.

- [ ] **API-021** · Sắp xếp lab theo chương và thứ tự · `BE` `S` ⟵ API-019
  *Xong khi:* thứ tự ổn định, không đổi giữa các lần gọi.

- [ ] **API-022** · Tính trạng thái khoá và mở khoá của từng lab · `BE` `M` ⟵ API-020
  Lab của chương sau khoá tới khi qua capstone chương trước.
  *Xong khi:* logic đúng cho mọi trường hợp, có test.

- [ ] **API-023** · `GET /api/labs/:id` trả chi tiết · `BE` `M` ⟵ API-019
  *Xong khi:* trả đủ mô tả, trạng thái, mức gợi ý đã mở.

- [ ] **API-024** · Ẩn tags khi lab ở chế độ capstone · `SEC` `S` ⟵ API-023
  Ẩn ở server, không để client tự ẩn.
  *Xong khi:* gọi thẳng API không thấy tags.

- [ ] **API-025** · Trả 404 cho lab không tồn tại hoặc không được xem · `SEC` `S` ⟵ API-023
  Dùng 404 thay vì 403 để không tiết lộ lab đó có tồn tại.
  *Xong khi:* hai trường hợp cho cùng phản hồi.

- [ ] **API-026** · Trả 403 khi lab bị khoá do chưa qua chương trước · `BE` `S` ⟵ API-022
  Ở đây 403 là đúng, vì học viên biết lab tồn tại.
  *Xong khi:* phản hồi nói rõ cần làm gì để mở khoá.

### 5.3 Endpoint mở lab

- [ ] **API-027** · `POST /api/labs/:id/open` ghi nhận mở lab · `BE` `M` ⟵ API-023
  *Xong khi:* tạo `progress` nếu chưa có, ghi thời điểm mở lần đầu.

- [ ] **API-028** · Gọi lab Class A cấp tenant · `BE` `M` ⟵ API-027
  *Xong khi:* nhận lại URL instance và trả cho client.

- [ ] **API-029** · Gọi orchestrator dựng instance cho lab Class B · `BE` `M` ⟵ API-027
  *Xong khi:* nhận lại URL hoặc vị trí hàng đợi.

- [ ] **API-030** · Xử lý khi lab đang được dựng · `BE` `M` ⟵ API-029
  Trả trạng thái chờ, client hỏi lại.
  *Xong khi:* không treo request, client biết đang chờ.

- [ ] **API-031** · Xử lý khi lab tạm thời không dựng được · `BE` `M` ⟵ API-029
  *Xong khi:* thông báo rõ, không ghi `progress` sai trạng thái.

- [ ] **API-032** · `GET /api/labs/:id/instance` tra trạng thái instance · `BE` `M` ⟵ API-030
  *Xong khi:* trả trạng thái, URL, thời gian còn lại.

- [ ] **API-033** · `POST /api/labs/:id/reset` reset lab của người gọi · `BE` `M` ⟵ API-028
  *Xong khi:* dữ liệu tenant về trạng thái đầu, `progress` giữ nguyên.

- [ ] **API-034** · Giới hạn tần suất reset · `SEC` `S` ⟵ API-033
  *Xong khi:* reset liên tục bị chặn.

### 5.4 Endpoint nộp flag

- [ ] **API-035** · `POST /api/labs/:id/submit` nhận flag · `BE` `M` ⟵ FLG-010
  *Xong khi:* nhận, kiểm tra, trả đúng sai.

- [ ] **API-036** · So sánh flag chống đo thời gian · `SEC` `S` ⟵ API-035
  *Xong khi:* dùng hàm so sánh an toàn, có ghi chú trong mã vì sao.

- [ ] **API-037** · Áp giới hạn mười lần mỗi năm phút mỗi lab · `SEC` `M` ⟵ API-012
  *Xong khi:* lần thứ mười một trả 429 kèm thời gian chờ.

- [ ] **API-038** · Ghi mọi lần nộp vào `submissions` · `BE` `S` ⟵ API-035
  *Xong khi:* đúng và sai đều được ghi, kèm giá trị.

- [ ] **API-039** · Cập nhật `progress` khi nộp đúng · `BE` `S` ⟵ API-038
  *Xong khi:* trạng thái thành đã giải, có thời điểm giải.

- [ ] **API-040** · Tăng số lần sai khi nộp sai · `BE` `S` ⟵ API-038
  Số này là đầu vào cho điều kiện mở gợi ý mức L2.
  *Xong khi:* số tăng đúng, không tăng khi nộp đúng.

- [ ] **API-041** · Phát hiện flag thuộc về người khác · `SEC` `M` ⟵ FLG-010
  *Xong khi:* nhận diện được, không cần dò toàn bộ người dùng.

- [ ] **API-042** · Đánh dấu đáng ngờ và không báo đúng · `SEC` `S` ⟵ API-041
  *Xong khi:* người nộp thấy "sai", bản ghi có cờ đáng ngờ.

- [ ] **API-043** · Nộp lại flag đã giải không ghi trùng · `BE` `S` ⟵ API-039
  *Xong khi:* thời điểm giải không bị đổi, không tạo bản ghi tiến độ mới.

- [ ] **API-044** · Chuẩn hoá đầu vào trước khi so sánh · `BE` `S` ⟵ API-035
  Cắt khoảng trắng thừa. Không đổi hoa thường nếu flag phân biệt hoa thường.
  *Xong khi:* dán flag kèm khoảng trắng vẫn được chấp nhận.

### 5.5 Endpoint gợi ý và ghi chú

- [ ] **API-045** · `GET /api/labs/:id/hints` trả mức đã mở · `BE` `M` ⟵ HNT-008
  Chỉ trả nội dung mức đã mở, không trả mức khoá kèm cờ ẩn.
  *Xong khi:* gọi thẳng API không thấy nội dung mức chưa mở.

- [ ] **API-046** · `POST /api/labs/:id/hints/:level` mở một mức · `BE` `M` ⟵ API-045
  *Xong khi:* đủ điều kiện thì mở và trả nội dung, không đủ thì 403.

- [ ] **API-047** · Kiểm điều kiện mở ở server · `SEC` `M` ⟵ API-046
  *Xong khi:* bỏ qua giao diện gọi thẳng vẫn bị chặn.

- [ ] **API-048** · Ghi log mỗi lần mở mức gợi ý · `BE` `S` ⟵ API-046
  *Xong khi:* biết ai mở mức nào lúc nào.

- [ ] **API-049** · `POST /api/labs/:id/notes` lưu ghi chú đã thử gì · `BE` `M` ⟵ DAT-024
  *Xong khi:* lưu được, kiểm độ dài tối thiểu.

- [ ] **API-050** · `GET /api/labs/:id/notes` đọc ghi chú của mình · `BE` `S` ⟵ API-049
  *Xong khi:* chỉ trả ghi chú của người gọi.

- [ ] **API-051** · `GET /api/labs/:id/writeup` trả writeup khi đủ điều kiện · `SEC` `M` ⟵ HNT-014
  *Xong khi:* chưa đủ điều kiện → 403, không lộ nội dung.

### 5.6 Endpoint tiến độ và capstone

- [ ] **API-052** · `GET /api/me/progress` trả tiến độ người gọi · `BE` `S` ⟵ API-004
  *Xong khi:* chỉ dữ liệu của người gọi, có test thử lấy của người khác.

- [ ] **API-053** · `GET /api/me/summary` tổng hợp theo chương · `BE` `M` ⟵ API-052
  *Xong khi:* số lab đã giải, đang làm, còn lại theo từng chương.

- [ ] **API-054** · `POST /api/labs/:id/steps` nhận báo cáo bước từ app lab · `BE` `M` ⟵ CAP-006
  Chỉ app lab gọi được, bảo vệ bằng khoá nội bộ.
  *Xong khi:* gọi từ ngoài bị từ chối.

- [ ] **API-055** · `GET /api/labs/:id/steps` trả số bước đã đạt · `BE` `S` ⟵ API-054
  *Xong khi:* chỉ trả một con số, không trả tên hay mô tả bước.

### 5.7 Endpoint quản trị viên

- [ ] **API-056** · Nhóm endpoint quản trị viên, chặn bằng `requireRole` · `BE` `M` ⟵ AUT-033
  *Xong khi:* mọi endpoint trong nhóm đều qua cùng một lớp kiểm.

- [ ] **API-057** · `GET /api/admin/users` danh sách người học · `BE` `M` ⟵ API-056
  *Xong khi:* có phân trang, có tìm kiếm.

- [ ] **API-058** · `GET /api/admin/users/:uid` chi tiết một người học · `BE` `M` ⟵ API-057
  *Xong khi:* trả tiến độ, mức gợi ý, ghi chú.

- [ ] **API-059** · `GET /api/admin/suspicious` hàng chờ nộp đáng ngờ · `BE` `M` ⟵ API-042
  *Xong khi:* có phân trang, sắp theo thời gian.

- [ ] **API-060** · `GET /api/admin/stats` thống kê độ khó theo lab · `BE` `L` ⟵ API-040
  Tỉ lệ giải, thời gian trung bình, mức gợi ý trung bình.
  *Xong khi:* số liệu khớp khi kiểm tay trên dữ liệu nhỏ.

---

## 06 · Hệ thống thiết kế và khung giao diện — `DSN` (60 task)

### 6.1 Hướng thị giác

- [ ] **DSN-001** · Thu thập tham chiếu và chốt hướng thị giác · `DESIGN` `M`
  Nền tảng học, không phải trò chơi. Nghiêm túc, đọc lâu không mỏi.
  *Xong khi:* bảng tham chiếu đã duyệt, có ba từ mô tả hướng.

- [ ] **DSN-002** · Thang màu cơ sở · `DESIGN` `M` ⟵ DSN-001
  *Xong khi:* mỗi màu có đủ các bậc, đặt tên theo vai trò không theo màu.

- [ ] **DSN-003** · Token màu cho chế độ sáng · `DESIGN` `M` ⟵ DSN-002
  *Xong khi:* token đặt tên theo công dụng: nền, chữ, viền, nhấn, cảnh báo.

- [ ] **DSN-004** · Token màu cho chế độ tối · `DESIGN` `M` ⟵ DSN-003
  *Xong khi:* cùng bộ tên token, giá trị khác.

- [ ] **DSN-005** · Kiểm tương phản đạt chuẩn ở cả hai chế độ · `DESIGN` `M` ⟵ DSN-004
  *Xong khi:* mọi cặp chữ và nền đạt ngưỡng, có bảng kết quả.

- [ ] **DSN-006** · Chọn font và tải font · `DESIGN` `M` ⟵ DSN-001
  Font phải hiển thị đúng dấu tiếng Việt.
  *Xong khi:* kiểm chữ có dấu ở mọi độ đậm, không bị vỡ dấu.

- [ ] **DSN-007** · Thang chữ · `DESIGN` `S` ⟵ DSN-006
  *Xong khi:* không quá sáu cỡ, mỗi cỡ có chỗ dùng rõ ràng.

- [ ] **DSN-008** · Thang khoảng cách · `DESIGN` `S` ⟵ DSN-007
  *Xong khi:* mọi khoảng cách trong giao diện lấy từ thang này.

- [ ] **DSN-009** · Thang bo góc và đổ bóng · `DESIGN` `S` ⟵ DSN-008
  *Xong khi:* không quá ba mức mỗi loại.

- [ ] **DSN-010** · Đưa toàn bộ token vào mã · `FE` `M` ⟵ DSN-009
  *Xong khi:* không còn giá trị màu hay khoảng cách viết thẳng trong component.

### 6.2 Component cơ bản

- [ ] **DSN-011** · Component nút, các biến thể chính · `FE` `M` ⟵ DSN-010
  *Xong khi:* có đủ biến thể chính, phụ, nguy hiểm, chỉ chữ.

- [ ] **DSN-012** · Nút: trạng thái tải, vô hiệu, tiêu điểm · `FE` `S` ⟵ DSN-011
  *Xong khi:* trạng thái tải chặn bấm lại, có chỉ báo.

- [ ] **DSN-013** · Component ô nhập một dòng · `FE` `M` ⟵ DSN-010
  *Xong khi:* có nhãn, chú thích, thông báo lỗi, trạng thái vô hiệu.

- [ ] **DSN-014** · Component vùng văn bản nhiều dòng · `FE` `S` ⟵ DSN-013
  *Xong khi:* đếm ký tự, tự giãn chiều cao.

- [ ] **DSN-015** · Component chọn một trong nhiều · `FE` `M` ⟵ DSN-013
  *Xong khi:* dùng được bằng bàn phím.

- [ ] **DSN-016** · Component ô đánh dấu và nút chọn · `FE` `S` ⟵ DSN-013
  *Xong khi:* vùng bấm đủ lớn trên màn hình cảm ứng.

- [ ] **DSN-017** · Component thẻ · `FE` `M` ⟵ DSN-010
  Dùng cho danh sách lab.
  *Xong khi:* có biến thể bấm được và không bấm được.

- [ ] **DSN-018** · Component huy hiệu trạng thái · `FE` `S` ⟵ DSN-010
  Chưa mở, đang làm, đã giải, đang hỏng.
  *Xong khi:* phân biệt được cả khi in đen trắng, không chỉ dựa vào màu.

- [ ] **DSN-019** · Component hộp thoại · `FE` `M` ⟵ DSN-011
  *Xong khi:* bẫy tiêu điểm bên trong, đóng bằng phím thoát.

- [ ] **DSN-020** · Component thông báo nổi · `FE` `M` ⟵ DSN-010
  *Xong khi:* tự biến mất, xếp chồng được, không che nút quan trọng.

- [ ] **DSN-021** · Component bảng dữ liệu · `FE` `M` ⟵ DSN-010
  Dùng cho khu quản trị viên.
  *Xong khi:* cuộn ngang được trên màn hình hẹp, tiêu đề cột dính.

- [ ] **DSN-022** · Component phân trang · `FE` `S` ⟵ DSN-021
  *Xong khi:* dùng được bằng bàn phím, hiện rõ trang hiện tại.

- [ ] **DSN-023** · Component thanh tiến trình · `FE` `S` ⟵ DSN-010
  *Xong khi:* có nhãn cho trình đọc màn hình.

- [ ] **DSN-024** · Component đồng hồ đếm ngược · `FE` `M` ⟵ DSN-010
  Dùng cho thời gian còn lại của instance.
  *Xong khi:* đếm đúng khi tab bị ẩn rồi quay lại.

- [ ] **DSN-025** · Component hiển thị mã · `FE` `M` ⟵ DSN-010
  Dùng cho flag và đoạn mã trong tài liệu.
  *Xong khi:* có nút sao chép, phản hồi khi sao chép xong.

- [ ] **DSN-026** · Component hiển thị markdown · `FE` `M` ⟵ DSN-025
  *Xong khi:* đủ tiêu đề, danh sách, mã, liên kết, bảng.

- [ ] **DSN-027** · Component khung xương khi đang tải · `FE` `M` ⟵ DSN-017
  *Xong khi:* khung xương khớp hình dạng nội dung thật, không nhảy khi tải xong.

- [ ] **DSN-028** · Component trạng thái rỗng · `FE` `S` ⟵ DSN-017
  *Xong khi:* có chữ giải thích và một hành động gợi ý.

- [ ] **DSN-029** · Component thông báo lỗi trong khối · `FE` `S` ⟵ DSN-020
  *Xong khi:* có nút thử lại.

- [ ] **DSN-030** · Component chỉ báo bắt buộc và tuỳ chọn · `FE` `XS` ⟵ DSN-013
  *Xong khi:* nhất quán trên mọi biểu mẫu.

### 6.3 Khung trang

- [ ] **DSN-031** · Khung trang chung · `FE` `M` ⟵ DSN-010
  *Xong khi:* thanh điều hướng, vùng nội dung, chân trang.

- [ ] **DSN-032** · Thanh điều hướng cho máy tính · `FE` `M` ⟵ DSN-031
  *Xong khi:* đánh dấu mục đang mở.

- [ ] **DSN-033** · Thanh điều hướng cho màn hình hẹp · `FE` `M` ⟵ DSN-032
  *Xong khi:* mở đóng được, không che nội dung khi đóng.

- [ ] **DSN-034** · Khu tài khoản trên thanh điều hướng · `FE` `M` ⟵ DSN-032
  *Xong khi:* hiện tên, có lối vào hồ sơ và đăng xuất.

- [ ] **DSN-035** · Chân trang với phiên bản đang chạy · `FE` `S` ⟵ INF-017
  *Xong khi:* hiện mã commit, bấm được để xem chi tiết.

- [ ] **DSN-036** · Trang 404 · `FE` `S` ⟵ DSN-031
  *Xong khi:* có lối quay về, không lộ thông tin hệ thống.

- [ ] **DSN-037** · Trang lỗi 500 · `FE` `S` ⟵ DSN-036
  *Xong khi:* có mã theo dõi để báo lỗi, không lộ vết ngăn xếp.

- [ ] **DSN-038** · Ranh giới lỗi bao quanh vùng nội dung · `FE` `M` ⟵ DSN-037
  *Xong khi:* một component lỗi không làm trắng cả trang.

- [ ] **DSN-039** · Trang đang bảo trì · `FE` `S` ⟵ DSN-031
  *Xong khi:* bật tắt được bằng cấu hình.

- [ ] **DSN-040** · Tiêu đề trang động theo nội dung · `FE` `S` ⟵ DSN-031
  *Xong khi:* mỗi trang có tiêu đề riêng, thấy được trên tab trình duyệt.

### 6.4 Đáp ứng, truy cập, chuyển động

- [ ] **DSN-041** · Chốt các điểm ngắt màn hình · `DESIGN` `S` ⟵ DSN-008
  *Xong khi:* không quá ba điểm ngắt, ghi vào tài liệu.

- [ ] **DSN-042** · Kiểm mọi trang trên màn hình hẹp · `FE` `M` ⟵ DSN-041
  Trên máy thật, không chỉ trong công cụ mô phỏng.
  *Xong khi:* không có cuộn ngang ngoài ý muốn.

- [ ] **DSN-043** · Kiểm mọi trang trên màn hình rộng · `FE` `S` ⟵ DSN-041
  *Xong khi:* nội dung không bị kéo dài quá mức khó đọc.

- [ ] **DSN-044** · Thứ tự tiêu điểm hợp lý trên mọi trang · `FE` `M` ⟵ DSN-031
  *Xong khi:* đi bằng phím tab theo đúng thứ tự thị giác.

- [ ] **DSN-045** · Chỉ báo tiêu điểm rõ ở cả hai chế độ màu · `FE` `S` ⟵ DSN-044
  *Xong khi:* nhìn thấy rõ, không bị tắt bằng kiểu dáng.

- [ ] **DSN-046** · Liên kết bỏ qua điều hướng · `FE` `S` ⟵ DSN-044
  *Xong khi:* phím tab lần đầu hiện liên kết nhảy tới nội dung.

- [ ] **DSN-047** · Nhãn cho trình đọc màn hình ở mọi nút chỉ có biểu tượng · `FE` `S` ⟵ DSN-011
  *Xong khi:* không nút nào đọc lên là "nút" trống.

- [ ] **DSN-048** · Vai trò và vùng mốc cho khung trang · `FE` `S` ⟵ DSN-031
  *Xong khi:* điều hướng bằng vùng mốc hoạt động.

- [ ] **DSN-049** · Thông báo động cho trình đọc màn hình · `FE` `M` ⟵ DSN-020
  *Xong khi:* nộp flag xong, trình đọc màn hình đọc kết quả.

- [ ] **DSN-050** · Tôn trọng tuỳ chọn giảm chuyển động · `FE` `S` ⟵ DSN-020
  *Xong khi:* bật tuỳ chọn hệ thống thì hiệu ứng tắt.

- [ ] **DSN-051** · Thang thời lượng chuyển động · `DESIGN` `S` ⟵ DSN-009
  *Xong khi:* không quá ba mức, dùng nhất quán.

- [ ] **DSN-052** · Chế độ tối, nhớ lựa chọn người dùng · `FE` `M` ⟵ DSN-004
  *Xong khi:* đổi chế độ, tải lại trang vẫn giữ, không nháy màu lúc tải.

- [ ] **DSN-053** · Theo mặc định dùng chế độ của hệ thống · `FE` `S` ⟵ DSN-052
  *Xong khi:* chưa chọn gì thì theo hệ điều hành.

### 6.5 Tài liệu và kiểm soát chất lượng giao diện

- [ ] **DSN-054** · Trang nội bộ trưng bày toàn bộ component · `FE` `M` ⟵ DSN-030
  *Xong khi:* xem được mọi component ở mọi trạng thái trên một trang.

- [ ] **DSN-055** · Trang trưng bày có cả hai chế độ màu · `FE` `S` ⟵ DSN-054
  *Xong khi:* đổi chế độ ngay trên trang đó.

- [ ] **DSN-056** · Tài liệu hệ thống thiết kế · `DOC` `M` ⟵ DSN-054
  Khi nào dùng component nào, khi nào không.
  *Xong khi:* người mới chọn đúng component mà không phải hỏi.

- [ ] **DSN-057** · Quy ước viết chữ trong giao diện · `CONTENT` `M` ⟵ DSN-001
  Xưng hô, dấu câu, viết hoa, cách viết thông báo lỗi.
  *Xong khi:* quy ước đã viết, có ví dụ đúng và sai.

- [ ] **DSN-058** · Rà soát toàn bộ chữ trong giao diện theo quy ước · `CONTENT` `M` ⟵ DSN-057
  *Xong khi:* đã rà hết, danh sách sửa đã làm xong.

- [ ] **DSN-059** · Kiểm tra giao diện trên các trình duyệt chính · `QA` `M` ⟵ DSN-042
  *Xong khi:* có bảng kết quả, lỗi tìm được đã ghi thành issue.

- [ ] **DSN-060** · Chụp ảnh so sánh giao diện để bắt thay đổi ngoài ý · `QA` `L` ⟵ DSN-054
  *Xong khi:* chạy trong CI, đổi giao diện ngoài ý muốn thì CI báo.

---

## 07 · Các trang của portal — `PAG` (75 task)

### 7.1 Trang danh sách lab

- [ ] **PAG-001** · Khung trang danh sách lab · `FE` `M` ⟵ API-019
  *Xong khi:* gọi API, hiện danh sách, có trạng thái tải và lỗi.

- [ ] **PAG-002** · Nhóm lab theo chương · `FE` `M` ⟵ PAG-001
  *Xong khi:* mỗi chương một khối, có tiêu đề và mô tả ngắn.

- [ ] **PAG-003** · Thẻ lab hiện tiêu đề, chương, trạng thái · `FE` `M` ⟵ DSN-017
  *Xong khi:* nhìn thẻ là biết lab đang ở trạng thái nào.

- [ ] **PAG-004** · Thẻ lab hiện tags khi là lab chuyên đề · `FE` `S` ⟵ PAG-003
  *Xong khi:* lab capstone không hiện tags.

- [ ] **PAG-005** · Lab chưa mở khoá hiện mờ và không bấm được · `FE` `S` ⟵ PAG-003
  *Xong khi:* bấm vào không đi đâu, con trỏ không gợi ý bấm được.

- [ ] **PAG-006** · Giải thích vì sao lab bị khoá · `FE` `S` ⟵ PAG-005
  *Xong khi:* di chuột hoặc bấm hiện câu giải thích điều kiện mở.

- [ ] **PAG-007** · Lab chưa xuất bản chỉ hiện với quản trị viên, có dấu riêng · `FE` `S` ⟵ PAG-003
  *Xong khi:* học viên không thấy, quản trị viên thấy kèm nhãn nháp.

- [ ] **PAG-008** · Lọc theo trạng thái · `FE` `M` ⟵ PAG-001
  *Xong khi:* lọc chưa mở, đang làm, đã giải; giữ lựa chọn khi quay lại trang.

- [ ] **PAG-009** · Thanh tiến độ tổng theo chương · `FE` `M` ⟵ DSN-023
  *Xong khi:* hiện số lab đã giải trên tổng số.

- [ ] **PAG-010** · Trạng thái rỗng khi chưa có lab nào · `FE` `S` ⟵ DSN-028
  *Xong khi:* chữ giải thích tử tế, không phải bảng trắng.

- [ ] **PAG-011** · Trạng thái tải bằng khung xương · `FE` `S` ⟵ DSN-027
  *Xong khi:* không nhảy bố cục khi dữ liệu về.

- [ ] **PAG-012** · Xử lý lỗi tải danh sách · `FE` `S` ⟵ DSN-029
  *Xong khi:* có nút thử lại, không trắng trang.

- [ ] **PAG-013** · Đánh dấu lab đang hỏng bộ kiểm · `FE` `S` ⟵ VER-012
  *Xong khi:* lab hỏng không bấm được, có giải thích.

### 7.2 Trang chi tiết lab

- [ ] **PAG-014** · Khung trang chi tiết lab · `FE` `M` ⟵ API-023
  *Xong khi:* bố cục có đủ chỗ cho mô tả, nút mở, ô nộp, khu gợi ý.

- [ ] **PAG-015** · Khu mô tả lab, hiển thị markdown · `FE` `M` ⟵ DSN-026
  *Xong khi:* hiện đúng định dạng, không chạy mã nhúng.

- [ ] **PAG-016** · Làm sạch markdown trước khi hiển thị · `SEC` `M` ⟵ PAG-015
  Nội dung lab do người viết, nhưng vẫn phải lọc.
  *Xong khi:* nhúng thử mã vào mô tả, không chạy.

- [ ] **PAG-017** · Hiện thông tin lab: chương, lớp lỗ hổng, template · `FE` `S` ⟵ PAG-014
  *Xong khi:* ẩn đúng phần khi là capstone.

- [ ] **PAG-018** · Nút mở lab · `FE` `M` ⟵ API-027
  *Xong khi:* bấm là gọi API, có trạng thái đang xử lý.

- [ ] **PAG-019** · Trạng thái đang dựng instance · `FE` `M` ⟵ API-030
  *Xong khi:* hiện rõ đang dựng, tự hỏi lại trạng thái, không bắt bấm lại.

- [ ] **PAG-020** · Hiện vị trí trong hàng đợi · `FE` `M` ⟵ ORC-014
  *Xong khi:* số thứ tự cập nhật, có ước lượng thời gian chờ.

- [ ] **PAG-021** · Hiện URL instance và nút mở tab mới · `FE` `S` ⟵ API-032
  *Xong khi:* bấm mở đúng tab mới, có nút sao chép URL.

- [ ] **PAG-022** · Đồng hồ đếm ngược thời gian còn lại · `FE` `M` ⟵ DSN-024
  *Xong khi:* đếm đúng, đổi màu khi sắp hết.

- [ ] **PAG-023** · Cảnh báo trước khi instance hết hạn · `FE` `M` ⟵ PAG-022
  *Xong khi:* còn năm phút thì có thông báo rõ.

- [ ] **PAG-024** · Xử lý khi instance đã hết hạn · `FE` `S` ⟵ PAG-022
  *Xong khi:* nút đổi về mở lại, không để URL chết.

- [ ] **PAG-025** · Nút reset lab của tôi · `FE` `M` ⟵ API-033
  *Xong khi:* có hộp thoại xác nhận nói rõ mất gì và giữ gì.

- [ ] **PAG-026** · Thông báo khi lab tạm thời không dựng được · `FE` `S` ⟵ API-031
  *Xong khi:* chữ rõ nghĩa, có hướng xử lý.

### 7.3 Nộp flag

- [ ] **PAG-027** · Ô nộp flag · `FE` `M` ⟵ API-035
  *Xong khi:* nhập và gửi được, có trạng thái đang xử lý.

- [ ] **PAG-028** · Phản hồi khi nộp đúng · `FE` `S` ⟵ PAG-027
  *Xong khi:* rõ ràng, cập nhật trạng thái lab ngay không cần tải lại.

- [ ] **PAG-029** · Phản hồi khi nộp sai · `FE` `S` ⟵ PAG-027
  Không gợi ý gì về chỗ sai.
  *Xong khi:* chỉ báo sai, không nói "gần đúng" hay tương tự.

- [ ] **PAG-030** · Hiện số lần đã thử · `FE` `S` ⟵ API-040
  *Xong khi:* số khớp với dữ liệu server.

- [ ] **PAG-031** · Thông báo khi bị giới hạn tần suất · `FE` `S` ⟵ API-037
  *Xong khi:* nói rõ còn bao lâu mới thử lại được.

- [ ] **PAG-032** · Tự cắt khoảng trắng khi dán flag · `FE` `XS` ⟵ API-044
  *Xong khi:* dán kèm khoảng trắng vẫn nộp đúng.

- [ ] **PAG-033** · Ẩn ô nộp flag khi lab đã giải · `FE` `S` ⟵ PAG-028
  *Xong khi:* thay bằng dấu đã hoàn thành và thời điểm giải.

### 7.4 Khu gợi ý

- [ ] **PAG-034** · Khung khu gợi ý với năm mức · `FE` `M` ⟵ API-045
  *Xong khi:* mức đã mở hiện nội dung, mức chưa mở hiện khoá.

- [ ] **PAG-035** · Hiện điều kiện còn thiếu để mở mức tiếp theo · `FE` `M` ⟵ PAG-034
  *Xong khi:* nói rõ còn bao nhiêu phút hoặc bao nhiêu lần thử.

- [ ] **PAG-036** · Hộp thoại xác nhận trước khi mở một mức · `FE` `S` ⟵ DSN-019
  Mở gợi ý phải là hành động cố ý.
  *Xong khi:* không bấm nhầm mở được.

- [ ] **PAG-037** · Hiện cảnh báo mở gợi ý được ghi lại · `FE` `XS` ⟵ PAG-036
  *Xong khi:* người học biết quản trị viên thấy được.

- [ ] **PAG-038** · Ô viết ghi chú đã thử gì · `FE` `M` ⟵ API-049
  *Xong khi:* đếm ký tự, chỉ cho gửi khi đủ tối thiểu.

- [ ] **PAG-039** · Lưu nháp ghi chú khi đang gõ · `FE` `M` ⟵ PAG-038
  *Xong khi:* tải lại trang không mất những gì đã gõ.

- [ ] **PAG-040** · Xem lại ghi chú đã viết · `FE` `S` ⟵ API-050
  *Xong khi:* hiện lại nội dung và thời điểm viết.

- [ ] **PAG-041** · Ẩn toàn bộ khu gợi ý khi là capstone · `FE` `S` ⟵ API-024
  *Xong khi:* không có vết nào của khu gợi ý trong mã trang.

- [ ] **PAG-042** · Trang writeup sau khi đủ điều kiện · `FE` `M` ⟵ API-051
  *Xong khi:* chưa đủ điều kiện thì không vào được, kể cả gõ thẳng URL.

### 7.5 Capstone

- [ ] **PAG-043** · Bố cục trang capstone · `FE` `M` ⟵ PAG-014
  Chỉ có mô tả rất ngắn, nút mở, ô nộp flag.
  *Xong khi:* không có tags, không có gợi ý, không có lớp lỗ hổng.

- [ ] **PAG-044** · Đồng hồ bước, chỉ một con số · `FE` `M` ⟵ API-055
  *Xong khi:* hiện dạng đã đạt mấy trên mấy, không tên bước.

- [ ] **PAG-045** · Cập nhật đồng hồ bước mà không cần tải lại · `FE` `M` ⟵ PAG-044
  *Xong khi:* đạt bước mới thì số đổi trong vòng vài giây.

- [ ] **PAG-046** · Kiểm tra mã trang không lộ thông tin bước · `SEC` `S` ⟵ PAG-044
  *Xong khi:* xem mã nguồn trang và dữ liệu API đều không thấy tên bước.

### 7.6 Trang tiến độ cá nhân

- [ ] **PAG-047** · Khung trang tiến độ · `FE` `M` ⟵ API-053
  *Xong khi:* tổng quan theo chương, đọc được trong mười giây.

- [ ] **PAG-048** · Danh sách lab đã giải kèm thời điểm · `FE` `S` ⟵ PAG-047
  *Xong khi:* sắp theo thời gian giải.

- [ ] **PAG-049** · Danh sách lab đang làm · `FE` `S` ⟵ PAG-047
  *Xong khi:* có lối vào nhanh từng lab.

- [ ] **PAG-050** · Hiện mức gợi ý đã dùng từng lab · `FE` `S` ⟵ PAG-047
  *Xong khi:* nhìn là biết lab nào mình phải mở nhiều gợi ý.

- [ ] **PAG-051** · Lối vào ghi chú của mình từ trang tiến độ · `FE` `S` ⟵ PAG-040
  *Xong khi:* bấm là mở đúng ghi chú của lab đó.

- [ ] **PAG-052** · Trạng thái rỗng khi chưa làm lab nào · `FE` `S` ⟵ DSN-028
  *Xong khi:* có lời dẫn vào lab đầu tiên.

### 7.7 Hồ sơ và tài khoản

- [ ] **PAG-053** · Trang hồ sơ · `FE` `M` ⟵ AUT-018
  *Xong khi:* hiện email, tên hiển thị, ngày tham gia.

- [ ] **PAG-054** · Đổi tên hiển thị · `FE` `S` ⟵ PAG-053
  *Xong khi:* đổi xong thấy ngay trên thanh điều hướng.

- [ ] **PAG-055** · Đổi mật khẩu · `FE` `M` ⟵ AUT-055
  *Xong khi:* yêu cầu mật khẩu hiện tại, báo lỗi rõ khi sai.

- [ ] **PAG-056** · Xem lịch sử đăng nhập của mình · `FE` `M` ⟵ AUT-057
  *Xong khi:* hiện thời điểm và thiết bị gần đây.

- [ ] **PAG-057** · Đăng xuất khỏi mọi thiết bị · `FE` `S` ⟵ AUT-024
  *Xong khi:* có xác nhận, thực hiện xong thì thiết bị khác bị đăng xuất.

- [ ] **PAG-058** · Yêu cầu xuất dữ liệu cá nhân · `FE` `M` ⟵ DAT-055
  *Xong khi:* gửi yêu cầu được, nhận được tệp.

- [ ] **PAG-059** · Xoá tài khoản · `FE` `M` ⟵ AUT-051
  *Xong khi:* có xác nhận hai bước, nói rõ mất gì.

### 7.8 Trang chào và nội quy

- [ ] **PAG-060** · Màn hình chào lần đầu đăng nhập · `FE` `M` ⟵ UXP-001
  *Xong khi:* giải thích nền tảng hoạt động thế nào, bỏ qua được.

- [ ] **PAG-061** · Giải thích cơ chế gợi ý trong màn hình chào · `CONTENT` `S` ⟵ PAG-060
  *Xong khi:* người học hiểu trước khi gặp lần đầu.

- [ ] **PAG-062** · Giải thích vì sao không có đáp án sẵn · `CONTENT` `S` ⟵ PAG-061
  *Xong khi:* một đoạn ngắn, không giảng đạo.

- [ ] **PAG-063** · Trang nội quy sử dụng · `FE` `M` ⟵ LEG-003
  *Xong khi:* đọc được, có ngày cập nhật.

- [ ] **PAG-064** · Bắt đồng ý nội quy trước lab đầu tiên · `FE` `M` ⟵ PAG-063
  *Xong khi:* chưa đồng ý thì không mở được lab nào.

- [ ] **PAG-065** · Ghi lại thời điểm đồng ý · `BE` `S` ⟵ PAG-064
  *Xong khi:* có bản ghi, quản trị viên xem được.

### 7.9 Chất lượng và hoàn thiện

- [ ] **PAG-066** · Điều hướng bằng bàn phím cho mọi trang · `FE` `M` ⟵ DSN-044
  *Xong khi:* làm hết một lab mà không chạm chuột.

- [ ] **PAG-067** · Lối tắt bàn phím cho thao tác hay dùng · `FE` `M` ⟵ PAG-066
  *Xong khi:* có bảng tra lối tắt, bật bằng một phím.

- [ ] **PAG-068** · Kiểm mọi trang trên màn hình hẹp · `QA` `M` ⟵ DSN-042
  *Xong khi:* có bảng kết quả từng trang.

- [ ] **PAG-069** · Kiểm mọi trạng thái rỗng · `QA` `S` ⟵ DSN-028
  *Xong khi:* mọi danh sách đều có trạng thái rỗng tử tế.

- [ ] **PAG-070** · Kiểm mọi trạng thái lỗi · `QA` `M` ⟵ DSN-029
  Giả lập mất mạng, API lỗi, token hết hạn.
  *Xong khi:* không trường hợp nào làm trắng trang.

- [ ] **PAG-071** · Kiểm mọi trạng thái tải · `QA` `S` ⟵ DSN-027
  *Xong khi:* không trang nào nhảy bố cục khi dữ liệu về.

- [ ] **PAG-072** · Thêm liên kết sâu cho mọi trang · `FE` `S` ⟵ PAG-014
  *Xong khi:* gửi URL cho người khác thì mở đúng chỗ.

- [ ] **PAG-073** · Giữ trạng thái lọc trong URL · `FE` `M` ⟵ PAG-008
  *Xong khi:* bấm lùi quay về đúng bộ lọc cũ.

- [ ] **PAG-074** · Thu phản hồi ngay trong trang lab · `FE` `M` ⟵ PAG-014
  *Xong khi:* gửi được phản hồi gắn với lab cụ thể.

- [ ] **PAG-075** · Rà soát chữ toàn bộ trang theo quy ước · `CONTENT` `M` ⟵ DSN-057
  *Xong khi:* đã rà hết, danh sách sửa đã làm xong.

---

## 08 · Hệ thống flag — `FLG` (45 task)

### 8.1 Thiết kế và hàm lõi

- [ ] **FLG-001** · Chốt thuật toán và độ dài flag · `SEC` `M`
  Chọn hàm băm có khoá, độ dài cắt, bảng mã đầu ra.
  *Xong khi:* quyết định ghi vào sổ, có lý do cho từng lựa chọn.

- [ ] **FLG-002** · Chốt định dạng hiển thị của flag · `SEC` `S` ⟵ FLG-001
  Tiền tố và hậu tố cố định để người học nhận ra ngay.
  *Xong khi:* định dạng ghi vào tài liệu cho người viết lab.

- [ ] **FLG-003** · Hàm suy `labSecret` từ `MASTER_SECRET` · `BE` `M` ⟵ FLG-001
  *Xong khi:* cùng đầu vào cho cùng đầu ra, có test.

- [ ] **FLG-004** · Hàm suy flag từ `labSecret` và uid · `BE` `S` ⟵ FLG-003
  *Xong khi:* có test với vector cố định.

- [ ] **FLG-005** · Hàm suy giá trị phụ theo nhãn · `BE` `M` ⟵ FLG-003
  Một hàm chung, nhận nhãn, dùng cho đường dẫn nội bộ, khoá API, id nạn nhân.
  *Xong khi:* hai nhãn khác nhau cho hai giá trị khác nhau.

- [ ] **FLG-006** · Đặt hàm lõi trong package dùng chung · `BE` `S` ⟵ FLG-005
  Portal và app lab dùng cùng một bản, tránh lệch.
  *Xong khi:* cả hai import từ một nơi.

- [ ] **FLG-007** · Đánh dấu package này là chỉ-server · `SEC` `S` ⟵ FLG-006
  *Xong khi:* import vào client → lỗi lúc build.

### 8.2 Test hàm lõi

- [ ] **FLG-008** · Vector test cố định cho `labSecret` · `QA` `S` ⟵ FLG-003
  *Xong khi:* kết quả không đổi giữa các lần chạy và giữa các máy.

- [ ] **FLG-009** · Vector test cố định cho flag · `QA` `S` ⟵ FLG-004
  *Xong khi:* có ít nhất năm cặp đầu vào và đầu ra.

- [ ] **FLG-010** · Test: hai uid khác nhau cùng lab cho hai flag khác nhau · `QA` `S` ⟵ FLG-009
  *Xong khi:* xanh.

- [ ] **FLG-011** · Test: cùng uid hai lab khác nhau cho hai flag khác nhau · `QA` `S` ⟵ FLG-009
  *Xong khi:* xanh.

- [ ] **FLG-012** · Test: đổi `MASTER_SECRET` thì mọi flag đổi · `QA` `S` ⟵ FLG-009
  *Xong khi:* xanh, và hệ quả đã ghi vào tài liệu xoay secret.

- [ ] **FLG-013** · Test: `labSecret` không suy ngược ra `MASTER_SECRET` · `SEC` `M` ⟵ FLG-003
  Kiểm bằng lập luận và ghi lại, không phải bằng thử.
  *Xong khi:* có ghi chú phân tích trong tài liệu bảo mật.

- [ ] **FLG-014** · Test hiệu năng: tính flag không thành nút cổ chai · `QA` `S` ⟵ FLG-004
  *Xong khi:* đo được thời gian, nằm trong ngưỡng chấp nhận.

### 8.3 Xác nhận flag

- [ ] **FLG-015** · Hàm xác nhận flag · `BE` `M` ⟵ FLG-004
  *Xong khi:* nhận uid, labId, giá trị nộp; trả đúng hoặc sai.

- [ ] **FLG-016** · So sánh chống đo thời gian · `SEC` `S` ⟵ FLG-015
  *Xong khi:* dùng hàm so sánh an toàn, có ghi chú lý do trong mã.

- [ ] **FLG-017** · Phát hiện flag thuộc về người khác cùng lab · `SEC` `M` ⟵ FLG-015
  Không dò toàn bộ người dùng; thiết kế sao cho kiểm được trực tiếp.
  *Xong khi:* nhận diện đúng mà không tốn thêm truy vấn đáng kể.

- [ ] **FLG-018** · Phát hiện flag của lab khác · `SEC` `S` ⟵ FLG-017
  *Xong khi:* nhận diện được, ghi vào bản ghi nộp.

- [ ] **FLG-019** · Chuẩn hoá đầu vào trước khi so sánh · `BE` `S` ⟵ FLG-015
  *Xong khi:* khoảng trắng thừa không làm sai kết quả.

- [ ] **FLG-020** · Không tiết lộ gì qua thông báo kết quả · `SEC` `S` ⟵ FLG-018
  Flag sai, flag người khác, flag lab khác đều cho cùng một thông báo.
  *Xong khi:* ba trường hợp cho phản hồi giống hệt về nội dung và thời gian.

### 8.4 Cấp phát và truyền flag

- [ ] **FLG-021** · Cấp `labSecret` cho app lab lúc khởi tạo · `BE` `M` ⟵ FLG-003
  *Xong khi:* app lab nhận được secret của chính nó, không nhận `MASTER_SECRET`.

- [ ] **FLG-022** · App lab tính flag tại chỗ nó được tiết lộ · `BE` `M` ⟵ FLG-021
  *Xong khi:* không lưu flag ở đâu trong app lab.

- [ ] **FLG-023** · Truyền flag cho container Class B qua biến môi trường · `BE` `M` ⟵ ORC-006
  *Xong khi:* container nhận đúng flag của người đang dùng.

- [ ] **FLG-024** · Không ghi flag vào log của app lab · `SEC` `S` ⟵ FLG-022
  *Xong khi:* có bộ lọc, có test kiểm log.

- [ ] **FLG-025** · Không ghi flag vào log của portal · `SEC` `S` ⟵ API-016
  *Xong khi:* nộp flag rồi kiểm log, không thấy giá trị.

- [ ] **FLG-026** · Rà soát: không chỗ nào lưu flag vào cơ sở dữ liệu · `SEC` `M` ⟵ FLG-022
  *Xong khi:* đã rà toàn bộ, kết quả ghi lại.

- [ ] **FLG-027** · Rà soát: không chỗ nào cache flag · `SEC` `S` ⟵ FLG-026
  *Xong khi:* đã rà, kể cả bộ nhớ đệm phía máy chủ.

### 8.5 Giá trị phụ theo người dùng

- [ ] **FLG-028** · Suy tên đường dẫn nội bộ theo uid · `SEC` `M` ⟵ FLG-005
  *Xong khi:* hai người học có hai đường dẫn khác nhau trong cùng lab.

- [ ] **FLG-029** · Suy giá trị khoá API nội bộ theo uid · `SEC` `M` ⟵ FLG-005
  *Xong khi:* khoá khác nhau giữa các người học.

- [ ] **FLG-030** · Suy id bản ghi nạn nhân theo uid · `SEC` `M` ⟵ FLG-005
  *Xong khi:* id khác nhau, nhưng vẫn ổn định cho cùng một người.

- [ ] **FLG-031** · Suy tên endpoint quản trị ẩn theo uid · `SEC` `M` ⟵ FLG-005
  *Xong khi:* khác nhau giữa các người học.

- [ ] **FLG-032** · Hướng dẫn người viết lab dùng giá trị phụ · `DOC` `M` ⟵ FLG-031
  Khi nào nên dùng, khi nào không cần.
  *Xong khi:* tài liệu có ví dụ cụ thể.

- [ ] **FLG-033** · Rà soát: lab nào còn dùng giá trị cố định · `SEC` `M` ⟵ FLG-032
  *Xong khi:* danh sách đã rà, chỗ nào cần đổi đã ghi thành task.

### 8.6 Kiểm tra rò rỉ

- [ ] **FLG-034** · Kiểm tra CI: `MASTER_SECRET` không có trong bundle client · `SEC` `M` ⟵ FLG-007
  *Xong khi:* cố tình import → CI đỏ.

- [ ] **FLG-035** · Kiểm tra CI: hàm flag không có trong bundle client · `SEC` `M` ⟵ FLG-034
  *Xong khi:* quét sản phẩm build không thấy tên hàm.

- [ ] **FLG-036** · Kiểm tra CI: `labSecret` không có trong ảnh container lab · `SEC` `M` ⟵ FLG-021
  Secret truyền lúc chạy, không nướng vào ảnh.
  *Xong khi:* quét ảnh không thấy giá trị secret.

- [ ] **FLG-037** · Test: flag không xuất hiện trong response ở trạng thái đầu · `SEC` `M` ⟵ VER-006
  *Xong khi:* chạy cho mọi lab trong bộ kiểm chung.

- [ ] **FLG-038** · Test: flag không có trong mã nguồn trang · `SEC` `S` ⟵ FLG-037
  *Xong khi:* xanh cho mọi lab.

- [ ] **FLG-039** · Test: flag không có trong dữ liệu seed · `SEC` `S` ⟵ FLG-037
  *Xong khi:* xanh cho mọi lab.

- [ ] **FLG-040** · Test: flag không có trong repo · `SEC` `S` ⟵ FLG-039
  *Xong khi:* quét toàn repo theo định dạng flag, không khớp gì.

### 8.7 Vận hành

- [ ] **FLG-041** · Công cụ dòng lệnh tính flag cho một uid và lab · `BE` `S` ⟵ FLG-004
  Dùng khi hỗ trợ người học hoặc gỡ lỗi. Chỉ quản trị viên chạy được.
  *Xong khi:* chạy được, có cảnh báo trong mã về rủi ro dùng sai.

- [ ] **FLG-042** · Ghi log mỗi lần dùng công cụ đó · `SEC` `S` ⟵ FLG-041
  *Xong khi:* biết ai tính flag của ai lúc nào.

- [ ] **FLG-043** · Tài liệu kiến trúc hệ thống flag · `DOC` `M` ⟵ FLG-033
  Sơ đồ phân tầng secret, ai giữ gì.
  *Xong khi:* người mới đọc hiểu được vì sao phân tầng.

- [ ] **FLG-044** · Quy trình xử lý khi nghi `labSecret` bị rò · `SEC` `M` ⟵ INF-055
  *Xong khi:* quy trình ghi vào runbook, phạm vi ảnh hưởng đã xác định.

- [ ] **FLG-045** · Quy trình xử lý khi nghi `MASTER_SECRET` bị rò · `SEC` `M` ⟵ FLG-044
  Nặng hơn nhiều: mọi flag đã cấp mất hiệu lực.
  *Xong khi:* quy trình ghi rõ, gồm cả cách xử lý tiến độ đã có.

---

## 09 · Hệ thống gợi ý — `HNT` (50 task)

### 9.1 Định dạng và nội dung

- [ ] **HNT-001** · Chốt định dạng `hints.md` năm mức · `CONTENT` `M`
  *Xong khi:* định dạng ghi vào tài liệu, có ví dụ đầy đủ.

- [ ] **HNT-002** · Bộ phân tích `hints.md` · `BE` `M` ⟵ HNT-001
  *Xong khi:* đọc ra năm mức, báo lỗi rõ khi thiếu mức.

- [ ] **HNT-003** · Kiểm tra `hints.md` trong CI · `QA` `S` ⟵ HNT-002
  *Xong khi:* lab thiếu mức thì CI đỏ.

- [ ] **HNT-004** · Hướng dẫn viết mức L0 · `DOC` `M` ⟵ HNT-001
  Nguyên lý lớp lỗ hổng, không nhắc bài cụ thể.
  *Xong khi:* có ví dụ đúng và ví dụ sai.

- [ ] **HNT-005** · Hướng dẫn viết mức L1 · `DOC` `S` ⟵ HNT-004
  Chỉ vùng chức năng, không chỉ lỗ hổng.
  *Xong khi:* có ví dụ đúng và ví dụ sai.

- [ ] **HNT-006** · Hướng dẫn viết mức L2 · `DOC` `S` ⟵ HNT-005
  Một câu hỏi dẫn, không phải một câu trả lời.
  *Xong khi:* có ví dụ đúng và ví dụ sai.

- [ ] **HNT-007** · Hướng dẫn viết mức L3 · `DOC` `S` ⟵ HNT-006
  Tên kỹ thuật và một đường dẫn ngoài. Tuyệt đối không payload.
  *Xong khi:* có ví dụ đúng và ví dụ sai.

- [ ] **HNT-008** · Hướng dẫn viết writeup mức L4 · `DOC` `M` ⟵ HNT-007
  *Xong khi:* có khung chuẩn: bối cảnh, quan sát, suy luận, khai thác, cách vá.

- [ ] **HNT-009** · Checklist rà soát gợi ý trước khi merge · `SEC` `S` ⟵ HNT-007
  *Xong khi:* checklist nằm trong mẫu pull request.

### 9.2 Đếm hoạt động

- [ ] **HNT-010** · Định nghĩa thế nào là hoạt động trong lab · `BE` `M`
  Mở tab rồi bỏ đó không tính. Cần tín hiệu thật từ app lab.
  *Xong khi:* định nghĩa ghi vào tài liệu, đo được.

- [ ] **HNT-011** · App lab báo tín hiệu hoạt động về portal · `BE` `M` ⟵ HNT-010
  *Xong khi:* portal nhận được, có chống gửi dồn.

- [ ] **HNT-012** · Cộng dồn thời gian hoạt động theo lab · `BE` `M` ⟵ HNT-011
  *Xong khi:* số phút khớp khi kiểm tay trên một phiên ngắn.

- [ ] **HNT-013** · Chống giả mạo tín hiệu hoạt động · `SEC` `M` ⟵ HNT-011
  *Xong khi:* gửi tín hiệu giả từ ngoài không làm tăng thời gian.

- [ ] **HNT-014** · Hiển thị thời gian đã dành cho lab · `FE` `S` ⟵ HNT-012
  *Xong khi:* người học thấy được số của mình.

### 9.3 Điều kiện mở

- [ ] **HNT-015** · Lưu mức đã mở của từng người từng lab · `BE` `S` ⟵ DAT-004
  *Xong khi:* đọc và ghi được, có test.

- [ ] **HNT-016** · Điều kiện mở L0 và L1: luôn mở · `BE` `XS` ⟵ HNT-015
  *Xong khi:* không cần thao tác gì để xem.

- [ ] **HNT-017** · Điều kiện mở L2 theo thời gian hoạt động · `BE` `M` ⟵ HNT-012
  *Xong khi:* đủ ba mươi phút thì mở được.

- [ ] **HNT-018** · Điều kiện mở L2 theo số lần nộp sai · `BE` `S` ⟵ API-040
  *Xong khi:* đủ năm lần sai thì mở được, dù chưa đủ thời gian.

- [ ] **HNT-019** · Điều kiện mở L3 theo ghi chú đã viết · `BE` `M` ⟵ HNT-026
  *Xong khi:* chưa viết đủ thì không mở được.

- [ ] **HNT-020** · Điều kiện mở L4 sau khi giải xong · `BE` `S` ⟵ API-039
  *Xong khi:* giải xong là mở ngay.

- [ ] **HNT-021** · Điều kiện mở L4 sau bảy ngày kể từ lần mở lab đầu · `BE` `M` ⟵ HNT-015
  *Xong khi:* đủ bảy ngày thì mở được dù chưa giải.

- [ ] **HNT-022** · Mở mức sau không tự mở mức trước · `BE` `S` ⟵ HNT-021
  Hoặc ngược lại — chốt hành vi và làm đúng.
  *Xong khi:* hành vi đã chốt, ghi vào tài liệu, có test.

- [ ] **HNT-023** · Capstone chỉ có L4, không mức nào khác · `BE` `S` ⟵ HNT-016
  *Xong khi:* gọi API xin mức khác → bị từ chối.

- [ ] **HNT-024** · Mọi điều kiện kiểm ở server · `SEC` `M` ⟵ HNT-023
  *Xong khi:* không điều kiện nào chỉ kiểm ở giao diện.

- [ ] **HNT-025** · Test: gọi thẳng API lấy mức chưa mở · `SEC` `M` ⟵ HNT-024
  *Xong khi:* bị từ chối cho cả năm mức, có test tự động.

### 9.4 Ghi chú đã thử gì

- [ ] **HNT-026** · Chốt ngưỡng tối thiểu cho ghi chú · `PM` `S` ⟵ HNT-001
  Đủ để buộc diễn đạt, không đủ để thành gánh nặng.
  *Xong khi:* ngưỡng đã chốt, ghi vào tài liệu.

- [ ] **HNT-027** · Lưu ghi chú · `BE` `M` ⟵ DAT-024
  *Xong khi:* lưu được, kèm thời điểm.

- [ ] **HNT-028** · Kiểm ngưỡng ở server · `SEC` `S` ⟵ HNT-027
  *Xong khi:* gửi ghi chú quá ngắn → bị từ chối.

- [ ] **HNT-029** · Chống ghi chú rác · `BE` `M` ⟵ HNT-028
  Lặp một ký tự cho đủ số lượng thì không nên qua được.
  *Xong khi:* vài mẫu rác điển hình bị bắt.

- [ ] **HNT-030** · Cho sửa ghi chú sau khi gửi · `BE` `S` ⟵ HNT-027
  *Xong khi:* sửa được, giữ lịch sử phiên bản.

- [ ] **HNT-031** · Nhắc nhở người học ghi chú sẽ được quản trị viên đọc · `CONTENT` `XS` ⟵ HNT-027
  *Xong khi:* câu nhắc nằm ngay cạnh ô nhập.

### 9.5 Ghi log và phân tích

- [ ] **HNT-032** · Ghi log mỗi lần mở một mức · `BE` `S` ⟵ HNT-015
  *Xong khi:* biết ai, lab nào, mức nào, lúc nào.

- [ ] **HNT-033** · Ghi log lý do mở được · `BE` `S` ⟵ HNT-032
  Do đủ thời gian, do đủ số lần sai, hay do đã giải.
  *Xong khi:* lý do lưu kèm bản ghi.

- [ ] **HNT-034** · Thống kê mức gợi ý trung bình theo lab · `BE` `M` ⟵ HNT-033
  *Xong khi:* số liệu khớp khi kiểm tay.

- [ ] **HNT-035** · Thống kê tỉ lệ người phải mở tới L3 · `BE` `S` ⟵ HNT-034
  Tín hiệu mạnh cho thấy lab quá khó hoặc đề gây hiểu sai.
  *Xong khi:* bảng xếp theo tỉ lệ.

- [ ] **HNT-036** · Thống kê thời gian trung bình tới khi mở mức đầu tiên · `BE` `M` ⟵ HNT-034
  *Xong khi:* số liệu có, hiểu được ý nghĩa.

- [ ] **HNT-037** · Cảnh báo khi một lab có tỉ lệ mở L3 vượt ngưỡng · `BE` `M` ⟵ HNT-035
  *Xong khi:* có thông báo tới quản trị viên.

### 9.6 Writeup

- [ ] **HNT-038** · Lưu writeup theo lab · `BE` `S` ⟵ HNT-008
  *Xong khi:* đọc ra từ thư mục lab như các mức khác.

- [ ] **HNT-039** · Chỉ trả writeup khi đủ điều kiện L4 · `SEC` `M` ⟵ HNT-021
  *Xong khi:* chưa đủ → 403, không lộ nội dung trong payload.

- [ ] **HNT-040** · Không trả writeup của lab chưa mở khoá · `SEC` `S` ⟵ HNT-039
  *Xong khi:* có test cho lab của chương sau.

- [ ] **HNT-041** · Trang đọc writeup · `FE` `M` ⟵ PAG-042
  *Xong khi:* hiển thị markdown đầy đủ, có mục lục nếu dài.

- [ ] **HNT-042** · Người học viết writeup của mình sau khi giải · `BE` `M` ⟵ HNT-039
  *Xong khi:* lưu được, chỉ người đã giải mới viết được.

- [ ] **HNT-043** · Kiểm duyệt writeup người học trước khi hiện trong nhóm · `BE` `M` ⟵ HNT-042
  *Xong khi:* quản trị viên duyệt rồi mới hiện.

- [ ] **HNT-044** · Không hiện writeup của capstone cho người chưa giải · `SEC` `S` ⟵ HNT-043
  *Xong khi:* có test.

### 9.7 Rà soát và chất lượng

- [ ] **HNT-045** · Rà soát toàn bộ mức L3 hiện có, tìm payload lọt · `SEC` `M` ⟵ HNT-007
  *Xong khi:* đã rà hết, chỗ vi phạm đã sửa.

- [ ] **HNT-046** · Rà soát mức L1 không lộ tên lỗ hổng · `CONTENT` `S` ⟵ HNT-005
  *Xong khi:* đã rà hết.

- [ ] **HNT-047** · Rà soát mức L2 là câu hỏi, không phải câu trả lời · `CONTENT` `S` ⟵ HNT-006
  *Xong khi:* đã rà hết.

- [ ] **HNT-048** · Thử nghiệm với người học thật về độ hữu ích từng mức · `PM` `M` ⟵ HNT-047
  *Xong khi:* có nhận xét từ ít nhất ba người.

- [ ] **HNT-049** · Hiệu chỉnh ngưỡng mở theo dữ liệu thật · `PM` `M` ⟵ HNT-036
  Ba mươi phút và năm lần sai là con số đoán ban đầu.
  *Xong khi:* ngưỡng mới dựa trên phân bố thật, ghi lý do.

- [ ] **HNT-050** · Tài liệu toàn bộ cơ chế gợi ý · `DOC` `M` ⟵ HNT-049
  *Xong khi:* người mới hiểu được vì sao thiết kế như vậy.

---

## 10 · Hợp đồng lab — `CON` (45 task)

### 10.1 Thiết kế định dạng

- [ ] **CON-001** · Liệt kê mọi thông tin một lab cần khai báo · `BE` `M`
  *Xong khi:* danh sách đầy đủ, mỗi mục có lý do.

- [ ] **CON-002** · Chốt tên và kiểu từng trường · `BE` `M` ⟵ CON-001
  *Xong khi:* bảng trường đã duyệt.

- [ ] **CON-003** · Phân biệt trường bắt buộc và tuỳ chọn · `BE` `S` ⟵ CON-002
  *Xong khi:* mỗi trường có đánh dấu rõ.

- [ ] **CON-004** · Chốt giá trị mặc định cho trường tuỳ chọn · `BE` `S` ⟵ CON-003
  *Xong khi:* bảng mặc định ghi vào tài liệu.

- [ ] **CON-005** · Thêm trường phiên bản định dạng · `BE` `S` ⟵ CON-002
  Để sau này đổi định dạng mà không vỡ lab cũ.
  *Xong khi:* trường có mặt, bộ nạp đọc được.

- [ ] **CON-006** · Đóng băng định dạng và thông báo cho nhóm · `PM` `S` ⟵ CON-005
  *Xong khi:* có ghi chú đóng băng kèm ngày, và quy trình đổi về sau.

### 10.2 Schema và kiểm tra

- [ ] **CON-007** · Viết schema kiểm tra trong `packages/lab-contract` · `BE` `M` ⟵ CON-006
  *Xong khi:* kiểm được một file hợp lệ và một file sai.

- [ ] **CON-008** · Thông báo lỗi chỉ rõ trường và dòng · `BE` `M` ⟵ CON-007
  *Xong khi:* người viết lab sửa được mà không phải đoán.

- [ ] **CON-009** · Kiểm tra `id` lab là duy nhất · `BE` `S` ⟵ CON-007
  *Xong khi:* hai lab trùng id → báo lỗi nêu cả hai đường dẫn.

- [ ] **CON-010** · Kiểm tra `id` đúng quy ước đặt tên · `BE` `S` ⟵ CON-009
  *Xong khi:* id sai quy ước bị từ chối.

- [ ] **CON-011** · Kiểm tra lab capstone phải bỏ trống tags · `SEC` `S` ⟵ CON-007
  *Xong khi:* khai tags cho capstone → báo lỗi.

- [ ] **CON-012** · Kiểm tra lab Class B phải khai báo tài nguyên container · `BE` `M` ⟵ CON-007
  *Xong khi:* thiếu khai báo → báo lỗi.

- [ ] **CON-013** · Kiểm tra module khai báo có tồn tại · `BE` `M` ⟵ MOD-001
  *Xong khi:* khai module không có → báo lỗi.

- [ ] **CON-014** · Kiểm tra theme khai báo có tồn tại · `BE` `S` ⟵ THM-003
  *Xong khi:* khai theme không có → báo lỗi.

- [ ] **CON-015** · Kiểm tra các file tham chiếu có tồn tại · `BE` `S` ⟵ CON-007
  Seed, hints, kịch bản kiểm.
  *Xong khi:* thiếu file → báo lỗi nêu đường dẫn mong đợi.

- [ ] **CON-016** · Kiểm tra thứ tự lab trong chương không trùng · `BE` `S` ⟵ CON-009
  *Xong khi:* trùng thứ tự → báo lỗi.

- [ ] **CON-017** · Script quét và kiểm tra toàn bộ `labs/` · `BE` `M` ⟵ CON-015
  *Xong khi:* chạy một lệnh, báo cáo mọi lỗi cùng lúc, không dừng ở lỗi đầu.

- [ ] **CON-018** · Chạy kiểm tra trong CI · `INFRA` `S` ⟵ CON-017
  *Xong khi:* lab sai định dạng thì CI đỏ.

- [ ] **CON-019** · Chạy kiểm tra trong pre-commit · `BE` `S` ⟵ CON-017
  *Xong khi:* chỉ kiểm lab đã thay đổi, chạy nhanh.

### 10.3 Đồng bộ lên portal

- [ ] **CON-020** · Script đồng bộ `lab.yaml` lên Firestore · `BE` `L` ⟵ CON-017
  *Xong khi:* chạy được, dữ liệu trên portal khớp repo.

- [ ] **CON-021** · Đồng bộ chạy lại nhiều lần cho cùng kết quả · `BE` `M` ⟵ CON-020
  *Xong khi:* chạy hai lần không tạo bản ghi thừa.

- [ ] **CON-022** · Chạy đồng bộ tự động khi triển khai · `INFRA` `M` ⟵ CON-021
  *Xong khi:* đẩy lab mới lên là portal có, không thao tác tay.

- [ ] **CON-023** · Xoá lab khỏi repo thì ẩn khỏi portal · `BE` `M` ⟵ CON-022
  Ẩn chứ không xoá, để tiến độ cũ không mất.
  *Xong khi:* lab biến khỏi danh sách, `progress` cũ còn nguyên.

- [ ] **CON-024** · Đổi `lab.yaml` thì portal cập nhật · `BE` `S` ⟵ CON-022
  *Xong khi:* đổi tiêu đề, triển khai, portal hiện tiêu đề mới.

- [ ] **CON-025** · Không ghi đè trường do portal quản lý · `BE` `M` ⟵ CON-021
  Một số trường là của portal, đồng bộ không được xoá.
  *Xong khi:* danh sách trường đã chốt, đồng bộ tôn trọng.

- [ ] **CON-026** · Chạy thử đồng bộ không ghi thật · `BE` `S` ⟵ CON-020
  *Xong khi:* in ra sẽ thay đổi gì mà không đổi gì.

- [ ] **CON-027** · Ghi log mỗi lần đồng bộ · `BE` `S` ⟵ CON-022
  *Xong khi:* biết lần nào đổi gì.

### 10.4 Công cụ cho người viết lab

- [ ] **CON-028** · Script tạo khung lab mới · `BE` `M` ⟵ CON-007
  Hỏi vài câu rồi sinh thư mục đủ file.
  *Xong khi:* chạy xong là có lab qua được kiểm tra định dạng.

- [ ] **CON-029** · Khung sinh ra có chú thích hướng dẫn trong từng file · `CONTENT` `S` ⟵ CON-028
  *Xong khi:* người viết lab biết phải điền gì vào đâu.

- [ ] **CON-030** · Script chạy một lab cục bộ · `BE` `M` ⟵ CON-028
  *Xong khi:* một lệnh là dựng lab đó lên máy mình để thử.

- [ ] **CON-031** · Script chạy bộ kiểm cho một lab · `QA` `M` ⟵ VER-004
  *Xong khi:* chạy riêng được, không phải chạy cả bộ.

- [ ] **CON-032** · Lab mẫu hoàn chỉnh để đọc theo · `CONTENT` `L` ⟵ CON-029
  Đầy đủ: `lab.yaml`, seed, hints năm mức, hai kịch bản kiểm, writeup.
  *Xong khi:* người mới đọc lab mẫu là viết được lab của mình.

- [ ] **CON-033** · Lab mẫu có chú thích giải thích từng quyết định · `CONTENT` `M` ⟵ CON-032
  *Xong khi:* mỗi file trong lab mẫu có phần giải thích.

### 10.5 Tài liệu và quy trình

- [ ] **CON-034** · Tài liệu đặc tả định dạng · `DOC` `M` ⟵ CON-006
  *Xong khi:* mỗi trường có: kiểu, bắt buộc không, mặc định, ví dụ.

- [ ] **CON-035** · Hướng dẫn viết lab từ đầu tới khi merge · `DOC` `L` ⟵ CON-033
  *Xong khi:* có đủ các bước, người mới làm theo được.

- [ ] **CON-036** · Quy trình đổi định dạng sau khi đóng băng · `PM` `M` ⟵ CON-005
  Tăng phiên bản, viết di trú, cập nhật lab cũ.
  *Xong khi:* quy trình ghi lại, đã thử trên một thay đổi nhỏ.

- [ ] **CON-037** · Script di trú lab cũ sang phiên bản định dạng mới · `BE` `M` ⟵ CON-036
  *Xong khi:* chạy được, có chế độ thử không ghi.

- [ ] **CON-038** · Quy ước đặt tên thư mục lab · `PM` `S` ⟵ CON-010
  *Xong khi:* quy ước ghi lại, repo hiện tại tuân thủ.

- [ ] **CON-039** · Quy ước đặt tên file trong thư mục lab · `PM` `S` ⟵ CON-038
  *Xong khi:* quy ước ghi lại, bộ nạp dựa vào quy ước này.

### 10.6 Kiểm chứng khép kín

- [ ] **CON-040** · Thử: thêm lab mới và triển khai · `QA` `M` ⟵ CON-022
  *Xong khi:* portal hiện lab mà không sửa dòng code portal nào.

- [ ] **CON-041** · Thử: đổi theme của lab và triển khai · `QA` `S` ⟵ CON-024
  *Xong khi:* giao diện lab đổi, code không đổi.

- [ ] **CON-042** · Thử: đổi module của lab và triển khai · `QA` `S` ⟵ CON-013
  *Xong khi:* chức năng lab đổi, code không đổi.

- [ ] **CON-043** · Thử: xoá lab và triển khai · `QA` `S` ⟵ CON-023
  *Xong khi:* lab ẩn, tiến độ cũ còn.

- [ ] **CON-044** · Thử: lab sai định dạng bị chặn ở CI · `QA` `S` ⟵ CON-018
  *Xong khi:* CI đỏ với thông báo rõ.

- [ ] **CON-045** · Nhờ một người chưa biết dự án viết thử một lab · `PM` `M` ⟵ CON-035
  Phép thử thật cho tài liệu và công cụ.
  *Xong khi:* người đó viết xong mà chỉ hỏi dưới ba câu.

---

## 11 · Bộ kiểm lab tự động — `VER` (50 task)

### 11.1 Khung chạy

- [ ] **VER-001** · Chọn công cụ chạy kịch bản kiểm · `QA` `M`
  Cần gọi được HTTP, giữ phiên, chạy song song.
  *Xong khi:* quyết định ghi lại kèm lý do.

- [ ] **VER-002** · Khung chạy kịch bản dùng chung · `QA` `L` ⟵ VER-001
  *Xong khi:* viết một kịch bản mới chỉ cần quan tâm logic, không lo dựng dẹp.

- [ ] **VER-003** · Tiện ích gọi API của lab trong kịch bản · `QA` `M` ⟵ VER-002
  *Xong khi:* đăng nhập, giữ phiên, gọi endpoint gọn gàng.

- [ ] **VER-004** · Tiện ích lấy thông tin tài khoản seed của tenant · `QA` `M` ⟵ TEN-016
  *Xong khi:* kịch bản biết đăng nhập bằng tài khoản nào.

- [ ] **VER-005** · Tiện ích lấy flag mong đợi của một uid · `QA` `S` ⟵ FLG-041
  *Xong khi:* so sánh được với flag kịch bản lấy ra.

- [ ] **VER-006** · Báo cáo kết quả rõ ràng khi thất bại · `QA` `M` ⟵ VER-002
  Nói rõ bước nào hỏng, nhận được gì, mong đợi gì.
  *Xong khi:* đọc báo cáo là biết sửa chỗ nào.

- [ ] **VER-007** · Chạy nhiều lab song song · `QA` `M` ⟵ VER-002
  *Xong khi:* tổng thời gian giảm rõ, không lab nào ảnh hưởng lab khác.

- [ ] **VER-008** · Đặt thời gian chờ cho từng kịch bản · `QA` `S` ⟵ VER-002
  *Xong khi:* kịch bản treo thì dừng và báo, không kéo cả bộ.

### 11.2 Môi trường kiểm

- [ ] **VER-009** · Dựng môi trường lab tạm cho mỗi lần chạy · `INFRA` `L` ⟵ INF-065
  *Xong khi:* dựng được, kịch bản nối vào được.

- [ ] **VER-010** · Dọn sạch môi trường sau khi chạy · `INFRA` `M` ⟵ VER-009
  *Xong khi:* không container hay dữ liệu nào sót.

- [ ] **VER-011** · Dọn sạch kể cả khi chạy thất bại giữa chừng · `INFRA` `M` ⟵ VER-010
  *Xong khi:* cố tình làm hỏng giữa chừng, vẫn dọn sạch.

- [ ] **VER-012** · Tách dữ liệu môi trường kiểm khỏi dữ liệu thật · `SEC` `M` ⟵ VER-009
  *Xong khi:* môi trường kiểm không có credential prod nào.

- [ ] **VER-013** · Seed môi trường kiểm nhanh · `QA` `M` ⟵ VER-009
  *Xong khi:* thời gian seed không chiếm phần lớn thời gian chạy.

### 11.3 Kịch bản intended

- [ ] **VER-014** · Chuẩn cấu trúc kịch bản intended · `QA` `M` ⟵ VER-003
  *Xong khi:* mọi lab viết theo cùng một khung.

- [ ] **VER-015** · Kịch bản intended khẳng định lấy đúng flag của uid đó · `QA` `M` ⟵ VER-005
  Không chỉ kiểm "có lấy được flag nào đó".
  *Xong khi:* so khớp với flag mong đợi của chính uid đang chạy.

- [ ] **VER-016** · Kịch bản intended chạy được lặp lại · `QA` `S` ⟵ VER-015
  *Xong khi:* chạy hai lần liên tiếp đều xanh.

- [ ] **VER-017** · Kịch bản intended không phụ thuộc thứ tự chạy · `QA` `S` ⟵ VER-016
  *Xong khi:* đảo thứ tự lab vẫn xanh.

### 11.4 Kịch bản negative

- [ ] **VER-018** · Chuẩn cấu trúc kịch bản negative · `SEC` `M` ⟵ VER-003
  *Xong khi:* mọi lab viết theo cùng một khung.

- [ ] **VER-019** · Negative: khách chưa đăng nhập không lấy được flag · `SEC` `M` ⟵ VER-018
  *Xong khi:* chạy cho mọi lab.

- [ ] **VER-020** · Negative: flag không xuất hiện ở trạng thái ban đầu · `SEC` `M` ⟵ VER-019
  Quét mọi response của một lượt duyệt bình thường.
  *Xong khi:* chạy cho mọi lab.

- [ ] **VER-021** · Negative: tài khoản thường không lấy được flag nếu không khai thác · `SEC` `M` ⟵ VER-019
  *Xong khi:* chạy cho mọi lab.

- [ ] **VER-022** · Negative: user tenant khác không đọc được gì của tenant này · `SEC` `L` ⟵ TEN-010
  *Xong khi:* chạy cho mọi lab Class A.

- [ ] **VER-023** · Negative: không lấy được flag của người khác · `SEC` `M` ⟵ VER-022
  *Xong khi:* chạy cho mọi lab.

- [ ] **VER-024** · Negative: endpoint quản trị không mở cho tài khoản thường · `SEC` `M` ⟵ VER-021
  *Xong khi:* chạy cho mọi lab có khu quản trị.

- [ ] **VER-025** · Negative: không có file flag ở thư mục web gốc · `SEC` `S` ⟵ VER-020
  *Xong khi:* chạy cho mọi lab.

### 11.5 Bộ kiểm chung

- [ ] **VER-026** · Bộ kiểm chung chạy cho **mọi** lab Class A · `SEC` `L` ⟵ VER-022
  Không để từng lab tự viết phần này — tự viết là sẽ có lab quên.
  *Xong khi:* thêm lab mới là tự động được kiểm, không cần khai báo gì.

- [ ] **VER-027** · Bộ kiểm chung: cách ly tenant · `SEC` `L` ⟵ VER-026
  *Xong khi:* xanh cho mọi lab Class A hiện có.

- [ ] **VER-028** · Bộ kiểm chung: trạng thái dùng chung đều theo tenant · `SEC` `L` ⟵ TEN-011
  Tồn kho, mã giảm giá, số thứ tự đơn hàng.
  *Xong khi:* xanh cho mọi lab Class A.

- [ ] **VER-029** · Bộ kiểm chung: reset không chạm tenant khác · `SEC` `M` ⟵ TEN-015
  *Xong khi:* xanh cho mọi lab Class A.

- [ ] **VER-030** · Bộ kiểm chung cho lab Class B: cách ly container · `SEC` `L` ⟵ ISO-017
  *Xong khi:* xanh cho mọi lab Class B.

- [ ] **VER-031** · Bộ kiểm chung: header bảo mật có mặt · `SEC` `M` ⟵ INF-038
  *Xong khi:* xanh cho mọi lab.

- [ ] **VER-032** · Bộ kiểm chung: lab chạy bằng user thường · `SEC` `M` ⟵ ISO-001
  *Xong khi:* xanh cho mọi lab.

### 11.6 Tích hợp CI và vận hành

- [ ] **VER-033** · Chạy bộ kiểm trên mỗi pull request · `INFRA` `M` ⟵ VER-011
  *Xong khi:* PR làm hỏng một lab thì CI đỏ.

- [ ] **VER-034** · Chỉ chạy lab bị ảnh hưởng trên PR nhỏ · `INFRA` `M` ⟵ VER-033
  *Xong khi:* sửa một lab chỉ chạy lab đó, thời gian CI giảm rõ.

- [ ] **VER-035** · Chạy toàn bộ theo lịch hằng tuần · `INFRA` `S` ⟵ VER-033
  *Xong khi:* lịch chạy đều, kết quả lưu lại.

- [ ] **VER-036** · Chạy toàn bộ sau mỗi lần nâng phụ thuộc · `INFRA` `S` ⟵ VER-035
  *Xong khi:* tự động kích hoạt khi có PR nâng phụ thuộc.

- [ ] **VER-037** · Lab fail thì tự động ẩn khỏi portal · `BE` `M` ⟵ VER-035
  *Xong khi:* lab hỏng không còn mở được, có nhãn giải thích.

- [ ] **VER-038** · Lab fail thì gửi cảnh báo · `INFRA` `M` ⟵ VER-037
  *Xong khi:* người vận hành nhận được trong vòng vài phút.

- [ ] **VER-039** · Tự hiện lại lab khi bộ kiểm xanh trở lại · `BE` `S` ⟵ VER-037
  *Xong khi:* sửa xong, chạy lại, lab tự mở.

- [ ] **VER-040** · Trang xem trạng thái bộ kiểm từng lab · `FE` `M` ⟵ VER-038
  *Xong khi:* thấy lab nào xanh, lab nào đỏ, hỏng từ lúc nào.

- [ ] **VER-041** · Lưu lịch sử kết quả chạy · `BE` `M` ⟵ VER-040
  *Xong khi:* xem được lab nào hay hỏng nhất.

- [ ] **VER-042** · Đo thời gian chạy toàn bộ · `QA` `S` ⟵ VER-007
  *Xong khi:* có số liệu, biết lab nào chậm nhất.

- [ ] **VER-043** · Đặt ngưỡng thời gian và cảnh báo khi vượt · `QA` `S` ⟵ VER-042
  *Xong khi:* vượt ngưỡng thì có cảnh báo.

### 11.7 Chất lượng và tài liệu

- [ ] **VER-044** · Phát hiện kịch bản chạy lúc xanh lúc đỏ · `QA` `M` ⟵ VER-041
  Kịch bản không ổn định làm cả nhóm mất niềm tin vào CI.
  *Xong khi:* có cơ chế phát hiện và danh sách theo dõi.

- [ ] **VER-045** · Quy trình xử lý kịch bản không ổn định · `PM` `S` ⟵ VER-044
  *Xong khi:* quy trình ghi lại, có hạn sửa chứ không để treo.

- [ ] **VER-046** · Test chính bộ kiểm: cố tình vá lỗ hổng rồi chạy · `QA` `M` ⟵ VER-015
  Nếu vá lỗ hổng mà intended vẫn xanh thì kịch bản sai.
  *Xong khi:* vá lỗ hổng → intended đỏ đúng như mong đợi.

- [ ] **VER-047** · Test chính bộ kiểm: cố tình phá cách ly rồi chạy · `SEC` `M` ⟵ VER-027
  *Xong khi:* phá cách ly → bộ kiểm chung đỏ.

- [ ] **VER-048** · Hướng dẫn viết kịch bản kiểm · `DOC` `M` ⟵ VER-018
  *Xong khi:* có ví dụ đủ cho cả intended và negative.

- [ ] **VER-049** · Tài liệu cách chạy và đọc kết quả bộ kiểm · `DOC` `S` ⟵ VER-006
  *Xong khi:* người mới chạy được và hiểu báo cáo.

- [ ] **VER-050** · Rà soát: mọi lab hiện có đều có đủ hai kịch bản · `QA` `S` ⟵ VER-033
  *Xong khi:* không lab nào thiếu, có kiểm tra tự động trong CI.

---

## Tổng kết đợt 1

Topic 01–11 đã chi tiết hoá. Topic 12–32 ở đợt sau.

### Đã có gì

| # | Topic | Mã | Task |
| --- | --- | --- | --- |
| 01 | Repo, chuẩn code, công cụ | `REP` | 55 |
| 02 | Hạ tầng và triển khai | `INF` | 70 |
| 03 | Xác thực và phân quyền | `AUT` | 60 |
| 04 | Mô hình dữ liệu và rules | `DAT` | 55 |
| 05 | API phía server | `API` | 60 |
| 06 | Hệ thống thiết kế và khung giao diện | `DSN` | 60 |
| 07 | Các trang của portal | `PAG` | 75 |
| 08 | Hệ thống flag | `FLG` | 45 |
| 09 | Hệ thống gợi ý | `HNT` | 50 |
| 10 | Hợp đồng lab | `CON` | 45 |
| 11 | Bộ kiểm lab tự động | `VER` | 50 |

### Còn lại — đợt 2

Topic 12 đến 32: template shop, mô hình tenant, theme, module nghiệp vụ, nội
dung lab chương 1, capstone, orchestrator, cách ly container, Admin Bot,
template nội bộ, nội dung lab chương 2–5, khu quản trị viên, chống gian lận, kiểm
thử, CI/CD, quan sát, bảo mật nền tảng, tài liệu, quy trình nhóm, pháp lý,
trải nghiệm người học.

Ước tính khoảng 1 400 task nữa ở cùng độ mịn.

### Ước lượng công sức đợt 1

Quy đổi thô: `XS` 0,5 điểm · `S` 1 · `M` 3 · `L` 8. Chia cho năng suất thực tế
của nhóm để ra lịch, đừng cộng thẳng thành ngày công.

---
---

# Đợt 2 — Topic 12 đến 32

> Cùng độ mịn và cùng định dạng với đợt 1. Quy ước viết mã, đặt tên, API và lab
> nằm ở `CONVENTIONS.md`; task ở đây không lặp lại.

---

## 12 · Template shop — nền — `SHP` (60 task)

### 12.1 Khung ứng dụng

- [ ] **SHP-001** · Khởi tạo app `lab-shop` · `BE` `M` ⟵ REP-004
  Node/TS, server-rendered, có template engine phía server.
  *Xong khi:* chạy lên, trả một trang có bố cục.

- [ ] **SHP-002** · Chọn template engine · `BE` `S` ⟵ SHP-001
  Phải là engine thật có khả năng tiêm khi cấu hình sai — để chương 3 dùng được.
  *Xong khi:* quyết định ghi vào sổ, kèm lý do.

- [ ] **SHP-003** · Chọn cơ sở dữ liệu cho app lab · `BE` `M` ⟵ SHP-001
  Phải dựng và huỷ nhanh, chạy trong container, hỗ trợ truy vấn thô cho lab SQLi.
  *Xong khi:* quyết định ghi vào sổ.

- [ ] **SHP-004** · Lớp kết nối và vòng đời cơ sở dữ liệu · `BE` `M` ⟵ SHP-003
  *Xong khi:* khởi động, tắt sạch, không rò kết nối khi khởi động lại.

- [ ] **SHP-005** · Khung định tuyến và middleware · `BE` `M` ⟵ SHP-001
  *Xong khi:* có chỗ cắm xác thực, ghi log, xử lý lỗi theo thứ tự chuẩn.

- [ ] **SHP-006** · Xử lý lỗi tập trung cho app lab · `BE` `S` ⟵ SHP-005
  *Xong khi:* lỗi không bắt được vẫn ra trang lỗi, không lộ vết ngăn xếp.

- [ ] **SHP-007** · Trang bố cục chung · `FE` `M` ⟵ SHP-002
  Đầu trang, điều hướng, chân trang, khu nội dung.
  *Xong khi:* mọi trang dùng chung bố cục.

- [ ] **SHP-008** · Endpoint sức khoẻ nội bộ · `BE` `XS` ⟵ SHP-005
  *Xong khi:* trả 200, không lộ thông tin gì thêm.

### 12.2 Dữ liệu và tài khoản

- [ ] **SHP-009** · Sơ đồ dữ liệu: người dùng và vai trò · `BE` `M` ⟵ SHP-004
  *Xong khi:* sơ đồ ghi lại, có di trú tạo bảng.

- [ ] **SHP-010** · Sơ đồ dữ liệu: sản phẩm và danh mục · `BE` `M` ⟵ SHP-009
  *Xong khi:* sơ đồ ghi lại, có di trú.

- [ ] **SHP-011** · Sơ đồ dữ liệu: giỏ hàng và đơn hàng · `BE` `M` ⟵ SHP-010
  *Xong khi:* sơ đồ ghi lại, có di trú.

- [ ] **SHP-012** · Sơ đồ dữ liệu: bình luận và đánh giá · `BE` `S` ⟵ SHP-010
  *Xong khi:* sơ đồ ghi lại, có di trú.

- [ ] **SHP-013** · Đăng ký tài khoản trong shop · `BE` `M` ⟵ SHP-009
  Tài khoản của shop, độc lập với tài khoản portal.
  *Xong khi:* đăng ký được, mật khẩu băm đúng cách.

- [ ] **SHP-014** · Đăng nhập trong shop · `BE` `M` ⟵ SHP-013
  *Xong khi:* đăng nhập, giữ phiên, đăng xuất.

- [ ] **SHP-015** · Phiên và cookie đúng chuẩn · `SEC` `M` ⟵ SHP-014
  *Xong khi:* cờ bảo mật đủ, không gửi sang origin khác.

- [ ] **SHP-016** · Bốn vai trò trong shop · `BE` `M` ⟵ SHP-014
  Khách, người mua, chủ gian hàng, quản trị.
  *Xong khi:* bảng quyền viết ra, mỗi vai trò làm được gì rõ ràng.

- [ ] **SHP-017** · Phân quyền chuẩn ở mọi endpoint · `SEC` `L` ⟵ SHP-016
  Chưa gài lỗ hổng nào. Đây là nền để từng lab tắt đúng một chỗ.
  *Xong khi:* bảng kiểm quyền đầy đủ, không ô nào trống.

- [ ] **SHP-018** · Trang hồ sơ người mua · `BE` `M` ⟵ SHP-014
  *Xong khi:* xem và sửa được thông tin của chính mình.

### 12.3 Mua sắm

- [ ] **SHP-019** · Trang danh mục sản phẩm · `FE` `M` ⟵ SHP-010
  *Xong khi:* hiện danh sách, có ảnh và giá.

- [ ] **SHP-020** · Tìm kiếm sản phẩm · `BE` `M` ⟵ SHP-019
  *Xong khi:* tìm theo tên và mô tả, có phân trang.

- [ ] **SHP-021** · Lọc và sắp xếp sản phẩm · `BE` `M` ⟵ SHP-020
  *Xong khi:* lọc theo danh mục và khoảng giá, sắp theo giá và độ mới.

- [ ] **SHP-022** · Trang chi tiết sản phẩm · `FE` `M` ⟵ SHP-019
  *Xong khi:* ảnh, mô tả, giá, tồn kho, nút thêm giỏ.

- [ ] **SHP-023** · Giỏ hàng: thêm, sửa, xoá · `BE` `M` ⟵ SHP-022
  *Xong khi:* thao tác đủ, tổng tiền tính đúng.

- [ ] **SHP-024** · Giỏ hàng tồn tại qua phiên · `BE` `M` ⟵ SHP-023
  *Xong khi:* đăng xuất rồi vào lại vẫn còn giỏ.

- [ ] **SHP-025** · Kiểm tồn kho khi thêm vào giỏ · `BE` `M` ⟵ SHP-023
  *Xong khi:* không thêm quá số tồn.

- [ ] **SHP-026** · Trang thanh toán nhiều bước · `FE` `L` ⟵ SHP-023
  Địa chỉ, phương thức, xác nhận.
  *Xong khi:* đi hết ba bước, quay lui được.

- [ ] **SHP-027** · Luồng thanh toán giả lập · `BE` `L` ⟵ SHP-026
  Không xử lý tiền thật. Phải có đủ bước để bài bypass luồng có chỗ bám.
  *Xong khi:* đặt được đơn, trạng thái đổi đúng.

- [ ] **SHP-028** · Trừ tồn kho khi đặt hàng · `BE` `M` ⟵ SHP-027
  *Xong khi:* tồn giảm đúng, không âm.

- [ ] **SHP-029** · Mã giảm giá · `BE` `M` ⟵ SHP-027
  *Xong khi:* áp được, tính đúng, có loại theo phần trăm và theo số tiền.

- [ ] **SHP-030** · Mã giảm giá dùng một lần · `BE` `M` ⟵ SHP-029
  Trạng thái dùng chung điển hình — chú ý khi tenant hoá.
  *Xong khi:* dùng lần hai bị từ chối.

- [ ] **SHP-031** · Lịch sử đơn hàng · `FE` `M` ⟵ SHP-027
  *Xong khi:* xem được đơn của mình, có phân trang.

- [ ] **SHP-032** · Trang chi tiết đơn hàng · `FE` `M` ⟵ SHP-031
  *Xong khi:* hiện đủ mặt hàng, tổng tiền, trạng thái, lịch sử chuyển trạng thái.

- [ ] **SHP-033** · Luồng trạng thái đơn hàng · `BE` `M` ⟵ SHP-032
  *Xong khi:* sơ đồ trạng thái viết ra, chuyển sai trạng thái bị chặn.

- [ ] **SHP-034** · Huỷ đơn hàng · `BE` `M` ⟵ SHP-033
  *Xong khi:* huỷ được ở đúng trạng thái cho phép, hoàn tồn kho.

### 12.4 Nội dung người dùng

- [ ] **SHP-035** · Bình luận sản phẩm · `BE` `M` ⟵ SHP-012
  *Xong khi:* viết, sửa, xoá bình luận của mình.

- [ ] **SHP-036** · Đánh giá sao · `BE` `S` ⟵ SHP-035
  *Xong khi:* chấm sao, tính điểm trung bình.

- [ ] **SHP-037** · Tự thoát ký tự khi hiển thị nội dung người dùng · `SEC` `M` ⟵ SHP-035
  Mặc định bật, lab client-side sẽ tắt đúng một chỗ.
  *Xong khi:* chèn thử mã vào bình luận, không chạy.

- [ ] **SHP-038** · Tải ảnh đánh giá · `BE` `L` ⟵ SHP-036
  *Xong khi:* tải lên được, hiển thị được.

- [ ] **SHP-039** · Kiểm loại tệp khi tải ảnh · `SEC` `M` ⟵ SHP-038
  Kiểm theo nội dung, không chỉ theo đuôi.
  *Xong khi:* đổi đuôi tệp không qua được.

- [ ] **SHP-040** · Giới hạn kích thước ảnh tải lên · `SEC` `S` ⟵ SHP-038
  *Xong khi:* vượt ngưỡng bị từ chối trước khi đọc hết.

- [ ] **SHP-041** · Lưu ảnh ngoài thư mục phục vụ web · `SEC` `M` ⟵ SHP-038
  *Xong khi:* không truy cập trực tiếp được bằng đường dẫn đoán ra.

- [ ] **SHP-042** · Phục vụ ảnh qua endpoint có kiểm quyền · `SEC` `M` ⟵ SHP-041
  *Xong khi:* ảnh riêng tư không xem được bởi người khác.

### 12.5 Khu quản trị shop

- [ ] **SHP-043** · Khu quản trị: bố cục và điều hướng · `FE` `M` ⟵ SHP-016
  *Xong khi:* chỉ vai trò quản trị vào được.

- [ ] **SHP-044** · Quản lý sản phẩm · `BE` `M` ⟵ SHP-043
  *Xong khi:* thêm, sửa, ẩn sản phẩm.

- [ ] **SHP-045** · Quản lý đơn hàng · `BE` `M` ⟵ SHP-043
  *Xong khi:* xem mọi đơn, đổi trạng thái.

- [ ] **SHP-046** · Quản lý người dùng · `BE` `M` ⟵ SHP-043
  *Xong khi:* xem danh sách, đổi vai trò, khoá tài khoản.

- [ ] **SHP-047** · Quản lý mã giảm giá · `BE` `M` ⟵ SHP-029
  *Xong khi:* tạo, sửa, vô hiệu hoá.

- [ ] **SHP-048** · Báo cáo doanh thu đơn giản · `BE` `M` ⟵ SHP-045
  *Xong khi:* tổng theo ngày, xuất được.

### 12.6 API

- [ ] **SHP-049** · API REST cho sản phẩm · `BE` `M` ⟵ SHP-022
  *Xong khi:* đủ thao tác đọc, có phân trang.

- [ ] **SHP-050** · API REST cho giỏ hàng · `BE` `M` ⟵ SHP-023
  *Xong khi:* đủ thao tác.

- [ ] **SHP-051** · API REST cho đơn hàng · `BE` `M` ⟵ SHP-032
  *Xong khi:* đọc và tạo đơn, có kiểm quyền.

- [ ] **SHP-052** · API REST cho hồ sơ người dùng · `BE` `M` ⟵ SHP-018
  Điểm bám cho bài mass assignment — mặc định phải chuẩn.
  *Xong khi:* chỉ nhận field trong danh sách trắng.

- [ ] **SHP-053** · Lược đồ GraphQL cho các thực thể chính · `BE` `L` ⟵ SHP-051
  *Xong khi:* truy vấn được sản phẩm, đơn hàng, người dùng.

- [ ] **SHP-054** · Phân quyền ở tầng resolver GraphQL · `SEC` `L` ⟵ SHP-053
  *Xong khi:* mỗi trường nhạy cảm đều có kiểm quyền riêng.

- [ ] **SHP-055** · Tắt tự khám phá lược đồ ở trạng thái mặc định · `SEC` `S` ⟵ SHP-053
  Lab chương 5 sẽ bật lại đúng một chỗ.
  *Xong khi:* truy vấn khám phá bị từ chối.

### 12.7 Vận hành và rà soát

- [ ] **SHP-056** · Ghi log request có cấu trúc · `BE` `M` ⟵ SHP-005
  Phục vụ chấm bước của capstone.
  *Xong khi:* log có uid, đường dẫn, mã kết quả.

- [ ] **SHP-057** · Đóng gói app lab thành ảnh container · `INFRA` `M` ⟵ SHP-001
  *Xong khi:* ảnh build được, chạy được, kích thước hợp lý.

- [ ] **SHP-058** · Chạy container với rootfs chỉ đọc và user thường · `INFRA` `M` ⟵ SHP-057
  *Xong khi:* app vẫn chạy đủ chức năng.

- [ ] **SHP-059** · Rà soát: không lỗ hổng ngoài ý muốn ở trạng thái gốc · `SEC` `L` ⟵ SHP-055
  Rà tay theo danh sách lớp lỗ hổng trong lộ trình.
  *Xong khi:* có báo cáo rà soát, chỗ phát hiện đã sửa.

- [ ] **SHP-060** · Tài liệu bề mặt app shop cho người viết lab · `DOC` `M` ⟵ SHP-059
  Có những chức năng gì, gài lỗ hổng vào đâu được.
  *Xong khi:* người viết lab đọc là biết chọn chỗ bám.

---

## 13 · Mô hình tenant — `TEN` (50 task)

> Topic rủi ro nhất. Một người giữ. Mọi PR cần hai người duyệt.

### 13.1 Nền

- [ ] **TEN-001** · Thiết kế mô hình tenant · `BE` `L` ⟵ SHP-009
  Tenant là gì, ánh xạ sang người học thế nào, vòng đời ra sao.
  *Xong khi:* tài liệu thiết kế đã duyệt.

- [ ] **TEN-002** · Thêm `tenant_id` vào mọi bảng · `BE` `L` ⟵ TEN-001
  *Xong khi:* không bảng nào thiếu, có di trú.

- [ ] **TEN-003** · Đánh chỉ mục theo `tenant_id` · `BE` `M` ⟵ TEN-002
  *Xong khi:* truy vấn theo tenant không quét toàn bảng.

- [ ] **TEN-004** · Lớp repository bắt buộc filter tenant · `BE` `L` ⟵ TEN-002
  *Xong khi:* mọi truy vấn qua lớp này tự thêm điều kiện tenant.

- [ ] **TEN-005** · Không export client cơ sở dữ liệu thô · `SEC` `M` ⟵ TEN-004
  *Xong khi:* ngoài lớp repository không ai gọi được truy vấn trực tiếp.

- [ ] **TEN-006** · Luật lint chặn truy vấn vòng qua repository · `SEC` `M` ⟵ TEN-005
  *Xong khi:* cố tình vi phạm → lint đỏ.

- [ ] **TEN-007** · Lấy tenant từ phiên đã xác thực · `SEC` `M` ⟵ TEN-004
  Không bao giờ từ tham số request, header, hay cookie do client đặt.
  *Xong khi:* rà soát toàn bộ, không chỗ nào đọc tenant từ đầu vào client.

- [ ] **TEN-008** · Ngữ cảnh tenant xuyên suốt một request · `BE` `M` ⟵ TEN-007
  *Xong khi:* không phải truyền tay `tenantId` qua từng lớp hàm.

- [ ] **TEN-009** · Chặn truy vấn khi không có ngữ cảnh tenant · `SEC` `M` ⟵ TEN-008
  Lỗi to tiếng còn hơn im lặng trả dữ liệu mọi tenant.
  *Xong khi:* quên đặt ngữ cảnh → ném lỗi ngay, không trả dữ liệu.

### 13.2 Tenant hoá trạng thái dùng chung

- [ ] **TEN-010** · Tenant hoá sản phẩm và danh mục · `BE` `M` ⟵ TEN-004
  *Xong khi:* mỗi tenant có bộ sản phẩm riêng.

- [ ] **TEN-011** · Tenant hoá tồn kho · `BE` `M` ⟵ TEN-010
  *Xong khi:* người này mua hết hàng không ảnh hưởng người kia.

- [ ] **TEN-012** · Tenant hoá giỏ hàng · `BE` `M` ⟵ TEN-004
  *Xong khi:* giỏ không lẫn giữa các tenant.

- [ ] **TEN-013** · Tenant hoá đơn hàng · `BE` `M` ⟵ TEN-012
  *Xong khi:* lịch sử đơn tách bạch.

- [ ] **TEN-014** · Tenant hoá số thứ tự đơn hàng · `BE` `M` ⟵ TEN-013
  Số chạy chung sẽ lộ số lượng người dùng và tạo điểm lẫn.
  *Xong khi:* mỗi tenant đếm từ đầu.

- [ ] **TEN-015** · Tenant hoá mã giảm giá · `BE` `M` ⟵ TEN-011
  *Xong khi:* mã dùng một lần của người này không ảnh hưởng người kia.

- [ ] **TEN-016** · Tenant hoá bình luận và đánh giá · `BE` `M` ⟵ TEN-010
  *Xong khi:* không thấy bình luận của tenant khác.

- [ ] **TEN-017** · Tenant hoá tệp tải lên · `SEC` `M` ⟵ SHP-041
  *Xong khi:* ảnh của tenant khác không truy cập được.

- [ ] **TEN-018** · Tenant hoá phiên đăng nhập · `SEC` `M` ⟵ SHP-015
  *Xong khi:* phiên của tenant A không dùng được ở tenant B.

- [ ] **TEN-019** · Tenant hoá bộ nhớ đệm · `SEC` `M` ⟵ TEN-004
  Bộ nhớ đệm quên khoá theo tenant là đường rò kinh điển.
  *Xong khi:* khoá đệm luôn gồm tenant, có test.

- [ ] **TEN-020** · Tenant hoá bộ đếm giới hạn tần suất · `SEC` `S` ⟵ TEN-019
  *Xong khi:* người này bị giới hạn không ảnh hưởng người kia.

- [ ] **TEN-021** · Tenant hoá tác vụ nền nếu có · `BE` `M` ⟵ TEN-008
  *Xong khi:* tác vụ nền mang theo ngữ cảnh tenant đúng.

- [ ] **TEN-022** · Rà soát toàn bộ trạng thái dùng chung còn sót · `SEC` `L` ⟵ TEN-021
  Đi qua từng bảng, từng bộ đệm, từng biến toàn cục.
  *Xong khi:* có danh sách đầy đủ, mọi mục đã xử lý.

### 13.3 Cấp phát và vòng đời

- [ ] **TEN-023** · API nội bộ cấp phát tenant · `BE` `M` ⟵ TEN-004
  *Xong khi:* portal gọi được, trả về định danh tenant.

- [ ] **TEN-024** · Bảo vệ API cấp phát bằng khoá nội bộ · `SEC` `M` ⟵ TEN-023
  *Xong khi:* gọi không khoá → 401.

- [ ] **TEN-025** · Nhận `labSecret` khi cấp phát · `SEC` `M` ⟵ FLG-021
  *Xong khi:* app lab giữ secret của chính nó, không giữ gì khác.

- [ ] **TEN-026** · Sinh dữ liệu nghiệp vụ cho tenant mới · `BE` `L` ⟵ TEN-023
  *Xong khi:* tenant mới có sản phẩm, đơn mẫu, dữ liệu đủ trông thật.

- [ ] **TEN-027** · Seed dàn user giả lập · `BE` `M` ⟵ TEN-026
  Nạn nhân, quản trị, vài người mua thường.
  *Xong khi:* đủ vai trò cho mọi lab chương 1.

- [ ] **TEN-028** · Id bản ghi nạn nhân suy theo uid · `SEC` `M` ⟵ FLG-030
  *Xong khi:* hai người học có hai id khác nhau.

- [ ] **TEN-029** · Dữ liệu seed trông thật · `CONTENT` `M` ⟵ TEN-027
  Tên người, tên sản phẩm, địa chỉ hợp lý. Không `test1`, `user2`.
  *Xong khi:* đọc qua không thấy dấu vết dữ liệu giả.

- [ ] **TEN-030** · Dữ liệu seed không chứa thông tin người thật · `LEG` `S` ⟵ TEN-029
  *Xong khi:* đã rà, không trùng người thật nào.

- [ ] **TEN-031** · Seed nhanh, không thành nút cổ chai · `BE` `M` ⟵ TEN-026
  *Xong khi:* đo được thời gian, nằm trong ngưỡng.

- [ ] **TEN-032** · Reset tenant: xoá và seed lại · `BE` `M` ⟵ TEN-026
  *Xong khi:* về trạng thái đầu, tính bằng giây.

- [ ] **TEN-033** · Reset không chạm tenant khác · `SEC` `M` ⟵ TEN-032
  *Xong khi:* có test chạy với hai tenant song song.

- [ ] **TEN-034** · Reset không xoá tiến độ ở portal · `BE` `S` ⟵ TEN-032
  *Xong khi:* mức gợi ý và số lần sai giữ nguyên sau reset.

- [ ] **TEN-035** · Dọn tenant bỏ hoang · `BE` `M` ⟵ TEN-032
  *Xong khi:* tenant không dùng quá ngưỡng thời gian bị dọn, có log.

- [ ] **TEN-036** · Thống kê số tenant đang tồn tại · `BE` `S` ⟵ TEN-035
  *Xong khi:* xem được, phục vụ theo dõi dung lượng.

### 13.4 Kiểm thử cách ly

- [ ] **TEN-037** · Khung test chạy với hai tenant song song · `QA` `L` ⟵ TEN-033
  *Xong khi:* viết một case cách ly mới mất dưới mười phút.

- [ ] **TEN-038** · Test: đọc bản ghi tenant khác theo id · `QA` `M` ⟵ TEN-037
  *Xong khi:* không thấy, trả 404 chứ không 403.

- [ ] **TEN-039** · Test: liệt kê không lẫn bản ghi tenant khác · `QA` `M` ⟵ TEN-037
  *Xong khi:* mọi endpoint danh sách đều sạch.

- [ ] **TEN-040** · Test: tìm kiếm không lẫn tenant khác · `QA` `M` ⟵ TEN-039
  Tìm kiếm hay quên filter nhất.
  *Xong khi:* tìm chuỗi duy nhất của tenant A từ tenant B → không thấy.

- [ ] **TEN-041** · Test: GraphQL không lẫn tenant khác · `QA` `M` ⟵ SHP-054
  *Xong khi:* mọi resolver đều sạch, kể cả trường lồng nhau.

- [ ] **TEN-042** · Test: tệp tải lên không lẫn tenant khác · `QA` `M` ⟵ TEN-017
  *Xong khi:* đoán đường dẫn ảnh tenant khác không mở được.

- [ ] **TEN-043** · Test: tồn kho không lẫn · `QA` `M` ⟵ TEN-011
  *Xong khi:* mua hết ở tenant A, tenant B vẫn mua được.

- [ ] **TEN-044** · Test: mã dùng một lần không lẫn · `QA` `M` ⟵ TEN-015
  *Xong khi:* dùng ở tenant A, tenant B vẫn dùng được.

- [ ] **TEN-045** · Test: bộ nhớ đệm không lẫn · `QA` `M` ⟵ TEN-019
  *Xong khi:* đọc ở tenant A rồi đọc ở tenant B, không trả dữ liệu A.

- [ ] **TEN-046** · Test: phiên không dùng chéo được · `QA` `M` ⟵ TEN-018
  *Xong khi:* cookie tenant A gửi tới tenant B → bị từ chối.

- [ ] **TEN-047** · Bộ test cách ly chạy cho mọi lab Class A · `SEC` `L` ⟵ TEN-046
  Không để từng lab tự viết — tự viết là sẽ có lab quên.
  *Xong khi:* thêm lab mới tự động được kiểm, không khai báo gì thêm.

- [ ] **TEN-048** · Chạy bộ test cách ly trong CI · `INFRA` `M` ⟵ TEN-047
  *Xong khi:* rò một chỗ → CI đỏ.

- [ ] **TEN-049** · Test đối kháng: cố tình phá filter rồi chạy · `SEC` `M` ⟵ TEN-048
  Nếu phá filter mà test vẫn xanh thì test sai.
  *Xong khi:* phá filter → test đỏ như mong đợi.

- [ ] **TEN-050** · Tài liệu mô hình tenant · `DOC` `M` ⟵ TEN-022
  Ranh giới cứng và ranh giới mềm khác nhau thế nào, vì sao.
  *Xong khi:* người viết lab đọc là biết được phép gài lỗ hổng ở đâu.

---

## 14 · Theme và bộ mặt — `THM` (35 task)

### 14.1 Tách lớp

- [ ] **THM-001** · Rà soát mọi chỗ viết cứng màu, font, logo trong shop · `FE` `M` ⟵ SHP-007
  *Xong khi:* có danh sách đầy đủ chỗ cần tách.

- [ ] **THM-002** · Tách màu ra token · `FE` `M` ⟵ THM-001
  *Xong khi:* không còn giá trị màu viết thẳng trong giao diện shop.

- [ ] **THM-003** · Tách font và thang chữ ra token · `FE` `M` ⟵ THM-002
  *Xong khi:* đổi font bằng một chỗ.

- [ ] **THM-004** · Tách khoảng cách và bo góc ra token · `FE` `S` ⟵ THM-003
  *Xong khi:* đổi phong cách bo góc bằng một chỗ.

- [ ] **THM-005** · Tách logo và hình ảnh thương hiệu · `FE` `M` ⟵ THM-002
  *Xong khi:* đổi logo không đụng mã.

- [ ] **THM-006** · Tách chữ hiển thị ra file nội dung · `FE` `L` ⟵ THM-005
  Tên cửa hàng, khẩu hiệu, nhãn nút đặc thù.
  *Xong khi:* đổi giọng cửa hàng không đụng mã.

### 14.2 Cơ chế theme

- [ ] **THM-007** · Chốt định dạng file theme · `DESIGN` `M` ⟵ THM-004
  *Xong khi:* định dạng ghi vào tài liệu, có ví dụ.

- [ ] **THM-008** · Schema kiểm tra file theme · `BE` `M` ⟵ THM-007
  *Xong khi:* theme thiếu token bắt buộc → báo lỗi rõ.

- [ ] **THM-009** · Bộ nạp theme theo `lab.yaml` · `BE` `M` ⟵ THM-008
  *Xong khi:* đổi `theme` trong khai báo là giao diện đổi.

- [ ] **THM-010** · Theme mặc định khi không khai báo · `BE` `S` ⟵ THM-009
  *Xong khi:* lab không khai theme vẫn chạy.

- [ ] **THM-011** · Mỗi theme có bộ dữ liệu mẫu riêng · `BE` `M` ⟵ THM-009
  *Xong khi:* đổi theme thì sản phẩm và tên cửa hàng cũng đổi theo.

- [ ] **THM-012** · Theme không ảnh hưởng logic nghiệp vụ · `SEC` `M` ⟵ THM-011
  *Xong khi:* có test khẳng định cùng kịch bản chạy giống nhau trên mọi theme.

### 14.3 Bốn theme

- [ ] **THM-013** · Theme 1 — siêu thị mini: bảng màu và font · `DESIGN` `M` ⟵ THM-007
  *Xong khi:* token đầy đủ, đạt chuẩn tương phản.

- [ ] **THM-014** · Theme 1 — logo và hình ảnh · `DESIGN` `M` ⟵ THM-013
  *Xong khi:* bộ hình đầy đủ, dùng được.

- [ ] **THM-015** · Theme 1 — dữ liệu mẫu · `CONTENT` `M` ⟵ THM-014
  *Xong khi:* 40–60 sản phẩm, tên và giá hợp lý.

- [ ] **THM-016** · Theme 2 — cửa hàng thời trang: bảng màu và font · `DESIGN` `M` ⟵ THM-007
  *Xong khi:* khác rõ rệt theme 1.

- [ ] **THM-017** · Theme 2 — logo và hình ảnh · `DESIGN` `M` ⟵ THM-016
  *Xong khi:* bộ hình đầy đủ.

- [ ] **THM-018** · Theme 2 — dữ liệu mẫu · `CONTENT` `M` ⟵ THM-017
  *Xong khi:* có thuộc tính riêng của ngành: cỡ, màu.

- [ ] **THM-019** · Theme 3 — cửa hàng điện tử: bảng màu và font · `DESIGN` `M` ⟵ THM-007
  *Xong khi:* khác rõ rệt hai theme trước.

- [ ] **THM-020** · Theme 3 — logo và hình ảnh · `DESIGN` `M` ⟵ THM-019
  *Xong khi:* bộ hình đầy đủ.

- [ ] **THM-021** · Theme 3 — dữ liệu mẫu · `CONTENT` `M` ⟵ THM-020
  *Xong khi:* có thông số kỹ thuật, bảo hành.

- [ ] **THM-022** · Theme 4 — nhà sách: bảng màu và font · `DESIGN` `M` ⟵ THM-007
  *Xong khi:* khác rõ rệt ba theme trước.

- [ ] **THM-023** · Theme 4 — logo và hình ảnh · `DESIGN` `M` ⟵ THM-022
  *Xong khi:* bộ hình đầy đủ.

- [ ] **THM-024** · Theme 4 — dữ liệu mẫu · `CONTENT` `M` ⟵ THM-023
  *Xong khi:* có tác giả, nhà xuất bản, năm.

### 14.4 Hình ảnh và quyền dùng

- [ ] **THM-025** · Chốt nguồn hình ảnh dùng được · `LEG` `M` ⟵ THM-014
  *Xong khi:* danh sách nguồn và giấy phép ghi lại.

- [ ] **THM-026** · Kiểm quyền dùng mọi hình đã đưa vào · `LEG` `M` ⟵ THM-025
  *Xong khi:* mỗi hình có nguồn và giấy phép ghi lại.

- [ ] **THM-027** · Tối ưu kích thước hình · `FE` `M` ⟵ THM-026
  *Xong khi:* trang danh mục tải nhanh ở mạng chậm.

- [ ] **THM-028** · Hình dự phòng khi thiếu · `FE` `S` ⟵ THM-027
  *Xong khi:* sản phẩm không có ảnh vẫn hiển thị gọn.

### 14.5 Công cụ và kiểm chứng

- [ ] **THM-029** · Trang xem thử mọi theme cạnh nhau · `FE` `M` ⟵ THM-024
  *Xong khi:* so sánh được nhanh, chỉ nội bộ.

- [ ] **THM-030** · Script tạo khung theme mới · `BE` `M` ⟵ THM-008
  *Xong khi:* sinh ra theme qua được kiểm tra schema.

- [ ] **THM-031** · Kiểm tương phản tự động cho mọi theme · `QA` `M` ⟵ THM-024
  *Xong khi:* chạy trong CI, theme không đạt → đỏ.

- [ ] **THM-032** · Kiểm hiển thị dấu tiếng Việt trên mọi font · `QA` `S` ⟵ THM-022
  *Xong khi:* không font nào vỡ dấu ở bất kỳ độ đậm nào.

- [ ] **THM-033** · Test: đổi theme không đổi kết quả kịch bản kiểm · `QA` `M` ⟵ THM-012
  *Xong khi:* chạy `verify.intended` của một lab trên bốn theme, đều xanh.

- [ ] **THM-034** · Hướng dẫn viết theme mới · `DOC` `M` ⟵ THM-030
  *Xong khi:* người mạnh frontend làm được mà không cần hỏi.

- [ ] **THM-035** · Phân công theme cho từng lab chương 1 · `CONTENT` `S` ⟵ THM-024
  Tránh hai lab liền nhau dùng cùng theme.
  *Xong khi:* bảng phân công ghi vào `lab.yaml` từng lab.

---

## 15 · Module nghiệp vụ — `MOD` (55 task)

### 15.1 Cơ chế

- [ ] **MOD-001** · Thiết kế cơ chế bật tắt module · `BE` `L` ⟵ SHP-005
  *Xong khi:* tài liệu thiết kế đã duyệt, nêu rõ module ảnh hưởng gì.

- [ ] **MOD-002** · Khai báo module trong `lab.yaml` · `BE` `M` ⟵ MOD-001, CON-002
  *Xong khi:* khai được danh sách module, schema kiểm tra.

- [ ] **MOD-003** · Bộ nạp module lúc khởi động app lab · `BE` `M` ⟵ MOD-002
  *Xong khi:* đọc khai báo, bật đúng module.

- [ ] **MOD-004** · Module tắt thì route không tồn tại · `SEC` `M` ⟵ MOD-003
  Ẩn khỏi giao diện là chưa đủ.
  *Xong khi:* gọi thẳng đường dẫn của module tắt → 404.

- [ ] **MOD-005** · Module tắt thì không có trong lược đồ GraphQL · `SEC` `M` ⟵ MOD-004
  *Xong khi:* truy vấn trường của module tắt → lỗi lược đồ.

- [ ] **MOD-006** · Module tắt thì không seed dữ liệu liên quan · `BE` `M` ⟵ MOD-003
  *Xong khi:* bảng của module tắt rỗng.

- [ ] **MOD-007** · Điều hướng tự ẩn mục của module tắt · `FE` `S` ⟵ MOD-003
  *Xong khi:* không có liên kết chết.

- [ ] **MOD-008** · Khai báo phụ thuộc giữa các module · `BE` `M` ⟵ MOD-002
  *Xong khi:* bật module cần module khác mà không bật → báo lỗi lúc khởi động.

### 15.2 Module duyệt đơn nhiều cấp

- [ ] **MOD-009** · Sơ đồ dữ liệu quy trình duyệt · `BE` `M` ⟵ MOD-003
  *Xong khi:* sơ đồ ghi lại, có di trú.

- [ ] **MOD-010** · Cấu hình số cấp duyệt · `BE` `M` ⟵ MOD-009
  *Xong khi:* đổi số cấp bằng cấu hình, không đụng mã.

- [ ] **MOD-011** · Gửi đơn chờ duyệt · `BE` `M` ⟵ MOD-009
  *Xong khi:* đơn vào hàng chờ đúng cấp đầu.

- [ ] **MOD-012** · Duyệt và từ chối đơn · `BE` `M` ⟵ MOD-011
  *Xong khi:* chuyển cấp đúng, từ chối thì dừng.

- [ ] **MOD-013** · Uỷ quyền người duyệt thay · `BE` `M` ⟵ MOD-012
  Bề mặt tốt cho bài phân quyền.
  *Xong khi:* uỷ quyền có thời hạn, có ghi log ai duyệt thay ai.

- [ ] **MOD-014** · Lịch sử duyệt của một đơn · `BE` `M` ⟵ MOD-012
  *Xong khi:* xem được ai duyệt lúc nào, ghi chú gì.

- [ ] **MOD-015** · Giao diện hàng chờ cho người duyệt · `FE` `M` ⟵ MOD-012
  *Xong khi:* lọc theo cấp và trạng thái.

- [ ] **MOD-016** · Thông báo khi có đơn chờ duyệt · `BE` `M` ⟵ MOD-015
  *Xong khi:* người duyệt thấy số đơn đang chờ.

- [ ] **MOD-017** · Phân quyền chuẩn cho toàn module · `SEC` `M` ⟵ MOD-016
  *Xong khi:* bảng kiểm quyền đầy đủ, chưa có lỗ hổng cố ý.

- [ ] **MOD-018** · Tenant hoá toàn module · `SEC` `M` ⟵ TEN-004
  *Xong khi:* qua bộ test cách ly.

### 15.3 Module ví nội bộ

- [ ] **MOD-019** · Sơ đồ dữ liệu ví và giao dịch · `BE` `M` ⟵ MOD-003
  *Xong khi:* sơ đồ ghi lại, có di trú.

- [ ] **MOD-020** · Nạp tiền vào ví · `BE` `M` ⟵ MOD-019
  *Xong khi:* số dư tăng đúng, ghi giao dịch.

- [ ] **MOD-021** · Trừ tiền khi thanh toán bằng ví · `BE` `M` ⟵ MOD-020
  *Xong khi:* số dư giảm đúng, không cho âm.

- [ ] **MOD-022** · Giao dịch ví chạy trong một khối nguyên tử · `BE` `M` ⟵ MOD-021
  *Xong khi:* lỗi giữa chừng không để lại trạng thái dở.

- [ ] **MOD-023** · Lịch sử giao dịch ví · `FE` `M` ⟵ MOD-021
  *Xong khi:* xem được, có phân trang, số dư khớp tổng giao dịch.

- [ ] **MOD-024** · Điểm thưởng và quy đổi · `BE` `M` ⟵ MOD-021
  *Xong khi:* tích điểm theo đơn, đổi điểm ra số dư.

- [ ] **MOD-025** · Chuyển tiền giữa hai ví trong cùng tenant · `BE` `M` ⟵ MOD-022
  *Xong khi:* chuyển được, hai bên khớp sổ.

- [ ] **MOD-026** · Hoàn tiền khi huỷ đơn · `BE` `M` ⟵ MOD-021
  *Xong khi:* hoàn đúng số, ghi giao dịch đối ứng.

- [ ] **MOD-027** · Đối soát số dư và tổng giao dịch · `QA` `M` ⟵ MOD-026
  *Xong khi:* có script kiểm, chạy định kỳ, không lệch.

- [ ] **MOD-028** · Phân quyền chuẩn cho toàn module · `SEC` `M` ⟵ MOD-026
  *Xong khi:* bảng kiểm quyền đầy đủ.

- [ ] **MOD-029** · Tenant hoá toàn module · `SEC` `M` ⟵ TEN-004
  *Xong khi:* qua bộ test cách ly.

### 15.4 Module nhiều gian hàng

- [ ] **MOD-030** · Sơ đồ dữ liệu gian hàng · `BE` `M` ⟵ MOD-003
  *Xong khi:* sơ đồ ghi lại, có di trú.

- [ ] **MOD-031** · Gán sản phẩm cho gian hàng · `BE` `M` ⟵ MOD-030
  *Xong khi:* mỗi sản phẩm thuộc đúng một gian.

- [ ] **MOD-032** · Vai trò chủ gian hàng · `BE` `M` ⟵ MOD-030
  *Xong khi:* chủ gian chỉ sửa được sản phẩm của gian mình.

- [ ] **MOD-033** · Khu quản lý của chủ gian · `FE` `L` ⟵ MOD-032
  Bề mặt tốt cho bài nâng vai trò.
  *Xong khi:* quản lý sản phẩm, đơn hàng, thông tin gian.

- [ ] **MOD-034** · Tách đơn theo gian hàng · `BE` `M` ⟵ MOD-031
  *Xong khi:* đơn mua nhiều gian tách thành nhiều đơn con.

- [ ] **MOD-035** · Báo cáo doanh thu theo gian · `BE` `M` ⟵ MOD-034
  *Xong khi:* chủ gian chỉ xem được số của gian mình.

- [ ] **MOD-036** · Đăng ký mở gian hàng · `BE` `M` ⟵ MOD-032
  *Xong khi:* có luồng duyệt, chỉ quản trị duyệt được.

- [ ] **MOD-037** · Phân quyền chuẩn cho toàn module · `SEC` `M` ⟵ MOD-036
  *Xong khi:* bảng kiểm quyền đầy đủ.

- [ ] **MOD-038** · Tenant hoá toàn module · `SEC` `M` ⟵ TEN-004
  *Xong khi:* qua bộ test cách ly.

### 15.5 Module đại lý và hạn mức

- [ ] **MOD-039** · Sơ đồ dữ liệu đại lý và hạn mức · `BE` `M` ⟵ MOD-003
  *Xong khi:* sơ đồ ghi lại, có di trú.

- [ ] **MOD-040** · Cấp hạn mức cho đại lý · `BE` `M` ⟵ MOD-039
  *Xong khi:* quản trị cấp được, có lịch sử thay đổi.

- [ ] **MOD-041** · Đặt hàng trong hạn mức · `BE` `M` ⟵ MOD-040
  *Xong khi:* vượt hạn mức bị chặn.

- [ ] **MOD-042** · Giá riêng theo đại lý · `BE` `M` ⟵ MOD-041
  *Xong khi:* đại lý thấy giá của mình, không thấy giá đại lý khác.

- [ ] **MOD-043** · Công nợ và kỳ thanh toán · `BE` `M` ⟵ MOD-041
  *Xong khi:* tính đúng, có báo cáo.

- [ ] **MOD-044** · Giải phóng hạn mức khi thanh toán · `BE` `M` ⟵ MOD-043
  *Xong khi:* hạn mức khả dụng tăng lại đúng.

- [ ] **MOD-045** · Phân quyền chuẩn cho toàn module · `SEC` `M` ⟵ MOD-044
  *Xong khi:* bảng kiểm quyền đầy đủ.

- [ ] **MOD-046** · Tenant hoá toàn module · `SEC` `M` ⟵ TEN-004
  *Xong khi:* qua bộ test cách ly.

### 15.6 Tổ hợp và kiểm thử

- [ ] **MOD-047** · Test bật từng module riêng lẻ · `QA` `M` ⟵ MOD-046
  *Xong khi:* bốn module đều chạy độc lập được.

- [ ] **MOD-048** · Test bật từng cặp module · `QA` `L` ⟵ MOD-047
  Sáu cặp.
  *Xong khi:* không cặp nào làm vỡ cái nào.

- [ ] **MOD-049** · Test bật cả bốn module · `QA` `M` ⟵ MOD-048
  *Xong khi:* app chạy đủ chức năng.

- [ ] **MOD-050** · Test cách ly tenant cho mọi tổ hợp · `SEC` `L` ⟵ MOD-049
  *Xong khi:* không tổ hợp nào rò.

- [ ] **MOD-051** · Đo thời gian khởi động theo số module bật · `QA` `S` ⟵ MOD-049
  *Xong khi:* có số liệu, nằm trong ngưỡng chấp nhận.

- [ ] **MOD-052** · Rà soát: module nào tạo trạng thái dùng chung mới · `SEC` `M` ⟵ MOD-050
  *Xong khi:* danh sách đã rà, mọi mục đã tenant hoá.

- [ ] **MOD-053** · Tài liệu từng module cho người viết lab · `DOC` `M` ⟵ MOD-052
  Module này thêm bề mặt gì, gài lỗ hổng vào đâu hợp lý.
  *Xong khi:* bốn trang, mỗi module một trang.

- [ ] **MOD-054** · Hướng dẫn thêm module mới · `DOC` `M` ⟵ MOD-053
  *Xong khi:* có checklist, gồm cả bước tenant hoá và test cách ly.

- [ ] **MOD-055** · Phân công tổ hợp module cho từng lab chương 1 · `CONTENT` `S` ⟵ MOD-049
  *Xong khi:* bảng phân công ghi vào `lab.yaml` từng lab.

---

## 16 · Nội dung lab chương 1 — `L01` (60 task)

> Mọi lab chương 1 đều Class A, đều trên template shop.

### 16.1 Tài liệu nguyên lý

- [ ] **L01-001** · Đề cương tài liệu nguyên lý chương 1 · `CONTENT` `M`
  *Xong khi:* đề cương duyệt xong, nêu rõ mỗi mục dạy gì.

- [ ] **L01-002** · Viết: kiểm soát truy cập là gì · `CONTENT` `M` ⟵ L01-001
  *Xong khi:* đọc hiểu được bởi người chưa biết gì, không nhắc bài cụ thể.

- [ ] **L01-003** · Viết: phân quyền dọc và ngang khác nhau thế nào · `CONTENT` `M` ⟵ L01-002
  *Xong khi:* có ví dụ cho từng loại.

- [ ] **L01-004** · Viết: tham chiếu đối tượng trực tiếp · `CONTENT` `M` ⟵ L01-003
  *Xong khi:* giải thích nguyên lý, không nêu cách khai thác bài nào.

- [ ] **L01-005** · Viết: gán thuộc tính hàng loạt · `CONTENT` `M` ⟵ L01-004
  *Xong khi:* giải thích vì sao khung làm việc dễ dính.

- [ ] **L01-006** · Viết: luồng nghiệp vụ và chỗ bỏ bước · `CONTENT` `M` ⟵ L01-005
  *Xong khi:* giải thích khái niệm trạng thái hợp lệ.

- [ ] **L01-007** · Viết: cách phòng tránh từng loại · `CONTENT` `M` ⟵ L01-006
  Phần này quan trọng — người học sẽ đi làm và phải vá, không chỉ phá.
  *Xong khi:* mỗi loại có cách phòng cụ thể, có mã ví dụ.

- [ ] **L01-008** · Rà soát: tài liệu không tiết lộ bài nào · `SEC` `S` ⟵ L01-007
  *Xong khi:* đã rà, không có chi tiết chỉ đúng vào một lab.

### 16.2 Lab 1 — xem đơn hàng của người khác

- [ ] **L01-009** · Thiết kế lab 1: chọn điểm gài và chuỗi khai thác · `SEC` `M` ⟵ SHP-051
  *Xong khi:* tài liệu thiết kế nội bộ, nêu rõ tắt cơ chế nào.

- [ ] **L01-010** · Viết `lab.yaml` cho lab 1 · `BE` `S` ⟵ L01-009
  *Xong khi:* qua kiểm tra schema.

- [ ] **L01-011** · Gài lỗ hổng, có dấu `VULN(` · `SEC` `M` ⟵ L01-009
  *Xong khi:* chỉ tắt đúng một cơ chế, có chú thích giải thích.

- [ ] **L01-012** · Seed dữ liệu riêng cho lab 1 · `BE` `M` ⟵ L01-010
  *Xong khi:* có đơn của nạn nhân chứa flag, id suy theo uid.

- [ ] **L01-013** · `verify.intended` cho lab 1 · `QA` `M` ⟵ L01-011
  *Xong khi:* chạy chuỗi khai thác, lấy đúng flag của uid đang chạy.

- [ ] **L01-014** · `verify.negative` cho lab 1 · `SEC` `M` ⟵ L01-013
  *Xong khi:* đủ các khẳng định chuẩn.

- [ ] **L01-015** · Viết năm mức gợi ý cho lab 1 · `CONTENT` `M` ⟵ L01-011
  *Xong khi:* qua checklist rà soát gợi ý.

- [ ] **L01-016** · Viết writeup cho lab 1 · `CONTENT` `M` ⟵ L01-015
  *Xong khi:* theo khung chuẩn, phần suy luận đầy đủ.

### 16.3 Lab 2 — tự nâng vai trò khi cập nhật hồ sơ

- [ ] **L01-017** · Thiết kế lab 2 · `SEC` `M` ⟵ SHP-052, MOD-033
  *Xong khi:* tài liệu thiết kế nội bộ.

- [ ] **L01-018** · Viết `lab.yaml` cho lab 2 · `BE` `S` ⟵ L01-017
  *Xong khi:* qua kiểm tra schema, khai module nhiều gian hàng.

- [ ] **L01-019** · Gài lỗ hổng, có dấu `VULN(` · `SEC` `M` ⟵ L01-017
  *Xong khi:* chỉ tắt đúng một cơ chế.

- [ ] **L01-020** · Seed dữ liệu riêng cho lab 2 · `BE` `M` ⟵ L01-018
  *Xong khi:* có gian hàng và dữ liệu đủ cho chuỗi khai thác.

- [ ] **L01-021** · `verify.intended` cho lab 2 · `QA` `M` ⟵ L01-019
  *Xong khi:* xanh.

- [ ] **L01-022** · `verify.negative` cho lab 2 · `SEC` `M` ⟵ L01-021
  *Xong khi:* xanh.

- [ ] **L01-023** · Viết năm mức gợi ý cho lab 2 · `CONTENT` `M` ⟵ L01-019
  *Xong khi:* qua checklist.

- [ ] **L01-024** · Viết writeup cho lab 2 · `CONTENT` `M` ⟵ L01-023
  *Xong khi:* theo khung chuẩn.

### 16.4 Lab 3 — vào khu quản trị không qua điều hướng

- [ ] **L01-025** · Thiết kế lab 3 · `SEC` `M` ⟵ MOD-015
  *Xong khi:* tài liệu thiết kế nội bộ.

- [ ] **L01-026** · Viết `lab.yaml` cho lab 3 · `BE` `S` ⟵ L01-025
  *Xong khi:* qua kiểm tra schema, khai module duyệt đơn nhiều cấp.

- [ ] **L01-027** · Gài lỗ hổng, có dấu `VULN(` · `SEC` `M` ⟵ L01-025
  *Xong khi:* chỉ tắt đúng một cơ chế.

- [ ] **L01-028** · Tên đường dẫn khu quản trị suy theo uid · `SEC` `M` ⟵ FLG-031
  Để payload không dùng chung được.
  *Xong khi:* hai người học có hai đường dẫn khác nhau.

- [ ] **L01-029** · Seed dữ liệu riêng cho lab 3 · `BE` `M` ⟵ L01-026
  *Xong khi:* có đơn chờ duyệt và dữ liệu quản trị chứa flag.

- [ ] **L01-030** · `verify.intended` cho lab 3 · `QA` `M` ⟵ L01-028
  *Xong khi:* xanh.

- [ ] **L01-031** · `verify.negative` cho lab 3 · `SEC` `M` ⟵ L01-030
  *Xong khi:* xanh.

- [ ] **L01-032** · Viết năm mức gợi ý cho lab 3 · `CONTENT` `M` ⟵ L01-027
  *Xong khi:* qua checklist.

- [ ] **L01-033** · Viết writeup cho lab 3 · `CONTENT` `M` ⟵ L01-032
  *Xong khi:* theo khung chuẩn.

### 16.5 Lab 4 — lấy hàng không qua bước thanh toán

- [ ] **L01-034** · Thiết kế lab 4 · `SEC` `L` ⟵ SHP-027, MOD-021
  Lab khó nhất chương; chuỗi dài hơn ba lab trước.
  *Xong khi:* tài liệu thiết kế nội bộ.

- [ ] **L01-035** · Viết `lab.yaml` cho lab 4 · `BE` `S` ⟵ L01-034
  *Xong khi:* qua kiểm tra schema, khai module ví nội bộ.

- [ ] **L01-036** · Gài lỗ hổng, có dấu `VULN(` · `SEC` `M` ⟵ L01-034
  *Xong khi:* chỉ tắt đúng một cơ chế trong luồng thanh toán.

- [ ] **L01-037** · Bảo đảm trạng thái đơn vẫn nhất quán sau khai thác · `BE` `M` ⟵ L01-036
  Khai thác không được để app vào trạng thái hỏng không reset nổi.
  *Xong khi:* sau khai thác, reset vẫn đưa về trạng thái sạch.

- [ ] **L01-038** · Seed dữ liệu riêng cho lab 4 · `BE` `M` ⟵ L01-035
  *Xong khi:* có số dư ví, sản phẩm đích, flag ở đúng chỗ.

- [ ] **L01-039** · `verify.intended` cho lab 4 · `QA` `M` ⟵ L01-037
  *Xong khi:* xanh.

- [ ] **L01-040** · `verify.negative` cho lab 4 · `SEC` `M` ⟵ L01-039
  *Xong khi:* xanh, gồm cả khẳng định không mua được bằng đường thường.

- [ ] **L01-041** · Viết năm mức gợi ý cho lab 4 · `CONTENT` `M` ⟵ L01-036
  *Xong khi:* qua checklist.

- [ ] **L01-042** · Viết writeup cho lab 4 · `CONTENT` `M` ⟵ L01-041
  *Xong khi:* theo khung chuẩn.

### 16.6 Rà soát toàn chương

- [ ] **L01-043** · Rà soát: mỗi lab chỉ tắt một cơ chế · `SEC` `M` ⟵ L01-036
  *Xong khi:* đã rà bốn lab, có báo cáo.

- [ ] **L01-044** · Rà soát: mọi dấu `VULN(` khớp một lab đang tồn tại · `SEC` `S` ⟵ L01-043
  *Xong khi:* không dấu nào mồ côi.

- [ ] **L01-045** · Rà soát: flag không lộ ở trạng thái đầu · `SEC` `M` ⟵ L01-043
  *Xong khi:* xanh cho bốn lab.

- [ ] **L01-046** · Rà soát: không lab nào giải được bằng công cụ quét tự động · `SEC` `M` ⟵ L01-045
  *Xong khi:* chạy thử một công cụ quét, không lab nào ra flag.

- [ ] **L01-047** · Rà soát: mức L3 không chứa payload · `SEC` `S` ⟵ L01-041
  *Xong khi:* đã rà bốn lab.

- [ ] **L01-048** · Rà soát: độ khó tăng dần qua bốn lab · `CONTENT` `M` ⟵ L01-042
  *Xong khi:* có đánh giá, thứ tự đã điều chỉnh nếu cần.

- [ ] **L01-049** · Rà soát: không hai lab dùng cùng theme liền nhau · `CONTENT` `S` ⟵ THM-035
  *Xong khi:* bảng phân công đã kiểm.

- [ ] **L01-050** · Rà soát: không hai lab dùng cùng tổ hợp module · `CONTENT` `S` ⟵ MOD-055
  *Xong khi:* bảng phân công đã kiểm.

### 16.7 Dạy thử và hiệu chỉnh

- [ ] **L01-051** · Chuẩn bị buổi dạy thử · `PM` `M` ⟵ L01-048
  Chọn người, chuẩn bị tài khoản, chuẩn bị cách ghi nhận.
  *Xong khi:* kế hoạch viết ra, người đã nhận lời.

- [ ] **L01-052** · Dạy thử lab 1 với người ngoài · `PM` `M` ⟵ L01-051
  *Xong khi:* có ghi chép chỗ tắc và thời gian giải.

- [ ] **L01-053** · Dạy thử lab 2 với người ngoài · `PM` `M` ⟵ L01-052
  *Xong khi:* có ghi chép.

- [ ] **L01-054** · Dạy thử lab 3 với người ngoài · `PM` `M` ⟵ L01-053
  *Xong khi:* có ghi chép.

- [ ] **L01-055** · Dạy thử lab 4 với người ngoài · `PM` `M` ⟵ L01-054
  *Xong khi:* có ghi chép.

- [ ] **L01-056** · Đọc toàn bộ ghi chú L3 của đợt dạy thử · `CONTENT` `M` ⟵ L01-055
  Đây là dữ liệu tốt nhất về chỗ đề bài gây hiểu sai.
  *Xong khi:* có tổng hợp chỗ hiểu sai lặp lại.

- [ ] **L01-057** · Sửa mô tả lab theo kết quả dạy thử · `CONTENT` `M` ⟵ L01-056
  *Xong khi:* chỗ gây hiểu sai đã sửa.

- [ ] **L01-058** · Sửa gợi ý theo kết quả dạy thử · `CONTENT` `M` ⟵ L01-056
  *Xong khi:* mức nào vô dụng đã viết lại.

- [ ] **L01-059** · Hiệu chỉnh ngưỡng mở gợi ý theo dữ liệu thật · `PM` `M` ⟵ HNT-049
  *Xong khi:* ngưỡng mới dựa trên phân bố thật.

- [ ] **L01-060** · Chạy lại toàn bộ bộ kiểm sau khi sửa · `QA` `S` ⟵ L01-058
  *Xong khi:* bốn lab vẫn xanh.

---

## 17 · Capstone — `CAP` (45 task)

### 17.1 Thiết kế chuỗi

- [ ] **CAP-001** · Chốt nguyên tắc thiết kế capstone · `SEC` `M` ⟵ L01-043
  Ba bước, mỗi bước một lớp lỗ hổng đã học, bước sau cần kết quả bước trước.
  *Xong khi:* nguyên tắc ghi vào tài liệu.

- [ ] **CAP-002** · Thiết kế bước 1: điểm vào · `SEC` `M` ⟵ CAP-001
  *Xong khi:* nêu rõ lỗ hổng, giá trị trung gian thu được.

- [ ] **CAP-003** · Thiết kế bước 2: dùng kết quả bước 1 · `SEC` `M` ⟵ CAP-002
  *Xong khi:* nêu rõ phụ thuộc, không bỏ qua bước 1 được.

- [ ] **CAP-004** · Thiết kế bước 3: chạm tới flag · `SEC` `M` ⟵ CAP-003
  *Xong khi:* nêu rõ phụ thuộc.

- [ ] **CAP-005** · Rà soát: không bước nào bỏ qua được · `SEC` `M` ⟵ CAP-004
  Rà bằng lập luận trước khi viết mã.
  *Xong khi:* có phân tích viết ra, mọi đường tắt nghĩ ra được đều đã bịt.

- [ ] **CAP-006** · Mọi giá trị trung gian suy theo uid · `SEC` `M` ⟵ FLG-005
  *Xong khi:* không giá trị cố định nào trong chuỗi.

- [ ] **CAP-007** · Chọn tổ hợp module cho capstone · `CONTENT` `S` ⟵ MOD-049
  *Xong khi:* tổ hợp khác mọi lab trong chương.

- [ ] **CAP-008** · Chọn theme cho capstone · `CONTENT` `XS` ⟵ THM-035
  *Xong khi:* theme chưa dùng trong chương.

### 17.2 Hiện thực

- [ ] **CAP-009** · Viết `lab.yaml` cho capstone · `BE` `S` ⟵ CAP-007
  *Xong khi:* `mode: capstone`, `tags` rỗng, qua kiểm tra schema.

- [ ] **CAP-010** · Gài lỗ hổng bước 1 · `SEC` `M` ⟵ CAP-002
  *Xong khi:* có dấu `VULN(`, chỉ tắt một cơ chế.

- [ ] **CAP-011** · Gài lỗ hổng bước 2 · `SEC` `M` ⟵ CAP-003
  *Xong khi:* có dấu `VULN(`.

- [ ] **CAP-012** · Gài lỗ hổng bước 3 · `SEC` `M` ⟵ CAP-004
  *Xong khi:* có dấu `VULN(`.

- [ ] **CAP-013** · Seed dữ liệu cho capstone · `BE` `M` ⟵ CAP-009
  *Xong khi:* đủ dữ liệu cho cả ba bước, trông như hệ thống đang chạy thật.

- [ ] **CAP-014** · Mô tả lab rất ngắn, không gợi ý gì · `CONTENT` `S` ⟵ CAP-009
  *Xong khi:* chỉ nói đây là bài tổng kết chương và mục tiêu là lấy flag.

### 17.3 Chấm bước

- [ ] **CAP-015** · Thiết kế cách phát hiện từng bước ở server · `BE` `M` ⟵ SHP-056
  *Xong khi:* nêu rõ tín hiệu nào chứng tỏ đã đạt bước.

- [ ] **CAP-016** · Phát hiện bước 1 · `BE` `M` ⟵ CAP-015
  *Xong khi:* đạt thật mới ghi nhận, ghé trang không tính.

- [ ] **CAP-017** · Phát hiện bước 2 · `BE` `M` ⟵ CAP-016
  *Xong khi:* xanh.

- [ ] **CAP-018** · Phát hiện bước 3 · `BE` `M` ⟵ CAP-017
  *Xong khi:* xanh.

- [ ] **CAP-019** · Báo bước về portal qua API nội bộ · `BE` `M` ⟵ API-025
  *Xong khi:* portal nhận và lưu, ghi nhận một lần.

- [ ] **CAP-020** · Chống giả mạo tín hiệu bước · `SEC` `M` ⟵ CAP-019
  *Xong khi:* gọi API nội bộ từ ngoài không tăng số bước.

- [ ] **CAP-021** · Không đếm trùng khi lặp lại cùng bước · `BE` `S` ⟵ CAP-019
  *Xong khi:* làm lại bước 1 nhiều lần, số vẫn là 1.

- [ ] **CAP-022** · Đồng hồ bước trả đúng hai con số · `BE` `S` ⟵ API-016
  *Xong khi:* không tên bước, không mô tả, không cờ nào khác.

- [ ] **CAP-023** · Kiểm tra payload không lộ cấu trúc bài · `SEC` `M` ⟵ CAP-022
  *Xong khi:* xem toàn bộ response và mã trang, không suy ra được bước là gì.

- [ ] **CAP-024** · Đồng hồ bước cập nhật trong vài giây · `FE` `M` ⟵ PAG-045
  *Xong khi:* đạt bước mới, số đổi mà không cần tải lại.

### 17.4 Ẩn thông tin

- [ ] **CAP-025** · Ẩn tags ở server cho chế độ capstone · `SEC` `S` ⟵ API-024
  *Xong khi:* gọi thẳng API không thấy.

- [ ] **CAP-026** · Ẩn lớp lỗ hổng và loại lab · `SEC` `S` ⟵ CAP-025
  *Xong khi:* không trường nào trong response gợi ý lớp lỗ hổng.

- [ ] **CAP-027** · Không có khu gợi ý, kể cả phần khoá · `FE` `S` ⟵ PAG-041
  *Xong khi:* mã trang không có dấu vết khu gợi ý.

- [ ] **CAP-028** · API gợi ý từ chối mọi mức trừ L4 · `SEC` `S` ⟵ HNT-023
  *Xong khi:* gọi mức 0 đến 3 → từ chối.

- [ ] **CAP-029** · Rà soát toàn bộ bề mặt lộ thông tin · `SEC` `M` ⟵ CAP-028
  Gồm cả tên biến trong mã client, tên route, tên tệp tĩnh.
  *Xong khi:* có báo cáo rà soát.

### 17.5 Kiểm thử

- [ ] **CAP-030** · `verify.intended` cho toàn chuỗi ba bước · `QA` `L` ⟵ CAP-012
  *Xong khi:* chạy hết ba bước, lấy đúng flag.

- [ ] **CAP-031** · `verify.negative`: bỏ qua bước 1 không làm được bước 2 · `SEC` `M` ⟵ CAP-030
  *Xong khi:* xanh.

- [ ] **CAP-032** · `verify.negative`: bỏ qua bước 2 không làm được bước 3 · `SEC` `M` ⟵ CAP-031
  *Xong khi:* xanh.

- [ ] **CAP-033** · `verify.negative`: không lấy được flag ngoài chuỗi dự kiến · `SEC` `L` ⟵ CAP-032
  Khẳng định khó nhất của cả chương.
  *Xong khi:* đã thử mọi đường nghĩ ra được, đều thất bại.

- [ ] **CAP-034** · `verify.negative`: tài khoản thường không lấy được flag · `SEC` `M` ⟵ CAP-033
  *Xong khi:* xanh.

- [ ] **CAP-035** · Test chấm bước đúng khi làm đúng thứ tự · `QA` `M` ⟵ CAP-021
  *Xong khi:* số bước tăng đúng 1, 2, 3.

- [ ] **CAP-036** · Test chấm bước không tăng khi làm sai · `QA` `M` ⟵ CAP-035
  *Xong khi:* thao tác gần đúng nhưng chưa đạt thì không tính.

- [ ] **CAP-037** · Test cách ly tenant cho capstone · `SEC` `M` ⟵ TEN-047
  *Xong khi:* xanh.

### 17.6 Dạy thử và hiệu chỉnh

- [ ] **CAP-038** · Người trong nhóm giải thử capstone · `PM` `M` ⟵ CAP-034
  *Xong khi:* giải được, ghi lại thời gian và chỗ vấp.

- [ ] **CAP-039** · Người ngoài thứ nhất giải capstone · `PM` `M` ⟵ CAP-038
  *Xong khi:* có ghi chép đầy đủ.

- [ ] **CAP-040** · Người ngoài thứ hai giải capstone · `PM` `M` ⟵ CAP-039
  *Xong khi:* có ghi chép.

- [ ] **CAP-041** · Người ngoài thứ ba giải capstone · `PM` `M` ⟵ CAP-040
  *Xong khi:* có ghi chép.

- [ ] **CAP-042** · Phân tích: có ai giải bằng đường ngoài dự kiến không · `SEC` `M` ⟵ CAP-041
  Nếu có thì hoặc bịt lại, hoặc công nhận đường đó.
  *Xong khi:* có kết luận và hành động.

- [ ] **CAP-043** · Hiệu chỉnh độ khó theo kết quả · `CONTENT` `M` ⟵ CAP-042
  *Xong khi:* chỗ quá khó hoặc quá dễ đã sửa.

- [ ] **CAP-044** · Viết writeup cho capstone · `CONTENT` `L` ⟵ CAP-043
  Dài hơn writeup lab thường vì phải giải thích cả chuỗi.
  *Xong khi:* theo khung chuẩn, phần suy luận nối được ba bước.

- [ ] **CAP-045** · Mở khoá chương 2 sau khi giải capstone · `BE` `M` ⟵ API-022
  *Xong khi:* giải xong thì lab chương 2 mở, có test.

---

## 18 · Orchestrator — `ORC` (60 task)

### 18.1 Khung dịch vụ

- [ ] **ORC-001** · Khởi tạo dịch vụ orchestrator · `BE` `M` ⟵ REP-005
  *Xong khi:* chạy lên, có endpoint sức khoẻ.

- [ ] **ORC-002** · Chọn thư viện điều khiển Docker · `BE` `S` ⟵ ORC-001
  *Xong khi:* quyết định ghi vào sổ.

- [ ] **ORC-003** · Lớp bọc quanh thư viện Docker · `BE` `M` ⟵ ORC-002
  Mọi lệnh Docker qua một chỗ, dễ kiểm soát và dễ thay.
  *Xong khi:* không file nào ngoài lớp này gọi Docker trực tiếp.

- [ ] **ORC-004** · API nội bộ, xác thực bằng khoá · `SEC` `M` ⟵ ORC-001
  *Xong khi:* gọi không khoá → 401.

- [ ] **ORC-005** · Orchestrator không nghe trên giao diện mạng công cộng · `SEC` `M` ⟵ ORC-004
  *Xong khi:* quét cổng từ ngoài không thấy.

- [ ] **ORC-006** · Orchestrator ở network riêng, tách khỏi network lab · `SEC` `M` ⟵ INF-042
  *Xong khi:* từ container lab không ping tới được.

- [ ] **ORC-007** · Lưu trạng thái instance bền vững · `BE` `M` ⟵ ORC-003
  Lưu trong bộ nhớ sẽ mất khi khởi động lại.
  *Xong khi:* khởi động lại dịch vụ, trạng thái còn nguyên.

- [ ] **ORC-008** · Xử lý lỗi và ghi log có cấu trúc · `BE` `M` ⟵ ORC-001
  *Xong khi:* mọi thao tác dựng và huỷ đều có log kèm uid và labId.

- [ ] **ORC-009** · Thời gian chờ cho mọi lệnh Docker · `BE` `S` ⟵ ORC-003
  *Xong khi:* Docker treo thì lệnh kết thúc và báo lỗi.

### 18.2 Dựng instance

- [ ] **ORC-010** · Endpoint dựng instance · `BE` `M` ⟵ ORC-004
  *Xong khi:* nhận uid và labId, trả định danh instance.

- [ ] **ORC-011** · Đọc khai báo tài nguyên từ `lab.yaml` · `BE` `M` ⟵ CON-012
  *Xong khi:* áp đúng giới hạn khai báo cho container.

- [ ] **ORC-012** · Tạo network riêng cho mỗi instance · `INFRA` `M` ⟵ ORC-003
  *Xong khi:* mỗi instance một network, tên không đoán được.

- [ ] **ORC-013** · Truyền flag qua biến môi trường lúc khởi · `SEC` `M` ⟵ FLG-023
  *Xong khi:* container nhận đúng flag của uid đó.

- [ ] **ORC-014** · Truyền `labSecret` qua biến môi trường · `SEC` `S` ⟵ ORC-013
  *Xong khi:* không truyền `MASTER_SECRET`, có test.

- [ ] **ORC-015** · Dựng service phụ trong cùng network khi lab cần · `INFRA` `M` ⟵ ORC-012
  Dùng cho bài SSRF tới dịch vụ nội bộ.
  *Xong khi:* khai trong `lab.yaml` thì service phụ được dựng cùng.

- [ ] **ORC-016** · Chờ container sẵn sàng trước khi báo ready · `BE` `M` ⟵ ORC-010
  *Xong khi:* không trả URL khi app chưa nhận request được.

- [ ] **ORC-017** · Xử lý khi container khởi động thất bại · `BE` `M` ⟵ ORC-016
  *Xong khi:* dọn sạch, báo lỗi rõ, không để instance ma.

- [ ] **ORC-018** · Giới hạn thời gian dựng · `BE` `S` ⟵ ORC-016
  *Xong khi:* quá ngưỡng thì huỷ và báo thất bại.

### 18.3 Vòng đời

- [ ] **ORC-019** · Gắn TTL cho mỗi instance · `BE` `M` ⟵ ORC-007
  *Xong khi:* lưu thời điểm hết hạn.

- [ ] **ORC-020** · Tiến trình dọn định kỳ · `BE` `M` ⟵ ORC-019
  *Xong khi:* instance quá hạn bị huỷ trong vòng một phút.

- [ ] **ORC-021** · Gia hạn TTL khi người học còn hoạt động · `BE` `M` ⟵ ORC-019
  *Xong khi:* đang làm thì không bị cắt giữa chừng.

- [ ] **ORC-022** · Trần gia hạn · `BE` `S` ⟵ ORC-021
  *Xong khi:* không gia hạn vô hạn được.

- [ ] **ORC-023** · Endpoint huỷ instance theo yêu cầu · `BE` `S` ⟵ ORC-010
  *Xong khi:* huỷ được, dọn sạch network và volume.

- [ ] **ORC-024** · Dọn container mồ côi khi khởi động lại · `BE` `M` ⟵ ORC-007
  *Xong khi:* khởi động lại dịch vụ, container không còn trong sổ bị dọn.

- [ ] **ORC-025** · Dọn network mồ côi · `INFRA` `M` ⟵ ORC-024
  Network rò dần sẽ cạn dải địa chỉ, lỗi này xuất hiện muộn và khó hiểu.
  *Xong khi:* không network nào sót sau một trăm lượt dựng huỷ.

- [ ] **ORC-026** · Dọn volume mồ côi · `INFRA` `M` ⟵ ORC-025
  *Xong khi:* không volume nào sót.

- [ ] **ORC-027** · Dọn ảnh container không dùng · `INFRA` `S` ⟵ ORC-026
  *Xong khi:* đĩa không đầy dần theo thời gian.

- [ ] **ORC-028** · Báo trạng thái instance về portal · `BE` `M` ⟵ API-026
  *Xong khi:* portal biết khi instance sẵn sàng, hết hạn, thất bại.

### 18.4 Hàng đợi và giới hạn

- [ ] **ORC-029** · Giới hạn tổng số instance song song · `BE` `M` ⟵ ORC-007
  *Xong khi:* vượt ngưỡng thì không dựng thêm.

- [ ] **ORC-030** · Hàng đợi khi vượt giới hạn · `BE` `L` ⟵ ORC-029
  *Xong khi:* xếp hàng theo thứ tự tới, không ai bị bỏ quên.

- [ ] **ORC-031** · Báo vị trí trong hàng đợi · `BE` `M` ⟵ ORC-030
  *Xong khi:* portal hiện được số thứ tự.

- [ ] **ORC-032** · Ước lượng thời gian chờ · `BE` `M` ⟵ ORC-031
  Dựa trên thời gian trung bình thực tế, không đoán cố định.
  *Xong khi:* sai số chấp nhận được trên dữ liệu thật.

- [ ] **ORC-033** · Tự dựng khi tới lượt · `BE` `M` ⟵ ORC-030
  *Xong khi:* người xếp hàng nhận được instance mà không phải bấm lại.

- [ ] **ORC-034** · Bỏ khỏi hàng đợi khi người học rời đi · `BE` `M` ⟵ ORC-033
  *Xong khi:* không giữ chỗ cho người đã đóng tab.

- [ ] **ORC-035** · Giới hạn mỗi người một instance tại một thời điểm · `BE` `M` ⟵ ORC-029
  *Xong khi:* mở lab thứ hai thì lab thứ nhất bị huỷ, có cảnh báo trước.

- [ ] **ORC-036** · Hàng đợi đầy thì từ chối lịch sự · `BE` `S` ⟵ ORC-030
  *Xong khi:* trả mã lỗi đúng, portal hiện thông báo rõ.

- [ ] **ORC-037** · Ưu tiên người đã chờ lâu · `BE` `M` ⟵ ORC-030
  *Xong khi:* không ai chờ quá ngưỡng trong khi người khác vào liên tục.

### 18.5 Routing

- [ ] **ORC-038** · Sinh tên subdomain cho instance · `BE` `M` ⟵ ORC-012
  *Xong khi:* không đoán được, không trùng.

- [ ] **ORC-039** · Đăng ký route động với reverse proxy · `INFRA` `L` ⟵ INF-040
  *Xong khi:* instance mới có URL dùng được trong vài giây.

- [ ] **ORC-040** · Cấp chứng chỉ cho subdomain mới · `INFRA` `M` ⟵ INF-036
  *Xong khi:* không cảnh báo chứng chỉ ở lần truy cập đầu.

- [ ] **ORC-041** · Thu hồi route khi huỷ instance · `INFRA` `M` ⟵ ORC-039
  *Xong khi:* URL cũ không còn trỏ vào đâu.

- [ ] **ORC-042** · Trang báo instance đã hết hạn · `FE` `S` ⟵ ORC-041
  *Xong khi:* truy cập URL cũ thấy thông báo rõ, không lỗi proxy thô.

- [ ] **ORC-043** · Chặn truy cập chéo giữa các instance · `SEC` `M` ⟵ ORC-038
  *Xong khi:* biết URL người khác cũng không vào được.

### 18.6 Quan sát và vận hành

- [ ] **ORC-044** · Endpoint liệt kê instance đang chạy · `BE` `S` ⟵ ORC-007
  *Xong khi:* chỉ quản trị viên gọi được qua portal.

- [ ] **ORC-045** · Số liệu: số instance, độ dài hàng đợi, tỉ lệ thất bại · `INFRA` `M` ⟵ ORC-044
  *Xong khi:* xuất ra được cho bảng theo dõi.

- [ ] **ORC-046** · Cảnh báo khi tỉ lệ dựng thất bại cao · `INFRA` `M` ⟵ ORC-045
  *Xong khi:* vượt ngưỡng thì có thông báo.

- [ ] **ORC-047** · Cảnh báo khi hàng đợi dài quá ngưỡng · `INFRA` `S` ⟵ ORC-045
  *Xong khi:* có thông báo.

- [ ] **ORC-048** · Chế độ bảo trì: ngừng nhận yêu cầu mới · `INFRA` `M` ⟵ ORC-010
  *Xong khi:* bật được, instance đang chạy không bị cắt.

- [ ] **ORC-049** · Nút huỷ toàn bộ instance · `INFRA` `M` ⟵ ORC-023
  Dùng khi nghi có sự cố bảo mật.
  *Xong khi:* một lệnh huỷ hết, dưới một phút.

- [ ] **ORC-050** · Runbook: lab không dựng được · `DOC` `M` ⟵ ORC-046
  *Xong khi:* có các bước chẩn đoán theo thứ tự.

- [ ] **ORC-051** · Runbook: Docker trên máy chủ gặp sự cố · `DOC` `M` ⟵ ORC-050
  *Xong khi:* có các bước khôi phục.

### 18.7 Kiểm thử

- [ ] **ORC-052** · Test dựng và huỷ một instance · `QA` `M` ⟵ ORC-023
  *Xong khi:* xanh, dọn sạch.

- [ ] **ORC-053** · Test dựng năm mươi instance liên tiếp · `QA` `L` ⟵ ORC-026
  *Xong khi:* không rò container, network, volume nào.

- [ ] **ORC-054** · Test hàng đợi khi vượt giới hạn · `QA` `M` ⟵ ORC-033
  *Xong khi:* thứ tự đúng, không ai bị bỏ quên.

- [ ] **ORC-055** · Test TTL và dọn định kỳ · `QA` `M` ⟵ ORC-020
  *Xong khi:* instance hết hạn bị dọn đúng lúc.

- [ ] **ORC-056** · Test khởi động lại orchestrator giữa chừng · `QA` `M` ⟵ ORC-024
  *Xong khi:* trạng thái khôi phục đúng, không mất instance đang chạy.

- [ ] **ORC-057** · Test Docker không phản hồi · `QA` `M` ⟵ ORC-009
  *Xong khi:* báo lỗi rõ, không treo, không để instance ma.

- [ ] **ORC-058** · Test đĩa đầy khi dựng · `QA` `M` ⟵ ORC-017
  *Xong khi:* báo lỗi rõ, dọn sạch phần đã tạo.

- [ ] **ORC-059** · Test giới hạn một instance mỗi người · `QA` `M` ⟵ ORC-035
  *Xong khi:* xanh.

- [ ] **ORC-060** · Thử tải: nhiều người mở lab cùng lúc · `QA` `L` ⟵ ORC-053
  *Xong khi:* có số liệu về thời gian dựng và tỉ lệ thất bại dưới tải.

---

## 19 · Container và cách ly — `ISO` (60 task)

> Topic quyết định việc chương 3 có được phép tồn tại. Một người giữ, mọi PR
> hai người duyệt.

### 19.1 Ảnh container

- [ ] **ISO-001** · Dockerfile cơ sở cho app lab · `INFRA` `M` ⟵ SHP-057
  *Xong khi:* build được, kích thước hợp lý.

- [ ] **ISO-002** · Chạy bằng user thường, không root · `SEC` `M` ⟵ ISO-001
  *Xong khi:* kiểm trong container thấy không phải root.

- [ ] **ISO-003** · Không cài công cụ thừa trong ảnh · `SEC` `M` ⟵ ISO-001
  Mỗi công cụ là một món quà cho người khai thác được.
  *Xong khi:* danh sách gói đã rà, cái không cần đã bỏ.

- [ ] **ISO-004** · Ảnh nhiều tầng, tầng build tách tầng chạy · `INFRA` `M` ⟵ ISO-001
  *Xong khi:* ảnh chạy không chứa trình biên dịch và mã nguồn.

- [ ] **ISO-005** · Không nướng secret vào ảnh · `SEC` `M` ⟵ ISO-004
  *Xong khi:* quét ảnh không thấy secret nào.

- [ ] **ISO-006** · Ghim phiên bản ảnh cơ sở · `SEC` `S` ⟵ ISO-001
  *Xong khi:* không dùng nhãn trôi.

- [ ] **ISO-007** · Quét lỗ hổng ảnh container · `SEC` `M` ⟵ ISO-006
  *Xong khi:* chạy trong CI, lỗ hổng nghiêm trọng thì đỏ.

- [ ] **ISO-008** · Tài liệu cách build và đẩy ảnh · `DOC` `S` ⟵ ISO-004
  *Xong khi:* người khác build lại được.

### 19.2 Khung cứng container

- [ ] **ISO-009** · Bỏ toàn bộ capability · `SEC` `M` ⟵ ISO-002
  *Xong khi:* app vẫn chạy đủ chức năng.

- [ ] **ISO-010** · Bật chặn leo thang quyền · `SEC` `S` ⟵ ISO-009
  *Xong khi:* đã bật, có kiểm tra tự động.

- [ ] **ISO-011** · Rootfs chỉ đọc · `SEC` `M` ⟵ ISO-002
  *Xong khi:* app vẫn chạy, ghi được vào đúng các thư mục tạm.

- [ ] **ISO-012** · Gắn tmpfs cho thư mục tạm, có giới hạn kích thước · `SEC` `M` ⟵ ISO-011
  *Xong khi:* ghi đầy tmpfs không ảnh hưởng máy chủ.

- [ ] **ISO-013** · Giới hạn bộ nhớ · `INFRA` `S` ⟵ ISO-001
  *Xong khi:* vượt thì container bị dừng, máy chủ không sao.

- [ ] **ISO-014** · Giới hạn CPU · `INFRA` `S` ⟵ ISO-013
  *Xong khi:* vòng lặp vô tận không làm chậm máy chủ.

- [ ] **ISO-015** · Giới hạn số tiến trình · `SEC` `S` ⟵ ISO-014
  *Xong khi:* tạo tiến trình liên tục không làm cạn tài nguyên máy chủ.

- [ ] **ISO-016** · Giới hạn số mô tả tệp · `SEC` `S` ⟵ ISO-015
  *Xong khi:* đã đặt.

- [ ] **ISO-017** · Tuyệt đối không mount `docker.sock` · `SEC` `M` ⟵ ISO-001
  *Xong khi:* có kiểm tra tự động trong CI chặn mọi cấu hình mount socket.

- [ ] **ISO-018** · Không mount thư mục nào của máy chủ · `SEC` `M` ⟵ ISO-017
  *Xong khi:* kiểm tra tự động, danh sách mount rỗng trừ tmpfs.

- [ ] **ISO-019** · Hồ sơ hạn chế lời gọi hệ thống · `SEC` `L` ⟵ ISO-010
  *Xong khi:* áp được, app vẫn chạy, có tài liệu lời gọi nào bị chặn.

### 19.3 Cách ly mạng

- [ ] **ISO-020** · Network riêng cho từng instance · `INFRA` `M` ⟵ ORC-012
  *Xong khi:* hai instance không thấy nhau.

- [ ] **ISO-021** · Chặn toàn bộ egress ở mức host · `INFRA` `L` ⟵ INF-025
  Không tin cấu hình trong container.
  *Xong khi:* từ container không ra được internet.

- [ ] **ISO-022** · Chặn truy cập mạng nội bộ của nhà cung cấp · `SEC` `M` ⟵ ISO-021
  *Xong khi:* với tới metadata endpoint → thất bại.

- [ ] **ISO-023** · Chặn truy cập tới cơ sở dữ liệu portal · `SEC` `M` ⟵ ISO-021
  *Xong khi:* thử kết nối → thất bại.

- [ ] **ISO-024** · Chặn truy cập tới orchestrator API · `SEC` `M` ⟵ ORC-006
  *Xong khi:* thử gọi → thất bại.

- [ ] **ISO-025** · Chặn truy cập tới instance khác · `SEC` `M` ⟵ ISO-020
  *Xong khi:* quét dải địa chỉ không thấy gì.

- [ ] **ISO-026** · Chặn truy cập tới chính máy chủ · `SEC` `M` ⟵ ISO-021
  *Xong khi:* thử kết nối tới dịch vụ trên host → thất bại.

- [ ] **ISO-027** · Chặn phân giải tên miền ngoài · `SEC` `M` ⟵ ISO-021
  *Xong khi:* phân giải tên ngoài → thất bại.

- [ ] **ISO-028** · Cho phép đích cụ thể khi bài cần · `SEC` `M` ⟵ ISO-027
  Khai trong `lab.yaml`, danh sách trắng hẹp.
  *Xong khi:* chỉ đích khai báo mới tới được.

- [ ] **ISO-029** · Service nội bộ cho bài SSRF nằm trong network của instance · `SEC` `M` ⟵ ORC-015
  *Xong khi:* chỉ instance đó thấy, instance khác không.

### 19.4 Kiểm chứng cách ly

- [ ] **ISO-030** · Container thử nghiệm để chạy kiểm cách ly · `SEC` `M` ⟵ ISO-021
  Có sẵn công cụ mạng, chỉ dùng trong kiểm thử.
  *Xong khi:* dựng được trong cùng điều kiện với container lab.

- [ ] **ISO-031** · Kiểm: ra internet · `SEC` `S` ⟵ ISO-030
  *Xong khi:* thất bại như mong đợi.

- [ ] **ISO-032** · Kiểm: metadata endpoint · `SEC` `S` ⟵ ISO-030
  *Xong khi:* thất bại.

- [ ] **ISO-033** · Kiểm: cơ sở dữ liệu portal · `SEC` `S` ⟵ ISO-030
  *Xong khi:* thất bại.

- [ ] **ISO-034** · Kiểm: orchestrator API · `SEC` `S` ⟵ ISO-030
  *Xong khi:* thất bại.

- [ ] **ISO-035** · Kiểm: instance khác · `SEC` `S` ⟵ ISO-030
  *Xong khi:* thất bại.

- [ ] **ISO-036** · Kiểm: dịch vụ trên host · `SEC` `S` ⟵ ISO-030
  *Xong khi:* thất bại.

- [ ] **ISO-037** · Kiểm: `docker.sock` không tồn tại · `SEC` `S` ⟵ ISO-030
  *Xong khi:* không tìm thấy.

- [ ] **ISO-038** · Kiểm: không ghi được vào rootfs · `SEC` `S` ⟵ ISO-030
  *Xong khi:* thất bại.

- [ ] **ISO-039** · Kiểm: không phải root · `SEC` `S` ⟵ ISO-030
  *Xong khi:* xác nhận user thường.

- [ ] **ISO-040** · Kiểm: không nâng được quyền · `SEC` `M` ⟵ ISO-030
  *Xong khi:* các cách thử nghĩ ra được đều thất bại.

- [ ] **ISO-041** · Kiểm: giới hạn bộ nhớ có hiệu lực · `SEC` `S` ⟵ ISO-013
  *Xong khi:* cấp phát vượt ngưỡng thì bị dừng.

- [ ] **ISO-042** · Kiểm: giới hạn CPU có hiệu lực · `SEC` `S` ⟵ ISO-014
  *Xong khi:* máy chủ không chậm đi.

- [ ] **ISO-043** · Kiểm: giới hạn tiến trình có hiệu lực · `SEC` `S` ⟵ ISO-015
  *Xong khi:* tạo tiến trình liên tục bị chặn.

- [ ] **ISO-044** · Kiểm: ghi đầy tmpfs không ảnh hưởng máy chủ · `SEC` `S` ⟵ ISO-012
  *Xong khi:* đĩa máy chủ không đầy.

- [ ] **ISO-045** · Toàn bộ kiểm cách ly chạy tự động trong CI · `SEC` `L` ⟵ ISO-044
  *Xong khi:* một cấu hình lỏng tay → CI đỏ.

- [ ] **ISO-046** · Kiểm cách ly chạy lại sau mỗi lần đổi cấu hình hạ tầng · `INFRA` `S` ⟵ ISO-045
  *Xong khi:* tự kích hoạt khi `infra/` đổi.

### 19.5 Runtime tăng cường

- [ ] **ISO-047** · Đánh giá runtime cách ly tăng cường · `SEC` `M` ⟵ ISO-019
  *Xong khi:* có so sánh: mức bảo vệ thêm, chi phí, độ phức tạp.

- [ ] **ISO-048** · Cài runtime tăng cường trên máy thử · `INFRA` `M` ⟵ ISO-047
  *Xong khi:* chạy được một container thử.

- [ ] **ISO-049** · Chạy app lab dưới runtime đó · `INFRA` `M` ⟵ ISO-048
  *Xong khi:* app chạy đủ chức năng.

- [ ] **ISO-050** · Đo ảnh hưởng tới thời gian khởi động · `INFRA` `M` ⟵ ISO-049
  *Xong khi:* có số liệu so sánh.

- [ ] **ISO-051** · Chọn lab nào chạy runtime nào · `SEC` `M` ⟵ ISO-050
  *Xong khi:* khai được trong `lab.yaml`, orchestrator áp đúng.

- [ ] **ISO-052** · Chạy lại toàn bộ kiểm cách ly dưới runtime mới · `SEC` `M` ⟵ ISO-051
  *Xong khi:* xanh.

### 19.6 Sự cố

- [ ] **ISO-053** · Thiết kế cách phát hiện container bị chiếm · `SEC` `L` ⟵ ISO-045
  Tín hiệu nào đáng ngờ: tiến trình lạ, kết nối bị chặn liên tục, tài nguyên bất thường.
  *Xong khi:* danh sách tín hiệu và ngưỡng đã chốt.

- [ ] **ISO-054** · Ghi log tín hiệu đáng ngờ · `SEC` `M` ⟵ ISO-053
  *Xong khi:* log ra được, không gây nhiễu.

- [ ] **ISO-055** · Cảnh báo khi phát hiện tín hiệu đáng ngờ · `SEC` `M` ⟵ ISO-054
  *Xong khi:* có thông báo tới người vận hành.

- [ ] **ISO-056** · Diễn tập: giả lập container bị chiếm · `SEC` `L` ⟵ ISO-055
  *Xong khi:* đã chạy thật, biết phát hiện được hay không.

- [ ] **ISO-057** · Runbook: nghi container bị chiếm · `DOC` `M` ⟵ ISO-056
  Thấy gì thì tắt gì, theo thứ tự nào, giữ lại bằng chứng ra sao.
  *Xong khi:* runbook viết xong, đã diễn tập một lần.

- [ ] **ISO-058** · Runbook: nghi máy chủ bị chiếm · `DOC` `M` ⟵ ISO-057
  *Xong khi:* có các bước, gồm cả khi nào dựng lại máy từ đầu.

- [ ] **ISO-059** · Tài liệu mô hình đe doạ tầng lab · `DOC` `L` ⟵ ISO-056
  Kẻ tấn công làm được gì, chặn bằng gì, còn rủi ro nào chấp nhận.
  *Xong khi:* tài liệu đã duyệt.

- [ ] **ISO-060** · Rà soát cách ly trước mỗi cửa giai đoạn · `SEC` `M` ⟵ ISO-059
  *Xong khi:* checklist rà soát viết xong, chạy một lượt.

---

## 20 · Admin Bot — `BOT` (35 task)

### 20.1 Khung

- [ ] **BOT-001** · Chọn công cụ điều khiển trình duyệt · `BE` `S`
  *Xong khi:* quyết định ghi vào sổ.

- [ ] **BOT-002** · Khởi tạo dịch vụ bot · `BE` `M` ⟵ BOT-001
  *Xong khi:* chạy được một lượt duyệt thử.

- [ ] **BOT-003** · Đóng gói bot thành ảnh container riêng · `INFRA` `M` ⟵ BOT-002
  Không chạy chung container với app lab.
  *Xong khi:* ảnh build được, chạy được.

- [ ] **BOT-004** · Bot chạy bằng user thường · `SEC` `S` ⟵ BOT-003
  *Xong khi:* xác nhận trong container.

- [ ] **BOT-005** · Giới hạn tài nguyên cho container bot · `INFRA` `S` ⟵ BOT-003
  Trình duyệt ngốn bộ nhớ hơn app lab nhiều.
  *Xong khi:* ngưỡng đã đặt, phù hợp thực tế đo được.

- [ ] **BOT-006** · API nội bộ nhận yêu cầu gọi bot · `BE` `M` ⟵ BOT-002
  *Xong khi:* app lab gọi được bằng khoá nội bộ.

### 20.2 Cách ly

- [ ] **BOT-007** · Danh sách URL cho phép · `SEC` `L` ⟵ BOT-006
  Chỉ host của đúng instance đó.
  *Xong khi:* URL ngoài danh sách bị từ chối trước khi mở.

- [ ] **BOT-008** · Chặn ở tầng mạng, không chỉ ở mã · `SEC` `M` ⟵ BOT-007
  Mã có thể bị vòng qua; luật mạng thì không.
  *Xong khi:* bot ở network riêng, chỉ thấy instance đó.

- [ ] **BOT-009** · Bot không có đường ra internet · `SEC` `M` ⟵ ISO-021
  *Xong khi:* thử mở trang ngoài → thất bại.

- [ ] **BOT-010** · Chặn chuyển hướng ra ngoài danh sách cho phép · `SEC` `M` ⟵ BOT-007
  Chuyển hướng là đường vòng kinh điển quanh danh sách trắng.
  *Xong khi:* trang chuyển hướng ra ngoài → bot dừng.

- [ ] **BOT-011** · Chặn tải tệp · `SEC` `S` ⟵ BOT-009
  *Xong khi:* bot không lưu tệp nào xuống đĩa.

- [ ] **BOT-012** · Tắt các giao thức không cần · `SEC` `M` ⟵ BOT-009
  *Xong khi:* chỉ http và https hoạt động.

- [ ] **BOT-013** · Profile trình duyệt mới cho mỗi lượt · `SEC` `M` ⟵ BOT-002
  *Xong khi:* không còn dấu vết lượt trước.

- [ ] **BOT-014** · Huỷ profile sau mỗi lượt · `SEC` `S` ⟵ BOT-013
  *Xong khi:* không rò dung lượng đĩa qua nhiều lượt.

- [ ] **BOT-015** · Cookie quản trị không dùng chung giữa các lab · `SEC` `M` ⟵ BOT-013
  *Xong khi:* có test với hai lab.

- [ ] **BOT-016** · Cookie không dùng chung giữa các tenant · `SEC` `M` ⟵ BOT-015
  *Xong khi:* có test với hai tenant.

- [ ] **BOT-017** · Cookie bot chỉ có giá trị trong lab đó · `SEC` `M` ⟵ BOT-016
  *Xong khi:* lấy được cookie cũng không dùng ở đâu khác được.

### 20.3 Hành vi

- [ ] **BOT-018** · Timeout cho mỗi lượt · `BE` `S` ⟵ BOT-002
  *Xong khi:* quá ngưỡng thì dừng và dọn.

- [ ] **BOT-019** · Kịch bản duyệt mặc định · `BE` `M` ⟵ BOT-002
  Mở liên kết, chờ, đóng. Giống hành vi một quản trị viên đọc báo cáo.
  *Xong khi:* chạy được, có thể cấu hình thời gian chờ.

- [ ] **BOT-020** · Kịch bản tuỳ biến theo lab · `BE` `M` ⟵ BOT-019
  *Xong khi:* khai trong `lab.yaml`, bot chạy đúng kịch bản.

- [ ] **BOT-021** · Hàng đợi yêu cầu gọi bot · `BE` `M` ⟵ BOT-018
  *Xong khi:* nhiều yêu cầu cùng lúc không làm ngập.

- [ ] **BOT-022** · Giới hạn số lần gọi bot mỗi người mỗi lab · `SEC` `M` ⟵ BOT-021
  *Xong khi:* vượt thì từ chối, báo thời gian chờ.

- [ ] **BOT-023** · Giao diện trong lab để gửi liên kết cho bot · `FE` `M` ⟵ BOT-021
  *Xong khi:* gửi được, thấy trạng thái đang xử lý.

- [ ] **BOT-024** · Phản hồi kết quả lượt chạy cho người học · `FE` `M` ⟵ BOT-023
  Đủ để biết bot đã chạy, không đủ để dò thông tin.
  *Xong khi:* chỉ báo đã chạy xong hay thất bại.

- [ ] **BOT-025** · Không trả nội dung trang bot đã xem · `SEC` `S` ⟵ BOT-024
  *Xong khi:* response không chứa gì từ phiên của bot.

### 20.4 Vận hành

- [ ] **BOT-026** · Ghi log mọi lượt chạy · `BE` `S` ⟵ BOT-019
  *Xong khi:* biết ai gọi, URL nào, kết quả gì.

- [ ] **BOT-027** · Không ghi cookie hay nội dung trang vào log · `SEC` `S` ⟵ BOT-026
  *Xong khi:* có bộ lọc, có test.

- [ ] **BOT-028** · Số liệu: số lượt, tỉ lệ thất bại, thời gian trung bình · `INFRA` `M` ⟵ BOT-026
  *Xong khi:* xuất ra bảng theo dõi.

- [ ] **BOT-029** · Cảnh báo khi tỉ lệ thất bại cao · `INFRA` `S` ⟵ BOT-028
  *Xong khi:* có thông báo.

- [ ] **BOT-030** · Dọn tiến trình trình duyệt mồ côi · `INFRA` `M` ⟵ BOT-014
  *Xong khi:* không tiến trình nào sót sau một trăm lượt.

### 20.5 Kiểm thử

- [ ] **BOT-031** · Test: ép bot mở URL ngoài danh sách · `SEC` `M` ⟵ BOT-007
  *Xong khi:* thất bại.

- [ ] **BOT-032** · Test: ép bot qua chuyển hướng ra ngoài · `SEC` `M` ⟵ BOT-010
  *Xong khi:* thất bại.

- [ ] **BOT-033** · Test: ép bot ra internet · `SEC` `M` ⟵ BOT-009
  *Xong khi:* thất bại.

- [ ] **BOT-034** · Test: cookie bot không dùng được ở lab khác · `SEC` `M` ⟵ BOT-017
  *Xong khi:* thất bại.

- [ ] **BOT-035** · Test tải: nhiều yêu cầu bot cùng lúc · `QA` `M` ⟵ BOT-021
  *Xong khi:* hàng đợi hoạt động, không sập.

---

## 21 · Template nội bộ — `HRP` (45 task)

> Hệ thống quản lý nội bộ. Dựng ở giai đoạn 3, phục vụ chương 3.

### 21.1 Khung

- [ ] **HRP-001** · Khởi tạo app `lab-hr` · `BE` `M` ⟵ SHP-001
  Dùng lại khung và quy ước của `lab-shop`.
  *Xong khi:* chạy lên, trả một trang có bố cục.

- [ ] **HRP-002** · Dùng lại lớp repository và cơ chế tenant · `BE` `L` ⟵ TEN-004
  Không viết lại — nếu phải viết lại thì tách phần dùng chung ra `packages/`.
  *Xong khi:* qua bộ test cách ly tenant.

- [ ] **HRP-003** · Dùng lại cơ chế theme và module · `BE` `M` ⟵ THM-009, MOD-003
  *Xong khi:* khai trong `lab.yaml` có tác dụng.

- [ ] **HRP-004** · Bố cục giao diện kiểu hệ thống nội bộ · `FE` `M` ⟵ HRP-001
  Dày đặc, nhiều bảng, ít hình. Khác hẳn shop.
  *Xong khi:* nhìn là thấy khác loại hệ thống.

- [ ] **HRP-005** · Theme riêng cho hệ thống nội bộ · `DESIGN` `M` ⟵ HRP-004
  *Xong khi:* token đầy đủ, đạt chuẩn tương phản.

### 21.2 Dữ liệu và tài khoản

- [ ] **HRP-006** · Sơ đồ dữ liệu: nhân viên và phòng ban · `BE` `M` ⟵ HRP-002
  *Xong khi:* sơ đồ ghi lại, có di trú.

- [ ] **HRP-007** · Sơ đồ dữ liệu: đơn từ và quy trình duyệt · `BE` `M` ⟵ HRP-006
  *Xong khi:* sơ đồ ghi lại.

- [ ] **HRP-008** · Sơ đồ dữ liệu: chấm công · `BE` `M` ⟵ HRP-006
  *Xong khi:* sơ đồ ghi lại.

- [ ] **HRP-009** · Cây tổ chức và quan hệ cấp trên cấp dưới · `BE` `M` ⟵ HRP-006
  Bề mặt tốt cho bài phân quyền theo cây.
  *Xong khi:* truy vấn được cấp trên, cấp dưới, cùng phòng.

- [ ] **HRP-010** · Vai trò: nhân viên, quản lý, nhân sự, quản trị · `BE` `M` ⟵ HRP-009
  *Xong khi:* bảng quyền viết ra đầy đủ.

- [ ] **HRP-011** · Phân quyền chuẩn ở mọi endpoint · `SEC` `L` ⟵ HRP-010
  *Xong khi:* bảng kiểm quyền đầy đủ, chưa có lỗ hổng cố ý.

- [ ] **HRP-012** · Đăng nhập và phiên · `BE` `M` ⟵ HRP-010
  *Xong khi:* đăng nhập, giữ phiên, đăng xuất.

### 21.3 Chức năng nghiệp vụ

- [ ] **HRP-013** · Chấm công: ghi nhận vào ra · `BE` `M` ⟵ HRP-008
  *Xong khi:* ghi được, hiển thị theo ngày.

- [ ] **HRP-014** · Bảng công theo tháng · `FE` `M` ⟵ HRP-013
  *Xong khi:* tổng hợp đúng, xem được của mình.

- [ ] **HRP-015** · Quản lý xem bảng công của cấp dưới · `BE` `M` ⟵ HRP-014
  *Xong khi:* chỉ xem được người thuộc cấp mình.

- [ ] **HRP-016** · Đơn nghỉ phép · `BE` `M` ⟵ HRP-007
  *Xong khi:* tạo, sửa, huỷ đơn của mình.

- [ ] **HRP-017** · Đơn công tác · `BE` `M` ⟵ HRP-016
  *Xong khi:* tạo được, có thông tin chuyến đi.

- [ ] **HRP-018** · Đơn mua sắm · `BE` `M` ⟵ HRP-016
  *Xong khi:* tạo được, có hạng mục và số tiền.

- [ ] **HRP-019** · Luồng duyệt nhiều cấp cho đơn từ · `BE` `L` ⟵ HRP-009
  *Xong khi:* đi theo cây tổ chức, có từ chối và trả lại.

- [ ] **HRP-020** · Uỷ quyền duyệt khi vắng mặt · `BE` `M` ⟵ HRP-019
  *Xong khi:* có thời hạn, có ghi log.

- [ ] **HRP-021** · Hàng chờ duyệt cho người quản lý · `FE` `M` ⟵ HRP-019
  *Xong khi:* lọc theo loại đơn và trạng thái.

- [ ] **HRP-022** · Danh bạ nội bộ · `FE` `M` ⟵ HRP-006
  *Xong khi:* tìm theo tên, phòng ban, chức danh.

- [ ] **HRP-023** · Trang hồ sơ nhân viên · `FE` `M` ⟵ HRP-022
  Có trường công khai và trường chỉ nhân sự xem được.
  *Xong khi:* phân quyền trường đúng.

- [ ] **HRP-024** · Khu quản lý nhân sự · `FE` `L` ⟵ HRP-010
  *Xong khi:* thêm sửa nhân viên, đổi phòng ban, đổi vai trò.

### 21.4 Báo cáo và tích hợp

- [ ] **HRP-025** · Tạo báo cáo từ dữ liệu · `BE` `M` ⟵ HRP-014
  *Xong khi:* chọn khoảng thời gian, ra số liệu đúng.

- [ ] **HRP-026** · Template engine phía server cho báo cáo · `BE` `M` ⟵ SHP-002
  Bề mặt cho bài tiêm template — mặc định phải cấu hình an toàn.
  *Xong khi:* render được, không nhận đầu vào người dùng làm template.

- [ ] **HRP-027** · Xuất báo cáo ra PDF · `BE` `L` ⟵ HRP-026
  *Xong khi:* tải được tệp, nội dung đúng.

- [ ] **HRP-028** · Bộ sinh PDF chạy cách ly · `SEC` `M` ⟵ HRP-027
  Bộ sinh PDF là bề mặt cho bài SSRF — phải có khả năng cách ly riêng.
  *Xong khi:* chạy trong tiến trình riêng, không có mạng ở trạng thái mặc định.

- [ ] **HRP-029** · Nhập dữ liệu từ tệp cấu trúc · `BE` `M` ⟵ HRP-024
  Bề mặt cho bài phân tích tệp.
  *Xong khi:* nhập được, kiểm tra đầu vào chặt ở trạng thái mặc định.

- [ ] **HRP-030** · Đăng nhập một lần kiểu doanh nghiệp · `BE` `L` ⟵ HRP-012
  Bề mặt cho bài cấu hình uỷ quyền sai.
  *Xong khi:* luồng chạy được, cấu hình chuẩn ở trạng thái mặc định.

- [ ] **HRP-031** · Máy chủ định danh giả lập cho SSO · `BE` `L` ⟵ HRP-030
  Chạy trong cùng network instance, không gọi ra ngoài.
  *Xong khi:* cấp token được, dựng cùng instance.

- [ ] **HRP-032** · API REST cho các thực thể chính · `BE` `M` ⟵ HRP-024
  *Xong khi:* đủ thao tác, có kiểm quyền.

- [ ] **HRP-033** · Thông báo nội bộ · `BE` `M` ⟵ HRP-019
  *Xong khi:* nhận thông báo khi có đơn chờ duyệt.

### 21.5 Dữ liệu và vận hành

- [ ] **HRP-034** · Seed dữ liệu nhân sự trông thật · `CONTENT` `L` ⟵ HRP-006
  Cây tổ chức ba cấp, vài chục nhân viên, lịch sử đơn từ.
  *Xong khi:* đọc qua thấy như hệ thống đang chạy thật.

- [ ] **HRP-035** · Dữ liệu seed không chứa thông tin người thật · `LEG` `S` ⟵ HRP-034
  *Xong khi:* đã rà.

- [ ] **HRP-036** · Tenant hoá toàn bộ · `SEC` `L` ⟵ HRP-002
  *Xong khi:* qua bộ test cách ly tenant.

- [ ] **HRP-037** · Đóng gói thành ảnh container · `INFRA` `M` ⟵ ISO-001
  *Xong khi:* build được, theo chuẩn cách ly.

- [ ] **HRP-038** · Chạy theo chuẩn khung cứng container · `INFRA` `M` ⟵ ISO-019
  *Xong khi:* qua toàn bộ kiểm cách ly.

- [ ] **HRP-039** · Ghi log request có cấu trúc · `BE` `M` ⟵ HRP-001
  *Xong khi:* phục vụ chấm bước capstone chương 3.

### 21.6 Rà soát

- [ ] **HRP-040** · Rà soát: không lỗ hổng ngoài ý muốn ở trạng thái gốc · `SEC` `L` ⟵ HRP-033
  *Xong khi:* có báo cáo rà soát theo danh sách lớp lỗ hổng chương 3.

- [ ] **HRP-041** · Rà soát riêng bộ sinh PDF · `SEC` `M` ⟵ HRP-028
  *Xong khi:* xác nhận mặc định không gọi được ra ngoài.

- [ ] **HRP-042** · Rà soát riêng template engine · `SEC` `M` ⟵ HRP-026
  *Xong khi:* xác nhận mặc định không nhận đầu vào làm template.

- [ ] **HRP-043** · Rà soát riêng luồng SSO · `SEC` `M` ⟵ HRP-031
  *Xong khi:* xác nhận mặc định kiểm chữ ký và bên phát hành đúng.

- [ ] **HRP-044** · Tài liệu bề mặt app nội bộ cho người viết lab · `DOC` `M` ⟵ HRP-043
  *Xong khi:* nêu rõ gài lỗ hổng vào đâu được, vào đâu không nên.

- [ ] **HRP-045** · So sánh bề mặt với app shop · `DOC` `S` ⟵ HRP-044
  Để người viết lab chọn đúng template.
  *Xong khi:* bảng so sánh một trang.

---

## 22 · Nội dung lab chương 2 đến 5 — `LAB` (227 task)

> Mỗi lab chuyên đề gồm năm việc: thiết kế · gài và seed · `verify.intended` ·
> `verify.negative` · gợi ý và writeup.
> Mỗi capstone gồm tám việc: thiết kế chuỗi · gài ba bước · chấm bước · hai
> kịch bản kiểm · writeup.
> Nội dung cụ thể từng bài có thể đổi sau khi dạy thử chương trước; khung năm
> việc thì không đổi.

### 22.1 Chương 2 — Xác thực, phiên, token

**Tài liệu nguyên lý**

- [ ] **LAB-001** · Đề cương tài liệu nguyên lý chương 2 · `CONTENT` `M`
  *Xong khi:* đề cương duyệt xong, nêu rõ mỗi mục dạy gì.

- [ ] **LAB-002** · Viết: phiên hoạt động thế nào · `CONTENT` `M` ⟵ LAB-001
  *Xong khi:* giải thích vòng đời phiên, không nhắc bài cụ thể.

- [ ] **LAB-003** · Viết: token có chữ ký hoạt động thế nào · `CONTENT` `M` ⟵ LAB-002
  *Xong khi:* giải thích cấu trúc, chữ ký, chỗ hay cấu hình sai.

- [ ] **LAB-004** · Viết: uỷ quyền bên thứ ba · `CONTENT` `M` ⟵ LAB-003
  *Xong khi:* giải thích luồng và các điểm hay sai.

- [ ] **LAB-005** · Viết: yếu tố thứ hai và các cách bị bỏ qua · `CONTENT` `M` ⟵ LAB-004
  *Xong khi:* giải thích nguyên lý.

- [ ] **LAB-006** · Viết: điều kiện tranh chấp · `CONTENT` `M` ⟵ LAB-005
  *Xong khi:* giải thích nguyên lý và cách phòng.

- [ ] **LAB-007** · Viết: cách phòng tránh từng loại · `CONTENT` `M` ⟵ LAB-006
  *Xong khi:* mỗi loại có cách phòng cụ thể, có mã ví dụ.

- [ ] **LAB-008** · Rà soát tài liệu không tiết lộ bài nào · `SEC` `S` ⟵ LAB-007
  *Xong khi:* đã rà.

**Lab 2.1 — cố định phiên**

- [ ] **LAB-009** · Thiết kế: chọn điểm gài và chuỗi khai thác · `SEC` `M` ⟵ SHP-015
  *Xong khi:* tài liệu thiết kế nội bộ, nêu rõ tắt cơ chế nào.

- [ ] **LAB-010** · Gài lỗ hổng, `lab.yaml`, seed · `SEC` `M` ⟵ LAB-009
  *Xong khi:* có dấu `VULN(`, chỉ tắt một cơ chế.

- [ ] **LAB-011** · `verify.intended` · `QA` `M` ⟵ LAB-010
  *Xong khi:* lấy đúng flag của uid đang chạy.

- [ ] **LAB-012** · `verify.negative` · `SEC` `M` ⟵ LAB-011
  *Xong khi:* đủ các khẳng định chuẩn.

- [ ] **LAB-013** · Gợi ý năm mức và writeup · `CONTENT` `M` ⟵ LAB-010
  *Xong khi:* qua checklist rà soát gợi ý.

**Lab 2.2 — xác minh chữ ký token sai cách**

- [ ] **LAB-014** · Thiết kế · `SEC` `M` ⟵ LAB-003
  *Xong khi:* tài liệu thiết kế nội bộ.

- [ ] **LAB-015** · Gài lỗ hổng, `lab.yaml`, seed · `SEC` `M` ⟵ LAB-014
  *Xong khi:* có dấu `VULN(`.

- [ ] **LAB-016** · `verify.intended` · `QA` `M` ⟵ LAB-015
  *Xong khi:* xanh.

- [ ] **LAB-017** · `verify.negative` · `SEC` `M` ⟵ LAB-016
  *Xong khi:* xanh.

- [ ] **LAB-018** · Gợi ý năm mức và writeup · `CONTENT` `M` ⟵ LAB-015
  *Xong khi:* qua checklist.

**Lab 2.3 — khoá ký đoán được**

- [ ] **LAB-019** · Thiết kế · `SEC` `M` ⟵ LAB-003
  Khoá yếu phải suy theo uid để không chia sẻ được giữa người học.
  *Xong khi:* tài liệu thiết kế nội bộ.

- [ ] **LAB-020** · Gài lỗ hổng, `lab.yaml`, seed · `SEC` `M` ⟵ LAB-019
  *Xong khi:* có dấu `VULN(`, khoá suy theo uid.

- [ ] **LAB-021** · `verify.intended` · `QA` `M` ⟵ LAB-020
  *Xong khi:* xanh.

- [ ] **LAB-022** · `verify.negative` · `SEC` `M` ⟵ LAB-021
  *Xong khi:* xanh.

- [ ] **LAB-023** · Gợi ý năm mức và writeup · `CONTENT` `M` ⟵ LAB-020
  *Xong khi:* qua checklist.

**Lab 2.4 — cấu hình uỷ quyền bên thứ ba sai**

- [ ] **LAB-024** · Thiết kế · `SEC` `L` ⟵ HRP-030
  Cần máy chủ định danh giả lập chạy cùng instance.
  *Xong khi:* tài liệu thiết kế nội bộ.

- [ ] **LAB-025** · Gài lỗ hổng, `lab.yaml`, seed · `SEC` `L` ⟵ LAB-024
  *Xong khi:* có dấu `VULN(`.

- [ ] **LAB-026** · `verify.intended` · `QA` `M` ⟵ LAB-025
  *Xong khi:* xanh.

- [ ] **LAB-027** · `verify.negative` · `SEC` `M` ⟵ LAB-026
  *Xong khi:* xanh.

- [ ] **LAB-028** · Gợi ý năm mức và writeup · `CONTENT` `M` ⟵ LAB-025
  *Xong khi:* qua checklist.

**Lab 2.5 — bỏ qua yếu tố thứ hai**

- [ ] **LAB-029** · Thiết kế · `SEC` `M` ⟵ MOD-021
  *Xong khi:* tài liệu thiết kế nội bộ.

- [ ] **LAB-030** · Gài lỗ hổng, `lab.yaml`, seed · `SEC` `M` ⟵ LAB-029
  *Xong khi:* có dấu `VULN(`.

- [ ] **LAB-031** · `verify.intended` · `QA` `M` ⟵ LAB-030
  *Xong khi:* xanh.

- [ ] **LAB-032** · `verify.negative` · `SEC` `M` ⟵ LAB-031
  *Xong khi:* xanh.

- [ ] **LAB-033** · Gợi ý năm mức và writeup · `CONTENT` `M` ⟵ LAB-030
  *Xong khi:* qua checklist.

**Lab 2.6 — điều kiện tranh chấp trên mã dùng một lần**

- [ ] **LAB-034** · Thiết kế · `SEC` `L` ⟵ TEN-015
  Khó nhất chương. Trạng thái tạo ra tranh chấp cũng là trạng thái dễ lẫn giữa
  tenant — thiết kế kỹ trước khi gài.
  *Xong khi:* tài liệu thiết kế nội bộ, nêu rõ cách giữ cách ly tenant.

- [ ] **LAB-035** · Gài lỗ hổng, `lab.yaml`, seed · `SEC` `L` ⟵ LAB-034
  *Xong khi:* có dấu `VULN(`, qua bộ test cách ly tenant.

- [ ] **LAB-036** · `verify.intended` gửi song song, ổn định · `QA` `L` ⟵ LAB-035
  *Xong khi:* chạy hai mươi lần liên tiếp đều cho cùng kết quả.

- [ ] **LAB-037** · `verify.negative` · `SEC` `M` ⟵ LAB-036
  *Xong khi:* xanh, gồm cả khẳng định không khai thác được bằng một request.

- [ ] **LAB-038** · Gợi ý năm mức và writeup · `CONTENT` `M` ⟵ LAB-035
  Mức L3 nêu tên kỹ thuật và khái niệm công cụ, không nêu cách cấu hình.
  *Xong khi:* qua checklist.

**Capstone chương 2**

- [ ] **LAB-039** · Thiết kế chuỗi ba bước · `SEC` `L` ⟵ LAB-035
  *Xong khi:* không bước nào bỏ qua được, có phân tích viết ra.

- [ ] **LAB-040** · Gài bước 1 · `SEC` `M` ⟵ LAB-039
  *Xong khi:* có dấu `VULN(`.

- [ ] **LAB-041** · Gài bước 2 · `SEC` `M` ⟵ LAB-040
  *Xong khi:* có dấu `VULN(`.

- [ ] **LAB-042** · Gài bước 3 · `SEC` `M` ⟵ LAB-041
  *Xong khi:* có dấu `VULN(`.

- [ ] **LAB-043** · Chấm bước ở phía server · `BE` `M` ⟵ LAB-042
  *Xong khi:* ghi nhận một lần, không giả mạo được.

- [ ] **LAB-044** · `verify.intended` cho toàn chuỗi · `QA` `L` ⟵ LAB-043
  *Xong khi:* xanh.

- [ ] **LAB-045** · `verify.negative` · `SEC` `L` ⟵ LAB-044
  *Xong khi:* không bước nào bỏ qua, không lấy flag ngoài chuỗi dự kiến.

- [ ] **LAB-046** · Writeup capstone · `CONTENT` `L` ⟵ LAB-045
  *Xong khi:* phần suy luận nối được ba bước.

**Hoàn thiện chương 2**

- [ ] **LAB-047** · Phân công theme và module cho từng lab · `CONTENT` `S` ⟵ LAB-035
  *Xong khi:* không hai lab liền nhau trùng tổ hợp.

- [ ] **LAB-048** · Rà soát mỗi lab chỉ tắt một cơ chế · `SEC` `M` ⟵ LAB-035
  *Xong khi:* đã rà sáu lab.

- [ ] **LAB-049** · Rà soát flag không lộ ở trạng thái đầu · `SEC` `M` ⟵ LAB-048
  *Xong khi:* xanh cho cả chương.

- [ ] **LAB-050** · Rà soát mức L3 không chứa payload · `SEC` `S` ⟵ LAB-038
  *Xong khi:* đã rà.

- [ ] **LAB-051** · Rà soát độ khó tăng dần · `CONTENT` `M` ⟵ LAB-046
  *Xong khi:* thứ tự đã điều chỉnh nếu cần.

- [ ] **LAB-052** · Dạy thử chương 2 với người ngoài · `PM` `L` ⟵ LAB-051
  *Xong khi:* ít nhất một người giải hết, có ghi chép chỗ tắc.

- [ ] **LAB-053** · Đọc ghi chú L3 của đợt dạy thử · `CONTENT` `M` ⟵ LAB-052
  *Xong khi:* có tổng hợp chỗ hiểu sai lặp lại.

- [ ] **LAB-054** · Sửa đề và gợi ý theo kết quả · `CONTENT` `M` ⟵ LAB-053
  *Xong khi:* chỗ gây hiểu sai đã sửa.

- [ ] **LAB-055** · Chạy lại toàn bộ bộ kiểm chương 2 · `QA` `S` ⟵ LAB-054
  *Xong khi:* xanh.

### 22.2 Chương 3 — Lỗi phía server

> Toàn bộ Class B. Không bắt đầu trước khi qua cửa giai đoạn 3 và toàn bộ kiểm
> cách ly xanh.

**Tài liệu nguyên lý**

- [ ] **LAB-056** · Đề cương tài liệu nguyên lý chương 3 · `CONTENT` `M`
  *Xong khi:* đề cương duyệt xong.

- [ ] **LAB-057** · Viết: nguyên lý chung của tiêm dữ liệu · `CONTENT` `L` ⟵ LAB-056
  Một nguyên lý, nhiều biểu hiện. Dạy nguyên lý trước, biểu hiện sau.
  *Xong khi:* đọc hiểu được, áp được cho cả bốn loại tiêm trong chương.

- [ ] **LAB-058** · Viết: tiêm vào truy vấn dữ liệu · `CONTENT` `M` ⟵ LAB-057
  *Xong khi:* bao cả kho quan hệ và phi quan hệ.

- [ ] **LAB-059** · Viết: tiêm vào template phía server · `CONTENT` `M` ⟵ LAB-057
  *Xong khi:* giải thích vì sao template engine nguy hiểm khi nhận đầu vào.

- [ ] **LAB-060** · Viết: tiêm vào lệnh hệ thống · `CONTENT` `M` ⟵ LAB-057
  *Xong khi:* giải thích nguyên lý và cách phòng đúng.

- [ ] **LAB-061** · Viết: yêu cầu phía server và vì sao bộ lọc hay thất bại · `CONTENT` `M` ⟵ LAB-056
  *Xong khi:* giải thích nguyên lý, không liệt kê cách vượt cụ thể.

- [ ] **LAB-062** · Viết: giải tuần tự hoá không an toàn · `CONTENT` `M` ⟵ LAB-056
  *Xong khi:* giải thích nguyên lý.

- [ ] **LAB-063** · Viết: cách phòng tránh từng loại · `CONTENT` `M` ⟵ LAB-062
  *Xong khi:* mỗi loại có cách phòng cụ thể.

- [ ] **LAB-064** · Rà soát tài liệu không tiết lộ bài nào · `SEC` `S` ⟵ LAB-063
  *Xong khi:* đã rà.

**Lab 3.1 — tiêm vào truy vấn kho quan hệ**

- [ ] **LAB-065** · Thiết kế · `SEC` `M` ⟵ ISO-045
  *Xong khi:* tài liệu thiết kế nội bộ, phân loại Class B.

- [ ] **LAB-066** · Gài lỗ hổng, `lab.yaml`, seed · `SEC` `M` ⟵ LAB-065
  *Xong khi:* có dấu `VULN(`, chạy trong container cách ly.

- [ ] **LAB-067** · `verify.intended` · `QA` `M` ⟵ LAB-066
  *Xong khi:* xanh.

- [ ] **LAB-068** · `verify.negative` · `SEC` `M` ⟵ LAB-067
  *Xong khi:* xanh.

- [ ] **LAB-069** · Gợi ý năm mức và writeup · `CONTENT` `M` ⟵ LAB-066
  *Xong khi:* qua checklist.

**Lab 3.2 — tiêm vào truy vấn kho phi quan hệ**

- [ ] **LAB-070** · Thiết kế · `SEC` `M` ⟵ LAB-058
  *Xong khi:* tài liệu thiết kế nội bộ.

- [ ] **LAB-071** · Gài lỗ hổng, `lab.yaml`, seed · `SEC` `M` ⟵ LAB-070
  *Xong khi:* có dấu `VULN(`.

- [ ] **LAB-072** · `verify.intended` · `QA` `M` ⟵ LAB-071
  *Xong khi:* xanh.

- [ ] **LAB-073** · `verify.negative` · `SEC` `M` ⟵ LAB-072
  *Xong khi:* xanh.

- [ ] **LAB-074** · Gợi ý năm mức và writeup · `CONTENT` `M` ⟵ LAB-071
  *Xong khi:* qua checklist.

**Lab 3.3 — tiêm vào template phía server**

- [ ] **LAB-075** · Thiết kế · `SEC` `L` ⟵ HRP-042
  *Xong khi:* tài liệu thiết kế nội bộ.

- [ ] **LAB-076** · Gài lỗ hổng, `lab.yaml`, seed · `SEC` `M` ⟵ LAB-075
  *Xong khi:* có dấu `VULN(`.

- [ ] **LAB-077** · `verify.intended` · `QA` `M` ⟵ LAB-076
  *Xong khi:* xanh.

- [ ] **LAB-078** · `verify.negative` · `SEC` `M` ⟵ LAB-077
  *Xong khi:* xanh, gồm cả khẳng định không thoát được container.

- [ ] **LAB-079** · Gợi ý năm mức và writeup · `CONTENT` `M` ⟵ LAB-076
  *Xong khi:* qua checklist.

**Lab 3.4 — tiêm vào lệnh hệ thống**

- [ ] **LAB-080** · Thiết kế · `SEC` `L` ⟵ ISO-052
  Lab rủi ro cao nhất toàn dự án. Chỉ làm sau khi kiểm cách ly xanh hoàn toàn.
  *Xong khi:* tài liệu thiết kế nội bộ, có mục đánh giá rủi ro.

- [ ] **LAB-081** · Gài lỗ hổng, `lab.yaml`, seed · `SEC` `L` ⟵ LAB-080
  *Xong khi:* có dấu `VULN(`, qua toàn bộ kiểm cách ly.

- [ ] **LAB-082** · `verify.intended` · `QA` `M` ⟵ LAB-081
  *Xong khi:* xanh.

- [ ] **LAB-083** · `verify.negative` · `SEC` `L` ⟵ LAB-082
  *Xong khi:* khẳng định không ra được internet, không chạm host, không thấy instance khác.

- [ ] **LAB-084** · Diễn tập sự cố riêng cho lab này · `SEC` `M` ⟵ LAB-083
  *Xong khi:* đã chạy, runbook cập nhật.

- [ ] **LAB-085** · Gợi ý năm mức và writeup · `CONTENT` `M` ⟵ LAB-081
  *Xong khi:* qua checklist.

**Lab 3.5 — yêu cầu phía server có bộ lọc**

- [ ] **LAB-086** · Thiết kế · `SEC` `L` ⟵ ISO-029
  *Xong khi:* tài liệu thiết kế, nêu rõ service nội bộ nào dựng cùng instance.

- [ ] **LAB-087** · Dựng service nội bộ đích · `BE` `M` ⟵ LAB-086
  *Xong khi:* chỉ instance đó thấy, instance khác không.

- [ ] **LAB-088** · Gài lỗ hổng, `lab.yaml`, seed · `SEC` `M` ⟵ LAB-087
  *Xong khi:* có dấu `VULN(`.

- [ ] **LAB-089** · `verify.intended` · `QA` `M` ⟵ LAB-088
  *Xong khi:* xanh.

- [ ] **LAB-090** · `verify.negative` · `SEC` `M` ⟵ LAB-089
  *Xong khi:* xanh.

- [ ] **LAB-091** · Gợi ý năm mức và writeup · `CONTENT` `M` ⟵ LAB-088
  *Xong khi:* qua checklist.

**Lab 3.6 — giải tuần tự hoá không an toàn**

- [ ] **LAB-092** · Thiết kế · `SEC` `L` ⟵ LAB-062
  *Xong khi:* tài liệu thiết kế nội bộ.

- [ ] **LAB-093** · Gài lỗ hổng, `lab.yaml`, seed · `SEC` `M` ⟵ LAB-092
  *Xong khi:* có dấu `VULN(`.

- [ ] **LAB-094** · `verify.intended` · `QA` `M` ⟵ LAB-093
  *Xong khi:* xanh.

- [ ] **LAB-095** · `verify.negative` · `SEC` `M` ⟵ LAB-094
  *Xong khi:* xanh.

- [ ] **LAB-096** · Gợi ý năm mức và writeup · `CONTENT` `M` ⟵ LAB-093
  *Xong khi:* qua checklist.

**Capstone chương 3**

- [ ] **LAB-097** · Thiết kế chuỗi ba bước · `SEC` `L` ⟵ LAB-093
  *Xong khi:* không bước nào bỏ qua được.

- [ ] **LAB-098** · Gài bước 1 · `SEC` `M` ⟵ LAB-097
  *Xong khi:* có dấu `VULN(`.

- [ ] **LAB-099** · Gài bước 2 · `SEC` `M` ⟵ LAB-098
  *Xong khi:* có dấu `VULN(`.

- [ ] **LAB-100** · Gài bước 3 · `SEC` `M` ⟵ LAB-099
  *Xong khi:* có dấu `VULN(`.

- [ ] **LAB-101** · Chấm bước ở phía server · `BE` `M` ⟵ LAB-100
  *Xong khi:* ghi nhận một lần, không giả mạo được.

- [ ] **LAB-102** · `verify.intended` cho toàn chuỗi · `QA` `L` ⟵ LAB-101
  *Xong khi:* xanh.

- [ ] **LAB-103** · `verify.negative` · `SEC` `L` ⟵ LAB-102
  *Xong khi:* xanh.

- [ ] **LAB-104** · Writeup capstone · `CONTENT` `L` ⟵ LAB-103
  *Xong khi:* theo khung chuẩn.

**Hoàn thiện chương 3**

- [ ] **LAB-105** · Phân công template và module cho từng lab · `CONTENT` `S` ⟵ LAB-093
  *Xong khi:* bảng phân công xong.

- [ ] **LAB-106** · Rà soát mỗi lab chỉ tắt một cơ chế · `SEC` `M` ⟵ LAB-093
  *Xong khi:* đã rà sáu lab.

- [ ] **LAB-107** · Rà soát toàn bộ lab Class B qua kiểm cách ly · `SEC` `L` ⟵ LAB-106
  *Xong khi:* xanh cho cả chương.

- [ ] **LAB-108** · Rà soát flag không lộ và L3 không payload · `SEC` `M` ⟵ LAB-107
  *Xong khi:* đã rà.

- [ ] **LAB-109** · Theo dõi tài nguyên khi cả chương chạy thật · `INFRA` `M` ⟵ LAB-107
  Chương này nặng nhất về RAM và CPU.
  *Xong khi:* có số liệu, giới hạn instance đã chỉnh theo.

- [ ] **LAB-110** · Dạy thử chương 3 với người ngoài · `PM` `L` ⟵ LAB-109
  *Xong khi:* ít nhất một người giải hết.

- [ ] **LAB-111** · Sửa đề và gợi ý theo kết quả · `CONTENT` `M` ⟵ LAB-110
  *Xong khi:* chỗ gây hiểu sai đã sửa.

- [ ] **LAB-112** · Chạy lại toàn bộ bộ kiểm chương 3 · `QA` `S` ⟵ LAB-111
  *Xong khi:* xanh.

### 22.3 Chương 4 — Phía trình duyệt

> Điều kiện tiên quyết: mỗi lab một origin riêng, và Admin Bot hoạt động.

**Tài liệu nguyên lý**

- [ ] **LAB-113** · Đề cương tài liệu nguyên lý chương 4 · `CONTENT` `M`
  *Xong khi:* đề cương duyệt xong.

- [ ] **LAB-114** · Viết: mô hình nguồn gốc của trình duyệt · `CONTENT` `L` ⟵ LAB-113
  Nền tảng của cả chương. Không hiểu origin thì không hiểu bài nào.
  *Xong khi:* đọc hiểu được, có ví dụ cụ thể.

- [ ] **LAB-115** · Viết: kịch bản chéo trang và các biến thể · `CONTENT` `M` ⟵ LAB-114
  *Xong khi:* phân biệt được loại phản xạ, lưu trữ, và trong DOM.

- [ ] **LAB-116** · Viết: ô nhiễm nguyên mẫu · `CONTENT` `M` ⟵ LAB-114
  *Xong khi:* giải thích nguyên lý ngôn ngữ, không chỉ triệu chứng.

- [ ] **LAB-117** · Viết: chia sẻ tài nguyên khác nguồn · `CONTENT` `M` ⟵ LAB-114
  *Xong khi:* giải thích cấu hình đúng và các cách cấu hình sai.

- [ ] **LAB-118** · Viết: nhắn tin giữa khung và bộ nhớ đệm web · `CONTENT` `M` ⟵ LAB-117
  *Xong khi:* giải thích nguyên lý.

- [ ] **LAB-119** · Viết: cách phòng tránh từng loại · `CONTENT` `M` ⟵ LAB-118
  *Xong khi:* mỗi loại có cách phòng cụ thể.

**Lab 4.1 — kịch bản chéo trang trong DOM**

- [ ] **LAB-120** · Thiết kế · `SEC` `L` ⟵ BOT-035
  *Xong khi:* tài liệu thiết kế, nêu rõ bot đóng vai gì.

- [ ] **LAB-121** · Gài lỗ hổng, `lab.yaml`, seed · `SEC` `M` ⟵ LAB-120
  *Xong khi:* có dấu `VULN(`.

- [ ] **LAB-122** · `verify.intended` dùng bot · `QA` `L` ⟵ LAB-121
  Kịch bản có bot dễ chạy lúc xanh lúc đỏ — phải ổn định.
  *Xong khi:* chạy hai mươi lần đều cho cùng kết quả.

- [ ] **LAB-123** · `verify.negative` · `SEC` `M` ⟵ LAB-122
  *Xong khi:* xanh, gồm cả khẳng định bot không mở được URL ngoài.

- [ ] **LAB-124** · Gợi ý năm mức và writeup · `CONTENT` `M` ⟵ LAB-121
  *Xong khi:* qua checklist.

**Lab 4.2 — ô nhiễm nguyên mẫu**

- [ ] **LAB-125** · Thiết kế · `SEC` `L` ⟵ LAB-116
  *Xong khi:* tài liệu thiết kế nội bộ.

- [ ] **LAB-126** · Gài lỗ hổng, `lab.yaml`, seed · `SEC` `M` ⟵ LAB-125
  *Xong khi:* có dấu `VULN(`.

- [ ] **LAB-127** · `verify.intended` · `QA` `M` ⟵ LAB-126
  *Xong khi:* xanh.

- [ ] **LAB-128** · `verify.negative` · `SEC` `M` ⟵ LAB-127
  *Xong khi:* xanh.

- [ ] **LAB-129** · Gợi ý năm mức và writeup · `CONTENT` `M` ⟵ LAB-126
  *Xong khi:* qua checklist.

**Lab 4.3 — chia sẻ tài nguyên khác nguồn sai cấu hình**

- [ ] **LAB-130** · Thiết kế · `SEC` `L` ⟵ INF-037
  Cần ít nhất hai origin trong cùng instance.
  *Xong khi:* tài liệu thiết kế, nêu rõ cấu hình routing cần.

- [ ] **LAB-131** · Gài lỗ hổng, `lab.yaml`, seed · `SEC` `M` ⟵ LAB-130
  *Xong khi:* có dấu `VULN(`.

- [ ] **LAB-132** · `verify.intended` · `QA` `M` ⟵ LAB-131
  *Xong khi:* xanh.

- [ ] **LAB-133** · `verify.negative` · `SEC` `M` ⟵ LAB-132
  *Xong khi:* xanh.

- [ ] **LAB-134** · Gợi ý năm mức và writeup · `CONTENT` `M` ⟵ LAB-131
  *Xong khi:* qua checklist.

**Lab 4.4 — nhắn tin giữa khung**

- [ ] **LAB-135** · Thiết kế · `SEC` `L` ⟵ LAB-118
  *Xong khi:* tài liệu thiết kế nội bộ.

- [ ] **LAB-136** · Gài lỗ hổng, `lab.yaml`, seed · `SEC` `M` ⟵ LAB-135
  *Xong khi:* có dấu `VULN(`.

- [ ] **LAB-137** · `verify.intended` · `QA` `M` ⟵ LAB-136
  *Xong khi:* xanh.

- [ ] **LAB-138** · `verify.negative` · `SEC` `M` ⟵ LAB-137
  *Xong khi:* xanh.

- [ ] **LAB-139** · Gợi ý năm mức và writeup · `CONTENT` `M` ⟵ LAB-136
  *Xong khi:* qua checklist.

**Lab 4.5 — đầu độc bộ nhớ đệm web**

- [ ] **LAB-140** · Thiết kế · `SEC` `L` ⟵ INF-035
  Cần một lớp đệm trước app trong instance.
  *Xong khi:* tài liệu thiết kế, nêu rõ cấu hình đệm cần.

- [ ] **LAB-141** · Dựng lớp đệm trong instance · `INFRA` `M` ⟵ LAB-140
  *Xong khi:* chạy được, chỉ trong instance đó.

- [ ] **LAB-142** · Gài lỗ hổng, `lab.yaml`, seed · `SEC` `M` ⟵ LAB-141
  *Xong khi:* có dấu `VULN(`.

- [ ] **LAB-143** · Hai kịch bản kiểm · `QA` `L` ⟵ LAB-142
  Đệm làm kịch bản dễ không ổn định — cần dọn đệm giữa các lần chạy.
  *Xong khi:* chạy hai mươi lần đều cho cùng kết quả.

- [ ] **LAB-144** · Gợi ý năm mức và writeup · `CONTENT` `M` ⟵ LAB-142
  *Xong khi:* qua checklist.

**Capstone chương 4**

- [ ] **LAB-145** · Thiết kế chuỗi ba bước · `SEC` `L` ⟵ LAB-142
  *Xong khi:* không bước nào bỏ qua được.

- [ ] **LAB-146** · Gài bước 1 · `SEC` `M` ⟵ LAB-145
  *Xong khi:* có dấu `VULN(`.

- [ ] **LAB-147** · Gài bước 2 · `SEC` `M` ⟵ LAB-146
  *Xong khi:* có dấu `VULN(`.

- [ ] **LAB-148** · Gài bước 3 · `SEC` `M` ⟵ LAB-147
  *Xong khi:* có dấu `VULN(`.

- [ ] **LAB-149** · Chấm bước ở phía server · `BE` `M` ⟵ LAB-148
  Chương này khó chấm vì nhiều việc xảy ra ở trình duyệt.
  *Xong khi:* tín hiệu chấm đến từ server, không từ client.

- [ ] **LAB-150** · `verify.intended` cho toàn chuỗi · `QA` `L` ⟵ LAB-149
  *Xong khi:* xanh và ổn định.

- [ ] **LAB-151** · `verify.negative` · `SEC` `L` ⟵ LAB-150
  *Xong khi:* xanh.

- [ ] **LAB-152** · Writeup capstone · `CONTENT` `L` ⟵ LAB-151
  *Xong khi:* theo khung chuẩn.

**Hoàn thiện chương 4**

- [ ] **LAB-153** · Kiểm mỗi lab chương 4 ở origin riêng · `SEC` `M` ⟵ LAB-142
  *Xong khi:* có kiểm tra tự động, xanh cho cả chương.

- [ ] **LAB-154** · Kiểm cookie không đi chéo giữa các lab · `SEC` `M` ⟵ LAB-153
  *Xong khi:* xanh.

- [ ] **LAB-155** · Rà soát mỗi lab chỉ tắt một cơ chế · `SEC` `M` ⟵ LAB-142
  *Xong khi:* đã rà năm lab.

- [ ] **LAB-156** · Rà soát flag không lộ và L3 không payload · `SEC` `M` ⟵ LAB-155
  *Xong khi:* đã rà.

- [ ] **LAB-157** · Rà soát kịch bản có bot đều ổn định · `QA` `M` ⟵ LAB-143
  *Xong khi:* không kịch bản nào lúc xanh lúc đỏ.

- [ ] **LAB-158** · Dạy thử chương 4 với người ngoài · `PM` `L` ⟵ LAB-157
  *Xong khi:* ít nhất một người giải hết.

- [ ] **LAB-159** · Sửa đề và gợi ý theo kết quả · `CONTENT` `M` ⟵ LAB-158
  *Xong khi:* chỗ gây hiểu sai đã sửa.

- [ ] **LAB-160** · Chạy lại toàn bộ bộ kiểm chương 4 · `QA` `S` ⟵ LAB-159
  *Xong khi:* xanh.

### 22.4 Chương 5 — API, GraphQL, xử lý tệp

**Tài liệu nguyên lý**

- [ ] **LAB-161** · Đề cương tài liệu nguyên lý chương 5 · `CONTENT` `M`
  *Xong khi:* đề cương duyệt xong.

- [ ] **LAB-162** · Viết: bề mặt tấn công của API · `CONTENT` `M` ⟵ LAB-161
  *Xong khi:* giải thích vì sao API lộ nhiều hơn giao diện.

- [ ] **LAB-163** · Viết: mô hình phân quyền trong GraphQL · `CONTENT` `L` ⟵ LAB-162
  Phân quyền ở tầng trường khác hẳn ở tầng endpoint.
  *Xong khi:* giải thích rõ khác biệt.

- [ ] **LAB-164** · Viết: xử lý đường dẫn tệp · `CONTENT` `M` ⟵ LAB-161
  *Xong khi:* giải thích nguyên lý và cách phòng đúng.

- [ ] **LAB-165** · Viết: nhận tệp từ người dùng · `CONTENT` `M` ⟵ LAB-164
  *Xong khi:* giải thích đủ các lớp kiểm cần có.

- [ ] **LAB-166** · Viết: cách phòng tránh từng loại · `CONTENT` `M` ⟵ LAB-165
  *Xong khi:* mỗi loại có cách phòng cụ thể.

**Lab 5.1 — khai thác lược đồ GraphQL**

- [ ] **LAB-167** · Thiết kế · `SEC` `M` ⟵ SHP-055
  *Xong khi:* tài liệu thiết kế nội bộ.

- [ ] **LAB-168** · Gài lỗ hổng, `lab.yaml`, seed · `SEC` `M` ⟵ LAB-167
  *Xong khi:* có dấu `VULN(`.

- [ ] **LAB-169** · `verify.intended` · `QA` `M` ⟵ LAB-168
  *Xong khi:* xanh.

- [ ] **LAB-170** · `verify.negative` · `SEC` `M` ⟵ LAB-169
  *Xong khi:* xanh.

- [ ] **LAB-171** · Gợi ý năm mức và writeup · `CONTENT` `M` ⟵ LAB-168
  *Xong khi:* qua checklist.

**Lab 5.2 — phân quyền GraphQL ở tầng trường**

- [ ] **LAB-172** · Thiết kế · `SEC` `L` ⟵ SHP-054
  *Xong khi:* tài liệu thiết kế nội bộ.

- [ ] **LAB-173** · Gài lỗ hổng, `lab.yaml`, seed · `SEC` `M` ⟵ LAB-172
  *Xong khi:* có dấu `VULN(`, chỉ một trường thiếu kiểm quyền.

- [ ] **LAB-174** · `verify.intended` · `QA` `M` ⟵ LAB-173
  *Xong khi:* xanh.

- [ ] **LAB-175** · `verify.negative` · `SEC` `M` ⟵ LAB-174
  *Xong khi:* xanh, gồm cả khẳng định các trường khác vẫn kiểm đúng.

- [ ] **LAB-176** · Gợi ý năm mức và writeup · `CONTENT` `M` ⟵ LAB-173
  *Xong khi:* qua checklist.

**Lab 5.3 — gộp truy vấn để dò**

- [ ] **LAB-177** · Thiết kế · `SEC` `L` ⟵ LAB-163
  *Xong khi:* tài liệu thiết kế nội bộ.

- [ ] **LAB-178** · Gài lỗ hổng, `lab.yaml`, seed · `SEC` `M` ⟵ LAB-177
  *Xong khi:* có dấu `VULN(`.

- [ ] **LAB-179** · `verify.intended` · `QA` `M` ⟵ LAB-178
  *Xong khi:* xanh.

- [ ] **LAB-180** · `verify.negative` · `SEC` `M` ⟵ LAB-179
  *Xong khi:* xanh.

- [ ] **LAB-181** · Gợi ý năm mức và writeup · `CONTENT` `M` ⟵ LAB-178
  *Xong khi:* qua checklist.

**Lab 5.4 — duyệt đường dẫn**

- [ ] **LAB-182** · Thiết kế · `SEC` `M` ⟵ SHP-042
  *Xong khi:* tài liệu thiết kế nội bộ.

- [ ] **LAB-183** · Gài lỗ hổng, `lab.yaml`, seed · `SEC` `M` ⟵ LAB-182
  *Xong khi:* có dấu `VULN(`, flag ở ngoài thư mục web gốc.

- [ ] **LAB-184** · `verify.intended` · `QA` `M` ⟵ LAB-183
  *Xong khi:* xanh.

- [ ] **LAB-185** · `verify.negative` · `SEC` `M` ⟵ LAB-184
  *Xong khi:* xanh.

- [ ] **LAB-186** · Gợi ý năm mức và writeup · `CONTENT` `M` ⟵ LAB-183
  *Xong khi:* qua checklist.

**Lab 5.5 — nhận tệp không hạn chế**

- [ ] **LAB-187** · Thiết kế và phân loại Class · `SEC` `L` ⟵ SHP-039
  Dẫn tới thực thi mã thì bắt buộc Class B.
  *Xong khi:* tài liệu thiết kế, phân loại đúng.

- [ ] **LAB-188** · Gài lỗ hổng, `lab.yaml`, seed · `SEC` `M` ⟵ LAB-187
  *Xong khi:* có dấu `VULN(`.

- [ ] **LAB-189** · `verify.intended` · `QA` `M` ⟵ LAB-188
  *Xong khi:* xanh.

- [ ] **LAB-190** · `verify.negative` · `SEC` `M` ⟵ LAB-189
  *Xong khi:* xanh, gồm cả kiểm cách ly nếu là Class B.

- [ ] **LAB-191** · Gợi ý năm mức và writeup · `CONTENT` `M` ⟵ LAB-188
  *Xong khi:* qua checklist.

**Lab 5.6 — yêu cầu phía server qua bộ sinh PDF**

- [ ] **LAB-192** · Thiết kế · `SEC` `L` ⟵ HRP-041
  *Xong khi:* tài liệu thiết kế nội bộ.

- [ ] **LAB-193** · Gài lỗ hổng, `lab.yaml`, seed · `SEC` `M` ⟵ LAB-192
  *Xong khi:* có dấu `VULN(`.

- [ ] **LAB-194** · `verify.intended` · `QA` `M` ⟵ LAB-193
  *Xong khi:* xanh.

- [ ] **LAB-195** · `verify.negative` · `SEC` `M` ⟵ LAB-194
  *Xong khi:* xanh, gồm cả khẳng định không ra được internet.

- [ ] **LAB-196** · Gợi ý năm mức và writeup · `CONTENT` `M` ⟵ LAB-193
  *Xong khi:* qua checklist.

**Capstone chương 5**

- [ ] **LAB-197** · Thiết kế chuỗi ba bước · `SEC` `L` ⟵ LAB-193
  *Xong khi:* không bước nào bỏ qua được.

- [ ] **LAB-198** · Gài bước 1 · `SEC` `M` ⟵ LAB-197
  *Xong khi:* có dấu `VULN(`.

- [ ] **LAB-199** · Gài bước 2 · `SEC` `M` ⟵ LAB-198
  *Xong khi:* có dấu `VULN(`.

- [ ] **LAB-200** · Gài bước 3 · `SEC` `M` ⟵ LAB-199
  *Xong khi:* có dấu `VULN(`.

- [ ] **LAB-201** · Chấm bước ở phía server · `BE` `M` ⟵ LAB-200
  *Xong khi:* ghi nhận một lần, không giả mạo được.

- [ ] **LAB-202** · `verify.intended` cho toàn chuỗi · `QA` `L` ⟵ LAB-201
  *Xong khi:* xanh.

- [ ] **LAB-203** · `verify.negative` · `SEC` `L` ⟵ LAB-202
  *Xong khi:* xanh.

- [ ] **LAB-204** · Writeup capstone · `CONTENT` `L` ⟵ LAB-203
  *Xong khi:* theo khung chuẩn.

**Hoàn thiện chương 5**

- [ ] **LAB-205** · Phân công template và module cho từng lab · `CONTENT` `S` ⟵ LAB-193
  *Xong khi:* bảng phân công xong.

- [ ] **LAB-206** · Rà soát mỗi lab chỉ tắt một cơ chế · `SEC` `M` ⟵ LAB-193
  *Xong khi:* đã rà sáu lab.

- [ ] **LAB-207** · Rà soát flag không lộ và L3 không payload · `SEC` `M` ⟵ LAB-206
  *Xong khi:* đã rà.

- [ ] **LAB-208** · Rà soát lab nhận tệp không để lại tệp rác · `SEC` `M` ⟵ LAB-190
  *Xong khi:* reset dọn sạch, không đầy đĩa theo thời gian.

- [ ] **LAB-209** · Dạy thử chương 5 với người ngoài · `PM` `L` ⟵ LAB-208
  *Xong khi:* ít nhất một người giải hết.

- [ ] **LAB-210** · Sửa đề và gợi ý theo kết quả · `CONTENT` `M` ⟵ LAB-209
  *Xong khi:* chỗ gây hiểu sai đã sửa.

- [ ] **LAB-211** · Chạy lại toàn bộ bộ kiểm chương 5 · `QA` `S` ⟵ LAB-210
  *Xong khi:* xanh.

- [ ] **LAB-212** · Rà soát chương 5 không trùng lỗ hổng với chương trước · `CONTENT` `M` ⟵ LAB-206
  *Xong khi:* đã đối chiếu, chỗ trùng đã đổi.

### 22.5 Liên chương

- [ ] **LAB-213** · Cấu hình mở khoá chương theo capstone chương trước · `BE` `M` ⟵ API-022
  *Xong khi:* đúng cho cả năm chương, có test.

- [ ] **LAB-214** · Rà soát toàn lộ trình không trùng lớp lỗ hổng · `CONTENT` `L` ⟵ LAB-212
  *Xong khi:* bảng đối chiếu đầy đủ, chỗ trùng đã xử lý.

- [ ] **LAB-215** · Rà soát độ khó tăng dần qua năm chương · `CONTENT` `L` ⟵ LAB-214
  Dựa trên số liệu thật, không dựa trên cảm giác.
  *Xong khi:* có phân tích, thứ tự chương đã điều chỉnh nếu cần.

- [ ] **LAB-216** · Rà soát mỗi chương dùng đủ các template · `CONTENT` `M` ⟵ LAB-205
  *Xong khi:* không chương nào chỉ chạy trên một template.

- [ ] **LAB-217** · Rà soát tổng số lab Class B và tải tài nguyên · `INFRA` `M` ⟵ LAB-109
  *Xong khi:* có số liệu, giới hạn instance đã chỉnh.

- [ ] **LAB-218** · Rà soát mọi dấu `VULN(` khớp một lab tồn tại · `SEC` `M` ⟵ CID-019
  *Xong khi:* không dấu nào mồ côi.

- [ ] **LAB-219** · Rà soát mọi lab có đủ năm mức gợi ý · `QA` `S` ⟵ CID-023
  *Xong khi:* xanh cho toàn bộ.

- [ ] **LAB-220** · Rà soát mọi lab có writeup · `QA` `S` ⟵ LAB-219
  *Xong khi:* không lab nào thiếu.

- [ ] **LAB-221** · Rà soát mọi lab có hai kịch bản kiểm · `QA` `S` ⟵ VER-050
  *Xong khi:* xanh.

- [ ] **LAB-222** · Rà soát mọi giá trị chỉ đích suy theo uid · `SEC` `M` ⟵ CHT-025
  *Xong khi:* xanh cho toàn bộ lộ trình.

- [ ] **LAB-223** · Chạy toàn bộ bộ kiểm của năm chương một lượt · `QA` `L` ⟵ LAB-221
  *Xong khi:* xanh, có số liệu thời gian chạy.

- [ ] **LAB-224** · Tổng hợp thống kê độ khó toàn lộ trình · `BE` `M` ⟵ ADM-036
  *Xong khi:* bảng so sánh mọi lab.

- [ ] **LAB-225** · Viết lộ trình học đề xuất cho người mới · `CONTENT` `M` ⟵ LAB-215
  *Xong khi:* có thứ tự đề xuất và ước lượng thời gian mỗi chương.

- [ ] **LAB-226** · Viết tài liệu tổng quan năm chương cho người học · `CONTENT` `M` ⟵ LAB-225
  *Xong khi:* một trang, đọc là biết sẽ học gì.

- [ ] **LAB-227** · Rà soát toàn lộ trình trước khi mở cho nhóm đầy đủ · `PM` `M` ⟵ LAB-226
  *Xong khi:* checklist rà soát chạy xong một lượt.

---

## 23 · Khu quản trị viên — `ADM` (50 task)

### 23.1 Tổng quan

- [ ] **ADM-001** · Bố cục khu quản trị viên và điều hướng · `FE` `M` ⟵ AUT-033
  *Xong khi:* học viên vào → 404, không phải 403.

- [ ] **ADM-002** · Trang tổng quan: bốn khối số liệu · `FE` `M` ⟵ ADM-001
  Số người học, lab đã xuất bản, lab đang hỏng, mục chờ xử lý.
  *Xong khi:* số khớp khi kiểm tay.

- [ ] **ADM-003** · Danh sách lab đang hỏng bộ kiểm · `FE` `M` ⟵ VER-040
  *Xong khi:* hiện hỏng từ lúc nào, liên kết tới báo cáo.

- [ ] **ADM-004** · Danh sách mục đáng ngờ mới nhất · `FE` `M` ⟵ API-031
  *Xong khi:* năm mục gần nhất, liên kết tới trang xử lý.

- [ ] **ADM-005** · Danh sách lab có tỉ lệ mở mức L3 cao · `FE` `M` ⟵ HNT-035
  Tín hiệu lab quá khó hoặc đề gây hiểu sai.
  *Xong khi:* xếp theo tỉ lệ giảm dần.

- [ ] **ADM-006** · Biểu đồ tiến độ nhóm theo thời gian · `FE` `M` ⟵ ADM-002
  *Xong khi:* thấy được nhóm đang nhanh hay chậm dần.

### 23.2 Người học

- [ ] **ADM-007** · Danh sách người học · `FE` `M` ⟵ API-027
  *Xong khi:* có phân trang, sắp xếp theo cột.

- [ ] **ADM-008** · Tìm kiếm người học · `FE` `S` ⟵ ADM-007
  *Xong khi:* tìm theo tên và email.

- [ ] **ADM-009** · Lọc theo trạng thái tài khoản · `FE` `S` ⟵ ADM-007
  *Xong khi:* lọc được người bị vô hiệu hoá.

- [ ] **ADM-010** · Trang chi tiết người học · `FE` `M` ⟵ API-028
  *Xong khi:* hồ sơ, vai trò, trạng thái tài khoản.

- [ ] **ADM-011** · Bảng tiến độ từng lab của người học · `FE` `M` ⟵ ADM-010
  *Xong khi:* trạng thái, mức gợi ý, số lần sai, thời gian, thời điểm giải.

- [ ] **ADM-012** · Xem ghi chú đã thử gì của người học · `FE` `M` ⟵ API-050
  *Xong khi:* đọc toàn văn, có thời điểm, có lịch sử sửa.

- [ ] **ADM-013** · Xem lịch sử mở gợi ý · `FE` `S` ⟵ HNT-032
  *Xong khi:* biết mở mức nào lúc nào, vì lý do gì.

- [ ] **ADM-014** · Xem lịch sử nộp flag · `FE` `M` ⟵ CHT-001
  *Xong khi:* có phân trang, thấy đúng sai từng lần.

- [ ] **ADM-015** · Đổi vai trò người học · `FE` `M` ⟵ API-029
  *Xong khi:* có xác nhận, tự đổi vai trò mình bị chặn.

- [ ] **ADM-016** · Vô hiệu hoá và kích hoạt lại tài khoản · `FE` `M` ⟵ API-030
  *Xong khi:* có xác nhận, nêu rõ hệ quả.

- [ ] **ADM-017** · Xoá tài khoản người học · `FE` `M` ⟵ AUT-051
  *Xong khi:* xác nhận hai bước, nêu rõ dữ liệu sẽ mất.

- [ ] **ADM-018** · Xuất danh sách người học và tiến độ · `BE` `M` ⟵ ADM-011
  Dùng để chấm điểm hoặc báo cáo lớp.
  *Xong khi:* xuất ra tệp bảng tính, mở được.

### 23.3 Lời mời

- [ ] **ADM-019** · Trang quản lý lời mời · `FE` `M` ⟵ API-002
  *Xong khi:* danh sách, lọc theo trạng thái.

- [ ] **ADM-020** · Mời một người · `FE` `M` ⟵ API-001
  *Xong khi:* nhập email, nhận lại đường dẫn kích hoạt.

- [ ] **ADM-021** · Mời nhiều người cùng lúc · `FE` `M` ⟵ ADM-020
  Dán danh sách email.
  *Xong khi:* mời được cả lớp trong một thao tác.

- [ ] **ADM-022** · Thu hồi lời mời · `FE` `S` ⟵ API-003
  *Xong khi:* thu hồi xong mã không dùng được nữa.

- [ ] **ADM-023** · Gửi lại lời mời · `FE` `S` ⟵ ADM-020
  *Xong khi:* sinh mã mới, mã cũ hết hiệu lực.

### 23.4 Xử lý nộp đáng ngờ

- [ ] **ADM-024** · Trang hàng chờ đáng ngờ · `FE` `M` ⟵ API-031
  *Xong khi:* bảng đủ cột, phân trang, lọc đã xử lý hay chưa.

- [ ] **ADM-025** · Chi tiết một mục đáng ngờ · `FE` `M` ⟵ ADM-024
  Lịch sử nộp của cả hai người quanh thời điểm đó.
  *Xong khi:* nhìn là hiểu bối cảnh.

- [ ] **ADM-026** · Đánh dấu đã xử lý kèm ghi chú · `FE` `S` ⟵ API-032
  *Xong khi:* lưu được, biết ai xử lý lúc nào.

- [ ] **ADM-027** · Rà soát ngôn ngữ trên trang này · `CONTENT` `S` ⟵ ADM-025
  Không dùng từ "gian lận" ở bất kỳ nhãn nào.
  *Xong khi:* đã rà, dùng từ trung tính.

- [ ] **ADM-028** · Không có hành động trừng phạt tự động nào · `SEC` `S` ⟵ ADM-026
  *Xong khi:* rà soát xác nhận, ghi vào tài liệu.

### 23.5 Quản lý lab

- [ ] **ADM-029** · Trang danh sách lab cho quản trị viên · `FE` `M` ⟵ API-033
  *Xong khi:* đủ cột, sắp xếp theo từng cột.

- [ ] **ADM-030** · Bật tắt xuất bản một lab · `FE` `S` ⟵ API-034
  *Xong khi:* có xác nhận, hiệu lực ngay.

- [ ] **ADM-031** · Xem trạng thái bộ kiểm từng lab · `FE` `M` ⟵ VER-040
  *Xong khi:* xanh đỏ rõ, có lần kiểm gần nhất.

- [ ] **ADM-032** · Xem báo cáo lỗi của bộ kiểm · `FE` `M` ⟵ VER-006
  *Xong khi:* đọc được bước nào hỏng, mong đợi gì.

- [ ] **ADM-033** · Chạy lại bộ kiểm một lab theo yêu cầu · `BE` `M` ⟵ VER-033
  *Xong khi:* bấm là chạy, thấy kết quả.

- [ ] **ADM-034** · Thống kê độ khó từng lab · `FE` `M` ⟵ API-060
  Tỉ lệ giải, thời gian trung bình, mức gợi ý trung bình.
  *Xong khi:* số khớp khi kiểm tay trên dữ liệu nhỏ.

- [ ] **ADM-035** · Phân bố thời gian giải của một lab · `FE` `M` ⟵ ADM-034
  Trung bình giấu mất đuôi dài; cần thấy phân bố.
  *Xong khi:* biểu đồ đọc được.

- [ ] **ADM-036** · So sánh độ khó giữa các lab trong chương · `FE` `M` ⟵ ADM-035
  *Xong khi:* thấy được lab nào lệch khỏi phần còn lại.

### 23.6 Quản lý instance

- [ ] **ADM-037** · Danh sách instance đang chạy · `FE` `M` ⟵ ORC-044
  *Xong khi:* thấy ai đang chạy lab nào, còn bao lâu.

- [ ] **ADM-038** · Xem hàng đợi hiện tại · `FE` `S` ⟵ ORC-031
  *Xong khi:* thấy ai đang chờ, chờ bao lâu rồi.

- [ ] **ADM-039** · Huỷ một instance · `FE` `S` ⟵ ORC-023
  *Xong khi:* có xác nhận, người học nhận được thông báo.

- [ ] **ADM-040** · Gia hạn một instance · `FE` `S` ⟵ ORC-021
  *Xong khi:* gia hạn được trong trần cho phép.

- [ ] **ADM-041** · Nút tắt toàn bộ lab · `FE` `M` ⟵ ORC-049
  *Xong khi:* xác nhận hai bước, nêu rõ hệ quả.

- [ ] **ADM-042** · Bật chế độ bảo trì · `FE` `S` ⟵ ORC-048
  *Xong khi:* bật tắt được, instance đang chạy không bị cắt.

### 23.7 Writeup và nội dung

- [ ] **ADM-043** · Hàng chờ duyệt writeup của người học · `FE` `M` ⟵ HNT-043
  *Xong khi:* danh sách chờ duyệt, đọc được toàn văn.

- [ ] **ADM-044** · Duyệt hoặc từ chối writeup · `FE` `S` ⟵ ADM-043
  *Xong khi:* duyệt thì hiện trong nhóm, từ chối thì kèm lý do.

- [ ] **ADM-045** · Xem phản hồi người học gửi từ trang lab · `FE` `M` ⟵ PAG-074
  *Xong khi:* gắn đúng lab, có phân trang.

- [ ] **ADM-046** · Đánh dấu phản hồi đã xử lý · `FE` `S` ⟵ ADM-045
  *Xong khi:* lọc được cái chưa xử lý.

### 23.8 Chất lượng

- [ ] **ADM-047** · Test: mọi endpoint quản trị từ chối tài khoản học viên · `SEC` `M` ⟵ AUT-036
  *Xong khi:* xanh cho toàn bộ nhóm endpoint.

- [ ] **ADM-048** · Test đầu cuối luồng quản trị viên chính · `QA` `M` ⟵ ADM-026
  Mời người, xem tiến độ, xử lý mục đáng ngờ.
  *Xong khi:* chạy trong CI.

- [ ] **ADM-049** · Kiểm khu quản trị viên trên màn hình hẹp · `QA` `M` ⟵ ADM-036
  Bảng nhiều cột là chỗ hay vỡ nhất.
  *Xong khi:* cuộn ngang được, tiêu đề cột dính.

- [ ] **ADM-050** · Rà soát: khu quản trị viên không lộ gì qua API · `SEC` `M` ⟵ ADM-047
  *Xong khi:* không endpoint nào trả thừa dữ liệu so với màn hình cần.

---

## 24 · Chống gian lận — `CHT` (40 task)

### 24.1 Ghi nhận

- [ ] **CHT-001** · Ghi mọi lần nộp flag kèm giá trị · `BE` `S` ⟵ API-038
  *Xong khi:* đúng và sai đều ghi, có thời điểm.

- [ ] **CHT-002** · Ghi mọi lần mở mức gợi ý · `BE` `S` ⟵ HNT-032
  *Xong khi:* có uid, lab, mức, lý do mở.

- [ ] **CHT-003** · Ghi thời điểm mở lab lần đầu · `BE` `XS` ⟵ API-027
  *Xong khi:* mốc này là gốc cho mọi tính toán thời gian.

- [ ] **CHT-004** · Ghi thời gian hoạt động thật trong lab · `BE` `M` ⟵ HNT-012
  *Xong khi:* không tính lúc mở tab bỏ đó.

- [ ] **CHT-005** · Ghi lịch sử đăng nhập · `BE` `M` ⟵ AUT-057
  *Xong khi:* thời điểm, thiết bị, địa chỉ mạng rút gọn.

- [ ] **CHT-006** · Giữ log đủ lâu để đối chiếu · `BE` `S` ⟵ CHT-005
  *Xong khi:* thời hạn giữ đã chốt và khớp chính sách riêng tư.

### 24.2 Giới hạn

- [ ] **CHT-007** · Giới hạn nộp flag mười lần mỗi năm phút mỗi lab · `SEC` `M` ⟵ API-037
  *Xong khi:* vượt trả 429 kèm thời gian chờ.

- [ ] **CHT-008** · Giới hạn tính theo người, không theo địa chỉ mạng · `SEC` `S` ⟵ CHT-007
  Cả lớp dùng chung mạng là chuyện bình thường.
  *Xong khi:* hai người cùng mạng không ảnh hưởng nhau.

- [ ] **CHT-009** · Giới hạn số lần reset lab · `SEC` `S` ⟵ API-034
  *Xong khi:* vượt thì từ chối.

- [ ] **CHT-010** · Giới hạn số lần mở lab · `SEC` `S` ⟵ API-012
  *Xong khi:* không dựng instance liên tục được.

- [ ] **CHT-011** · Giới hạn tần suất gửi ghi chú · `SEC` `S` ⟵ API-049
  *Xong khi:* vượt thì từ chối.

### 24.3 Phát hiện

- [ ] **CHT-012** · Phát hiện flag nộp thuộc về người khác · `SEC` `M` ⟵ FLG-017
  *Xong khi:* nhận diện đúng, ghi `belongsToUid`.

- [ ] **CHT-013** · Phát hiện flag của lab khác · `SEC` `S` ⟵ CHT-012
  *Xong khi:* nhận diện và ghi lại.

- [ ] **CHT-014** · Không báo đúng khi nộp flag người khác · `SEC` `S` ⟵ CHT-012
  *Xong khi:* người nộp chỉ thấy "sai".

- [ ] **CHT-015** · Đưa vào hàng chờ cho quản trị viên · `BE` `M` ⟵ CHT-014
  *Xong khi:* xuất hiện trong khu quản trị viên.

- [ ] **CHT-016** · Phát hiện giải nhanh bất thường · `BE` `M` ⟵ ADM-035
  So với phân bố của chính lab đó, không so với ngưỡng cố định.
  *Xong khi:* có tín hiệu, ngưỡng dựa trên dữ liệu thật.

- [ ] **CHT-017** · Phát hiện nộp đúng ngay lần đầu mà không có hoạt động · `BE` `M` ⟵ CHT-004
  Tín hiệu mạnh hơn cả thời gian giải nhanh.
  *Xong khi:* có tín hiệu, vào hàng chờ.

- [ ] **CHT-018** · Phát hiện nhiều tài khoản chung một phiên trình duyệt · `SEC` `M` ⟵ CHT-005
  *Xong khi:* có tín hiệu, không báo động giả khi dùng máy chung hợp lệ.

- [ ] **CHT-019** · Phát hiện mẫu nộp giống hệt nhau giữa hai người · `BE` `M` ⟵ CHT-001
  Cùng chuỗi sai theo cùng thứ tự là dấu hiệu dán chung.
  *Xong khi:* có tín hiệu.

- [ ] **CHT-020** · Gom nhiều tín hiệu thành một mục chờ xử lý · `BE` `M` ⟵ CHT-019
  Không tạo mười mục rời cho cùng một chuyện.
  *Xong khi:* gom theo người và lab.

### 24.4 Chống chia sẻ payload

- [ ] **CHT-021** · Suy đường dẫn nội bộ theo uid · `SEC` `M` ⟵ FLG-028
  *Xong khi:* áp cho mọi lab có đường dẫn ẩn.

- [ ] **CHT-022** · Suy khoá API nội bộ theo uid · `SEC` `M` ⟵ FLG-029
  *Xong khi:* áp cho mọi lab có khoá nội bộ.

- [ ] **CHT-023** · Suy id bản ghi nạn nhân theo uid · `SEC` `M` ⟵ FLG-030
  *Xong khi:* áp cho mọi lab có bản ghi đích.

- [ ] **CHT-024** · Suy tên endpoint ẩn theo uid · `SEC` `M` ⟵ FLG-031
  *Xong khi:* áp cho mọi lab có endpoint ẩn.

- [ ] **CHT-025** · Rà soát lab nào còn dùng giá trị cố định · `SEC` `M` ⟵ CHT-024
  *Xong khi:* danh sách rà xong, chỗ cần đổi đã thành task.

- [ ] **CHT-026** · Kiểm tra tự động: lab mới không dùng giá trị cố định · `SEC` `M` ⟵ CHT-025
  *Xong khi:* chạy trong bộ kiểm chung.

### 24.5 Writeup và nội dung

- [ ] **CHT-027** · Không trả writeup cho người chưa đủ điều kiện · `SEC` `M` ⟵ HNT-039
  *Xong khi:* có test gọi thẳng API.

- [ ] **CHT-028** · Không trả writeup của lab chưa mở khoá · `SEC` `S` ⟵ CHT-027
  *Xong khi:* có test.

- [ ] **CHT-029** · Kiểm duyệt writeup người học trước khi hiện · `BE` `M` ⟵ HNT-043
  *Xong khi:* quản trị viên duyệt rồi mới hiện trong nhóm.

- [ ] **CHT-030** · Không hiện writeup capstone cho người chưa giải · `SEC` `S` ⟵ CHT-029
  *Xong khi:* có test.

### 24.6 Quy trình và ngôn ngữ

- [ ] **CHT-031** · Viết nội quy về chia sẻ đáp án · `PM` `M` ⟵ LEG-003
  Nói rõ ranh giới: học nhóm được, đưa flag không được.
  *Xong khi:* nội quy viết xong, có ví dụ cả hai phía.

- [ ] **CHT-032** · Quy trình xử lý khi phát hiện · `PM` `M` ⟵ CHT-031
  Người quyết định, không phải hệ thống.
  *Xong khi:* quy trình viết ra, có các mức xử lý.

- [ ] **CHT-033** · Không có hành động trừng phạt tự động · `SEC` `S` ⟵ CHT-032
  *Xong khi:* rà soát xác nhận, ghi vào tài liệu.

- [ ] **CHT-034** · Rà soát ngôn ngữ ở mọi nơi hiển thị tín hiệu · `CONTENT` `S` ⟵ ADM-027
  *Xong khi:* không chỗ nào dùng từ kết tội.

- [ ] **CHT-035** · Phân biệt tín hiệu gian lận và tín hiệu học nhóm · `PM` `M` ⟵ CHT-020
  *Xong khi:* bảng phân biệt viết ra, dùng khi xử lý.

### 24.7 Kiểm thử

- [ ] **CHT-036** · Test: nộp flag người khác bị bắt · `QA` `M` ⟵ CHT-012
  *Xong khi:* xanh.

- [ ] **CHT-037** · Test: nộp flag lab khác bị bắt · `QA` `S` ⟵ CHT-013
  *Xong khi:* xanh.

- [ ] **CHT-038** · Test: giới hạn tần suất có hiệu lực · `QA` `S` ⟵ CHT-007
  *Xong khi:* xanh.

- [ ] **CHT-039** · Test: giá trị suy theo uid khác nhau giữa hai người · `QA` `M` ⟵ CHT-026
  *Xong khi:* xanh cho mọi lab.

- [ ] **CHT-040** · Test: payload của người này không chạy cho người kia · `SEC` `M` ⟵ CHT-039
  Phép thử cuối cùng cho cả cơ chế.
  *Xong khi:* xanh cho mọi lab có giá trị chỉ đích.

---

## 25 · Kiểm thử — `QAT` (60 task)

### 25.1 Nền tảng

- [ ] **QAT-001** · Chọn và dựng khung test · `QA` `M` ⟵ REP-002
  *Xong khi:* chạy được từ gốc workspace.

- [ ] **QAT-002** · Quy ước đặt tên và tổ chức file test · `QA` `S` ⟵ QAT-001
  *Xong khi:* quy ước ghi vào `CONTENTIONS` hoặc tài liệu test.

- [ ] **QAT-003** · Tiện ích tạo dữ liệu giả · `QA` `M` ⟵ QAT-001
  *Xong khi:* tạo người dùng, lab, tiến độ giả bằng một dòng.

- [ ] **QAT-004** · Dọn dữ liệu sau mỗi test · `QA` `M` ⟵ QAT-003
  *Xong khi:* test chạy theo thứ tự nào cũng cho cùng kết quả.

- [ ] **QAT-005** · Chạy test song song · `QA` `M` ⟵ QAT-004
  *Xong khi:* tổng thời gian giảm rõ, không test nào ảnh hưởng test khác.

- [ ] **QAT-006** · Báo cáo kết quả test đọc được · `QA` `S` ⟵ QAT-001
  *Xong khi:* đọc là biết sửa ở đâu.

- [ ] **QAT-007** · Đo độ phủ · `QA` `M` ⟵ QAT-001
  *Xong khi:* có báo cáo, biết phần nào chưa phủ.

- [ ] **QAT-008** · Đặt ngưỡng độ phủ cho phần lõi · `QA` `S` ⟵ QAT-007
  Chỉ cho mã mật mã, phân quyền, tenant — không đặt ngưỡng chung cho cả repo.
  *Xong khi:* ngưỡng đã đặt, CI kiểm.

### 25.2 Unit

- [ ] **QAT-009** · Unit test hàm suy secret · `QA` `S` ⟵ FLG-008
  *Xong khi:* có vector cố định.

- [ ] **QAT-010** · Unit test hàm suy flag · `QA` `S` ⟵ FLG-009
  *Xong khi:* có vector cố định.

- [ ] **QAT-011** · Unit test hàm xác nhận flag · `QA` `S` ⟵ FLG-015
  *Xong khi:* phủ các nhánh đúng, sai, flag người khác.

- [ ] **QAT-012** · Unit test luật mở gợi ý · `QA` `M` ⟵ HNT-021
  *Xong khi:* phủ mọi điều kiện và biên.

- [ ] **QAT-013** · Unit test bộ phân tích `lab.yaml` · `QA` `M` ⟵ CON-007
  *Xong khi:* phủ file hợp lệ và mọi loại lỗi.

- [ ] **QAT-014** · Unit test bộ phân tích `hints.md` · `QA` `S` ⟵ HNT-002
  *Xong khi:* phủ thiếu mức và sai định dạng.

- [ ] **QAT-015** · Unit test tính trạng thái khoá lab · `QA` `M` ⟵ API-022
  *Xong khi:* phủ mọi trường hợp khoá và mở.

- [ ] **QAT-016** · Unit test tính thời gian hoạt động · `QA` `M` ⟵ HNT-012
  *Xong khi:* phủ gửi dồn, gửi thưa, gửi trùng.

- [ ] **QAT-017** · Unit test giới hạn tần suất · `QA` `M` ⟵ API-012
  *Xong khi:* phủ biên cửa sổ thời gian.

### 25.3 Tích hợp

- [ ] **QAT-018** · Test tích hợp lớp truy cập dữ liệu · `QA` `M` ⟵ API-004
  *Xong khi:* chạy trên emulator.

- [ ] **QAT-019** · Test tích hợp từng endpoint lab · `QA` `L` ⟵ API-023
  *Xong khi:* phủ nhánh thành công và mọi mã lỗi.

- [ ] **QAT-020** · Test tích hợp endpoint nộp flag · `QA` `M` ⟵ API-035
  *Xong khi:* phủ đúng, sai, flag người khác, giới hạn tần suất, nộp lại.

- [ ] **QAT-021** · Test tích hợp endpoint gợi ý · `QA` `M` ⟵ API-046
  *Xong khi:* phủ mọi điều kiện mở.

- [ ] **QAT-022** · Test tích hợp endpoint quản trị viên · `QA` `M` ⟵ API-056
  *Xong khi:* phủ cả nhánh từ chối vai trò.

- [ ] **QAT-023** · Test tích hợp endpoint nội bộ · `QA` `M` ⟵ API-024
  *Xong khi:* phủ sai khoá và đúng khoá.

- [ ] **QAT-024** · Test tích hợp luồng mời và kích hoạt · `QA` `M` ⟵ AUT-043
  *Xong khi:* phủ mã hợp lệ, hết hạn, đã dùng, bị thu hồi.

### 25.4 Security rules

- [ ] **QAT-025** · Khung test rules trên emulator · `QA` `L` ⟵ DAT-029
  *Xong khi:* chạy bằng một lệnh.

- [ ] **QAT-026** · Phủ toàn bộ case rules đã liệt kê · `QA` `L` ⟵ DAT-047
  *Xong khi:* không case nào trong danh sách thiếu test.

- [ ] **QAT-027** · Test rules cho vai trò quản trị viên · `QA` `M` ⟵ DAT-026
  *Xong khi:* xanh.

- [ ] **QAT-028** · Test rules khi claim bị giả · `SEC` `M` ⟵ DAT-045
  *Xong khi:* token không do Firebase cấp bị từ chối.

### 25.5 Cách ly

- [ ] **QAT-029** · Bộ test cách ly tenant · `QA` `L` ⟵ TEN-047
  *Xong khi:* chạy cho mọi lab Class A.

- [ ] **QAT-030** · Bộ test cách ly container · `QA` `L` ⟵ ISO-045
  *Xong khi:* chạy cho mọi lab Class B.

- [ ] **QAT-031** · Test đối kháng: phá filter tenant rồi chạy · `SEC` `M` ⟵ TEN-049
  *Xong khi:* test đỏ như mong đợi.

- [ ] **QAT-032** · Test đối kháng: nới cấu hình container rồi chạy · `SEC` `M` ⟵ ISO-045
  *Xong khi:* test đỏ như mong đợi.

- [ ] **QAT-033** · Test đối kháng: vá lỗ hổng lab rồi chạy intended · `QA` `M` ⟵ VER-046
  *Xong khi:* intended đỏ như mong đợi.

### 25.6 Đầu cuối

- [ ] **QAT-034** · Dựng khung test đầu cuối trên trình duyệt · `QA` `L` ⟵ QAT-001
  *Xong khi:* chạy được một kịch bản thử.

- [ ] **QAT-035** · Tiện ích đăng nhập nhanh trong test đầu cuối · `QA` `M` ⟵ QAT-034
  *Xong khi:* không phải đi qua giao diện đăng nhập mỗi lần.

- [ ] **QAT-036** · Đầu cuối: đăng nhập và đăng xuất · `QA` `M` ⟵ QAT-035
  *Xong khi:* xanh.

- [ ] **QAT-037** · Đầu cuối: đồng ý nội quy trước lab đầu · `QA` `M` ⟵ PAG-064
  *Xong khi:* xanh.

- [ ] **QAT-038** · Đầu cuối: mở lab và nhận URL instance · `QA` `M` ⟵ PAG-019
  *Xong khi:* xanh.

- [ ] **QAT-039** · Đầu cuối: nộp flag đúng · `QA` `M` ⟵ PAG-028
  *Xong khi:* xanh, tiến độ cập nhật.

- [ ] **QAT-040** · Đầu cuối: nộp flag sai và bị giới hạn · `QA` `M` ⟵ PAG-031
  *Xong khi:* xanh.

- [ ] **QAT-041** · Đầu cuối: mở gợi ý theo đúng điều kiện · `QA` `M` ⟵ PAG-034
  *Xong khi:* xanh.

- [ ] **QAT-042** · Đầu cuối: viết ghi chú để mở mức L3 · `QA` `M` ⟵ PAG-038
  *Xong khi:* xanh.

- [ ] **QAT-043** · Đầu cuối: luồng capstone và đồng hồ bước · `QA` `M` ⟵ PAG-044
  *Xong khi:* xanh.

- [ ] **QAT-044** · Đầu cuối: trang tiến độ · `QA` `S` ⟵ PAG-047
  *Xong khi:* xanh.

- [ ] **QAT-045** · Đầu cuối: luồng quản trị viên · `QA` `M` ⟵ ADM-048
  *Xong khi:* xanh.

- [ ] **QAT-046** · Đầu cuối: xử lý token hết hạn · `QA` `M` ⟵ AUT-022
  *Xong khi:* người dùng không thấy lỗi.

### 25.7 Phi chức năng

- [ ] **QAT-047** · Thử tải portal với số người dùng dự kiến · `QA` `M` ⟵ QAT-039
  *Xong khi:* có số liệu về thời gian phản hồi.

- [ ] **QAT-048** · Thử tải orchestrator · `QA` `L` ⟵ ORC-060
  *Xong khi:* có số liệu về thời gian dựng và tỉ lệ thất bại.

- [ ] **QAT-049** · Đo thời gian tải trang chính · `QA` `M` ⟵ PAG-001
  *Xong khi:* có ngân sách thời gian, đo được.

- [ ] **QAT-050** · Kiểm khả năng truy cập tự động · `QA` `M` ⟵ DSN-048
  *Xong khi:* chạy trong CI, lỗi rõ ràng thì đỏ.

- [ ] **QAT-051** · Kiểm khả năng truy cập thủ công bằng bàn phím · `QA` `M` ⟵ PAG-066
  *Xong khi:* làm hết một lab không chạm chuột.

- [ ] **QAT-052** · Kiểm bằng trình đọc màn hình · `QA` `M` ⟵ DSN-049
  *Xong khi:* luồng chính dùng được, có ghi chép chỗ vướng.

- [ ] **QAT-053** · Chụp ảnh so sánh giao diện · `QA` `L` ⟵ DSN-060
  *Xong khi:* chạy trong CI, đổi ngoài ý thì báo.

### 25.8 Quy trình

- [ ] **QAT-054** · Danh sách kiểm thủ công trước phát hành lớn · `QA` `M` ⟵ QAT-045
  *Xong khi:* danh sách viết ra, chạy một lượt.

- [ ] **QAT-055** · Phát hiện test không ổn định · `QA` `M` ⟵ QAT-005
  *Xong khi:* có danh sách theo dõi.

- [ ] **QAT-056** · Quy trình xử lý test không ổn định · `PM` `S` ⟵ QAT-055
  *Xong khi:* có hạn sửa, không để treo vô thời hạn.

- [ ] **QAT-057** · Quy ước khi nào được bỏ qua test · `PM` `S` ⟵ QAT-056
  *Xong khi:* quy ước viết ra, mọi test bị bỏ qua đều có issue kèm.

- [ ] **QAT-058** · Rà soát test bị bỏ qua hằng tháng · `QA` `S` ⟵ QAT-057
  *Xong khi:* có lịch, có người phụ trách.

- [ ] **QAT-059** · Tài liệu cách viết test cho người mới · `DOC` `M` ⟵ QAT-002
  *Xong khi:* có ví dụ cho từng loại test.

- [ ] **QAT-060** · Rà soát: mỗi nguyên tắc bất biến có ít nhất một test · `SEC` `M` ⟵ QAT-030
  Nguyên tắc không có test là nguyên tắc sẽ bị vi phạm lặng lẽ.
  *Xong khi:* bảng ánh xạ mười hai nguyên tắc sang test, không ô trống.

---

## 26 · CI/CD — `CID` (45 task)

### 26.1 Nền

- [ ] **CID-001** · Dựng quy trình CI cơ bản · `INFRA` `M` ⟵ REP-023
  Cài phụ thuộc, lint, typecheck.
  *Xong khi:* chạy trên mọi pull request.

- [ ] **CID-002** · Bộ nhớ đệm phụ thuộc · `INFRA` `M` ⟵ CID-001
  *Xong khi:* lần chạy thứ hai nhanh hơn rõ rệt.

- [ ] **CID-003** · Chạy unit test trong CI · `INFRA` `S` ⟵ QAT-009
  *Xong khi:* test đỏ thì CI đỏ.

- [ ] **CID-004** · Chạy test tích hợp trong CI với emulator · `INFRA` `M` ⟵ QAT-018
  *Xong khi:* emulator khởi động và tắt sạch.

- [ ] **CID-005** · Chạy test rules trong CI · `INFRA` `M` ⟵ QAT-025
  *Xong khi:* xanh.

- [ ] **CID-006** · Chạy test đầu cuối trong CI · `INFRA` `L` ⟵ QAT-034
  *Xong khi:* xanh, có lưu ảnh chụp khi thất bại.

- [ ] **CID-007** · Chạy song song các nhóm test · `INFRA` `M` ⟵ CID-006
  *Xong khi:* tổng thời gian CI dưới ngưỡng chấp nhận.

- [ ] **CID-008** · Chỉ chạy phần bị ảnh hưởng trên PR nhỏ · `INFRA` `M` ⟵ CID-007
  *Xong khi:* sửa tài liệu không chạy test đầu cuối.

- [ ] **CID-009** · Hiển thị thời gian CI theo thời gian · `INFRA` `S` ⟵ CID-007
  *Xong khi:* thấy được CI đang chậm dần hay không.

### 26.2 Kiểm tra bảo mật trong CI

- [ ] **CID-010** · Quét secret trong CI · `SEC` `S` ⟵ REP-035
  *Xong khi:* secret lọt vào PR → CI đỏ.

- [ ] **CID-011** · Kiểm bundle client không chứa module chỉ-server · `SEC` `M` ⟵ API-003
  *Xong khi:* cố tình import → CI đỏ.

- [ ] **CID-012** · Kiểm `MASTER_SECRET` không có trong bundle · `SEC` `M` ⟵ FLG-034
  *Xong khi:* CI đỏ khi vi phạm.

- [ ] **CID-013** · Kiểm `labSecret` không có trong ảnh container · `SEC` `M` ⟵ FLG-036
  *Xong khi:* CI đỏ khi vi phạm.

- [ ] **CID-014** · Kiểm không có flag trong repo · `SEC` `S` ⟵ FLG-040
  *Xong khi:* CI đỏ khi vi phạm.

- [ ] **CID-015** · Kiểm không mount `docker.sock` trong cấu hình nào · `SEC` `M` ⟵ ISO-017
  *Xong khi:* CI đỏ khi vi phạm.

- [ ] **CID-016** · Quét lỗ hổng phụ thuộc · `SEC` `M` ⟵ CID-001
  *Xong khi:* báo cáo định kỳ, lỗ hổng nghiêm trọng thì đỏ.

- [ ] **CID-017** · Quét lỗ hổng ảnh container · `SEC` `M` ⟵ ISO-007
  *Xong khi:* chạy khi ảnh đổi.

- [ ] **CID-018** · Kiểm giấy phép phụ thuộc · `LEG` `M` ⟵ CID-016
  *Xong khi:* giấy phép không chấp nhận được thì đỏ.

- [ ] **CID-019** · Kiểm mọi dấu `VULN(` khớp một lab tồn tại · `SEC` `M` ⟵ L01-044
  *Xong khi:* dấu mồ côi → CI đỏ.

- [ ] **CID-020** · Kiểm mức L3 không chứa payload · `SEC` `M` ⟵ HNT-009
  Kiểm bằng dấu hiệu đơn giản là đủ; phần còn lại người review bắt.
  *Xong khi:* bắt được các mẫu rõ ràng.

### 26.3 Kiểm tra định dạng và hợp đồng

- [ ] **CID-021** · Kiểm schema mọi `lab.yaml` · `INFRA` `S` ⟵ CON-018
  *Xong khi:* lab sai định dạng → CI đỏ.

- [ ] **CID-022** · Kiểm mọi lab có đủ hai kịch bản kiểm · `INFRA` `S` ⟵ VER-050
  *Xong khi:* thiếu → CI đỏ.

- [ ] **CID-023** · Kiểm mọi `hints.md` đủ năm mức · `INFRA` `S` ⟵ HNT-003
  *Xong khi:* thiếu → CI đỏ.

- [ ] **CID-024** · Kiểm mọi theme qua schema và tương phản · `INFRA` `M` ⟵ THM-031
  *Xong khi:* theme không đạt → CI đỏ.

- [ ] **CID-025** · Kiểm endpoint mới có mục trong spec · `INFRA` `M` ⟵ CONVENTIONS
  *Xong khi:* thêm route mà không thêm spec → CI đỏ hoặc cảnh báo rõ.

### 26.4 Bộ kiểm lab

- [ ] **CID-026** · Chạy bộ kiểm lab trong CI · `INFRA` `L` ⟵ VER-033
  *Xong khi:* lab hỏng → CI đỏ.

- [ ] **CID-027** · Dựng môi trường tạm cho bộ kiểm · `INFRA` `L` ⟵ INF-065
  *Xong khi:* dựng và huỷ tự động.

- [ ] **CID-028** · Dọn môi trường tạm kể cả khi thất bại · `INFRA` `M` ⟵ CID-027
  *Xong khi:* không sót container nào.

- [ ] **CID-029** · Chạy bộ kiểm theo lịch hằng tuần · `INFRA` `S` ⟵ CID-026
  *Xong khi:* lịch chạy đều.

- [ ] **CID-030** · Chạy bộ kiểm sau mỗi lần nâng phụ thuộc · `INFRA` `S` ⟵ CID-029
  *Xong khi:* tự kích hoạt.

- [ ] **CID-031** · Chạy kiểm cách ly khi `infra/` đổi · `INFRA` `M` ⟵ ISO-046
  *Xong khi:* tự kích hoạt.

### 26.5 Triển khai

- [ ] **CID-032** · Triển khai tự động khi nhánh chính xanh · `INFRA` `M` ⟵ INF-013
  *Xong khi:* không thao tác tay.

- [ ] **CID-033** · Môi trường xem trước cho mỗi PR · `INFRA` `M` ⟵ INF-014
  *Xong khi:* URL riêng, thu hồi khi đóng PR.

- [ ] **CID-034** · Đồng bộ `lab.yaml` lên portal khi triển khai · `INFRA` `M` ⟵ CON-022
  *Xong khi:* tự chạy sau triển khai thành công.

- [ ] **CID-035** · Triển khai security rules khi triển khai · `INFRA` `S` ⟵ INF-018
  *Xong khi:* rules luôn khớp repo.

- [ ] **CID-036** · Triển khai chỉ mục khi triển khai · `INFRA` `S` ⟵ INF-019
  *Xong khi:* không truy vấn nào báo thiếu chỉ mục sau triển khai.

- [ ] **CID-037** · Đẩy ảnh container khi app lab đổi · `INFRA` `M` ⟵ ISO-004
  *Xong khi:* ảnh mới có sẵn cho orchestrator.

- [ ] **CID-038** · Gắn phiên bản vào mọi sản phẩm triển khai · `INFRA` `S` ⟵ INF-017
  *Xong khi:* biết live đang chạy commit nào.

- [ ] **CID-039** · Quy trình quay về bản trước · `INFRA` `M` ⟵ INF-016
  *Xong khi:* một lệnh, đã thử một lần.

- [ ] **CID-040** · Thông báo kết quả triển khai · `INFRA` `S` ⟵ CID-032
  *Xong khi:* nhóm biết khi nào có bản mới lên.

### 26.6 Đóng góp từ bên ngoài

- [ ] **CID-041** · CI cho PR từ fork · `SEC` `L` ⟵ CID-033
  *Xong khi:* chạy được test mà không chạm secret nào.

- [ ] **CID-042** · Tách bước cần secret ra khỏi CI của fork · `SEC` `M` ⟵ CID-041
  *Xong khi:* bước cần secret chỉ chạy sau khi người có quyền duyệt.

- [ ] **CID-043** · Môi trường tạm cho người đóng góp tự thử · `INFRA` `M` ⟵ CID-027
  *Xong khi:* người đóng góp thử được lab của mình mà không cần quyền VPS.

- [ ] **CID-044** · Giới hạn tài nguyên CI cho PR từ fork · `INFRA` `S` ⟵ CID-041
  *Xong khi:* không làm cạn hạn mức CI chung.

- [ ] **CID-045** · Cân nhắc runner tự dựng · `INFRA` `M` ⟵ CID-007
  Chỉ khi chạm trần gói miễn phí. Ghi rõ đánh đổi bảo mật.
  *Xong khi:* có quyết định kèm lý do.

---

## 27 · Quan sát và vận hành — `OBS` (50 task)

### 27.1 Log

- [ ] **OBS-001** · Chọn định dạng log có cấu trúc · `BE` `S`
  *Xong khi:* quyết định ghi vào sổ.

- [ ] **OBS-002** · Log có cấu trúc trên portal · `BE` `M` ⟵ OBS-001
  *Xong khi:* mọi request có một dòng log đủ trường.

- [ ] **OBS-003** · Log có cấu trúc trên orchestrator · `BE` `M` ⟵ ORC-008
  *Xong khi:* mọi thao tác dựng huỷ có log.

- [ ] **OBS-004** · Log có cấu trúc trong app lab · `BE` `M` ⟵ SHP-056
  *Xong khi:* đủ để chấm bước capstone.

- [ ] **OBS-005** · Mã theo dõi xuyên suốt một request · `BE` `M` ⟵ OBS-002
  *Xong khi:* một mã xuất hiện ở mọi dòng log của cùng request.

- [ ] **OBS-006** · Truyền mã theo dõi qua ranh giới dịch vụ · `BE` `M` ⟵ OBS-005
  *Xong khi:* lần vết được từ portal sang orchestrator.

- [ ] **OBS-007** · Mức log cấu hình được · `BE` `S` ⟵ OBS-002
  *Xong khi:* đổi mức không cần triển khai lại.

- [ ] **OBS-008** · Bộ lọc secret, token, flag khỏi log · `SEC` `M` ⟵ OBS-002
  *Xong khi:* có test gửi flag vào request rồi kiểm log.

- [ ] **OBS-009** · Bộ lọc mật khẩu và dữ liệu cá nhân · `SEC` `M` ⟵ OBS-008
  *Xong khi:* có test.

- [ ] **OBS-010** · Gom log về một nơi xem được · `INFRA` `L` ⟵ OBS-004
  *Xong khi:* tìm được log của một uid qua mọi dịch vụ.

- [ ] **OBS-011** · Thời hạn giữ log · `INFRA` `S` ⟵ OBS-010
  *Xong khi:* khớp chính sách riêng tư, tự xoá khi hết hạn.

- [ ] **OBS-012** · Log không làm đầy đĩa · `INFRA` `S` ⟵ INF-028
  *Xong khi:* có xoay log, đã thử chạy một tháng mô phỏng.

### 27.2 Số liệu

- [ ] **OBS-013** · Số liệu: số người dùng hoạt động · `BE` `M` ⟵ OBS-002
  *Xong khi:* theo ngày và theo tuần.

- [ ] **OBS-014** · Số liệu: số lab được mở · `BE` `S` ⟵ OBS-013
  *Xong khi:* theo lab và theo ngày.

- [ ] **OBS-015** · Số liệu: tỉ lệ giải theo lab · `BE` `M` ⟵ OBS-014
  *Xong khi:* khớp khi kiểm tay.

- [ ] **OBS-016** · Số liệu: tỉ lệ lỗi API · `BE` `M` ⟵ OBS-002
  *Xong khi:* chia theo endpoint và mã lỗi.

- [ ] **OBS-017** · Số liệu: thời gian phản hồi API · `BE` `M` ⟵ OBS-016
  Xem phân vị, không chỉ trung bình.
  *Xong khi:* có phân vị 50, 95, 99.

- [ ] **OBS-018** · Số liệu: số instance đang chạy · `INFRA` `M` ⟵ ORC-045
  *Xong khi:* cập nhật gần thời gian thực.

- [ ] **OBS-019** · Số liệu: độ dài hàng đợi · `INFRA` `S` ⟵ OBS-018
  *Xong khi:* cập nhật gần thời gian thực.

- [ ] **OBS-020** · Số liệu: tỉ lệ dựng instance thất bại · `INFRA` `M` ⟵ ORC-046
  *Xong khi:* có số, chia theo lý do thất bại.

- [ ] **OBS-021** · Số liệu: tài nguyên VPS · `INFRA` `M` ⟵ INF-060
  *Xong khi:* CPU, RAM, đĩa, mạng.

- [ ] **OBS-022** · Số liệu: chi phí Firebase theo ngày · `INFRA` `M` ⟵ INF-058
  *Xong khi:* thấy được xu hướng.

### 27.3 Bảng theo dõi

- [ ] **OBS-023** · Bảng theo dõi vận hành · `INFRA` `M` ⟵ OBS-021
  Tài nguyên, instance, hàng đợi, lỗi.
  *Xong khi:* một trang nhìn là biết hệ thống có ổn không.

- [ ] **OBS-024** · Bảng theo dõi sư phạm · `BE` `M` ⟵ OBS-015
  Tiến độ nhóm, lab nào khó, ai đang tắc.
  *Xong khi:* quản trị viên dùng được trước mỗi buổi.

- [ ] **OBS-025** · Bảng theo dõi chi phí · `INFRA` `S` ⟵ OBS-022
  *Xong khi:* so với dự toán, thấy chênh sớm.

- [ ] **OBS-026** · Truy cập bảng theo dõi có kiểm quyền · `SEC` `M` ⟵ OBS-023
  *Xong khi:* không công khai.

### 27.4 Cảnh báo

- [ ] **OBS-027** · Chọn kênh nhận cảnh báo · `PM` `S`
  *Xong khi:* kênh đã chọn, mọi người trong nhóm vào được.

- [ ] **OBS-028** · Cảnh báo khi lab fail bộ kiểm · `INFRA` `M` ⟵ VER-038
  *Xong khi:* nhận được trong vài phút.

- [ ] **OBS-029** · Cảnh báo khi tỉ lệ lỗi API vượt ngưỡng · `INFRA` `M` ⟵ OBS-016
  *Xong khi:* có thông báo.

- [ ] **OBS-030** · Cảnh báo khi hàng đợi dài quá ngưỡng · `INFRA` `S` ⟵ OBS-019
  *Xong khi:* có thông báo.

- [ ] **OBS-031** · Cảnh báo khi tỉ lệ dựng thất bại cao · `INFRA` `S` ⟵ OBS-020
  *Xong khi:* có thông báo.

- [ ] **OBS-032** · Cảnh báo khi sắp hết đĩa · `INFRA` `S` ⟵ OBS-021
  *Xong khi:* có thông báo, ngưỡng đủ sớm để kịp xử lý.

- [ ] **OBS-033** · Cảnh báo khi sắp hết RAM · `INFRA` `S` ⟵ OBS-021
  *Xong khi:* có thông báo.

- [ ] **OBS-034** · Cảnh báo khi có đột biến số lần nộp flag · `SEC` `M` ⟵ CHT-007
  *Xong khi:* có thông báo.

- [ ] **OBS-035** · Cảnh báo khi phát hiện tín hiệu container đáng ngờ · `SEC` `M` ⟵ ISO-055
  *Xong khi:* có thông báo, ưu tiên cao nhất.

- [ ] **OBS-036** · Cảnh báo khi chi phí vượt ngưỡng · `INFRA` `S` ⟵ OBS-022
  *Xong khi:* có thông báo.

- [ ] **OBS-037** · Rà soát ngưỡng cảnh báo sau một tháng chạy thật · `INFRA` `M` ⟵ OBS-036
  Cảnh báo giả nhiều thì người ta ngừng đọc cảnh báo.
  *Xong khi:* ngưỡng đã chỉnh theo dữ liệu thật.

### 27.5 Runbook

- [ ] **OBS-038** · Khung runbook chung · `DOC` `S` ⟵ INF-047
  *Xong khi:* có mẫu: triệu chứng, chẩn đoán, xử lý, phòng ngừa.

- [ ] **OBS-039** · Runbook: portal không truy cập được · `DOC` `M` ⟵ OBS-038
  *Xong khi:* có các bước theo thứ tự.

- [ ] **OBS-040** · Runbook: lab không dựng được · `DOC` `M` ⟵ ORC-050
  *Xong khi:* có các bước.

- [ ] **OBS-041** · Runbook: hàng đợi tắc · `DOC` `M` ⟵ OBS-030
  *Xong khi:* có các bước.

- [ ] **OBS-042** · Runbook: hết đĩa trên VPS · `DOC` `M` ⟵ OBS-032
  *Xong khi:* có các bước, gồm cả dọn ảnh container cũ.

- [ ] **OBS-043** · Runbook: khôi phục dữ liệu từ bản sao lưu · `DOC` `M` ⟵ INF-051
  *Xong khi:* đã diễn tập một lần.

- [ ] **OBS-044** · Runbook: nghi lộ secret · `DOC` `M` ⟵ INF-055
  *Xong khi:* có các bước, xoay trước dọn sau.

- [ ] **OBS-045** · Runbook: nghi container bị chiếm · `DOC` `M` ⟵ ISO-057
  *Xong khi:* đã diễn tập một lần.

- [ ] **OBS-046** · Runbook: nghi máy chủ bị chiếm · `DOC` `M` ⟵ ISO-058
  *Xong khi:* có các bước.

- [ ] **OBS-047** · Runbook: dựng lại toàn bộ hạ tầng · `DOC` `M` ⟵ INF-048
  *Xong khi:* đã diễn tập, bấm giờ.

- [ ] **OBS-048** · Gom mọi runbook vào một chỗ có mục lục · `DOC` `S` ⟵ OBS-047
  *Xong khi:* tìm được runbook cần trong dưới một phút.

- [ ] **OBS-049** · Lịch trực và cách liên lạc khi có sự cố · `PM` `S` ⟵ OBS-027
  Nhóm nhỏ thì đơn giản, nhưng phải có.
  *Xong khi:* ai cũng biết gọi ai.

- [ ] **OBS-050** · Mẫu ghi chép sau sự cố · `PM` `S` ⟵ OBS-048
  Chuyện gì, vì sao, sửa gì, phòng thế nào. Không truy trách nhiệm cá nhân.
  *Xong khi:* mẫu viết xong.

---

## 28 · Bảo mật nền tảng — `SEC` (60 task)

> Bảo mật của chính portal và hạ tầng, khác với lỗ hổng cố ý trong lab.

### 28.1 Header và cấu hình trình duyệt

- [ ] **SEC-001** · Đặt header chống nhúng khung · `SEC` `S` ⟵ DSN-031
  *Xong khi:* portal không nhúng được vào khung site khác.

- [ ] **SEC-002** · Đặt header chống đoán kiểu nội dung · `SEC` `XS` ⟵ SEC-001
  *Xong khi:* đã đặt, kiểm bằng công cụ.

- [ ] **SEC-003** · Đặt chính sách giới thiệu nguồn · `SEC` `XS` ⟵ SEC-002
  *Xong khi:* không rò đường dẫn đầy đủ sang site ngoài.

- [ ] **SEC-004** · Bật buộc dùng kết nối mã hoá · `SEC` `S` ⟵ INF-012
  *Xong khi:* truy cập không mã hoá bị chuyển hướng.

- [ ] **SEC-005** · Soạn chính sách nội dung ở chế độ chỉ báo cáo · `SEC` `M` ⟵ SEC-003
  Bật chặn ngay sẽ vỡ trang; chạy báo cáo trước để biết cần nới gì.
  *Xong khi:* nhận được báo cáo vi phạm, không chặn gì.

- [ ] **SEC-006** · Sửa mã để hết vi phạm chính sách nội dung · `FE` `L` ⟵ SEC-005
  Bỏ kiểu và mã nội tuyến.
  *Xong khi:* báo cáo vi phạm về không.

- [ ] **SEC-007** · Bật chính sách nội dung ở chế độ chặn · `SEC` `M` ⟵ SEC-006
  *Xong khi:* portal chạy bình thường, chính sách có hiệu lực.

- [ ] **SEC-008** · Hạn chế quyền truy cập tính năng trình duyệt · `SEC` `S` ⟵ SEC-007
  Máy ảnh, micro, vị trí — portal không cần cái nào.
  *Xong khi:* đã tắt hết.

- [ ] **SEC-009** · Thuộc tính cookie đúng chuẩn · `SEC` `S` ⟵ AUT-025
  *Xong khi:* kiểm bằng công cụ, đủ cờ.

- [ ] **SEC-010** · Cookie portal không gửi sang domain lab · `SEC` `M` ⟵ INF-034
  *Xong khi:* có test kiểm tra thật.

### 28.2 Đầu vào và đầu ra

- [ ] **SEC-011** · Chống giả mạo yêu cầu cho thao tác đổi trạng thái · `SEC` `M` ⟵ API-010
  *Xong khi:* yêu cầu từ site ngoài bị từ chối.

- [ ] **SEC-012** · Kiểm tra schema mọi đầu vào · `SEC` `M` ⟵ API-010
  *Xong khi:* không endpoint nào nhận dữ liệu chưa kiểm.

- [ ] **SEC-013** · Giới hạn kích thước thân request · `SEC` `S` ⟵ API-011
  *Xong khi:* từ chối sớm, không đọc hết vào bộ nhớ.

- [ ] **SEC-014** · Làm sạch markdown trước khi hiển thị · `SEC` `M` ⟵ PAG-016
  *Xong khi:* chèn mã vào mô tả lab không chạy.

- [ ] **SEC-015** · Chặn chuyển hướng tới địa chỉ ngoài · `SEC` `M` ⟵ AUT-016
  *Xong khi:* mọi tham số chuyển hướng đều được kiểm.

- [ ] **SEC-016** · Không nhận đầu vào người dùng làm tên tệp · `SEC` `M` ⟵ API-012
  *Xong khi:* rà soát toàn bộ, không chỗ nào vi phạm.

- [ ] **SEC-017** · Thoát ký tự đúng ngữ cảnh khi hiển thị · `SEC` `M` ⟵ SEC-014
  *Xong khi:* rà soát mọi chỗ hiển thị dữ liệu người dùng.

### 28.3 Tần suất và lạm dụng

- [ ] **SEC-018** · Giới hạn tần suất ở mức proxy · `SEC` `M` ⟵ INF-039
  Lớp bảo vệ thứ nhất.
  *Xong khi:* gửi dồn bị chặn trước khi tới app.

- [ ] **SEC-019** · Giới hạn tần suất ở mức ứng dụng theo người · `SEC` `M` ⟵ API-012
  *Xong khi:* áp cho mọi endpoint đáng kể.

- [ ] **SEC-020** · Giới hạn tần suất cho endpoint không cần đăng nhập · `SEC` `M` ⟵ AUT-004
  Kích hoạt lời mời, quên mật khẩu.
  *Xong khi:* theo địa chỉ mạng, ngưỡng hợp lý.

- [ ] **SEC-021** · Chống dò mã mời · `SEC` `M` ⟵ AUT-041
  *Xong khi:* mã đủ dài và giới hạn tần suất đủ chặt, có tính toán ghi lại.

- [ ] **SEC-022** · Chống liệt kê tài khoản · `SEC` `M` ⟵ AUT-011
  *Xong khi:* không phân biệt được email có tồn tại qua bất kỳ endpoint nào.

### 28.4 Secret và quyền

- [ ] **SEC-023** · Kiểm kê toàn bộ secret · `SEC` `M` ⟵ INF-054
  *Xong khi:* bảng đầy đủ, không secret nào ngoài bảng.

- [ ] **SEC-024** · Rà quyền service account, cắt bớt · `SEC` `M` ⟵ INF-005
  *Xong khi:* quyền tối thiểu, app vẫn chạy.

- [ ] **SEC-025** · Rà quyền truy cập repo và hạ tầng theo người · `SEC` `M` ⟵ INF-056
  *Xong khi:* mỗi người đúng quyền cần, không hơn.

- [ ] **SEC-026** · Quy trình thu hồi quyền khi người rời nhóm · `SEC` `S` ⟵ SEC-025
  *Xong khi:* checklist đủ: repo, Firebase, VPS, domain, kênh liên lạc.

- [ ] **SEC-027** · Quy trình xoay secret · `SEC` `M` ⟵ INF-055
  *Xong khi:* đã thử xoay một secret ít rủi ro.

- [ ] **SEC-028** · Lịch xoay secret định kỳ · `SEC` `S` ⟵ SEC-027
  *Xong khi:* có lịch, có người phụ trách.

### 28.5 Ranh giới portal và lab

- [ ] **SEC-029** · Tách hoàn toàn domain portal và domain lab · `SEC` `M` ⟵ INF-034
  *Xong khi:* không chung domain gốc.

- [ ] **SEC-030** · Lab không có credential nào của portal · `SEC` `M` ⟵ FLG-021
  *Xong khi:* rà soát biến môi trường container, xác nhận.

- [ ] **SEC-031** · Portal không tin dữ liệu từ lab · `SEC` `M` ⟵ API-024
  Endpoint nội bộ vẫn phải kiểm tra đầu vào như mọi endpoint khác.
  *Xong khi:* rà soát xong, có test gửi dữ liệu bẩn.

- [ ] **SEC-032** · Khoá nội bộ khác nhau giữa các môi trường · `SEC` `S` ⟵ SEC-030
  *Xong khi:* khoá dev không dùng được ở prod.

- [ ] **SEC-033** · Endpoint nội bộ không tiếp cận được từ internet · `SEC` `M` ⟵ ORC-005
  *Xong khi:* quét từ ngoài không thấy.

- [ ] **SEC-034** · Rà soát: portal không có lỗ hổng cùng loại với lab đang dạy · `SEC` `L` ⟵ SEC-017
  Đi qua từng lớp lỗ hổng trong lộ trình, kiểm portal.
  *Xong khi:* có báo cáo, chỗ phát hiện đã sửa.

### 28.6 Mô hình đe doạ

- [ ] **SEC-035** · Mô hình đe doạ cho portal · `SEC` `L` ⟵ SEC-034
  Ai tấn công, bằng gì, chặn bằng gì, còn rủi ro nào chấp nhận.
  *Xong khi:* tài liệu đã duyệt.

- [ ] **SEC-036** · Mô hình đe doạ cho tầng lab · `SEC` `L` ⟵ ISO-059
  *Xong khi:* tài liệu đã duyệt.

- [ ] **SEC-037** · Mô hình đe doạ cho hạ tầng · `SEC` `M` ⟵ SEC-036
  *Xong khi:* tài liệu đã duyệt.

- [ ] **SEC-038** · Rà soát mô hình đe doạ mỗi cửa giai đoạn · `SEC` `M` ⟵ SEC-037
  *Xong khi:* có lịch, đã chạy một lượt.

### 28.7 Tự kiểm và báo lỗi

- [ ] **SEC-039** · Tự tấn công portal theo mô hình đe doạ · `SEC` `L` ⟵ SEC-035
  *Xong khi:* có báo cáo, lỗ hổng tìm được đã thành issue.

- [ ] **SEC-040** · Tự tấn công tầng lab · `SEC` `L` ⟵ SEC-036
  Thử thoát container, thử chạm sang instance khác.
  *Xong khi:* có báo cáo.

- [ ] **SEC-041** · Mời một người ngoài thử tấn công · `SEC` `L` ⟵ SEC-039
  Người quen bề mặt sẽ không thấy cái mình đã quen.
  *Xong khi:* có báo cáo từ người ngoài.

- [ ] **SEC-042** · Kênh báo lỗi bảo mật cho portal · `PM` `M` ⟵ SEC-035
  *Xong khi:* có địa chỉ nhận, có cam kết thời gian phản hồi.

- [ ] **SEC-043** · Tuyên bố phạm vi: portal ngoài phạm vi tấn công · `PM` `S` ⟵ SEC-042
  *Xong khi:* nêu rõ trong nội quy và trên portal.

- [ ] **SEC-044** · Ghi nhận công người báo lỗi · `PM` `S` ⟵ SEC-042
  *Xong khi:* có trang ghi nhận, người báo đồng ý mới nêu tên.

- [ ] **SEC-045** · Quy trình xử lý lỗ hổng được báo · `PM` `M` ⟵ SEC-042
  Phân mức, vá, thông báo.
  *Xong khi:* quy trình viết ra, có thời hạn cho từng mức.

- [ ] **SEC-046** · Quy trình thông báo khi dữ liệu người học bị ảnh hưởng · `LEG` `M` ⟵ SEC-045
  *Xong khi:* quy trình viết ra, có mẫu thông báo.

### 28.8 Phụ thuộc và chuỗi cung ứng

- [ ] **SEC-047** · Quét lỗ hổng phụ thuộc định kỳ · `SEC` `M` ⟵ CID-016
  *Xong khi:* chạy hằng tuần, có người đọc kết quả.

- [ ] **SEC-048** · Quy trình xử lý lỗ hổng phụ thuộc · `SEC` `S` ⟵ SEC-047
  *Xong khi:* có thời hạn theo mức nghiêm trọng.

- [ ] **SEC-049** · Ghim phiên bản mọi phụ thuộc · `SEC` `S` ⟵ REP-044
  *Xong khi:* cài hai lần cho cùng cây phụ thuộc.

- [ ] **SEC-050** · Quy ước thêm phụ thuộc mới · `PM` `S` ⟵ SEC-049
  Nêu lý do, kiểm giấy phép, kiểm độ tin cậy nguồn.
  *Xong khi:* quy ước nằm trong `CONVENTIONS.md`.

- [ ] **SEC-051** · Quét lỗ hổng ảnh container · `SEC` `M` ⟵ ISO-007
  *Xong khi:* chạy khi ảnh đổi.

- [ ] **SEC-052** · Ghim phiên bản ảnh cơ sở · `SEC` `S` ⟵ ISO-006
  *Xong khi:* không dùng nhãn trôi.

### 28.9 Dữ liệu

- [ ] **SEC-053** · Không ghi secret và dữ liệu nhạy cảm vào log · `SEC` `M` ⟵ OBS-008
  *Xong khi:* có bộ lọc, có test.

- [ ] **SEC-054** · Không sao chép dữ liệu thật về máy cá nhân · `PM` `S` ⟵ LEG-002
  *Xong khi:* quy ước viết ra, có cách gỡ lỗi thay thế.

- [ ] **SEC-055** · Mã hoá bản sao lưu · `SEC` `M` ⟵ INF-050
  *Xong khi:* bản sao lưu không đọc được nếu không có khoá.

- [ ] **SEC-056** · Khoá giải mã bản sao lưu lưu riêng · `SEC` `S` ⟵ SEC-055
  *Xong khi:* không cùng chỗ với bản sao lưu.

### 28.10 Rà soát định kỳ

- [ ] **SEC-057** · Checklist rà soát bảo mật trước mỗi cửa giai đoạn · `SEC` `M` ⟵ SEC-038
  *Xong khi:* checklist viết xong.

- [ ] **SEC-058** · Rà soát mười hai nguyên tắc bất biến · `SEC` `M` ⟵ QAT-060
  *Xong khi:* mỗi nguyên tắc có bằng chứng còn hiệu lực.

- [ ] **SEC-059** · Rà soát quyền truy cập hằng quý · `SEC` `S` ⟵ SEC-025
  *Xong khi:* có lịch, đã chạy một lượt.

- [ ] **SEC-060** · Ghi chép kết quả rà soát · `DOC` `S` ⟵ SEC-057
  *Xong khi:* mỗi lần rà soát có một trang kết quả lưu lại.

---

## 29 · Tài liệu — `DOC` (45 task)

### 29.1 Tài liệu nền

- [ ] **DOC-001** · README gốc · `DOC` `M` ⟵ REP-051
  *Xong khi:* người mới làm theo là chạy được.

- [ ] **DOC-002** · Tài liệu mười hai nguyên tắc bất biến · `DOC` `M`
  Đặt ở chỗ không ai bỏ qua được.
  *Xong khi:* có liên kết từ README và từ mẫu PR.

- [ ] **DOC-003** · Tài liệu kiến trúc có sơ đồ · `DOC` `L` ⟵ DOC-002
  *Xong khi:* sơ đồ thể hiện được ranh giới tin cậy.

- [ ] **DOC-004** · Sổ quyết định kiến trúc · `DOC` `M` ⟵ DOC-003
  *Xong khi:* mọi quyết định đã chốt đều có một mục.

- [ ] **DOC-005** · Quy trình thêm quyết định mới · `PM` `S` ⟵ DOC-004
  *Xong khi:* có mẫu, có quy ước không sửa mục cũ.

- [ ] **DOC-006** · Thuật ngữ dùng chung · `DOC` `S` ⟵ DOC-001
  *Xong khi:* mọi từ hay gây hiểu nhầm đều có định nghĩa.

- [ ] **DOC-007** · Sơ đồ thư mục và quy tắc đặt file · `DOC` `S` ⟵ REP-009
  *Xong khi:* người mới biết đặt file mới vào đâu.

### 29.2 Tài liệu kỹ thuật

- [ ] **DOC-008** · Tài liệu mô hình dữ liệu · `DOC` `M` ⟵ DAT-010
  *Xong khi:* mỗi collection có sơ đồ và giải thích.

- [ ] **DOC-009** · Tài liệu security rules · `DOC` `M` ⟵ DAT-016
  Vì sao mỗi rule như vậy, không chỉ rule là gì.
  *Xong khi:* đọc hiểu được ý đồ.

- [ ] **DOC-010** · Tài liệu hợp đồng API · `DOC` `L` ⟵ SPEC-PORTAL
  *Xong khi:* khớp với hành vi thật, có kiểm tra.

- [ ] **DOC-011** · Tài liệu đặc tả màn hình · `DOC` `L` ⟵ DOC-010
  *Xong khi:* mọi màn hình có mục.

- [ ] **DOC-012** · Tài liệu kiến trúc hệ thống flag · `DOC` `M` ⟵ FLG-043
  *Xong khi:* giải thích phân tầng secret và vì sao.

- [ ] **DOC-013** · Tài liệu mô hình tenant · `DOC` `M` ⟵ TEN-050
  *Xong khi:* phân biệt rõ ranh giới cứng và ranh giới mềm.

- [ ] **DOC-014** · Tài liệu cơ chế gợi ý · `DOC` `M` ⟵ HNT-050
  *Xong khi:* giải thích năm mức và lý do thiết kế.

- [ ] **DOC-015** · Tài liệu kiến trúc orchestrator · `DOC` `M` ⟵ ORC-051
  *Xong khi:* có sơ đồ vòng đời instance.

- [ ] **DOC-016** · Tài liệu mô hình cách ly · `DOC` `L` ⟵ ISO-059
  *Xong khi:* liệt kê mọi lớp bảo vệ và vì sao cần từng lớp.

### 29.3 Tài liệu cho người viết lab

- [ ] **DOC-017** · Tài liệu đặc tả `lab.yaml` · `DOC` `M` ⟵ CON-034
  *Xong khi:* mỗi trường có kiểu, mặc định, ví dụ.

- [ ] **DOC-018** · Hướng dẫn viết lab từ đầu tới merge · `DOC` `L` ⟵ CON-035
  *Xong khi:* người mới làm theo được.

- [ ] **DOC-019** · Hướng dẫn viết năm mức gợi ý · `DOC` `M` ⟵ HNT-015
  *Xong khi:* có ví dụ đúng và sai cho từng mức.

- [ ] **DOC-020** · Hướng dẫn viết writeup · `DOC` `M` ⟵ HNT-008
  *Xong khi:* có khung chuẩn và một writeup mẫu.

- [ ] **DOC-021** · Hướng dẫn viết kịch bản kiểm · `DOC` `M` ⟵ VER-048
  *Xong khi:* có ví dụ cho intended và negative.

- [ ] **DOC-022** · Hướng dẫn viết theme · `DOC` `M` ⟵ THM-034
  *Xong khi:* người mạnh frontend làm được.

- [ ] **DOC-023** · Hướng dẫn thêm module nghiệp vụ · `DOC` `M` ⟵ MOD-054
  *Xong khi:* có checklist gồm tenant hoá và test cách ly.

- [ ] **DOC-024** · Tài liệu bề mặt app shop · `DOC` `M` ⟵ SHP-060
  *Xong khi:* người viết lab biết gài vào đâu được.

- [ ] **DOC-025** · Tài liệu bề mặt app nội bộ · `DOC` `M` ⟵ HRP-044
  *Xong khi:* tương tự, cho app thứ hai.

### 29.4 Tài liệu vận hành

- [ ] **DOC-026** · Hướng dẫn chạy toàn bộ hệ thống cục bộ · `DOC` `L` ⟵ REP-041
  *Xong khi:* một người mới dựng được môi trường đầy đủ trong một buổi.

- [ ] **DOC-027** · Tài liệu biến môi trường · `DOC` `S` ⟵ REP-040
  *Xong khi:* mỗi biến biết lấy giá trị từ đâu, ai cấp.

- [ ] **DOC-028** · Tài liệu quy trình triển khai · `DOC` `M` ⟵ CID-032
  *Xong khi:* gồm cả cách quay về bản trước.

- [ ] **DOC-029** · Gom runbook vào một chỗ có mục lục · `DOC` `S` ⟵ OBS-048
  *Xong khi:* tìm được runbook cần dưới một phút.

- [ ] **DOC-030** · Tài liệu bảng theo dõi và cảnh báo · `DOC` `S` ⟵ OBS-023
  *Xong khi:* biết cảnh báo nào nghĩa là gì, làm gì tiếp.

### 29.5 Tài liệu cho người học

- [ ] **DOC-031** · Hướng dẫn sử dụng nền tảng · `CONTENT` `M` ⟵ UXP-002
  *Xong khi:* người học tự tìm hiểu được, không cần hỏi.

- [ ] **DOC-032** · Giải thích cơ chế gợi ý cho người học · `CONTENT` `S` ⟵ DOC-031
  *Xong khi:* hiểu trước khi gặp lần đầu.

- [ ] **DOC-033** · Giải thích vì sao không có đáp án sẵn · `CONTENT` `S` ⟵ DOC-032
  *Xong khi:* một đoạn ngắn, không giảng đạo.

- [ ] **DOC-034** · Hướng dẫn viết ghi chú đã thử gì · `CONTENT` `S` ⟵ DOC-033
  *Xong khi:* có ví dụ ghi chú tốt.

- [ ] **DOC-035** · Câu hỏi thường gặp · `CONTENT` `M` ⟵ DOC-031
  *Xong khi:* gom từ câu hỏi thật của đợt dạy thử.

- [ ] **DOC-036** · Tài liệu nguyên lý từng chương · `CONTENT` `L` ⟵ L01-007
  *Xong khi:* mỗi chương có tài liệu mức L0 đầy đủ.

- [ ] **DOC-037** · Danh sách tài liệu đọc thêm · `CONTENT` `M` ⟵ DOC-036
  *Xong khi:* mỗi lớp lỗ hổng có vài nguồn ngoài đáng đọc.

### 29.6 Quy trình tài liệu

- [ ] **DOC-038** · Quy ước viết tài liệu · `PM` `S` ⟵ DOC-001
  Câu ngắn, nói việc cụ thể, nêu cả cái không làm.
  *Xong khi:* quy ước nằm trong `CONVENTIONS.md`.

- [ ] **DOC-039** · Quy tắc cập nhật tài liệu cùng PR · `PM` `S` ⟵ DOC-038
  *Xong khi:* mẫu PR có mục này, người review kiểm.

- [ ] **DOC-040** · Kiểm liên kết chết trong tài liệu · `QA` `S` ⟵ DOC-029
  *Xong khi:* chạy trong CI.

- [ ] **DOC-041** · Rà soát tài liệu sau mỗi cửa giai đoạn · `PM` `M` ⟵ DOC-039
  *Xong khi:* có lịch, đã chạy một lượt.

- [ ] **DOC-042** · Đánh dấu tài liệu lỗi thời thay vì để nguyên · `PM` `S` ⟵ DOC-041
  Tài liệu sai còn tệ hơn không có tài liệu.
  *Xong khi:* có quy ước đánh dấu.

- [ ] **DOC-043** · Mục lục tổng cho toàn bộ tài liệu · `DOC` `S` ⟵ REP-054
  *Xong khi:* một trang dẫn tới mọi thứ.

- [ ] **DOC-044** · Nhờ người mới đọc và ghi lại chỗ vướng · `PM` `M` ⟵ DOC-026
  Phép thử thật duy nhất cho tài liệu.
  *Xong khi:* có ghi chép, chỗ vướng đã sửa.

- [ ] **DOC-045** · Sửa tài liệu theo ghi chép đó · `DOC` `M` ⟵ DOC-044
  *Xong khi:* mọi chỗ vướng đã xử lý hoặc có lý do không xử lý.

---

## 30 · Quy trình nhóm — `TEA` (40 task)

### 30.1 Chia việc

- [ ] **TEA-001** · Chốt nguyên tắc chia việc theo topic · `PM` `S`
  Một người giữ trọn một topic thì nhanh hơn nhiều người nhảy qua lại.
  *Xong khi:* nguyên tắc viết ra.

- [ ] **TEA-002** · Bảng theo dõi công việc ánh xạ từ backlog · `PM` `M` ⟵ TEA-001
  *Xong khi:* mọi task trong backlog có một thẻ.

- [ ] **TEA-003** · Quy ước trạng thái thẻ · `PM` `S` ⟵ TEA-002
  *Xong khi:* không quá năm trạng thái, mỗi cái có định nghĩa.

- [ ] **TEA-004** · Giới hạn số việc đang làm cùng lúc mỗi người · `PM` `S` ⟵ TEA-003
  *Xong khi:* giới hạn đã chốt, bảng theo dõi phản ánh.

- [ ] **TEA-005** · Ghi lại ai giữ topic nào · `PM` `S` ⟵ TEA-001
  *Xong khi:* bảng phân công cập nhật được.

- [ ] **TEA-006** · Quy tắc hai người duyệt cho topic rủi ro cao · `PM` `S` ⟵ TEA-005
  `TEN`, `ISO`, `FLG`, security rules.
  *Xong khi:* cấu hình trong `CODEOWNERS`.

- [ ] **TEA-007** · Quy trình bàn giao khi đổi người giữ topic · `PM` `M` ⟵ TEA-005
  *Xong khi:* checklist bàn giao viết ra.

### 30.2 Định nghĩa và chất lượng

- [ ] **TEA-008** · Định nghĩa Sẵn sàng để nhận · `PM` `S` ⟵ TEA-003
  *Xong khi:* nằm trong `CONVENTIONS.md`, nhóm đã đọc.

- [ ] **TEA-009** · Định nghĩa Hoàn thành · `PM` `S` ⟵ TEA-008
  *Xong khi:* sáu điều kiện, nhóm đồng ý.

- [ ] **TEA-010** · Quy ước khi task bị chặn · `PM` `S` ⟵ TEA-009
  Nói sớm, tạo task mới mô tả chỗ chặn, không để treo mập mờ.
  *Xong khi:* quy ước viết ra.

- [ ] **TEA-011** · Quy trình review · `PM` `M` ⟵ REP-028
  Ai review cái gì, trong bao lâu, nhận xét phân mấy mức.
  *Xong khi:* quy trình viết ra, nhóm đã đọc.

- [ ] **TEA-012** · Giới hạn kích thước pull request · `PM` `S` ⟵ TEA-011
  *Xong khi:* ngưỡng đã chốt, có hướng dẫn tách PR lớn.

- [ ] **TEA-013** · Quy ước giải quyết bất đồng trong review · `PM` `S` ⟵ TEA-011
  Quá ba lượt qua lại thì gọi nhau nói trực tiếp.
  *Xong khi:* quy ước viết ra.

### 30.3 Nhịp làm việc

- [ ] **TEA-014** · Chọn nhịp họp · `PM` `S` ⟵ TEA-002
  Nhóm nhỏ thì ít họp, nhưng phải đều.
  *Xong khi:* lịch đã chốt.

- [ ] **TEA-015** · Mẫu báo cáo tiến độ · `PM` `S` ⟵ TEA-014
  *Xong khi:* ngắn, điền được trong hai phút.

- [ ] **TEA-016** · Kênh liên lạc chính và quy ước dùng · `PM` `S` ⟵ TEA-014
  Cái gì hỏi ở đâu, cái gì ghi vào issue.
  *Xong khi:* quy ước viết ra.

- [ ] **TEA-017** · Quy ước thời gian phản hồi · `PM` `S` ⟵ TEA-016
  *Xong khi:* ai cũng biết chờ bao lâu là hợp lý.

- [ ] **TEA-018** · Họp nhìn lại sau mỗi cửa giai đoạn · `PM` `S` ⟵ TEA-014
  *Xong khi:* có lịch, có mẫu ghi chép.

- [ ] **TEA-019** · Theo dõi năng suất thực tế để ước lượng · `PM` `M` ⟵ TEA-002
  Dùng số liệu thật, không dùng cảm giác.
  *Xong khi:* sau một tháng có số để quy đổi điểm ra ngày.

### 30.4 Onboarding

- [ ] **TEA-020** · Lộ trình onboarding cho người mới · `PM` `M` ⟵ DOC-001
  Đọc gì, theo thứ tự nào, mất bao lâu.
  *Xong khi:* lộ trình viết ra.

- [ ] **TEA-021** · Danh sách task khởi động dễ · `PM` `S` ⟵ TEA-020
  *Xong khi:* có ít nhất mười task cỡ `S` phù hợp người mới.

- [ ] **TEA-022** · Người đỡ đầu cho mỗi người mới · `PM` `S` ⟵ TEA-020
  *Xong khi:* có người nhận, biết phải làm gì.

- [ ] **TEA-023** · Checklist cấp quyền cho người mới · `SEC` `S` ⟵ SEC-025
  *Xong khi:* đủ repo, kênh liên lạc, bảng theo dõi.

- [ ] **TEA-024** · Buổi giới thiệu kiến trúc cho người mới · `PM` `M` ⟵ DOC-003
  *Xong khi:* có tài liệu trình bày, dùng lại được.

- [ ] **TEA-025** · Thu phản hồi của người mới về onboarding · `PM` `S` ⟵ TEA-024
  *Xong khi:* sau mỗi người mới đều có ghi chép.

### 30.5 Đóng góp lab

- [ ] **TEA-026** · Quy trình đề xuất lab mới · `PM` `M` ⟵ REP-030
  Đề xuất trước, duyệt rồi mới bắt tay viết.
  *Xong khi:* quy trình viết ra, có mẫu đề xuất.

- [ ] **TEA-027** · Tiêu chí duyệt đề xuất lab · `PM` `M` ⟵ TEA-026
  Lớp lỗ hổng đã có chưa, hợp chương nào, Class A hay B.
  *Xong khi:* tiêu chí viết ra.

- [ ] **TEA-028** · Checklist review lab đóng góp · `PM` `M` ⟵ CON-045
  *Xong khi:* nằm trong mẫu PR cho lab.

- [ ] **TEA-029** · Quy trình nhận lab từ người ngoài nhóm · `PM` `M` ⟵ TEA-028
  *Xong khi:* nêu rõ ai duyệt, kiểm những gì.

- [ ] **TEA-030** · Ghi nhận công người đóng góp · `PM` `S` ⟵ TEA-029
  *Xong khi:* có trang ghi nhận.

### 30.6 Quyết định và thay đổi

- [ ] **TEA-031** · Quy trình đổi nguyên tắc bất biến · `PM` `S` ⟵ DOC-002
  Phải có đồng thuận, không một người tự đổi.
  *Xong khi:* quy trình viết ra.

- [ ] **TEA-032** · Quy trình thêm quyết định kiến trúc · `PM` `S` ⟵ DOC-005
  *Xong khi:* quy trình viết ra.

- [ ] **TEA-033** · Quy trình đổi định dạng `lab.yaml` sau khi đóng băng · `PM` `M` ⟵ CON-036
  *Xong khi:* quy trình viết ra, đã thử một lần.

- [ ] **TEA-034** · Quy trình đổi spec portal · `PM` `S` ⟵ CONVENTIONS
  Spec trước, mã sau.
  *Xong khi:* quy ước nằm trong mẫu PR.

### 30.7 Bền vững

- [ ] **TEA-035** · Tránh để một người biết mọi thứ · `PM` `M` ⟵ TEA-005
  Luân phiên review, viết tài liệu, kết đôi làm việc ở topic rủi ro cao.
  *Xong khi:* mỗi topic rủi ro cao có ít nhất hai người hiểu.

- [ ] **TEA-036** · Không để cấu hình nào chỉ nằm trong đầu · `PM` `M` ⟵ INF-046
  *Xong khi:* rà soát xong, mọi thứ vào repo hoặc runbook.

- [ ] **TEA-037** · Quy ước nghỉ và bàn giao tạm · `PM` `S` ⟵ TEA-007
  *Xong khi:* quy ước viết ra.

- [ ] **TEA-038** · Theo dõi task treo quá lâu · `PM` `S` ⟵ TEA-010
  *Xong khi:* có cách thấy, có người rà định kỳ.

- [ ] **TEA-039** · Rà soát backlog định kỳ · `PM` `M` ⟵ TEA-002
  Xoá task không còn hợp lệ, thêm task mới phát sinh.
  *Xong khi:* có lịch, đã chạy một lượt.

- [ ] **TEA-040** · Ghi chép bài học sau mỗi giai đoạn · `PM` `S` ⟵ TEA-018
  *Xong khi:* có nơi lưu, đọc lại được.

---

## 31 · Pháp lý, riêng tư, nội quy — `LEG` (35 task)

### 31.1 Dữ liệu cá nhân

- [ ] **LEG-001** · Liệt kê dữ liệu cá nhân đang lưu · `PM` `M` ⟵ DAT-010
  *Xong khi:* bảng đầy đủ: trường nào, vì sao cần, lưu ở đâu.

- [ ] **LEG-002** · Rà soát: có trường nào không dùng tới không · `PM` `S` ⟵ LEG-001
  Không thu thập thứ không dùng.
  *Xong khi:* trường thừa đã bỏ.

- [ ] **LEG-003** · Chính sách lưu trữ · `PM` `M` ⟵ LEG-001
  Giữ gì, bao lâu, xoá thế nào.
  *Xong khi:* chính sách viết ra, khớp với cấu hình thật.

- [ ] **LEG-004** · Đặt thời hạn xoá cho ghi chú · `BE` `M` ⟵ LEG-003
  *Xong khi:* script xoá chạy định kỳ.

- [ ] **LEG-005** · Đặt thời hạn xoá cho lịch sử nộp flag · `BE` `M` ⟵ LEG-004
  *Xong khi:* script xoá chạy định kỳ.

- [ ] **LEG-006** · Đặt thời hạn xoá cho log · `INFRA` `S` ⟵ OBS-011
  *Xong khi:* tự xoá khi hết hạn.

- [ ] **LEG-007** · Người học tự xoá tài khoản · `BE` `M` ⟵ AUT-051
  *Xong khi:* xoá sạch mọi bản ghi liên quan.

- [ ] **LEG-008** · Xuất dữ liệu cá nhân khi được yêu cầu · `BE` `M` ⟵ DAT-055
  *Xong khi:* xuất ra tệp đọc được, đủ mọi collection.

- [ ] **LEG-009** · Trang chính sách riêng tư · `FE` `M` ⟵ LEG-003
  *Xong khi:* viết bằng tiếng Việt dễ hiểu, không sao chép mẫu.

- [ ] **LEG-010** · Nêu rõ ai xem được dữ liệu người học · `PM` `S` ⟵ LEG-009
  Quản trị viên xem được ghi chú và lịch sử nộp — phải nói trước.
  *Xong khi:* nêu rõ trong chính sách và trong giao diện.

### 31.2 Nội quy sử dụng

- [ ] **LEG-011** · Viết nội quy sử dụng · `PM` `M`
  *Xong khi:* đủ các mục: phạm vi, hành vi được và không được, hệ quả.

- [ ] **LEG-012** · Nêu rõ kỹ thuật chỉ dùng trên hệ thống có phép · `PM` `S` ⟵ LEG-011
  *Xong khi:* nêu rõ, có ví dụ cụ thể.

- [ ] **LEG-013** · Nêu rõ portal ngoài phạm vi tấn công · `PM` `S` ⟵ SEC-043
  *Xong khi:* nêu rõ, kèm kênh báo lỗi.

- [ ] **LEG-014** · Nêu rõ ranh giới học nhóm và chia sẻ đáp án · `PM` `M` ⟵ CHT-031
  *Xong khi:* có ví dụ cả hai phía.

- [ ] **LEG-015** · Nêu rõ hệ quả khi vi phạm · `PM` `S` ⟵ LEG-014
  *Xong khi:* các mức xử lý rõ ràng, do người quyết định.

- [ ] **LEG-016** · Trang nội quy trên portal · `FE` `M` ⟵ PAG-063
  *Xong khi:* đọc được, có ngày cập nhật.

- [ ] **LEG-017** · Bắt đồng ý trước lab đầu tiên · `BE` `M` ⟵ PAG-064
  *Xong khi:* chưa đồng ý thì không mở lab được.

- [ ] **LEG-018** · Ghi lại thời điểm đồng ý · `BE` `S` ⟵ LEG-017
  *Xong khi:* quản trị viên xem được.

- [ ] **LEG-019** · Quy trình khi nội quy đổi · `PM` `S` ⟵ LEG-016
  *Xong khi:* người dùng được thông báo và đồng ý lại.

### 31.3 Giấy phép và sở hữu

- [ ] **LEG-020** · Chọn giấy phép cho dự án · `PM` `M` ⟵ REP-053
  *Xong khi:* file `LICENSE` tồn tại, lựa chọn có lý do ghi lại.

- [ ] **LEG-021** · Kiểm giấy phép mọi phụ thuộc · `PM` `M` ⟵ CID-018
  *Xong khi:* không phụ thuộc nào có giấy phép xung đột.

- [ ] **LEG-022** · Danh sách giấy phép chấp nhận được · `PM` `S` ⟵ LEG-021
  *Xong khi:* danh sách viết ra, CI kiểm theo.

- [ ] **LEG-023** · Kiểm quyền dùng mọi hình ảnh · `LEG` `M` ⟵ THM-026
  *Xong khi:* mỗi hình có nguồn và giấy phép.

- [ ] **LEG-024** · Kiểm quyền dùng font · `LEG` `S` ⟵ DSN-006
  *Xong khi:* font dùng được cho mục đích này.

- [ ] **LEG-025** · Quy ước sở hữu nội dung người đóng góp · `PM` `M` ⟵ LEG-020
  *Xong khi:* nêu rõ trong `CONTRIBUTING`.

- [ ] **LEG-026** · Quy ước trích dẫn nguồn trong tài liệu nguyên lý · `CONTENT` `S` ⟵ DOC-037
  *Xong khi:* không sao chép nguyên văn nguồn ngoài.

### 31.4 Dữ liệu mẫu

- [ ] **LEG-027** · Rà soát dữ liệu seed không chứa người thật · `SEC` `M` ⟵ TEN-030
  *Xong khi:* đã rà toàn bộ.

- [ ] **LEG-028** · Rà soát dữ liệu seed app nội bộ · `SEC` `S` ⟵ HRP-035
  *Xong khi:* đã rà.

- [ ] **LEG-029** · Quy ước sinh dữ liệu mẫu an toàn · `PM` `S` ⟵ LEG-027
  *Xong khi:* quy ước viết ra, có công cụ sinh.

- [ ] **LEG-030** · Rà soát dữ liệu mẫu không chứa nội dung nhạy cảm · `CONTENT` `S` ⟵ LEG-029
  *Xong khi:* đã rà.

### 31.5 Sự cố và thông báo

- [ ] **LEG-031** · Quy trình thông báo khi dữ liệu bị ảnh hưởng · `LEG` `M` ⟵ SEC-046
  *Xong khi:* có mẫu thông báo và mốc thời gian.

- [ ] **LEG-032** · Xác định nghĩa vụ pháp lý áp dụng · `PM` `M` ⟵ LEG-003
  Nền tảng nội bộ, nhóm nhỏ — nhưng vẫn cần biết mình thuộc diện nào.
  *Xong khi:* có kết luận ghi lại.

- [ ] **LEG-033** · Ghi chép sự cố liên quan dữ liệu · `PM` `S` ⟵ LEG-031
  *Xong khi:* có mẫu và nơi lưu.

- [ ] **LEG-034** · Rà soát pháp lý và riêng tư trước mỗi cửa giai đoạn · `PM` `S` ⟵ LEG-032
  *Xong khi:* checklist viết xong.

- [ ] **LEG-035** · Rà soát khi mở cho người ngoài nhóm · `PM` `M` ⟵ LEG-034
  Thêm người là thêm dữ liệu và thêm nghĩa vụ.
  *Xong khi:* đã rà trước khi mời người đầu tiên ngoài nhóm.

---

## 32 · Trải nghiệm người học — `UXP` (50 task)

### 32.1 Hành trình

- [ ] **UXP-001** · Vẽ hành trình từ lần đăng nhập đầu tới lab đầu tiên · `DESIGN` `M`
  *Xong khi:* sơ đồ có mọi bước và mọi chỗ có thể bỏ cuộc.

- [ ] **UXP-002** · Vẽ hành trình làm một lab từ đầu tới khi giải · `DESIGN` `M` ⟵ UXP-001
  *Xong khi:* sơ đồ nêu rõ chỗ nào người học dễ tắc.

- [ ] **UXP-003** · Vẽ hành trình khi bế tắc · `DESIGN` `M` ⟵ UXP-002
  Đây là hành trình quan trọng nhất và hay bị bỏ qua nhất.
  *Xong khi:* sơ đồ nêu rõ hệ thống giúp gì ở từng bước.

- [ ] **UXP-004** · Xác định các chỗ dễ bỏ cuộc · `DESIGN` `M` ⟵ UXP-003
  *Xong khi:* danh sách viết ra, mỗi chỗ có biện pháp.

### 32.2 Lần đầu

- [ ] **UXP-005** · Màn hình chào · `FE` `M` ⟵ PAG-060
  *Xong khi:* ngắn, bỏ qua được, vào lại được.

- [ ] **UXP-006** · Giải thích nền tảng hoạt động thế nào · `CONTENT` `M` ⟵ UXP-005
  *Xong khi:* một màn hình, đọc trong một phút.

- [ ] **UXP-007** · Giải thích cơ chế gợi ý · `CONTENT` `S` ⟵ UXP-006
  *Xong khi:* hiểu trước khi gặp lần đầu.

- [ ] **UXP-008** · Giải thích vì sao không có đáp án sẵn · `CONTENT` `S` ⟵ UXP-007
  *Xong khi:* một đoạn, không giảng đạo.

- [ ] **UXP-009** · Giải thích flag là gì và nộp ở đâu · `CONTENT` `S` ⟵ UXP-006
  *Xong khi:* có hình minh hoạ.

- [ ] **UXP-010** · Lab đầu tiên dễ hơn hẳn · `CONTENT` `M` ⟵ L01-002
  Mục đích là quen cơ chế, không phải thử thách.
  *Xong khi:* người mới giải được trong một buổi.

- [ ] **UXP-011** · Dẫn người học vào lab đầu tiên sau màn hình chào · `FE` `S` ⟵ UXP-010
  *Xong khi:* một nút, không phải tự tìm.

### 32.3 Trong lab

- [ ] **UXP-012** · Trạng thái đang dựng lab có phản hồi · `FE` `M` ⟵ PAG-019
  *Xong khi:* không để treo im, có chỉ báo tiến trình.

- [ ] **UXP-013** · Hiện thời gian còn lại rõ ràng · `FE` `S` ⟵ PAG-022
  *Xong khi:* nhìn là biết còn bao lâu.

- [ ] **UXP-014** · Cảnh báo trước khi hết hạn · `FE` `M` ⟵ PAG-023
  *Xong khi:* còn năm phút thì báo, không làm giật mình.

- [ ] **UXP-015** · Gia hạn dễ dàng khi còn đang làm · `FE` `M` ⟵ ORC-021
  *Xong khi:* một nút, không mất tiến độ trong lab.

- [ ] **UXP-016** · Giải thích rõ nút reset làm gì và không làm gì · `CONTENT` `S` ⟵ PAG-025
  Người học sợ bấm reset vì không biết mất gì.
  *Xong khi:* hộp thoại nói rõ giữ tiến độ, chỉ xoá dữ liệu trong lab.

- [ ] **UXP-017** · Phản hồi nộp flag tức thì · `FE` `S` ⟵ PAG-028
  *Xong khi:* dưới một giây thấy kết quả.

- [ ] **UXP-018** · Thông báo giới hạn tần suất nói rõ còn bao lâu · `FE` `S` ⟵ PAG-031
  *Xong khi:* có đếm ngược.

- [ ] **UXP-019** · Hiện số lần đã thử · `FE` `S` ⟵ PAG-030
  Giúp người học biết mình đang tiến gần điều kiện mở gợi ý.
  *Xong khi:* số khớp dữ liệu server.

### 32.4 Khi bế tắc

- [ ] **UXP-020** · Nói rõ điều kiện còn thiếu để mở mức tiếp · `FE` `M` ⟵ PAG-035
  Bằng con số cụ thể, không bằng câu chung chung.
  *Xong khi:* "cần thêm 18 phút, hoặc thêm 2 lần thử".

- [ ] **UXP-021** · Hiện thời gian đã dành cho lab · `FE` `S` ⟵ HNT-014
  *Xong khi:* người học thấy mình đã bỏ ra bao nhiêu.

- [ ] **UXP-022** · Mở gợi ý phải cố ý, không bấm nhầm được · `FE` `S` ⟵ PAG-036
  *Xong khi:* có hộp thoại xác nhận.

- [ ] **UXP-023** · Không làm người học thấy xấu hổ khi mở gợi ý · `CONTENT` `S` ⟵ UXP-022
  Ngôn ngữ trung tính. Mở gợi ý là việc bình thường.
  *Xong khi:* đã rà chữ, không có từ mang ý phán xét.

- [ ] **UXP-024** · Ô viết ghi chú dễ dùng · `FE` `M` ⟵ PAG-038
  *Xong khi:* đếm ký tự, lưu nháp, không mất khi tải lại.

- [ ] **UXP-025** · Gợi ý cấu trúc khi viết ghi chú · `CONTENT` `S` ⟵ UXP-024
  Đã thử gì, kết quả ra sao, nghĩ gì tiếp.
  *Xong khi:* có chữ mờ gợi ý trong ô.

- [ ] **UXP-026** · Nói rõ ghi chú để làm gì · `CONTENT` `S` ⟵ UXP-025
  Không phải thủ tục; viết ra là tự thấy lỗ trong suy luận.
  *Xong khi:* một dòng giải thích ngay cạnh ô.

- [ ] **UXP-027** · Đồng hồ bước capstone giảm cảm giác lạc đường · `FE` `M` ⟵ PAG-044
  *Xong khi:* người học biết mình đang đi đúng hướng.

- [ ] **UXP-028** · Lối báo lỗi khi nghi lab hỏng · `FE` `M` ⟵ PAG-074
  Người học bế tắc hay nghi lab hỏng; cần chỗ nói ra.
  *Xong khi:* gửi được phản hồi gắn với lab.

### 32.5 Sau khi giải

- [ ] **UXP-029** · Màn hình chúc mừng khi giải xong · `FE` `S` ⟵ PAG-028
  Rõ ràng nhưng không loè loẹt.
  *Xong khi:* có, và không gây khó chịu khi gặp lần thứ năm.

- [ ] **UXP-030** · Hiện lab vừa được mở khoá · `FE` `S` ⟵ UXP-029
  *Xong khi:* nêu rõ giải xong mở được gì.

- [ ] **UXP-031** · Gợi ý lab tiếp theo · `FE` `M` ⟵ UXP-030
  *Xong khi:* một nút đi thẳng tới lab kế.

- [ ] **UXP-032** · Mở writeup ngay sau khi giải · `FE` `S` ⟵ PAG-042
  *Xong khi:* có lối vào rõ ràng từ màn hình chúc mừng.

- [ ] **UXP-033** · Mời viết writeup của mình · `FE` `M` ⟵ HNT-042
  *Xong khi:* có lối vào, không bắt buộc.

### 32.6 Lỗi và trạng thái xấu

- [ ] **UXP-034** · Rà soát mọi thông báo lỗi theo quy ước ba phần · `CONTENT` `M` ⟵ DSN-057
  *Xong khi:* không thông báo nào chỉ có mã lỗi.

- [ ] **UXP-035** · Thông báo khi mất mạng · `FE` `M` ⟵ DSN-014
  *Xong khi:* thanh báo ở trên, tự biến mất khi có lại.

- [ ] **UXP-036** · Không mất dữ liệu đang gõ khi mất mạng · `FE` `M` ⟵ UXP-035
  *Xong khi:* ghi chú và flag đang gõ vẫn còn.

- [ ] **UXP-037** · Xử lý token hết hạn không lộ ra người dùng · `FE` `M` ⟵ AUT-022
  *Xong khi:* tự làm mới, người dùng không thấy gì.

- [ ] **UXP-038** · Trang bảo trì nói rõ khi nào quay lại · `FE` `S` ⟵ DSN-039
  *Xong khi:* có thông tin, không chỉ "đang bảo trì".

- [ ] **UXP-039** · Thông báo khi lab đang hỏng bộ kiểm · `FE` `S` ⟵ PAG-013
  Nói thật là lab hỏng, không để người học nghĩ mình kém.
  *Xong khi:* chữ rõ ràng, có thời điểm dự kiến sửa nếu biết.

### 32.7 Tổng thể

- [ ] **UXP-040** · Trang tiến độ đọc được trong mười giây · `DESIGN` `M` ⟵ PAG-047
  *Xong khi:* thử với ba người, ai cũng nói được mình đang ở đâu.

- [ ] **UXP-041** · Lối tắt bàn phím cho thao tác hay dùng · `FE` `M` ⟵ PAG-067
  *Xong khi:* có bảng tra, bật bằng một phím.

- [ ] **UXP-042** · Làm hết một lab không chạm chuột · `QA` `M` ⟵ PAG-066
  *Xong khi:* đã thử thật.

- [ ] **UXP-043** · Rà soát thời gian tải mọi trang · `QA` `M` ⟵ QAT-049
  *Xong khi:* không trang nào vượt ngân sách.

- [ ] **UXP-044** · Rà soát trên mạng chậm · `QA` `M` ⟵ UXP-043
  *Xong khi:* dùng được ở tốc độ mạng thấp.

- [ ] **UXP-045** · Rà soát trên máy cấu hình thấp · `QA` `M` ⟵ UXP-044
  Sinh viên không phải ai cũng có máy mạnh.
  *Xong khi:* dùng được, có ghi chép chỗ chậm.

### 32.8 Kiểm chứng với người thật

- [ ] **UXP-046** · Chuẩn bị buổi quan sát người dùng · `DESIGN` `M` ⟵ UXP-004
  *Xong khi:* kịch bản quan sát viết ra, người đã nhận lời.

- [ ] **UXP-047** · Quan sát người thứ nhất dùng thật · `DESIGN` `M` ⟵ UXP-046
  Nhìn họ làm, không hướng dẫn, ghi chỗ vấp.
  *Xong khi:* có ghi chép.

- [ ] **UXP-048** · Quan sát người thứ hai và thứ ba · `DESIGN` `M` ⟵ UXP-047
  *Xong khi:* có ghi chép.

- [ ] **UXP-049** · Tổng hợp chỗ vấp lặp lại · `DESIGN` `M` ⟵ UXP-048
  Chỗ cả ba người đều vấp mới đáng sửa trước.
  *Xong khi:* danh sách ưu tiên viết ra.

- [ ] **UXP-050** · Sửa theo danh sách ưu tiên · `FE` `L` ⟵ UXP-049
  *Xong khi:* mọi mục đã xử lý hoặc có lý do không xử lý.

---

## 33 · Đặc tả app lab — `SPL` (30 task)

> Tương đương `SPEC-PORTAL.md` nhưng cho app lab. Người viết lab cần biết bề
> mặt nào được đụng vào, chỗ nào là nền phải giữ nguyên.

### 33.1 Khung

- [ ] **SPL-001** · Chốt cấu trúc tài liệu đặc tả app lab · `DOC` `M`
  *Xong khi:* khung duyệt xong, song song được với `SPEC-PORTAL.md`.

- [ ] **SPL-002** · Quy ước chung cho API của app lab · `BE` `M` ⟵ SPL-001
  Xác thực, hình dạng response, mã lỗi, phân trang.
  *Xong khi:* quy ước viết ra, khớp hành vi thật.

- [ ] **SPL-003** · Quy ước đặt tên đường dẫn trong app lab · `BE` `S` ⟵ SPL-002
  *Xong khi:* quy ước viết ra.

- [ ] **SPL-004** · Bảng vai trò và quyền của app shop · `SEC` `M` ⟵ SHP-017
  *Xong khi:* mỗi vai trò làm được gì, không ô nào trống.

- [ ] **SPL-005** · Bảng vai trò và quyền của app nội bộ · `SEC` `M` ⟵ HRP-011
  *Xong khi:* đầy đủ.

### 33.2 Đặc tả app shop

- [ ] **SPL-006** · Đặc tả sơ đồ dữ liệu shop · `DOC` `M` ⟵ SHP-012
  *Xong khi:* mỗi bảng có trường, kiểu, quan hệ, ràng buộc tenant.

- [ ] **SPL-007** · Đặc tả luồng đăng nhập và phiên · `DOC` `M` ⟵ SHP-015
  *Xong khi:* đủ các trạng thái và nhánh lỗi.

- [ ] **SPL-008** · Đặc tả luồng mua hàng · `DOC` `M` ⟵ SHP-027
  Từ xem sản phẩm tới đặt đơn thành công.
  *Xong khi:* sơ đồ trạng thái đầy đủ, nêu rõ bước nào bắt buộc.

- [ ] **SPL-009** · Đặc tả luồng trạng thái đơn hàng · `DOC` `M` ⟵ SHP-033
  *Xong khi:* sơ đồ chuyển trạng thái, nêu rõ chuyển nào hợp lệ.

- [ ] **SPL-010** · Đặc tả API REST của shop · `DOC` `L` ⟵ SHP-051
  *Xong khi:* mỗi endpoint có request, response, mã lỗi, quyền.

- [ ] **SPL-011** · Đặc tả lược đồ GraphQL của shop · `DOC` `M` ⟵ SHP-053
  *Xong khi:* mỗi trường nêu rõ ai đọc được.

- [ ] **SPL-012** · Đặc tả màn hình chính của shop · `DOC` `M` ⟵ SHP-022
  *Xong khi:* đủ các màn hình người học sẽ thấy.

- [ ] **SPL-013** · Đặc tả module duyệt đơn nhiều cấp · `DOC` `M` ⟵ MOD-017
  *Xong khi:* luồng, vai trò, bề mặt API.

- [ ] **SPL-014** · Đặc tả module ví nội bộ · `DOC` `M` ⟵ MOD-028
  *Xong khi:* luồng, bất biến về số dư, bề mặt API.

- [ ] **SPL-015** · Đặc tả module nhiều gian hàng · `DOC` `M` ⟵ MOD-037
  *Xong khi:* luồng, vai trò, bề mặt API.

- [ ] **SPL-016** · Đặc tả module đại lý và hạn mức · `DOC` `M` ⟵ MOD-045
  *Xong khi:* luồng, bất biến về hạn mức, bề mặt API.

### 33.3 Đặc tả app nội bộ

- [ ] **SPL-017** · Đặc tả sơ đồ dữ liệu app nội bộ · `DOC` `M` ⟵ HRP-008
  *Xong khi:* đầy đủ.

- [ ] **SPL-018** · Đặc tả cây tổ chức và quyền theo cấp · `DOC` `M` ⟵ HRP-009
  *Xong khi:* nêu rõ ai thấy dữ liệu của ai.

- [ ] **SPL-019** · Đặc tả luồng duyệt đơn từ · `DOC` `M` ⟵ HRP-019
  *Xong khi:* sơ đồ đầy đủ, gồm cả uỷ quyền.

- [ ] **SPL-020** · Đặc tả luồng xuất báo cáo PDF · `DOC` `M` ⟵ HRP-027
  *Xong khi:* nêu rõ bộ sinh PDF chạy ở đâu, có mạng không.

- [ ] **SPL-021** · Đặc tả luồng đăng nhập một lần · `DOC` `M` ⟵ HRP-030
  *Xong khi:* sơ đồ luồng, nêu rõ bước nào kiểm gì.

- [ ] **SPL-022** · Đặc tả API của app nội bộ · `DOC` `M` ⟵ HRP-032
  *Xong khi:* đầy đủ.

### 33.4 Bề mặt cho người viết lab

- [ ] **SPL-023** · Danh mục điểm gài lỗ hổng được · `SEC` `L` ⟵ SPL-016
  Mỗi điểm: lớp lỗ hổng phù hợp, cơ chế nào tắt, ảnh hưởng tới đâu.
  *Xong khi:* người viết lab chọn được chỗ bám mà không phải đọc code.

- [ ] **SPL-024** · Danh mục chỗ **không** được đụng · `SEC` `M` ⟵ SPL-023
  Lớp repository, kiểm tenant, cấp phát secret.
  *Xong khi:* danh sách rõ ràng, có lý do từng mục.

- [ ] **SPL-025** · Đặc tả cách lab ghi tín hiệu hoạt động · `DOC` `M` ⟵ HNT-011
  *Xong khi:* người viết lab biết gọi gì, khi nào.

- [ ] **SPL-026** · Đặc tả cách lab báo bước capstone · `DOC` `M` ⟵ CAP-019
  *Xong khi:* người viết lab biết gọi gì.

- [ ] **SPL-027** · Đặc tả cách lab lấy flag để tiết lộ · `DOC` `M` ⟵ FLG-022
  *Xong khi:* nêu rõ không được lưu, chỉ tính khi cần.

- [ ] **SPL-028** · So sánh bề mặt shop và app nội bộ · `DOC` `S` ⟵ SPL-024
  *Xong khi:* bảng một trang, chọn template nhanh.

### 33.5 Duy trì

- [ ] **SPL-029** · Quy tắc cập nhật đặc tả cùng PR · `PM` `S` ⟵ SPL-010
  *Xong khi:* nằm trong mẫu PR, người review kiểm.

- [ ] **SPL-030** · Rà soát đặc tả khớp hành vi thật · `QA` `M` ⟵ SPL-029
  *Xong khi:* đã rà một lượt, chỗ lệch đã sửa.

---

## 34 · Thiết kế thị giác — `VIS` (45 task)

> `SPEC-PORTAL.md` chốt nội dung và hành vi. Topic này làm ra thứ để nhìn và
> để task frontend chiếu vào.

### 34.1 Nghiên cứu và định hướng

- [ ] **VIS-001** · Thu thập tham chiếu từ nền tảng học tương tự · `DESIGN` `M`
  *Xong khi:* bảng tham chiếu có ít nhất mười nguồn, ghi rõ lấy gì từ đâu.

- [ ] **VIS-002** · Chốt ba từ mô tả hướng thị giác · `DESIGN` `S` ⟵ VIS-001
  *Xong khi:* ba từ, mỗi từ có phản nghĩa để biết tránh gì.

- [ ] **VIS-003** · Bảng tâm trạng · `DESIGN` `M` ⟵ VIS-002
  *Xong khi:* duyệt xong, dùng làm chuẩn cho mọi quyết định sau.

- [ ] **VIS-004** · Xác định ràng buộc: đọc lâu, mắt mỏi, phòng tối · `DESIGN` `S` ⟵ VIS-003
  Người học ngồi hàng giờ, nhiều người làm buổi tối.
  *Xong khi:* ràng buộc viết ra, ảnh hưởng tới màu và tương phản.

### 34.2 Hệ thống thị giác

- [ ] **VIS-005** · Thang màu cơ sở · `DESIGN` `M` ⟵ VIS-003
  *Xong khi:* mỗi màu đủ bậc, đặt tên theo vai trò.

- [ ] **VIS-006** · Bảng token chế độ sáng · `DESIGN` `M` ⟵ VIS-005
  *Xong khi:* đầy đủ, đạt chuẩn tương phản.

- [ ] **VIS-007** · Bảng token chế độ tối · `DESIGN` `M` ⟵ VIS-006
  *Xong khi:* cùng bộ tên, đạt chuẩn tương phản.

- [ ] **VIS-008** · Chọn font và kiểm dấu tiếng Việt · `DESIGN` `M` ⟵ VIS-003
  *Xong khi:* không vỡ dấu ở bất kỳ độ đậm nào.

- [ ] **VIS-009** · Thang chữ · `DESIGN` `S` ⟵ VIS-008
  *Xong khi:* không quá sáu cỡ, mỗi cỡ có chỗ dùng.

- [ ] **VIS-010** · Thang khoảng cách và bo góc · `DESIGN` `S` ⟵ VIS-009
  *Xong khi:* thang viết ra.

- [ ] **VIS-011** · Bộ biểu tượng · `DESIGN` `M` ⟵ VIS-010
  *Xong khi:* đủ cho mọi chỗ cần, cùng một phong cách.

- [ ] **VIS-012** · Quy tắc dùng màu mang nghĩa · `DESIGN` `S` ⟵ VIS-006
  Xanh là giải xong, đỏ là hỏng — nhưng không được chỉ dựa vào màu.
  *Xong khi:* mỗi trạng thái có thêm hình dạng hoặc chữ.

### 34.3 Màn hình portal

- [ ] **VIS-013** · Thiết kế `SCR-01` đăng nhập · `DESIGN` `M` ⟵ VIS-010
  *Xong khi:* đủ mọi trạng thái trong đặc tả.

- [ ] **VIS-014** · Thiết kế `SCR-02` màn hình chào · `DESIGN` `M` ⟵ VIS-013
  *Xong khi:* ba phần, cuộn được.

- [ ] **VIS-015** · Thiết kế `SCR-03` danh sách lab · `DESIGN` `L` ⟵ VIS-014
  Màn hình quan trọng nhất; người học nhìn nhiều nhất.
  *Xong khi:* đủ mọi trạng thái thẻ và trạng thái trang.

- [ ] **VIS-016** · Thiết kế thẻ lab ở mọi trạng thái · `DESIGN` `M` ⟵ VIS-015
  *Xong khi:* năm trạng thái phân biệt được không cần màu.

- [ ] **VIS-017** · Thiết kế `SCR-04` chi tiết lab chuyên đề · `DESIGN` `L` ⟵ VIS-015
  *Xong khi:* đủ khối instance, nộp flag, gợi ý.

- [ ] **VIS-018** · Thiết kế khối instance ở sáu trạng thái · `DESIGN` `M` ⟵ VIS-017
  *Xong khi:* đủ `none`, `pending`, `queued`, `ready`, hết hạn, thất bại.

- [ ] **VIS-019** · Thiết kế khối gợi ý năm mức · `DESIGN` `M` ⟵ VIS-017
  Mức khoá phải nói rõ còn thiếu gì mà không gây cảm giác bị chặn.
  *Xong khi:* mức mở và mức khoá đều rõ ràng.

- [ ] **VIS-020** · Thiết kế ô viết ghi chú · `DESIGN` `M` ⟵ VIS-019
  *Xong khi:* có đếm ký tự, có chữ gợi ý cấu trúc.

- [ ] **VIS-021** · Thiết kế `SCR-05` chi tiết lab capstone · `DESIGN` `M` ⟵ VIS-017
  *Xong khi:* không có dấu vết khu gợi ý, có đồng hồ bước.

- [ ] **VIS-022** · Thiết kế đồng hồ bước · `DESIGN` `M` ⟵ VIS-021
  Một con số, không thanh chia đoạn có nhãn.
  *Xong khi:* không lộ cấu trúc bài.

- [ ] **VIS-023** · Thiết kế `SCR-06` writeup · `DESIGN` `M` ⟵ VIS-017
  *Xong khi:* đọc dài không mỏi, có mục lục.

- [ ] **VIS-024** · Thiết kế `SCR-07` tiến độ cá nhân · `DESIGN` `L` ⟵ VIS-015
  *Xong khi:* đọc hiểu trong mười giây.

- [ ] **VIS-025** · Thiết kế `SCR-08` hồ sơ · `DESIGN` `M` ⟵ VIS-013
  *Xong khi:* đủ ba khối, xoá tài khoản đủ nghiêm túc.

- [ ] **VIS-026** · Thiết kế `SCR-09` nội quy · `DESIGN` `S` ⟵ VIS-014
  *Xong khi:* đọc được, nút đồng ý ở cuối.

- [ ] **VIS-027** · Thiết kế `SCR-10` tổng quan quản trị viên · `DESIGN` `L` ⟵ VIS-024
  *Xong khi:* bốn khối số liệu và ba danh sách.

- [ ] **VIS-028** · Thiết kế `SCR-11` chi tiết người học · `DESIGN` `M` ⟵ VIS-027
  *Xong khi:* bảng nhiều cột vẫn đọc được.

- [ ] **VIS-029** · Thiết kế `SCR-12` hàng chờ đáng ngờ · `DESIGN` `M` ⟵ VIS-027
  Ngôn ngữ và thị giác đều phải trung tính.
  *Xong khi:* không màu đỏ cảnh báo, không biểu tượng kết tội.

- [ ] **VIS-030** · Thiết kế `SCR-13` trạng thái lab · `DESIGN` `M` ⟵ VIS-027
  *Xong khi:* xanh đỏ rõ, sắp xếp được.

### 34.4 Trạng thái và thành phần

- [ ] **VIS-031** · Thiết kế trạng thái rỗng cho mọi danh sách · `DESIGN` `M` ⟵ VIS-024
  *Xong khi:* mỗi cái có chữ riêng, không dùng chung một câu.

- [ ] **VIS-032** · Thiết kế trạng thái tải · `DESIGN` `M` ⟵ VIS-031
  *Xong khi:* khung xương khớp hình dạng nội dung thật.

- [ ] **VIS-033** · Thiết kế trạng thái lỗi trong khối · `DESIGN` `S` ⟵ VIS-032
  *Xong khi:* có nút thử lại.

- [ ] **VIS-034** · Thiết kế trang 404, 500, bảo trì · `DESIGN` `M` ⟵ VIS-033
  *Xong khi:* đủ ba trang.

- [ ] **VIS-035** · Thiết kế hộp thoại và thông báo nổi · `DESIGN` `M` ⟵ VIS-010
  *Xong khi:* đủ các biến thể.

- [ ] **VIS-036** · Thiết kế thanh thông báo mất mạng · `DESIGN` `S` ⟵ VIS-035
  *Xong khi:* không che nội dung quan trọng.

### 34.5 Màn hình hẹp

- [ ] **VIS-037** · Thiết kế danh sách lab trên màn hình hẹp · `DESIGN` `M` ⟵ VIS-015
  *Xong khi:* một cột, bộ lọc cuộn ngang.

- [ ] **VIS-038** · Thiết kế chi tiết lab trên màn hình hẹp · `DESIGN` `M` ⟵ VIS-017
  Người học hay mở lab trên máy tính nhưng xem gợi ý trên điện thoại.
  *Xong khi:* khu gợi ý và ô nộp flag dùng được.

- [ ] **VIS-039** · Thiết kế khu quản trị viên trên màn hình hẹp · `DESIGN` `M` ⟵ VIS-027
  *Xong khi:* bảng cuộn ngang, tiêu đề cột dính.

- [ ] **VIS-040** · Thiết kế điều hướng trên màn hình hẹp · `DESIGN` `S` ⟵ VIS-037
  *Xong khi:* mở đóng được, không che nội dung.

### 34.6 Bàn giao và duy trì

- [ ] **VIS-041** · Bàn giao token cho frontend · `DESIGN` `M` ⟵ VIS-007
  *Xong khi:* frontend nhập thẳng vào mã, không phải đo lại từ ảnh.

- [ ] **VIS-042** · Bàn giao bộ biểu tượng · `DESIGN` `S` ⟵ VIS-011
  *Xong khi:* định dạng dùng được, kích thước chuẩn.

- [ ] **VIS-043** · Đối chiếu màn hình đã dựng với thiết kế · `DESIGN` `M` ⟵ DSN-054
  *Xong khi:* có danh sách chỗ lệch, mỗi chỗ có kết luận sửa hay chấp nhận.

- [ ] **VIS-044** · Kiểm tương phản toàn bộ thiết kế · `DESIGN` `M` ⟵ VIS-030
  *Xong khi:* không cặp màu nào dưới ngưỡng.

- [ ] **VIS-045** · Quy tắc cập nhật thiết kế khi đặc tả đổi · `PM` `S` ⟵ VIS-043
  *Xong khi:* quy tắc viết ra, nằm trong `CONVENTIONS.md`.

---

## 35 · Hợp đồng và dịch vụ nội bộ — `INT` (25 task)

> Ranh giới tin cậy nằm ở đây. Chốt kỹ trước khi viết orchestrator.

### 35.1 Nguyên tắc

- [ ] **INT-001** · Chốt nguyên tắc cho mọi lệnh gọi nội bộ · `SEC` `M`
  Chiều gọi, xác thực, cái gì được truyền, cái gì không bao giờ.
  *Xong khi:* nguyên tắc viết ra, duyệt xong.

- [ ] **INT-002** · Sơ đồ mọi lệnh gọi giữa các thành phần · `DOC` `M` ⟵ INT-001
  *Xong khi:* sơ đồ có mũi tên chiều gọi và ranh giới tin cậy.

- [ ] **INT-003** · Khẳng định không có chiều gọi ngược từ lab lên portal · `SEC` `M` ⟵ INT-002
  Trừ hai endpoint nội bộ có khoá, không gì khác.
  *Xong khi:* rà soát xong, danh sách ngoại lệ đóng.

- [ ] **INT-004** · Chốt cơ chế xác thực nội bộ · `SEC` `M` ⟵ INT-001
  *Xong khi:* khoá riêng từng cặp thành phần, khác nhau giữa môi trường.

- [ ] **INT-005** · Chốt cách xoay khoá nội bộ không gián đoạn · `SEC` `M` ⟵ INT-004
  *Xong khi:* quy trình viết ra, chấp nhận hai khoá cùng lúc trong thời gian chuyển.

### 35.2 Portal gọi app lab

- [ ] **INT-006** · Đặc tả cấp phát tenant · `DOC` `M` ⟵ TEN-023
  *Xong khi:* request, response, mã lỗi, hành vi khi gọi lại.

- [ ] **INT-007** · Đặc tả reset tenant · `DOC` `S` ⟵ TEN-032
  *Xong khi:* đầy đủ.

- [ ] **INT-008** · Đặc tả truyền `labSecret` · `SEC` `M` ⟵ FLG-021
  *Xong khi:* nêu rõ truyền một lần lúc khởi tạo, không lưu lại ở portal.

- [ ] **INT-009** · Khẳng định portal không truyền gì khác · `SEC` `M` ⟵ INT-008
  Không token người dùng, không credential Firebase, không `MASTER_SECRET`.
  *Xong khi:* rà soát xong, có test kiểm biến môi trường container.

### 35.3 App lab gọi portal

- [ ] **INT-010** · Đặc tả báo tín hiệu hoạt động · `DOC` `M` ⟵ HNT-011
  *Xong khi:* request, giới hạn tần suất, hành vi khi gửi dồn.

- [ ] **INT-011** · Đặc tả báo bước capstone · `DOC` `M` ⟵ CAP-019
  *Xong khi:* request, hành vi khi báo trùng.

- [ ] **INT-012** · Portal kiểm tra đầu vào từ lab như mọi đầu vào khác · `SEC` `M` ⟵ SEC-031
  Lab là thứ được thiết kế để bị chiếm — không tin dữ liệu từ đó.
  *Xong khi:* có test gửi dữ liệu bẩn từ phía lab.

- [ ] **INT-013** · Giới hạn tần suất cho endpoint nội bộ · `SEC` `M` ⟵ INT-010
  *Xong khi:* lab bị chiếm không làm ngập portal được.

- [ ] **INT-014** · Lab không ghi được tiến độ trực tiếp · `SEC` `M` ⟵ INT-012
  Chỉ báo tín hiệu; portal tự quyết định ghi gì.
  *Xong khi:* rà soát xong, không endpoint nội bộ nào ghi thẳng `progress`.

### 35.4 Portal gọi orchestrator

- [ ] **INT-015** · Đặc tả dựng instance · `DOC` `M` ⟵ ORC-010
  *Xong khi:* request, response ba trạng thái, mã lỗi.

- [ ] **INT-016** · Đặc tả tra trạng thái instance · `DOC` `S` ⟵ ORC-007
  *Xong khi:* đầy đủ.

- [ ] **INT-017** · Đặc tả huỷ instance · `DOC` `S` ⟵ ORC-023
  *Xong khi:* đầy đủ.

- [ ] **INT-018** · Đặc tả gia hạn instance · `DOC` `S` ⟵ ORC-021
  *Xong khi:* đầy đủ, nêu rõ trần gia hạn.

- [ ] **INT-019** · Đặc tả orchestrator báo ngược trạng thái · `DOC` `M` ⟵ ORC-028
  *Xong khi:* đầy đủ.

### 35.5 Orchestrator gọi lab và bot

- [ ] **INT-020** · Đặc tả biến môi trường truyền vào container · `DOC` `M` ⟵ ORC-013
  *Xong khi:* danh sách đóng, mỗi biến có lý do.

- [ ] **INT-021** · Đặc tả gọi Admin Bot · `DOC` `M` ⟵ BOT-006
  *Xong khi:* request, danh sách URL cho phép, giới hạn.

- [ ] **INT-022** · Đặc tả service phụ dựng cùng instance · `DOC` `M` ⟵ ORC-015
  *Xong khi:* khai báo trong `lab.yaml` thế nào, dựng ra sao.

### 35.6 Kiểm chứng

- [ ] **INT-023** · Test: gọi mọi endpoint nội bộ không khoá · `SEC` `M` ⟵ INT-004
  *Xong khi:* đều trả 401.

- [ ] **INT-024** · Test: gọi endpoint nội bộ từ container lab · `SEC` `M` ⟵ ISO-024
  *Xong khi:* thất bại ở tầng mạng, không chỉ ở tầng ứng dụng.

- [ ] **INT-025** · Test: endpoint nội bộ không tiếp cận được từ internet · `SEC` `M` ⟵ ORC-005
  *Xong khi:* quét từ ngoài không thấy.

---

# Tổng kết toàn bộ

| # | Topic | Mã | Task |
| --- | --- | --- | --- |
| 01 | Repo, chuẩn code, công cụ | `REP` | 55 |
| 02 | Hạ tầng và triển khai | `INF` | 70 |
| 03 | Xác thực và phân quyền | `AUT` | 60 |
| 04 | Mô hình dữ liệu và rules | `DAT` | 55 |
| 05 | API phía server | `API` | 60 |
| 06 | Hệ thống thiết kế và khung UI | `DSN` | 60 |
| 07 | Các trang của portal | `PAG` | 75 |
| 08 | Hệ thống flag | `FLG` | 45 |
| 09 | Hệ thống gợi ý | `HNT` | 50 |
| 10 | Hợp đồng lab | `CON` | 45 |
| 11 | Bộ kiểm lab tự động | `VER` | 50 |
| 12 | Template shop — nền | `SHP` | 60 |
| 13 | Mô hình tenant | `TEN` | 50 |
| 14 | Theme và bộ mặt | `THM` | 35 |
| 15 | Module nghiệp vụ | `MOD` | 55 |
| 16 | Nội dung lab chương 1 | `L01` | 60 |
| 17 | Capstone | `CAP` | 45 |
| 18 | Orchestrator | `ORC` | 60 |
| 19 | Container và cách ly | `ISO` | 60 |
| 20 | Admin Bot | `BOT` | 35 |
| 21 | Template nội bộ | `HRP` | 45 |
| 22 | Nội dung lab chương 2–5 | `LAB` | 227 |
| 23 | Khu quản trị viên | `ADM` | 50 |
| 24 | Chống gian lận | `CHT` | 40 |
| 25 | Kiểm thử | `QAT` | 60 |
| 26 | CI/CD | `CID` | 45 |
| 27 | Quan sát và vận hành | `OBS` | 50 |
| 28 | Bảo mật nền tảng | `SEC` | 60 |
| 29 | Tài liệu | `DOC` | 45 |
| 30 | Quy trình nhóm | `TEA` | 40 |
| 31 | Pháp lý, riêng tư, nội quy | `LEG` | 35 |
| 32 | Trải nghiệm người học | `UXP` | 50 |
| 33 | Đặc tả app lab | `SPL` | 30 |
| 34 | Thiết kế thị giác | `VIS` | 45 |
| 35 | Hợp đồng và dịch vụ nội bộ | `INT` | 25 |

**Tổng: 1 932 task trên 35 topic.**

## Cái này đã đủ chưa

Đủ ở nghĩa: mọi hạng mục đã biết đều đã được liệt kê và chẻ tới mức giao được.

Chưa đủ ở nghĩa: **việc phát sinh không liệt kê trước được.** Sửa lỗi, làm lại
sau khi dạy thử, việc nảy ra khi bắt tay vào. Thường thêm 15–25%, tức khoảng
2 200–2 400 task ở trạng thái cuối.

Đừng tạo sẵn task cho phần phát sinh đó. Để nó là một khoản dự phòng khi lập
lịch, và tạo thẻ khi việc thật sự xuất hiện. Backlog đầy thẻ phỏng đoán là
backlog không ai tin.

## Chia theo người

Đội hình ba người: bạn làm bảo mật và thiết kế lab, một full-stack, một
DevOps kiêm backend.

| Người | Topic | Task |
| --- | --- | --- |
| **Bảo mật & thiết kế lab** | `TEN` `ISO` `SEC` `FLG` `CHT` `CON` `VER` `L01` `CAP` `LAB` `SPL` `INT` `LEG` `TEA` | 812 |
| **Full-stack** | `DSN` `PAG` `UXP` `ADM` `SHP` `THM` `MOD` `HRP` `VIS` | 475 |
| **DevOps & Backend** | `REP` `INF` `AUT` `DAT` `API` `HNT` `ORC` `BOT` `CID` `OBS` `QAT` | 600 |

`DOC` chia đều — ai giữ topic nào viết tài liệu topic đó.

Bảng này lệch nặng về phía bảo mật, và đó là sự thật của dự án chứ không phải
lỗi chia việc: nội dung lab chiếm 332 task, và nội dung lab là sản phẩm. Hai
cách giảm tải, chọn một:

- **Tách người viết nội dung.** `LAB` và `L01` phần gợi ý, writeup, tài liệu
  nguyên lý — khoảng 120 task — giao được cho người hiểu bảo mật ở mức khá,
  không cần mức thiết kế được đề bài.
- **Giãn lộ trình.** Làm xong chương 1 và 2, dừng lại dùng thật một học kỳ,
  rồi mới làm chương 3 trở đi.

Nếu không chọn cách nào, người giữ bảo mật sẽ là đường găng của toàn dự án và
mọi chậm trễ đều quy về đó.

## Ước lượng

Quy đổi thô: `XS` 0,5 điểm · `S` 1 · `M` 3 · `L` 8.

Đừng cộng điểm rồi chia thành ngày công ngay. Chạy hai tuần thật, đo xem nhóm
làm được bao nhiêu điểm, rồi mới dùng con số đó để lập lịch. Mọi ước lượng
trước khi có số thật đều là đoán.

## Thứ tự thực thi

File này chia theo **việc**. Thứ tự làm nằm ở `TASKS.md` — năm giai đoạn, mỗi
giai đoạn một cửa. Đừng bắt đầu topic 18 và 19 trước khi qua cửa giai đoạn 2,
và đừng bắt đầu mục 22.2 trước khi toàn bộ kiểm cách ly xanh.

## Topic không chia nhỏ được

`TEN` và `ISO` để một người giữ, mọi PR hai người duyệt. Lỗi ở hai chỗ này có
hậu quả toàn hệ thống chứ không gọn trong một lab.

## Trước khi nhận task đầu tiên

Đọc `CONVENTIONS.md`, và mục 1 của `TASKS.md` — mười hai nguyên tắc bất biến.
