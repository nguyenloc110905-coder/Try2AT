# TASKS.md — Nền tảng thực hành bảo mật web

> Tên dự án: **Try2AT** (đã chốt, xem QĐ PLN-001 trong `docs/04-DECISIONS.md`).
>
> File này là nguồn sự thật về **việc phải làm**. Bản thiết kế (lý do đằng sau
> các quyết định) nằm ở tài liệu thiết kế v2 — file này không lặp lại lý do, chỉ
> nêu việc và điều kiện nghiệm thu.

---

## 0. Cách đọc file này

**Đọc mục 1 và mục 2 trước khi làm bất kỳ task nào.** Mục 1 là các nguyên tắc
không được vi phạm; một pull request vi phạm chúng bị từ chối kể cả khi task
đã xong.

Mỗi task có dạng:

```
### P0-04 · Xác thực
Phụ thuộc: P0-03
Mô tả: ...
Xong khi:
- [ ] điều kiện kiểm chứng được
```

Quy ước:

- `P0`…`P4` — giai đoạn. `X` — việc xuyên suốt, làm dần trong mọi giai đoạn.
- "Xong khi" là điều kiện **kiểm chứng được**, không phải cảm giác. Nếu không
  chạy được một lệnh hay bấm được một nút để xác nhận, điều kiện đó viết sai.
- Không sang giai đoạn sau khi chưa qua **Cửa** của giai đoạn hiện tại.
- Thứ tự task trong một giai đoạn là thứ tự đề nghị, trừ khi có `Phụ thuộc`.

---

## 1. Nguyên tắc bất biến

Mười hai điều dưới đây áp dụng cho mọi dòng code trong dự án. Chúng là lý do
tồn tại của phần lớn task phía dưới.

1. **Client không bao giờ ghi dữ liệu tiến độ.** Mọi thay đổi với `progress`,
   `submissions`, `hint_notes` đi qua server dùng Admin SDK. Security rules
   của các collection này là `allow write: if false`.
2. **Vai trò nằm trong custom claims, không nằm trong Firestore.** Không có
   field `role` nào mà client ghi được.
3. **`MASTER_SECRET` chỉ tồn tại ở server của portal.** Không có trong bundle
   client, không có trong container lab, không có trong repo.
4. **App của lab chỉ nhận `labSecret` của chính nó**, suy ra từ
   `MASTER_SECRET`. Rò một lab không kéo theo lab khác.
5. **Flag không bao giờ được lưu.** Tính khi cần từ `labSecret` và uid đã xác
   thực. Không bảng flag, không cột flag, không cache flag.
6. **Ranh giới tenant là cứng.** Mọi truy vấn trong app lab đi qua một lớp bắt
   buộc filter `tenant_id`, lấy từ phiên đã xác thực, không bao giờ từ tham số
   request. Không lỗ hổng nào của bài được thiết kế để vượt lớp này.
7. **Container lab không bao giờ thấy `docker.sock`.** Không ngoại lệ, không
   "tạm thời để debug".
8. **Container lab không thấy Postgres, orchestrator API, mạng nội bộ VPS,
   metadata endpoint, hay instance của người khác.**
9. **Mỗi lab một origin riêng.** Subdomain riêng cho từng lab. Lab dùng chung
   origin làm hỏng toàn bộ chương client-side.
10. **Mỗi lab chỉ tắt đúng một cơ chế bảo vệ**, đúng chỗ bài muốn kiểm tra.
    Phần còn lại dùng ORM, auto-escaping và phân quyền chuẩn.
11. **Mọi lab phải có `verify.intended` và `verify.negative`.** Lab không có
    cả hai không được merge.
12. **Không bảng xếp hạng, không đăng ký công khai.** Đây là quyết định sản
    phẩm, không phải việc hoãn lại.

---

## 2. Kiến trúc chốt

```
Người học
   │
   ├── portal.<domain>          Firebase Hosting + Next.js
   │      Firebase Auth · Firestore · server routes (Admin SDK)
   │      Giữ MASTER_SECRET, xác nhận flag, lưu tiến độ
   │
   └── <lab-id>.labs.<domain>   VPS riêng + Caddy + Docker
          Class A: một container dài hạn, multi-tenant
          Class B: container mỗi phiên, TTL ngắn (giai đoạn 3)
```

Chiều gọi chính qua ranh giới là **portal → lab** (cấp tenant, dựng container).
Lab và orchestrator chỉ được gọi **ngược** vào đúng ba endpoint nội bộ `EP-24`,
`EP-25`, `EP-26` (`SPEC-PORTAL.md` 3.5), bằng khoá riêng mỗi lab suy từ `labSecret`
(QĐ PLN-002). Lab không có credential Firebase nào của portal.

Ngôn ngữ: TypeScript từ đầu đến cuối. Không thêm Python chỉ để gọi Docker.

