# CONVENTIONS.md — Quy ước và quyết định

> Nền tảng thực hành bảo mật web. Tên: **Try2AT**.
>
> Ai mới vào nhóm đọc file này trước khi nhận task đầu tiên.
>
> File này chốt **cách làm**. `TASKS.md` chốt thứ tự, `BACKLOG-FULL.md` chốt
> việc, `SPEC-PORTAL.md` chốt hành vi của portal.

**Mục lục**

1. Sổ quyết định kiến trúc
2. Quy ước mã nguồn
3. Quy ước Git và review
4. Quy ước API
5. Quy ước dữ liệu
6. Quy ước viết lab
7. Quy ước chữ trong giao diện
8. Quy ước bảo mật
9. Quy ước tài liệu
10. Định nghĩa Sẵn sàng và Hoàn thành

---

## 1 · Sổ quyết định kiến trúc

Mỗi quyết định một mục. Không sửa mục cũ — quyết định đổi thì thêm mục mới và
đánh dấu mục cũ là đã thay thế. Sáu tháng nữa không ai nhớ vì sao, và file này
là chỗ duy nhất trả lời được.

### QĐ-01 · Portal chạy trên Firebase, lab chạy trên VPS riêng
**Ngày:** 2026-12-09 · **Trạng thái:** còn hiệu lực

Portal dùng Firebase Auth, Firestore, Hosting. App lab chạy container trên VPS
tự quản, sau reverse proxy riêng.

*Vì sao:* portal cần xác thực và lưu trữ sẵn có, không đáng tự viết. Lab cần
quyền kiểm soát tuyệt đối môi trường chạy để gài lỗ hổng và để cách ly — thứ
nền tảng được quản lý không cho.

*Đánh đổi:* hai nơi vận hành thay vì một. Chấp nhận, vì ranh giới giữa chúng
chính là ranh giới tin cậy ta cần.

### QĐ-02 · Lab chia hai lớp A và B
**Ngày:** 2026-12-08 · **Trạng thái:** còn hiệu lực

Class A: nhiều người dùng chung một container, cách ly ở tầng ứng dụng bằng
tenant. Class B: mỗi phiên một container riêng, TTL ngắn.

*Vì sao:* phần lớn lớp lỗ hổng trong lộ trình không cần container riêng. Chia
hai lớp cho phép hoãn toàn bộ orchestrator Docker sang giai đoạn 3.

*Đánh đổi:* phải viết app tenant-aware từ đầu, và rò giữa tenant trở thành rủi
ro thường trực. Đổi lại không phải vận hành orchestrator trong năm tháng đầu.

### QĐ-03 · TypeScript từ đầu đến cuối
**Ngày:** 2026-12-08 · **Trạng thái:** còn hiệu lực

Portal, app lab, orchestrator, công cụ — cùng một ngôn ngữ.

*Vì sao:* người xây mạnh về hệ sinh thái này. Thêm ngôn ngữ thứ hai chỉ để gọi
Docker SDK không đáng.

### QĐ-04 · Flag suy ra từ hàm, không lưu
**Ngày:** 2026-12-08 · **Trạng thái:** còn hiệu lực

`flag(labId, uid)` tính bằng hàm băm có khoá. Portal xác nhận bằng cách tính
lại. Không bảng flag, không cột flag, không bộ nhớ đệm.

*Vì sao:* flag riêng mỗi người mà không cần container riêng. Và một lỗ hổng đọc
dữ liệu trong lab không trở thành đường lấy flag của người khác.

### QĐ-05 · Secret phân tầng
**Ngày:** 2026-12-08 · **Trạng thái:** còn hiệu lực

`labSecret(labId)` suy từ `MASTER_SECRET`. App lab chỉ nhận secret của chính nó.

*Vì sao:* app lab là thứ được thiết kế để bị khai thác. Một secret duy nhất cho
cả hệ thống nghĩa là khai thác thành công một lab là lấy được mọi flag.

### QĐ-06 · Client không bao giờ ghi dữ liệu tiến độ
**Ngày:** 2026-12-09 · **Trạng thái:** còn hiệu lực

`progress`, `submissions`, `hint_notes` đều `allow write: if false`. Mọi ghi qua
server dùng Admin SDK.

