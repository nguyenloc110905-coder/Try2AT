# LEG-030 — Báo cáo rà soát dữ liệu mẫu không chứa nội dung nhạy cảm

- **Mã tác vụ:** `LEG-030` (`CONTENT/S`)
- **Phạm vi:** Toàn bộ dữ liệu mẫu (`seed.ts`), nội dung mô tả/gợi ý bài lab, giao diện mẫu (`themes/*.json`), module ứng dụng lab (`apps/lab-shop/modules/*.ts`), điểm khởi chạy portal (`apps/portal/server.ts`, chỉ đọc) và các tệp fixture/template hiện có trong kho mã nguồn.
- **Kết luận tổng thể:** **Đạt** — không phát hiện thông tin định danh cá nhân (PII) thật, thương hiệu bị bảo hộ ngoài đời thật, nội dung phân biệt đối xử/chính trị/nhạy cảm/bạo lực, flag tĩnh (`FLAG{...}`) hay khoá bí mật/API key thật trong bất kỳ tệp dữ liệu mẫu nào.

---

## 1. Tiêu chí rà soát

Mỗi tệp dữ liệu mẫu, giao diện và fixture được đánh giá theo 3 nhóm tiêu chí:

1. **Danh tính, PII & Thương hiệu:**
   - Không dùng tên người thật nổi tiếng hoặc cá nhân có thật.
   - Không dùng email thuộc tên miền thật (chỉ chấp nhận tên miền dành riêng/giả lập `.example`, `.local`, `.test`).
   - Không dùng số điện thoại thật, số CCCD/CMND (12 chữ số), địa chỉ nhà cá nhân thật, hay số thẻ thanh toán thật (16 chữ số).
   - Không mạo danh hoặc dùng trùng thương hiệu, nhãn hiệu đang được bảo hộ ngoài đời thật.
2. **An toàn nội dung & Đạo đức:**
   - Không chứa nội dung phân biệt đối xử, kích động thù hận, chính trị, tôn giáo nhạy cảm, bạo lực hoặc không phù hợp môi trường giáo dục.