| Thành phần | Công nghệ | Chạy ở đâu |
| --- | --- | --- |
| Portal | Next.js (App Router), TypeScript | Firebase Hosting |
| Dữ liệu portal | Firestore | Firebase |
| Xác thực | Firebase Auth + custom claims | Firebase |
| App lab | Node/TS, server-rendered, template engine | VPS |
| Orchestrator | Node/TS + dockerode | VPS |
| Reverse proxy | Caddy (TLS tự động, wildcard) | VPS |
| CI | GitHub Actions | GitHub |

---

## 3. Giai đoạn 0 — Nền móng portal

Mục tiêu: một web bình thường, chạy thật, deploy được, **chưa có lab nào**.
Kết thúc giai đoạn này là bộ xương hoàn chỉnh; mọi lab sau chỉ là nội dung.

### P0-01 · Khởi tạo repo và chuẩn dự án
Phụ thuộc: không

Monorepo: `apps/portal`, `apps/lab-shop` (để rỗng), `packages/lab-contract`,
`labs/`, `infra/`. TypeScript `strict: true`. ESLint + Prettier. Pre-commit
hook chạy lint và typecheck.

Xong khi:
- [ ] Clone mới, cài phụ thuộc, chạy dev thành công theo đúng README
- [ ] `typecheck` và `lint` xanh, không có `any` ngầm
- [ ] `.env.example` đủ mọi biến; `.env*` nằm trong `.gitignore`
- [ ] Không có secret nào trong lịch sử git (kiểm bằng một lượt quét)

### P0-02 · Đường ống deploy
Phụ thuộc: P0-01

Làm ngay khi repo còn rỗng. Dựng lúc chưa có gì dễ hơn lúc đã có đồ.

Xong khi:
- [ ] Đẩy lên nhánh chính → tự động lên live, không thao tác tay
- [ ] Pull request có bản xem trước riêng, URL khác live
- [ ] Deploy hỏng thì CI đỏ và không lên live
- [ ] Có hướng dẫn quay về bản trước trong README

### P0-03 · Môi trường dev và prod
Phụ thuộc: P0-01

Hai Firebase project tách biệt. Service account **chỉ** dùng ở server, nạp qua
biến môi trường của nền tảng, không commit.

Xong khi:
- [ ] Đổi môi trường bằng biến, không sửa một dòng code nào
- [ ] Dev không bao giờ ghi vào dữ liệu prod — xác nhận bằng một lần thử
- [ ] Firebase emulator chạy được cục bộ cho Auth và Firestore

### P0-04 · Xác thực
Phụ thuộc: P0-03

Firebase Auth. Hai phương thức, đều chỉ qua lời mời: email + mật khẩu, và đăng nhập
Google/Facebook (QĐ PLN-001). Không đăng ký công khai. API xác thực bằng Firebase ID
token qua `Authorization: Bearer`.

Xong khi:
- [ ] Đăng nhập, đăng xuất, giữ phiên qua lần tải lại trang
- [ ] Mọi server route gọi `verifyIdToken` trước khi làm gì khác
- [ ] Gọi API không kèm token → 401, có kèm token hỏng → 401
- [ ] Middleware chuyển hướng trang cần đăng nhập về `/login`
- [ ] Có helper `requireUser()` dùng chung, không lặp code xác thực

### P0-05 · Vai trò bằng custom claims
Phụ thuộc: P0-04

Hai vai trò: `student`, `admin`. Đặt bằng Admin SDK qua script CLI.

Xong khi:
- [ ] Script CLI đặt và gỡ được claim cho một uid
- [ ] `/admin` trả 403 với tài khoản `student`, kể cả khi gọi API trực tiếp
- [ ] Không có field `role` nào trong Firestore mà client ghi được
- [ ] Có test: client thử ghi claim hoặc role → bị từ chối

### P0-06 · Mô hình dữ liệu và security rules
Phụ thuộc: P0-03

Sáu collection (xem Phụ lục A). Rules: client chỉ đọc, và chỉ đọc phần của
mình. Mọi ghi qua server.

Xong khi:
- [ ] Rules viết xong và deploy được bằng lệnh, không sửa tay trong console
- [ ] Bộ test rules chạy trên emulator, có đủ các case:
  - client ghi `progress` của mình → denied
  - client ghi `progress` của người khác → denied
  - client đọc `progress` của người khác → denied
  - client ghi `labs` → denied
  - client đọc `submissions` của người khác → denied
- [ ] Test rules chạy trong CI

### P0-07 · Lớp truy cập dữ liệu phía server
Phụ thuộc: P0-06

Admin SDK khởi tạo một lần, nằm trong module chỉ server. Mọi ghi đi qua lớp
này, không rải `adminDb` khắp nơi.

Xong khi:
- [ ] Admin SDK không bao giờ lọt vào bundle client — có kiểm tra tự động
- [ ] Mọi hàm ghi nhận uid đã xác thực làm tham số, không tự đọc từ request
- [ ] Có một chỗ duy nhất định nghĩa tên collection