*Vì sao:* client SDK ghi được thì học viên — những người ta đang dạy tấn công —
tự đánh dấu đã giải.

### QĐ-07 · Vai trò nằm trong custom claims
**Ngày:** 2026-12-09 · **Trạng thái:** còn hiệu lực

Không có field `role` nào trong Firestore.

*Vì sao:* field trong kho mà client ghi được là đúng bài mass assignment ta định
dạy ở chương 1.

### QĐ-08 · Một codebase template, nhiều theme
**Ngày:** 2026-12-08 · **Trạng thái:** còn hiệu lực

Template `shop` cho giai đoạn 1–2. Đa dạng giao diện bằng theme và module bật
tắt. Template thứ hai chỉ khi một lớp lỗ hổng không sống được trong shop.

*Vì sao:* bốn codebase là bốn lần bảo trì. Theme cho đa dạng thị giác gần như
miễn phí; module bật tắt cho đa dạng nghiệp vụ — thứ thật sự cần rèn.

### QĐ-09 · Thang gợi ý thay cho zero-spoiler tuyệt đối
**Ngày:** 2026-12-08 · **Trạng thái:** còn hiệu lực

Năm mức mở theo điều kiện. Capstone không có mức nào ngoài writeup sau khi giải.

*Vì sao:* lab tự viết đã không tra được lời giải trên mạng. Siết thêm chỉ làm
người bế tắc bỏ giữa đường.

### QĐ-10 · Mỗi lab một origin riêng
**Ngày:** 2026-12-08 · **Trạng thái:** còn hiệu lực

Subdomain riêng cho từng lab, dưới domain tách khỏi domain portal.

*Vì sao:* chương client-side sai hoàn toàn nếu các lab chung origin. Và cookie
portal không bao giờ được đi sang domain lab.

### QĐ-11 · Không bảng xếp hạng
**Ngày:** 2026-12-08 · **Trạng thái:** còn hiệu lực

Bỏ hẳn, không phải hoãn.

*Vì sao:* đẩy người học sang tối ưu tốc độ và đưa nhau đáp án — đúng hai thứ cả
thiết kế đang tránh.

### QĐ-12 · Lab chưa xuất bản trả 404, lab bị khoá trả 403
**Ngày:** 2026-12-09 · **Trạng thái:** còn hiệu lực

*Vì sao:* 403 cho lab chưa xuất bản là tự khai lab đó tồn tại. Lab bị khoá thì
khác — học viên đã biết nó có, giấu chỉ gây khó chịu.

### QĐ-13 · Tên, nguồn sự thật, xác thực, vai trò và thang gợi ý
**Ngày:** 2026-12-15 · **Trạng thái:** còn hiệu lực

Dự án tên Try2AT. Khi tài liệu và code mâu thuẫn, thứ tự ưu tiên: nguyên tắc bất
biến, sổ quyết định, `SPEC-PORTAL.md`, `CONVENTIONS.md`, `TASKS.md` và `BACKLOG-FULL.md`,
rồi code. API xác thực bằng Firebase ID token. Vai trò là custom claims `student` và
`instructor`. Đăng nhập hỗ trợ email + mật khẩu và Google/Facebook, đều qua lời mời.
Catalog lab là collection `labs` đồng bộ từ `lab.yaml`. Thang gợi ý có **năm** mức L0
đến L4; QĐ-09 viết "năm mức" là cách gọi cũ.

*Vì sao:* mâu thuẫn giữa spec và prototype cần một quy tắc phân xử.
Chi tiết: `docs/04-DECISIONS.md` mục PLN-001.

### QĐ-14 · Secret, lưu submission và ranh giới Portal–Lab
**Ngày:** 2026-12-15 · **Trạng thái:** còn hiệu lực

Flag không lưu. `labSecret` có `secretVersion` để xoay riêng từng lab. Nộp sai thường
chỉ lưu băm; flag người khác lưu nguyên văn cho giảng viên; giữ 180 ngày. Lab gọi
ngược portal chỉ qua `EP-24`, `EP-25` bằng khoá riêng mỗi lab. Class B: Docker siết
chặt, chặn egress ở host, phát hành sau khi test cách ly xanh và đã diễn tập sự cố.