3. **Bí mật & Flag:**
   - Không chứa flag tĩnh (`FLAG{...}`) trong dữ liệu mẫu hay mã nguồn khởi tạo (tuân thủ Bất biến #1 trong [INVARIANTS.md](./INVARIANTS.md)).
   - Không chứa khoá bí mật, API key hay token thật (như `AKIA...`, `ghp_...`, `AIza...`, khoá dịch vụ Firebase, mật khẩu thật).

---

## 2. Kết quả rà soát từng tệp

| Tệp đã rà                                                                     | Nội dung dữ liệu mẫu hiện có                                                                                                                                                                                                                                                                                       | Phát hiện                                                                               | Kết luận |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- | -------- |
| `labs/ch01-orders-idor/seed.ts`                                               | Tài khoản hư cấu `alice`, `bob`, `carol`, `admin` (mật khẩu tài khoản phụ dẫn xuất động qua `derive(secret, 'pw', tenant, ...)`); ghi chú đơn hàng trung tính (`Giao giờ hành chính`, `Gói quà`, `Đơn nội bộ`); dùng hằng `FLAG_PLACEHOLDER` để gán `note_kind = 'flag', note = null` (flag tính động lúc trả về). | Không có vi phạm.                                                                       | **Đạt**  |
| `labs/ch01-orders-idor/brief.md`                                              | Mô tả bối cảnh sàn giả lập `MiniMart`, tài khoản học viên công khai `alice` / `alice123`, phạm vi bài lab.                                                                                                                                                                                                         | Không có vi phạm.                                                                       | **Đạt**  |
| `labs/ch01-orders-idor/hints.md`                                              | 5 cấp gợi ý (`L0`–`L4`) thuần kỹ thuật về IDOR, dẫn chiếu tài liệu OWASP công khai.                                                                                                                                                                                                                                | Không có vi phạm.                                                                       | **Đạt**  |
| `labs/ch01-orders-idor/lab.yaml`                                              | Metadata bài lab (`ch01-orders-idor`, `theme: minimart`, `flag: hmac`, tiêu đề `Đơn hàng của người khác`).                                                                                                                                                                                                         | Không có vi phạm.                                                                       | **Đạt**  |
| `labs/ch01-orders-idor/verify.intended.ts` & `verify.negative.ts`             | Kịch bản kiểm thử dùng tenant giả (`u_student1`, `u_alice_t`, `u_bob_t`, `u_x`); chuỗi `FLAG{` chỉ dùng làm tiền tố so khớp kết quả trả về động.                                                                                                                                                                   | Không có vi phạm.                                                                       | **Đạt**  |
| `apps/lab-shop/themes/minimart.json`                                          | Thương hiệu giả lập `MiniMart`, khẩu hiệu `Tạp hoá online, giao trong ngày`, bộ màu và font `Georgia, serif`.                                                                                                                                                                                                      | Không trùng nhãn hiệu bảo hộ nổi tiếng; nội dung trung tính.                            | **Đạt**  |
| `apps/lab-shop/themes/tokens.ts`                                              | Token giao diện mặc định, chuỗi UI chung (`Thêm vào giỏ`, `Chưa có sản phẩm.`), ảnh SVG dự phòng `No Image`.                                                                                                                                                                                                       | Không có vi phạm.                                                                       | **Đạt**  |
| `apps/lab-shop/modules/shop.ts`                                               | `seedTenantUsers` (`alice`, `bob`, `owner`), `seedTenantCatalog` (`Phổ thông`, `Bộ khởi đầu`, `Gói nâng cao`); phương thức thanh toán giả lập (`cod`, `mock_card`, `wallet`), placeholder `Số nhà, đường, quận`.                                                                                                   | Không có vi phạm.                                                                       | **Đạt**  |
| `apps/lab-shop/modules/wallet.ts`                                             | Schema và nghiệp vụ ví nội bộ; không nhúng dữ liệu mẫu cố định hay thông tin thẻ/ngân hàng thật.                                                                                                                                                                                                                   | Không có vi phạm.                                                                       | **Đạt**  |
| `apps/lab-shop/modules/registry.ts`                                           | Thanh điều hướng và đăng ký module (`wallet`, `shop`); không chứa dữ liệu mẫu.                                                                                                                                                                                                                                     | Không có vi phạm.                                                                       | **Đạt**  |
| `apps/lab-shop/server.ts` & `apps/lab-shop/tenant.ts`                         | Form đăng nhập điền sẵn `alice`/`alice123`; khoá `LAB_SECRET` lấy từ môi trường; flag tính động bằng `flagFor(SECRET, s.tenant)`.                                                                                                                                                                                  | Không có vi phạm.                                                                       | **Đạt**  |
| `apps/portal/server.ts` _(chỉ đọc)_                                           | Điểm khởi chạy HTTP server của portal, chỉ gọi `loadConfig`, `openStore`, `createApp`; không chứa dữ liệu mẫu hay secret nhúng cứng.                                                                                                                                                                               | Không có vi phạm.                                                                       | **Đạt**  |
| `.env.example` & `apps/web/.env.example` _(tham chiếu)_                       | Placeholder `MASTER_SECRET=change-me-to-64-hex-chars`, mã mời demo `demo-1`/`demo-2`, tên miền ví dụ `*.example.com`; khoá Firebase web để trống.                                                                                                                                                                  | Không có vi phạm.                                                                       | **Đạt**  |
| `apps/lab-shop/modules/shop.test.ts` & `tenant-isolation.test.ts`             | Fixture unit test (`Áo thun`, `Áo đen`, `Áo trắng`, `Mũ`, `SP A/B`, `VIP10`, tài khoản `bob`/`admin`).                                                                                                                                                                                                             | Lưu ý nhẹ (mức Thông tin): có vài địa chỉ mẫu ngắn mang tên đường phổ biến (xem mục 3). | **Đạt**  |
| `apps/lab-shop/modules/wallet.test.ts` & `apps/lab-shop/themes/theme.test.ts` | Dữ liệu số dư giả lập và kiểm thử scaffold theme `TechShop` trong thư mục tạm.                                                                                                                                                                                                                                     | Không có vi phạm.                                                                       | **Đạt**  |
| `core/test-fixtures.ts`                                                       | Hàm sinh fixture giả `u_test_*`, `Người dùng thử *`, `ch01-test-*`, `Lab thử *`.                                                                                                                                                                                                                                   | Không có vi phạm.                                                                       | **Đạt**  |
| `apps/hr-portal/index.ts` & `hr-portal.test.ts`                               | Nhân viên mẫu `Lan`, `Minh`, email `lan@corp.test` (TLD `.test`); `createHrApp` có tham số mặc định dev `dev-hr-sso-secret-0123456789abcdef`.                                                                                                                                                                      | Lưu ý nhẹ (mức Thông tin): không phải khoá dịch vụ thật (xem mục 3).                    | **Đạt**  |
| `cli/lab-create.ts` & `cli/theme.ts`                                          | Khung sinh mẫu lab và theme mới hoàn toàn trung tính, không nhúng PII hay bí mật.                                                                                                                                                                                                                                  | Không có vi phạm.                                                                       | **Đạt**  |

---

## 3. Ghi nhận chi tiết & Khuyến nghị nhẹ

Không có vi phạm nào cần sửa ngay (0 lỗi mức Cao/Trung bình). Một số điểm lưu ý ở mức Thông tin để duy trì tiêu chuẩn sạch khi mở rộng hệ thống:

1. **Địa chỉ mẫu trong unit test:** `apps/lab-shop/modules/shop.test.ts` và `apps/lab-shop/modules/tenant-isolation.test.ts` dùng các chuỗi ngắn như `123 Lê Lợi, Q1`, `45 Hai Bà Trưng, Q1`, `78 Nguyễn Huệ, Q1`, `12 Nguyễn Trãi, Q1`. Các chuỗi này không gắn với cá nhân, số điện thoại hay thông tin thật nên không cấu thành PII; tuy nhiên, với mọi `seed.ts` và test mới nên ưu tiên dạng tổng quát hoàn toàn (ví dụ: `Số 1 Đường Mẫu A, Khu Thử Nghiệm`).
2. **Tham số mặc định phát triển ở HR Portal:** `apps/hr-portal/index.ts` đặt giá trị mặc định `ssoSecret = 'dev-hr-sso-secret-0123456789abcdef'` cho tiện chạy thử cục bộ. Đây không phải khoá bí mật của dịch vụ thật, nhưng khi triển khai môi trường bài lab thực tế cần luôn truyền khoá qua biến môi trường riêng của lab.
3. **Cách đánh dấu vị trí flag trong seed:** `labs/ch01-orders-idor/seed.ts` dùng hằng chuỗi `FLAG_PLACEHOLDER` chỉ để rẽ nhánh sang `note_kind = 'flag', note = null` và không chứa bất kỳ chuỗi `FLAG{...}` nào. Đây là mẫu chuẩn nên tiếp tục nhân rộng cho các bài lab mới.

---

## 4. Kiểm tra tự động (Automated Guardrail)

Tệp kiểm thử tự động `cli/seed-data-audit.test.ts` được bổ sung để quét định kỳ toàn bộ `labs/*/seed.ts` và `apps/lab-shop/themes/*.json`, tự động báo lỗi nếu phát hiện:

- Chuỗi flag tĩnh `FLAG{` (không phân biệt hoa thường).
- Địa chỉ email sử dụng tên miền thật nằm ngoài các hậu tố dành riêng `.example`, `.local`, `.test`.
- Chuỗi số theo định dạng số thẻ tín dụng 16 chữ số (liền nhau hoặc tách nhóm 4 bằng `-` / khoảng trắng).
- Chuỗi số theo định dạng số CCCD 12 chữ số.
- Tiền tố khoá bí mật/API key phổ biến: `AKIA` (AWS), `ghp_` (GitHub PAT), `AIza` (Google API Key).

Chạy kiểm tra cục bộ:

```bash
npx tsx --test cli/seed-data-audit.test.ts
```

---

## 5. Danh sách kiểm tra áp dụng cho mọi `seed.ts` và theme mới

Trước khi tạo PR thêm hoặc sửa bài lab (`labs/*/seed.ts`, `brief.md`, `hints.md`, `lab.yaml`) hoặc giao diện (`apps/lab-shop/themes/*.json`), tác giả cần rà đủ các mục sau:

- [ ] **Tên người & tài khoản:** Chỉ dùng tên hư cấu phổ thông (`alice`, `bob`, `carol`, `dave`, `minh`, `lan`, `người dùng mẫu...`); không dùng tên cá nhân thật, người nổi tiếng hay khách hàng thật.
- [ ] **Email giả lập:** Mọi email mẫu bắt buộc dùng hậu tố tên miền dành riêng `.example`, `.local` hoặc `.test` (ví dụ `alice@minimart.example`, `hr@corp.test`). Không dùng `@gmail.com`, `@yahoo.com` hay tên miền doanh nghiệp thật.
- [ ] **Không PII thật:** Không đưa số điện thoại thật, số CCCD 12 chữ số, số hộ chiếu, biển số xe, số tài khoản ngân hàng, số thẻ 16 chữ số hay địa chỉ nhà thật vào seed/fixture.
- [ ] **Thương hiệu & tài sản hình ảnh:** Tên cửa hàng/công ty trong theme phải là thương hiệu hư cấu, không trùng nhãn hiệu bảo hộ ngoài đời thật; ảnh sản phẩm ưu tiên SVG nội bộ hoặc nguồn có giấy phép mở rõ ràng.
- [ ] **Nội dung an toàn:** Mô tả sản phẩm, bình luận, ghi chú đơn hàng và nội dung `brief.md` / `hints.md` mang tính giáo dục, trung tính; không chứa yếu tố chính trị, phân biệt đối xử, bạo lực hay xúc phạm.
- [ ] **Không lưu flag tĩnh:** Tuyệt đối không đặt chuỗi `FLAG{...}` trong `seed.ts`, `brief.md`, `hints.md` hay theme; luôn dùng cơ chế đánh dấu (`note_kind = 'flag'`) và tính flag động bằng `flagFor(secret, tenant)`.
- [ ] **Không nhúng bí mật/khoá thật:** Mật khẩu các tài khoản NPC trong `seed.ts` được dẫn xuất theo tenant bằng `derive(secret, 'pw', tenant, ...)`; không chứa `MASTER_SECRET`, `AKIA...`, `ghp_...`, `AIza...` hay token thật.
- [ ] **Vượt qua cổng kiểm thử tự động:** Chạy thành công `npx tsx --test cli/seed-data-audit.test.ts`, `npx tsx cli/lab.ts lint`, `npm run typecheck`, `npm test` và `npm run verify`.