### P0-08 · Khung giao diện
Phụ thuộc: P0-04

Layout chung, điều hướng, trạng thái đăng nhập, trạng thái rỗng, trạng thái
đang tải, trang 404 và 500.

Xong khi:
- [ ] Năm trang đều có khung và chạy trên màn hình hẹp
- [ ] Có trạng thái rỗng tử tế cho mọi danh sách
- [ ] Lỗi mạng hiện thông báo, không trắng trang

### P0-09 · Trang danh sách lab
Phụ thuộc: P0-08, P0-06

Nhóm theo chương. Lab chưa mở khoá hiện mờ. Lab `capstone` không hiện tags.

Xong khi:
- [ ] Đọc từ `labs`, không hardcode trong component
- [ ] Hiện trạng thái mỗi lab theo `progress` của người đang đăng nhập
- [ ] Lab `published: false` không hiện với `student`, có hiện với `admin`

### P0-10 · Trang chi tiết lab
Phụ thuộc: P0-09

Dựng **đủ chỗ** cho ô nộp flag và khu gợi ý ngay từ giờ, kể cả khi chưa chạy.
Chừa sẵn chỗ rẻ hơn sửa layout sau.

Xong khi:
- [ ] Có khu mô tả, nút mở lab, ô nộp flag, khu gợi ý
- [ ] Chế độ `capstone` ẩn tags và ẩn toàn bộ khu gợi ý
- [ ] Nút mở lab hiện URL instance khi đã có (giai đoạn này để placeholder)

### P0-11 · Trang tiến độ cá nhân
Phụ thuộc: P0-09

Xong khi:
- [ ] Liệt kê lab đã giải, đang làm, chưa mở
- [ ] Hiện mức gợi ý đã dùng cho từng lab
- [ ] Chỉ đọc dữ liệu của chính mình, kiểm chứng bằng test rules

### P0-12 · Trang quản trị
Phụ thuộc: P0-05

Xong khi:
- [ ] Danh sách người học và tiến độ từng người
- [ ] Hàng chờ các lần nộp đáng ngờ (nộp flag của người khác)
- [ ] Xem được ghi chú "đã thử gì" mức L3 của từng người
- [ ] Mời tài khoản mới và đặt vai trò

### P0-13 · Định dạng `lab.yaml` và bộ nạp
Phụ thuộc: P0-06

**Đóng băng định dạng ở đây.** Sửa sau khi đã có mười lab rất đau. Schema viết
bằng zod trong `packages/lab-contract`. Script đồng bộ `labs/*/lab.yaml` lên
Firestore khi deploy.

Xong khi:
- [ ] Schema từ chối file thiếu trường bắt buộc, kèm thông báo rõ ràng
- [ ] Thêm một thư mục lab mới → deploy → portal hiện lab, **không sửa code
      portal**
- [ ] Xoá một lab khỏi repo → lab biến khỏi portal, tiến độ cũ không mất
- [ ] Định dạng có tài liệu riêng với một ví dụ đầy đủ

### P0-14 · Flag HMAC phân tầng
Phụ thuộc: P0-03

```
labSecret(labId)      = hmac(MASTER_SECRET, 'lab:' + labId)
flag(labId, uid)      = 'FLAG{' + hmac(labSecret(labId), 'flag:' + uid)[0..20] + '}'
```

Xong khi:
- [ ] Unit test với vector cố định, kết quả không đổi giữa các lần chạy
- [ ] Hai uid khác nhau trên cùng lab → hai flag khác nhau
- [ ] Quét bundle client không thấy `MASTER_SECRET` — kiểm tra tự động trong CI
- [ ] Hàm này không tồn tại ở phía client, kể cả dạng import chết

### P0-15 · Endpoint nộp flag
Phụ thuộc: P0-14, P0-07

Xong khi:
- [ ] So sánh dùng hàm chống đo thời gian, không dùng `===` trên chuỗi
- [ ] Giới hạn 10 lần mỗi 5 phút mỗi lab mỗi người → vượt thì 429
- [ ] Mọi lần nộp ghi vào `submissions` kèm đúng/sai, thời điểm. Giá trị: nộp sai
      thường chỉ lưu băm có khoá và độ dài; nộp đúng không lưu giá trị; flag của người
      khác lưu nguyên giá trị kèm `belongsToUid` (QĐ PLN-003)
- [ ] Nộp đúng → `progress` thành `solved`, có `solvedAt`
- [ ] Nộp flag thuộc về người khác → đánh dấu `suspicious`, **không** báo đúng,
      **không** tự động phạt, đẩy vào hàng chờ cho `admin`
- [ ] Nộp lại flag đã giải → không ghi trùng, không đổi `solvedAt`

### P0-16 · Lab giả chạy hết vòng
Phụ thuộc: P0-13, P0-15, P0-10