*Vì sao:* giữ lượng flag trong DB và bản sao lưu ở mức tối thiểu, và để một lab bị
chiếm không ghi được dữ liệu cho lab khác.
Chi tiết: `docs/04-DECISIONS.md` mục PLN-002, PLN-003, PLN-004.

### Mẫu cho quyết định mới

```
### QĐ-xx · Tiêu đề một dòng
**Ngày:** · **Trạng thái:** còn hiệu lực | đã thay bởi QĐ-yy

Quyết định là gì, một đoạn.

*Vì sao:* lý do, một đoạn.
*Đánh đổi:* cái gì xấu đi, một đoạn. Bỏ mục này nếu thật sự không có.
```

---

## 2 · Quy ước mã nguồn

### 2.1 Ngôn ngữ trong mã và ngôn ngữ trong nội dung

- **Mã nguồn tiếng Anh**: tên biến, hàm, kiểu, file, thư mục, thông điệp commit,
  tên nhánh, log.
- **Nội dung tiếng Việt**: chữ hiển thị cho người dùng, tài liệu, mô tả lab,
  gợi ý, writeup, bình luận giải thích nghiệp vụ.

Không trộn trong cùng một định danh. `labSoLuong` sai; chọn `labQuantity` hoặc
đổi tên nghiệp vụ sang tiếng Anh.

### 2.2 Đặt tên

| Loại | Quy ước | Ví dụ |
| --- | --- | --- |
| Thư mục | kebab-case | `lab-contract` |
| File mã | kebab-case | `verify-flag.ts` |
| File component | PascalCase | `LabCard.tsx` |
| Biến, hàm | camelCase | `deriveLabSecret` |
| Kiểu, lớp | PascalCase | `LabManifest` |
| Hằng số | SCREAMING_SNAKE | `MAX_SUBMIT_PER_WINDOW` |
| Biến môi trường | SCREAMING_SNAKE | `MASTER_SECRET` |
| Mã lab | kebab-case có tiền tố chương | `ch01-orders-idor` |
| Mã lỗi API | SCREAMING_SNAKE | `HINT_LOCKED` |

Hàm trả boolean bắt đầu bằng `is`, `has`, `can`. Hàm có tác dụng phụ bắt đầu
bằng động từ. Hàm thuần tuý tính toán bắt đầu bằng `derive`, `compute`, `format`.

### 2.3 Cấu trúc thư mục

```
apps/
  portal/          Next.js, giao diện và server route
  lab-shop/        app template thương mại điện tử
  lab-hr/          app template nội bộ (giai đoạn 3)
  orchestrator/    dịch vụ dựng container
packages/
  lab-contract/    schema lab.yaml, kiểu dùng chung
  shared/          hằng số, tiện ích thuần tuý
  crypto/          hàm suy secret và flag — chỉ server
labs/
  ch01-orders-idor/
    lab.yaml  seed.ts  hints.md  writeup.md
    verify.intended.ts  verify.negative.ts
infra/
  compose/  caddy/  firewall/  runbooks/
docs/
```

Quy tắc: **cái gì dùng ở hai nơi thì vào `packages/`**, không sao chép. Cái gì
chỉ một app dùng thì ở trong app đó, không "để dành ở shared".

### 2.4 Quy tắc import

- Cấm import từ `apps/*` sang `apps/*`. Muốn dùng chung thì đưa vào `packages/`.
- Cấm import `packages/crypto` từ bất kỳ mã client nào. Có luật lint chặn.
- Cấm import module chỉ-server vào component client. Có luật lint chặn.
- Cấm truy vấn cơ sở dữ liệu ngoài lớp repository. Có luật lint chặn.
- Không import đi lên quá hai cấp; dùng alias.

### 2.5 TypeScript

- `strict: true` và `noUncheckedIndexedAccess: true`. Không tắt để qua việc.
- Cấm `any`. Cần thì dùng `unknown` rồi thu hẹp.
- `@ts-ignore` và `@ts-expect-error` phải có chú thích lý do ngay dòng trên.
- Kiểu dữ liệu đọc từ bên ngoài — Firestore, request, file YAML — luôn đi qua
  schema kiểm tra, không ép kiểu thẳng.
- Export kiểu bằng `export type`, không trộn với export giá trị.

### 2.6 Xử lý lỗi