Một trang duy nhất hiện flag của người đang đăng nhập. Không có lỗ hổng nào.
Mục đích là chạy thử toàn bộ vòng lặp.

Xong khi:
- [ ] Mở lab → thấy flag → nộp → portal báo đúng → `/me` cập nhật
- [ ] Người khác đăng nhập thấy flag khác, và nộp flag của mình vẫn đúng
- [ ] Lấy flag của tài khoản A đem nộp ở tài khoản B → sai và bị đánh dấu

### P0-17 · Khung thang gợi ý
Phụ thuộc: P0-13, P0-10

Cấu trúc trước, nội dung sau. `hints.md` năm mức, kèm điều kiện mở (xem Phụ
lục A).

Xong khi:
- [ ] L0 và L1 luôn mở
- [ ] L2 khoá tới khi đủ 30 phút hoạt động hoặc 5 lần nộp sai
- [ ] L4 khoá tới khi giải xong hoặc 7 ngày kể từ lần mở lab đầu
- [ ] Mỗi lần mở một mức đều ghi log kèm thời điểm
- [ ] Điều kiện kiểm ở **server**, không chỉ ẩn trên giao diện — có test gọi
      thẳng API để xác nhận

### P0-18 · Ghi chú "đã thử gì" cho mức L3
Phụ thuộc: P0-17

Xong khi:
- [ ] Ghi chú chưa đủ 120 ký tự (sau khi bỏ khoảng trắng thừa) thì không mở được L3, kiểm ở server
- [ ] Ghi chú lưu lại và hiện ở `/admin`
- [ ] Người học xem lại được ghi chú của chính mình

### 🚪 Cửa giai đoạn 0

- [ ] P0-16 chạy trọn vẹn trên môi trường live, không phải cục bộ
- [ ] Toàn bộ test rules xanh trong CI
- [ ] Không có cảnh báo secret nào trong CI

---

## 4. Giai đoạn 1 — Template shop và bốn lab Class A

### P1-01 · Hạ tầng VPS
Phụ thuộc: Cửa G0

Docker Compose + Caddy + wildcard DNS `*.labs.<domain>`.

Xong khi:
- [ ] `https://<bất kỳ>.labs.<domain>` lên đúng container, TLS hợp lệ
- [ ] Toàn bộ cấu hình nằm trong `infra/`, không có thao tác tay nào không ghi lại
- [ ] Dựng lại máy từ đầu theo runbook mất dưới một giờ
- [ ] Container chạy bằng user thường, không `--privileged`

### P1-02 · Khung app shop
Phụ thuộc: P1-01

Server-rendered, Node/TS, template engine. Chức năng: đăng nhập, vai trò, sản
phẩm, giỏ hàng, đơn hàng, mã giảm giá, bình luận, ảnh đánh giá, thanh toán giả
lập, khu quản trị, REST + GraphQL.

Xong khi:
- [ ] Dùng được như một web bán hàng bình thường, không có lỗ hổng cố ý nào
- [ ] Phân quyền chuẩn ở mọi nơi — đây là nền để từng lab tắt đúng một chỗ
- [ ] Chạy trong container với rootfs read-only và user thường

### P1-03 · Mô hình tenant
Phụ thuộc: P1-02

**Task rủi ro nhất của cả dự án.** Mọi bảng có `tenant_id`. Một lớp repository
bắt buộc filter, lấy tenant từ phiên đã xác thực.

Xong khi:
- [ ] Không có đường nào truy vấn vòng qua lớp này — kiểm bằng lint rule hoặc
      bằng việc không export client DB thô
- [ ] Test: user tenant A đọc bản ghi tenant B theo id → không thấy
- [ ] Test: mọi trạng thái dùng chung đều theo tenant — tồn kho, mã giảm giá
      dùng một lần, số thứ tự đơn hàng, giỏ hàng, phiên
- [ ] Test này chạy cho **mọi** lab Class A, không phải từng lab tự viết

### P1-04 · Cấp phát tenant từ portal
Phụ thuộc: P1-03, P0-13

Portal gọi API nội bộ của lab bằng khoá riêng, truyền uid và `labSecret`.

Xong khi:
- [ ] Mở lab lần đầu → tenant được tạo và seed, URL trả về portal
- [ ] Gọi API cấp phát không có khoá → 401
- [ ] Khoá nội bộ khác nhau giữa dev và prod
- [ ] Lab không nhận và không cần bất kỳ credential Firebase nào

### P1-05 · Dàn user giả lập trong tenant
Phụ thuộc: P1-04

Mỗi tenant seed sẵn: một nạn nhân, một quản trị, vài user thường, kèm dữ liệu
nghiệp vụ.

Xong khi:
- [ ] Người học nhận một tài khoản thường và biết thông tin đăng nhập của nó
- [ ] Các user giả lập có dữ liệu trông thật, không phải `test1`, `test2`
- [ ] Id của bản ghi nạn nhân suy từ `labSecret` + uid, khác nhau mỗi người