- Hàm có thể thất bại vì lý do nghiệp vụ trả kết quả có nhánh lỗi, không ném.
- Ném ngoại lệ chỉ cho lỗi lập trình và lỗi hạ tầng.
- Mọi lệnh gọi ra ngoài có thời gian chờ. Không có ngoại lệ.
- Không nuốt lỗi. `catch` rỗng phải có chú thích giải thích vì sao an toàn.

### 2.7 Chú thích

Chú thích giải thích **vì sao**, không giải thích **cái gì**. Nếu phải giải
thích cái gì thì đặt lại tên.

Bắt buộc có chú thích ở: hàm mật mã, chỗ cố tình tắt một cơ chế bảo vệ trong
lab, chỗ đi ngược một quy ước trong file này.

Chỗ cố tình gài lỗ hổng phải có dấu chuẩn để rà soát được:

```ts
// VULN(ch01-orders-idor): bỏ kiểm chủ sở hữu, chỉ kiểm tenant.
// Đây là lỗ hổng mục tiêu của bài. Không "sửa" dòng này.
```

Rà soát định kỳ: mọi dấu `VULN(` phải khớp một lab đang tồn tại.

---

## 3 · Quy ước Git và review

### 3.1 Nhánh

```
<loại>/<mã-task>-<mô-tả-ngắn>

feat/PAG-014-lab-detail-page
fix/API-037-submit-rate-limit
docs/CON-034-lab-yaml-spec
chore/REP-021-prettier
```

Loại: `feat` · `fix` · `docs` · `chore` · `test` · `refactor`.

Một nhánh một task. Task cỡ `L` được tách thành nhiều nhánh.

### 3.2 Commit

```
<loại>(<mã-task>): <mô tả ở thể mệnh lệnh, tiếng Anh, không chấm cuối>

feat(PAG-014): add lab detail page skeleton
fix(API-037): count failed attempts before rate limit check
```

Thân commit giải thích **vì sao** khi lựa chọn không hiển nhiên. Commit sửa lỗi
nêu cách tái hiện.

### 3.3 Pull request

Mẫu PR bắt buộc có:

- Mã task và liên kết
- Làm gì, một đoạn
- Vì sao làm thế này nếu có lựa chọn khác
- Đã kiểm thế nào
- Có đụng nguyên tắc bất biến nào không — nếu có, nêu rõ

PR không vượt quá khoảng 400 dòng thay đổi. Lớn hơn thì tách, trừ khi là file
sinh tự động hoặc di chuyển file.

### 3.4 Review

- Mọi PR cần ít nhất một người duyệt.
- PR chạm `TEN`, `ISO`, `FLG`, hoặc security rules cần **hai** người duyệt, một
  trong đó phải là người giữ topic.
- Người review trả lời trong một ngày làm việc. Không trả lời được thì nói sớm
  để người khác nhận.
- Nhận xét phân ba mức rõ ràng:
  - **Chặn** — phải sửa mới merge được
  - **Nên sửa** — nên sửa, tác giả quyết
  - **Góp ý** — chỉ là ý kiến, bỏ qua cũng được
- Tranh luận quá ba lượt qua lại thì gọi nhau nói trực tiếp.

### 3.5 Merge

- Squash khi merge vào nhánh chính. Lịch sử một commit một task.
- CI phải xanh. Không merge khi đỏ, không tắt test để merge.
- Nhánh xoá sau khi merge.

---

## 4 · Quy ước API

Chi tiết từng endpoint ở `SPEC-PORTAL.md`. Phần này là quy tắc chung áp cho
endpoint mới.

### 4.1 Đặt tên đường dẫn

- Danh từ số nhiều: `/api/labs`, `/api/invites`
- Hành động không biểu diễn được bằng động từ HTTP thì làm tài nguyên con:
  `POST /api/labs/:id/open`
- Endpoint nội bộ luôn dưới `/api/internal/`
- Endpoint giảng viên luôn dưới `/api/admin/`
- Không có động từ trong đường dẫn trừ trường hợp trên. Không `/api/getLabs`.

### 4.2 Thứ tự kiểm tra trong mỗi handler

Bắt buộc theo đúng thứ tự này:

1. Xác thực — ai đang gọi
2. Phân quyền — người này được gọi không
3. Kiểm tra schema đầu vào
4. Giới hạn tần suất
5. Kiểm tra điều kiện nghiệp vụ
6. Thực thi
7. Ghi log

Đảo thứ tự 1 và 2 với 3 là để lộ thông tin cho người chưa xác thực.

### 4.3 Nguyên tắc không tiết lộ

- Không phân biệt "không tồn tại" và "không được xem".
- Không phân biệt các lý do thất bại khi phân biệt có lợi cho kẻ dò: đăng nhập
  sai, flag sai, mã mời sai.
- Thời gian phản hồi của các nhánh thất bại phải tương đương.

### 4.4 Tính bất biến khi gọi lại

Endpoint có tác dụng phụ phải an toàn khi gọi lại: nộp lại flag đã giải không
đổi mốc thời gian, ghi nhận lại cùng một bước không tăng số đếm, đồng ý nội quy
lần hai không đổi mốc cũ.

### 4.5 Thêm endpoint mới

Trước khi viết mã: thêm mục vào `SPEC-PORTAL.md` với request, response, mã lỗi,
giới hạn tần suất. Spec trước, mã sau. PR thêm endpoint mà không có mục spec bị
chặn.

---

## 5 · Quy ước dữ liệu

### 5.1 Firestore

- Tên collection số nhiều, snake_case: `hint_notes`.
- Tên field camelCase: `solvedAt`.
- Mốc thời gian lưu dạng timestamp của Firestore, không lưu chuỗi.
- Mọi collection khai báo kiểu trong `packages/shared`, đọc ghi qua lớp repository.
- Id ghép dùng dấu gạch dưới: `uid_labId`.
- Không lồng mảng lớn trong document. Danh sách có thể dài thì tách collection con.

### 5.2 Rules

- Mặc định từ chối, mở từng collection một.
- Dùng danh sách trắng cho field được ghi, không dùng danh sách đen.
- Mọi rule mới phải kèm test trong cùng PR.
- Rule dựa vào claim, không dựa vào dữ liệu trong kho.

### 5.3 Dữ liệu trong app lab

- Mọi bảng có `tenant_id`.
- Mọi truy vấn qua lớp repository bắt buộc filter tenant.
- `tenant_id` lấy từ phiên đã xác thực, **không bao giờ** từ tham số request.
- Thêm bảng mới mà quên `tenant_id` là lỗi chặn merge.

### 5.4 Di trú

- Script di trú chạy lại nhiều lần cho cùng kết quả.
- Có chế độ chạy thử không ghi.
- Ghi nhận môi trường nào đã chạy script nào.
- Đổi sơ đồ gồm bốn việc: đổi kiểu, viết di trú, cập nhật rules, cập nhật tài liệu.

---

## 6 · Quy ước viết lab

### 6.1 Nguyên tắc

- **Chỉ tắt đúng một cơ chế bảo vệ**, đúng chỗ bài muốn kiểm tra. Phần còn lại
  của app dùng ORM, tự thoát ký tự và phân quyền chuẩn.
- Có khả năng thực thi mã thì **phải** là Class B. Không có ngoại lệ.
- Giá trị payload phải chỉ đích — đường dẫn nội bộ, khoá API, id nạn nhân — đều
  suy theo uid, không dùng giá trị cố định.
- Flag không nằm trong HTML, response, seed, hay repo ở trạng thái ban đầu.

### 6.2 Thư mục lab

```
labs/ch01-orders-idor/
  lab.yaml              khai báo, theo schema lab-contract
  seed.ts               dựng dữ liệu cho một tenant
  hints.md              năm mức, theo mẫu
  writeup.md            lời giải đầy đủ, chỉ mở sau khi giải
  verify.intended.ts    chạy chuỗi khai thác, khẳng định lấy đúng flag
  verify.negative.ts    khẳng định các đường tắt đã bị bịt
  README.md             ghi chú cho người bảo trì, không cho người học
```

### 6.3 Thang gợi ý — mỗi mức nói gì

| Mức | Được nói | Không được nói |
| --- | --- | --- |
| L0 | Nguyên lý lớp lỗ hổng nói chung | Bất cứ gì về bài này |
| L1 | Vùng chức năng cần nhìn | Tên lỗ hổng |
| L2 | Một câu hỏi dẫn | Câu trả lời của chính câu hỏi đó |
| L3 | Tên kỹ thuật, một đường dẫn tài liệu ngoài | Payload, tham số cụ thể, các bước |
| L4 | Toàn bộ lời giải | — |