### P1-06 · Seed lại và reset
Phụ thuộc: P1-05

Xong khi:
- [ ] Nút "reset lab của tôi" xoá dữ liệu tenant và seed lại, tính bằng giây
- [ ] Reset không chạm dữ liệu tenant khác
- [ ] Reset không xoá tiến độ đã ghi ở portal

### P1-07 · Theme
Phụ thuộc: P1-02

Một theme = file token màu, font, logo, tên thương hiệu + một bộ dữ liệu mẫu.

Xong khi:
- [ ] Đổi `theme` trong `lab.yaml` → giao diện và dữ liệu đổi, code không đổi
- [ ] Có ít nhất hai theme khác nhau rõ rệt

### P1-08 · Module nghiệp vụ bật tắt
Phụ thuộc: P1-02

Bốn module: duyệt đơn nhiều cấp; ví nội bộ và điểm thưởng; nhiều gian hàng;
đại lý nhập hàng theo hạn mức.

Xong khi:
- [ ] Bật tắt bằng `lab.yaml`, không sửa code
- [ ] Mỗi module có luồng nghiệp vụ đầy đủ, dùng được, không phải vỏ
- [ ] Bật hai module cùng lúc không vỡ

### P1-09 … P1-12 · Bốn lab chương 1
Phụ thuộc: P1-08, P1-06

| Task | Lab | Lớp lỗ hổng | Module bật |
| --- | --- | --- | --- |
| P1-09 | Xem đơn hàng của người khác | IDOR tầng đối tượng | không |
| P1-10 | Tự nâng vai trò khi cập nhật hồ sơ | Mass assignment | Nhiều gian hàng |
| P1-11 | Vào khu quản trị không qua điều hướng | Broken access control dọc | Duyệt đơn nhiều cấp |
| P1-12 | Lấy hàng không qua bước thanh toán | Bypass luồng nghiệp vụ | Ví nội bộ |

Mỗi lab xong khi:
- [ ] Chỉ tắt đúng một cơ chế bảo vệ, đúng chỗ bài kiểm tra
- [ ] `verify.intended` lấy được flag bằng script
- [ ] `verify.negative` xanh (xem P1-13)
- [ ] `hints.md` đủ năm mức, L3 **không** chứa payload sẵn
- [ ] Tài liệu nguyên lý L0 viết xong
- [ ] Flag không nằm trong HTML, response, hay seed ở trạng thái ban đầu

### P1-13 · Bộ kiểm lab và CI
Phụ thuộc: P1-09

`verify.negative` bắt buộc khẳng định:
- khách chưa đăng nhập không lấy được flag
- flag không xuất hiện ở trạng thái ban đầu trong bất kỳ response nào
- user của tenant khác không đọc được gì của tenant này
- tài khoản thường không lấy được flag nếu không khai thác

Xong khi:
- [ ] Chạy toàn bộ trên mọi pull request
- [ ] Chạy theo lịch một lần mỗi tuần
- [ ] Lab fail → tự động ẩn khỏi portal, không để người học mò bài đã hỏng
- [ ] Lab fail → có cảnh báo gửi tới người vận hành

### P1-14 · Nội dung gợi ý cho bốn lab
Phụ thuộc: P1-12

Xong khi:
- [ ] L0 giải thích nguyên lý mà không nhắc tới bài cụ thể
- [ ] L1 chỉ vùng chức năng, không chỉ lỗ hổng
- [ ] L2 là một câu hỏi dẫn, không phải một câu trả lời
- [ ] L3 nêu tên kỹ thuật và một đường dẫn ngoài, không nêu cách làm
- [ ] L4 là writeup đầy đủ

### 🚪 Cửa giai đoạn 1

- [ ] Bốn lab xanh trong CI
- [ ] **Một người ngoài giải được ít nhất hai bài** mà không hỏi tác giả
- [ ] Test cách ly tenant chạy cho cả bốn lab và xanh

---

## 5. Giai đoạn 2 — Capstone chương 1

### P2-01 · Thiết kế chuỗi ba bước
Phụ thuộc: Cửa G1

Ba bước, mỗi bước là một lớp lỗ hổng đã học trong chương. Bước sau cần kết quả
của bước trước.

Xong khi:
- [ ] Không bước nào bỏ qua được — kiểm bằng `verify.negative`
- [ ] Flag không lấy được bằng bất kỳ đường nào ngoài chuỗi dự kiến
- [ ] Giá trị trung gian của mỗi bước suy từ `labSecret` + uid

### P2-02 · Phát hiện bước ở phía server
Phụ thuộc: P2-01

Xong khi:
- [ ] Mỗi bước được ghi nhận khi người học thực sự đạt, không phải khi ghé trang
- [ ] Không giả mạo được từ client
- [ ] Ghi nhận một lần, không đếm trùng