L3 chứa payload là lỗi chặn merge. Đây là chỗ hay vi phạm nhất.

### 6.4 Viết writeup

Khung chuẩn: bối cảnh · quan sát ban đầu · suy luận · khai thác · vì sao lỗ
hổng tồn tại · cách vá.

Phần "suy luận" quan trọng hơn phần "khai thác". Người đọc cần thấy đường đi
tới câu trả lời, không chỉ câu trả lời.

### 6.5 Trước khi gửi PR lab mới

- [ ] `verify.intended` và `verify.negative` đều xanh
- [ ] Không có flag trong repo, trong seed, trong HTML trạng thái đầu
- [ ] Chỉ tắt đúng một cơ chế bảo vệ
- [ ] Phân loại đúng Class A hay B
- [ ] `hints.md` đủ năm mức, L3 không chứa payload
- [ ] Lab chạy đúng khi seed lại từ trắng
- [ ] Giá trị payload chỉ đích đều suy theo uid
- [ ] Dấu `VULN(` có mặt ở đúng chỗ cố tình gài

---

## 7 · Quy ước chữ trong giao diện

### 7.1 Giọng

Bình thường, không đùa, không dạy đời. Người đọc là người học đang bế tắc —
giọng nên giúp, không nên vui vẻ quá mức.

### 7.2 Xưng hô

Gọi người dùng là **bạn**. Không xưng "chúng tôi" cho hệ thống; viết câu không
chủ ngữ hoặc nói thẳng việc.

- Đúng: "Không mở được lab. Thử lại sau vài phút."
- Sai: "Chúng tôi rất tiếc, hệ thống của chúng tôi hiện không thể..."

### 7.3 Thông báo lỗi

Ba phần, bỏ phần nào không có:

1. Chuyện gì xảy ra
2. Vì sao, nếu người dùng cần biết
3. Làm gì tiếp

- Đúng: "Bạn đã nộp 10 lần trong 5 phút. Thử lại sau 3 phút nữa."
- Sai: "Lỗi: RATE_LIMITED"
- Sai: "Đã có lỗi xảy ra."

Không đổ lỗi cho người dùng. Không dùng dấu chấm than.

### 7.4 Nút

Động từ nêu đúng việc sẽ xảy ra. Không "OK", không "Gửi" chung chung.

- Đúng: "Mở lab" · "Nộp flag" · "Xoá tài khoản"
- Sai: "OK" · "Xác nhận" · "Tiếp tục"

Nút huỷ trong hộp thoại ghi "Để sau" hoặc "Không xoá", không ghi "Huỷ" khi dễ
nhầm với huỷ hành động đang chạy.

### 7.5 Trạng thái rỗng

Nói rõ vì sao rỗng và làm gì tiếp. Không để bảng trắng.

### 7.6 Chữ số và đơn vị

- Số dưới mười viết chữ trong câu văn; viết số trong bảng và số liệu.
- Thời lượng viết đủ đơn vị: "45 phút", không "45p".
- Thời điểm hiển thị theo giờ địa phương của người xem.

### 7.7 Thuật ngữ thống nhất

| Dùng | Không dùng |
| --- | --- |
| lab | bài lab, phòng lab, challenge |
| flag | cờ, đáp án |
| gợi ý | hint |
| bài thi cuối chương | capstone (chỉ dùng trong mã) |
| người học | học viên, sinh viên, user |
| giảng viên | admin, quản trị viên |

Trong mã dùng tiếng Anh như `capstone`, `instructor` — quy ước này chỉ áp cho
chữ hiển thị.

---

## 8 · Quy ước bảo mật

Mười hai nguyên tắc bất biến nằm ở `TASKS.md` mục 1. Phần này là quy ước thao
tác hằng ngày.

### 8.1 Secret

- Không commit secret, dù là của môi trường dev.
- Không dán secret vào tin nhắn, issue, PR.
- Secret lọt vào đâu đó thì **xoay ngay**, rồi mới dọn. Dọn trước xoay sau là
  thứ tự sai.
- Mọi secret có trong bảng kiểm kê, kèm ai chạm được và xoay thế nào.

### 8.2 Phụ thuộc

- Thêm phụ thuộc mới cần nêu lý do trong PR và kiểm giấy phép.
- Không thêm phụ thuộc cho việc viết được trong vài chục dòng.
- Quét lỗ hổng phụ thuộc chạy định kỳ; lỗ hổng nghiêm trọng xử lý trong tuần.

### 8.3 Dữ liệu người dùng

- Không thu thập thứ không dùng tới.
- Không ghi secret, token, flag, mật khẩu vào log — có bộ lọc và có test.
- Không sao chép dữ liệu prod về máy cá nhân để gỡ lỗi.

### 8.4 Khi phát hiện lỗ hổng trong chính nền tảng

1. Không nói công khai trong kênh chung.
2. Báo cho người giữ topic liên quan.
3. Đánh giá mức ảnh hưởng, ghi lại.
4. Vá, rồi mới thông báo rộng.
5. Nếu dữ liệu người học bị ảnh hưởng, thông báo cho họ.

### 8.5 Portal ngoài phạm vi

Portal không phải mục tiêu tập luyện. Nhưng giả định sẽ có người thử, vì ta
đang dạy họ chính việc đó. Có kênh báo lỗi riêng và ghi nhận công người báo.

---

## 9 · Quy ước tài liệu

### 9.1 Tài liệu nào ở đâu

| Nội dung | Ở đâu |
| --- | --- |
| Thứ tự làm, các cửa giai đoạn | `TASKS.md` |
| Việc cụ thể, chia theo topic | `BACKLOG-FULL.md` |
| Hành vi portal, API, màn hình | `SPEC-PORTAL.md` |
| Quy ước và quyết định | file này |
| Vận hành, sự cố | `infra/runbooks/` |
| Hướng dẫn cho người học | `docs/hoc-vien/` |

### 9.2 Khi nào cập nhật

- Đổi hành vi portal → cập nhật `SPEC-PORTAL.md` **trong cùng PR**.
- Quyết định kiến trúc mới → thêm mục vào sổ quyết định trong cùng tuần.
- Thêm bước vận hành tay → thêm vào runbook ngay, đừng để trong đầu.

PR đổi hành vi mà không cập nhật spec bị chặn.

### 9.3 Viết tài liệu

- Câu ngắn. Đoạn tối đa ba câu.
- Nói việc cụ thể, không nói chung chung.
- Có ví dụ chạy được thì đưa ví dụ.
- Ghi rõ cái gì **không** làm, và vì sao — phần này hay bị bỏ và là phần cứu
  người đọc nhiều nhất.

---

## 10 · Định nghĩa Sẵn sàng và Hoàn thành

### 10.1 Sẵn sàng để nhận

Một task nhận được khi:

- [ ] Mô tả đủ để bắt tay mà không phải hỏi lại
- [ ] Điều kiện xong kiểm chứng được
- [ ] Phụ thuộc đã xong hoặc không chặn
- [ ] Nếu là task frontend: đã có màn hình hoặc đặc tả để chiếu vào
- [ ] Nếu là task backend có API: đã có mục trong `SPEC-PORTAL.md`

Thiếu một trong các điều trên thì **đừng nhận** — nói với người giữ topic để bổ
sung. Nhận một task mơ hồ rồi tự đoán là cách nhanh nhất để làm sai.

### 10.2 Hoàn thành

Một task xong khi đủ cả sáu:

- [ ] Điều kiện "Xong khi" của task đều đạt
- [ ] Code đã merge vào nhánh chính
- [ ] Có test, hoặc có lý do ghi rõ vì sao không cần
- [ ] CI xanh
- [ ] Tài liệu liên quan đã cập nhật nếu hành vi đổi
- [ ] Không để lại thứ phải nhớ — cấu hình tay đã vào repo, bước thủ công đã
      vào runbook

### 10.3 Khi không xong được

Nói sớm. Task chặn ba ngày mà không ai biết là mất ba ngày của cả nhóm.

Không đánh dấu xong khi: test đang đỏ, mới xong một nửa, còn lỗi chưa hiểu, hay
chưa tìm được file cần sửa. Tạo task mới mô tả chỗ chặn thay vì để task cũ treo
ở trạng thái mập mờ.