### P2-03 · Đồng hồ bước trên portal
Phụ thuộc: P2-02

Hiện duy nhất một con số: "đã đạt 2 trong 3 bước".

Xong khi:
- [ ] Không lộ bước còn lại là gì, kể cả trong response API
- [ ] Không có tên bước, mô tả bước, hay thứ tự bước trong bất kỳ payload nào

### P2-04 · Chế độ capstone
Phụ thuộc: P2-03

Xong khi:
- [ ] Ẩn tags, ẩn toàn bộ gợi ý kể cả L1
- [ ] Ẩn ở server, không chỉ ẩn trên giao diện
- [ ] L4 vẫn mở sau khi giải xong

### P2-05 · Theme và biến thể bổ sung
Phụ thuộc: Cửa G1

Xong khi:
- [ ] Tổng cộng ít nhất bốn theme
- [ ] Mỗi lab trong chương dùng một tổ hợp module khác nhau

### P2-06 · Dạy thử
Phụ thuộc: P2-04

Xong khi:
- [ ] Ít nhất ba người ngoài làm hết chương
- [ ] Đọc toàn bộ ghi chú L3 và ghi lại chỗ nào gây hiểu sai
- [ ] Sửa đề bài theo những gì đọc được, không theo cảm giác

### 🚪 Cửa giai đoạn 2

- [ ] **Một người ngoài giải xong capstone mà không hỏi gì**
- [ ] Không ai giải được bằng đường ngoài chuỗi dự kiến

---

## 6. Giai đoạn 3 — Orchestrator và lab Class B

> Đây là lần đầu dự án cấp khả năng thực thi code cho người học. Mục 1 nguyên
> tắc 7 và 8 là điều kiện để giai đoạn này được phép tồn tại.

### P3-01 · Dịch vụ orchestrator
Phụ thuộc: Cửa G2

Node/TS + dockerode. Portal gọi, orchestrator dựng.

Xong khi:
- [ ] API nội bộ có xác thực, không mở ra internet
- [ ] Chạy trên VPS, không nằm cùng network với container lab
- [ ] Mọi thao tác dựng và huỷ đều ghi log

### P3-02 · Vòng đời instance
Phụ thuộc: P3-01

Xong khi:
- [ ] TTL 45 phút, có tiến trình dọn định kỳ
- [ ] Giới hạn số instance song song, phần vượt vào hàng đợi
- [ ] Người học thấy vị trí trong hàng đợi và thời gian còn lại của instance
- [ ] Container mồ côi được dọn sau khi orchestrator khởi động lại
- [ ] Thử tải: dựng và huỷ 50 instance liên tiếp, không rò container nào

### P3-03 · Khung cứng container
Phụ thuộc: P3-01

Xong khi:
- [ ] `cap_drop: ALL`, `no-new-privileges`, `read_only: true` + tmpfs cho `/tmp`
- [ ] `pids_limit`, `mem_limit`, `cpus` đều đặt
- [ ] Chạy bằng user thường, không `--privileged`
- [ ] Test tự động khẳng định `docker.sock` không tồn tại trong container
- [ ] Một vòng lặp vô tận trong lab không làm chậm máy chủ — kiểm bằng thử thật

### P3-04 · Cách ly mạng
Phụ thuộc: P3-03

Xong khi:
- [ ] Network riêng cho từng instance
- [ ] Chặn toàn bộ egress bằng luật firewall ở **mức host**, không tin cấu hình
      trong container
- [ ] Test: từ trong container, thử với tới metadata endpoint, Postgres,
      orchestrator API, và instance khác → đều thất bại
- [ ] Service nội bộ cho bài SSRF nằm trong chính network của instance đó

### P3-05 · Routing động
Phụ thuộc: P3-02

Xong khi:
- [ ] Instance mới có subdomain riêng và TLS trong vòng vài giây
- [ ] Subdomain thu hồi khi instance bị huỷ
- [ ] Không đoán được subdomain của người khác

### P3-06 · Template nội bộ thứ hai
Phụ thuộc: P3-03

Hệ thống nội bộ: chấm công, duyệt đơn từ, xuất báo cáo PDF, SSO, template
engine phía server.

Xong khi:
- [ ] Dùng được như một hệ thống nội bộ bình thường
- [ ] Không lỗ hổng cố ý nào ở trạng thái gốc

### P3-07 · Admin Bot
Phụ thuộc: P3-04

Xong khi:
- [ ] Chạy trong container riêng, không trong app lab
- [ ] Chỉ mở URL thuộc đúng host của instance đó, theo danh sách cho phép
- [ ] Cookie không dùng chung giữa các lab và giữa các tenant
- [ ] Timeout ngắn, huỷ profile sau mỗi lượt
- [ ] Không có đường ra internet
- [ ] Test: ép bot mở một URL ngoài danh sách → thất bại

### P3-08 · Chương 3 — Injection và lỗi phía server
Phụ thuộc: P3-06

Bốn lab + capstone. SQLi/NoSQLi, SSTI, command injection, SSRF có bypass filter,
XXE, deserialization — chọn bốn, để dành phần còn lại.

### P3-09 · Chương 4 — Client-side
Phụ thuộc: P3-07

DOM XSS, prototype pollution, CORS sai cấu hình, postMessage, web cache
deception. Mỗi lab **phải** ở origin riêng.

### P3-10 · gVisor (tuỳ chọn)
Phụ thuộc: P3-03

Xong khi:
- [ ] Lab RCE chạy dưới runtime cách ly
- [ ] Đo và ghi lại ảnh hưởng tới thời gian khởi động

### P3-11 · Diễn tập sự cố
Phụ thuộc: P3-04

Xong khi:
- [ ] Giả lập một lab bị chiếm hoàn toàn, kiểm xem phát hiện bằng cách nào
- [ ] Viết runbook: thấy gì thì tắt gì, theo thứ tự nào
- [ ] Có nút tắt toàn bộ lab trong một lệnh

### 🚪 Cửa giai đoạn 3

- [ ] Lab RCE chạy hai tuần không sự cố
- [ ] Toàn bộ test cách ly mạng và container xanh
- [ ] Runbook sự cố đã diễn tập thật một lần

---

## 7. Giai đoạn 4 — Mở cho người đóng góp

### P4-01 · Tài liệu đóng góp
Phụ thuộc: Cửa G3

Xong khi:
- [ ] `CONTRIBUTING.md` mô tả đủ: định dạng lab, cách chạy cục bộ, cách gửi PR
- [ ] Một lab mẫu hoàn chỉnh để đọc theo
- [ ] Mẫu PR có sẵn checklist review

### P4-02 · CI cho pull request từ bên ngoài
Phụ thuộc: P4-01

Xong khi:
- [ ] PR từ fork chạy được test mà **không** chạm secret nào
- [ ] Người đóng góp không cần quyền nào trên VPS đang chạy thật
- [ ] Môi trường tạm dựng và huỷ tự động cho mỗi PR

### P4-03 · Quy trình review
Phụ thuộc: P4-02

Checklist bắt buộc:
- [ ] `verify.intended` và `verify.negative` đều xanh
- [ ] Không có flag trong repo, trong seed, trong HTML trạng thái ban đầu
- [ ] Chỉ tắt đúng một cơ chế bảo vệ
- [ ] Phân loại đúng: có khả năng thực thi code thì phải là Class B
- [ ] `hints.md` đủ năm mức, L3 không chứa payload sẵn
- [ ] Lab chạy đúng khi seed lại từ trắng

### P4-04 · Chia sẻ writeup nội bộ — ĐÃ HUỶ
Huỷ 2026-12-15 (QĐ PLN-005): người học không tự viết writeup. Giữ mã để không tái sử dụng.
Điều kiện còn lại thuộc EP-21: chỉ người đã giải (hoặc qua 7 ngày) mới đọc được writeup
chính thức, và không hiện writeup capstone cho người chưa giải.

### P4-05 · Chương 2 và chương 5
Phụ thuộc: Cửa G3

Viết lại nội dung chi tiết sau khi đã dạy thử chương 1 và 3. Race Condition
thuộc chương 2.

---

## 8. Việc xuyên suốt

Làm dần, không dồn vào cuối.

### X-01 · Bảo mật portal
- [ ] Security headers: CSP, HSTS, X-Frame-Options, Referrer-Policy
- [ ] Chống CSRF cho mọi thao tác thay đổi trạng thái
- [ ] Rate limit chung ở mức IP và mức tài khoản
- [ ] Kênh báo lỗi cho portal, có ghi nhận công người báo
- [ ] Nói rõ trong portal: portal ngoài phạm vi tấn công

### X-02 · Sao lưu và khôi phục
- [ ] Sao lưu Firestore định kỳ
- [ ] **Đã khôi phục thử ít nhất một lần** — sao lưu chưa thử khôi phục không tính
- [ ] `MASTER_SECRET` có bản lưu ngoài, mất nó là mất toàn bộ tiến độ

### X-03 · Quan sát
- [ ] Log có cấu trúc, kèm uid và labId
- [ ] Bảng theo dõi: số instance đang chạy, hàng đợi, lab fail
- [ ] Cảnh báo khi lab fail, khi hàng đợi dài, khi hết RAM

### X-04 · Riêng tư
- [ ] Ghi rõ lưu gì về người học và giữ bao lâu
- [ ] Ghi chú L3 và lần nộp flag có thời hạn xoá
- [ ] Người học tự xoá tài khoản được

### X-05 · Nội quy và điều khoản
- [ ] Trang nội quy: kỹ thuật học ở đây chỉ dùng trên hệ thống có phép
- [ ] Phải đồng ý trước khi mở lab đầu tiên, có ghi lại thời điểm

### X-06 · Tài liệu vận hành
- [ ] Runbook: dựng lại máy, khôi phục dữ liệu, xử lý sự cố, xoay secret
- [ ] Mọi cấu hình nằm trong repo, không có gì chỉ nằm trong đầu một người

### X-07 · Kiểm thử
- [ ] Unit cho hàm flag, hàm điều kiện mở hint
- [ ] Test rules trên emulator
- [ ] E2E cho luồng đăng nhập → mở lab → nộp flag
- [ ] Test cách ly tenant chạy cho mọi lab Class A

### X-08 · Chi phí
- [ ] Theo dõi hoá đơn Firebase hằng tháng
- [ ] Đặt hạn mức cảnh báo
- [ ] Giai đoạn 3: hàng đợi thay cho nâng RAM

---

## 9. Phụ lục A — Mô hình dữ liệu

```
users/{uid}
  displayName, createdAt, invitedBy
  (KHÔNG có role — role nằm trong custom claims)

labs/{labId}
  title, chapter, order, mode, tags[], published, class, template, theme
  (đồng bộ từ labs/*/lab.yaml khi deploy; client chỉ đọc)

invites/{inviteId}
  emailHash, codeHash, status, createdBy, createdAt, expiresAt
  (chỉ lưu băm của mã mời; client không đọc, không ghi)

progress/{uid}_{labId}
  status: locked | open | solved
  openedAt, solvedAt, hintLevel, failedAttempts, stepsDone
  (client chỉ đọc của chính mình; mọi ghi qua server)

submissions/{autoId}
  uid, labId, value, correct, suspicious, at
  (client không đọc, không ghi; chỉ server và admin)

hint_notes/{uid}_{labId}
  text, writtenAt
  (ghi chú "đã thử gì" để mở L3)
```

`progress` dùng id ghép `uid_labId` thay vì auto-id: đọc thẳng không cần query,
và rules viết ngắn hơn nhiều.

## 10. Phụ lục B — Biến môi trường

| Biến | Nơi dùng | Ghi chú |
| --- | --- | --- |
| `MASTER_SECRET` | server portal | Không bao giờ ra khỏi đây |
| `FIREBASE_SERVICE_ACCOUNT` | server portal | JSON, nạp qua biến môi trường |
| `NEXT_PUBLIC_FIREBASE_*` | client | Config công khai, không phải secret |
| `LAB_API_KEY` | portal → lab | Khác nhau giữa dev và prod |
| Khoá nội bộ lab → portal | lab → `EP-24`, `EP-25` | Suy từ `labSecret`, mỗi lab một khoá (QĐ PLN-002) |
| `ORCHESTRATOR_URL` | server portal | Nội bộ, không ra internet |
| `LAB_SECRET` | từng app lab | Chỉ của lab đó, do portal cấp |

## 11. Phụ lục C — `lab.yaml`

```yaml
id: ch01-orders-idor
secretVersion: 1           # tăng khi nghi lộ labSecret của riêng lab này
chapter: 1
class: A                    # A = multi-tenant; B = container riêng
template: shop
theme: minimart
modules: []                 # module nghiệp vụ bật cho lab này
mode: guided                # guided | capstone
title: Đơn hàng của người khác
tags: [idor]                # capstone: bỏ trống
published: true
seed: seed.ts
flag: hmac                  # hmac | container-env
hints: hints.md
verify:
  intended: verify.intended.ts
  negative: verify.negative.ts
```

## 12. Phụ lục D — Điều kiện mở gợi ý

| Mức | Nội dung | Điều kiện mở |
| --- | --- | --- |
| L0 | Tài liệu nguyên lý | Luôn mở |
| L1 | Vùng cần nhìn, mức chức năng | Luôn mở |
| L2 | Một câu hỏi dẫn hẹp hơn | 30 phút hoạt động, hoặc 5 lần nộp sai |
| L3 | Tên kỹ thuật + một đường dẫn ngoài | Sau khi viết ghi chú "đã thử gì" tối thiểu 120 ký tự |
| L4 | Writeup đầy đủ | Sau khi giải xong, hoặc 7 ngày kể từ lần mở đầu |

Capstone không có mức nào ngoài L4.

---

## 13. Những gì cố tình không làm

Ghi lại để khỏi bị đề nghị lại sau sáu tháng:

- **Bảng xếp hạng.** Đẩy người học sang tối ưu tốc độ và đưa nhau đáp án.
- **Đăng ký công khai.** Chỉ mời.
- **Bốn codebase template riêng.** Thay bằng theme + module bật tắt.
- **Container riêng cho mọi lab.** Chỉ lab cần thực thi code.
- **Tự viết hệ thống xác thực.** Dùng Firebase Auth.
- **Cam kết uptime.** Lab sập thì khởi động lại.
