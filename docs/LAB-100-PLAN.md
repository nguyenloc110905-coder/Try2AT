# Kế hoạch 126 lab công khai (cập nhật khi làm)

Đích: mỗi trong 31 chủ đề có ít nhất 4 lab live. Đã xong: 34 cũ + 92 mới = 126 công khai (+6 lab thi), mỗi chủ đề 4–6 lab, verify 132/132, giải qua portal bằng tài khoản Free 126/126 (chạy local, chưa đưa lên production; khi đưa lên cần LAB_SECRETS_JSON đủ mọi lab). Đợt bổ sung 2026-12-22: thêm 15 lab cơ chế riêng = 141 công khai, verify 147/147, giải qua giao diện bằng trình duyệt 141/141.

## Quy tắc

- Độ khó: **A**pprentice = 1 bước, đầu vào lộ rõ. **P**ractitioner = 2–3 bước, phải khám phá hoặc vượt một lớp phòng thủ. **E**xpert = chuỗi từ 3 bước, hoặc lỗi nằm ở chỗ hai thành phần hiểu khác nhau, có phòng thủ thật.
- Mỗi lab có "nút thắt" riêng, không chép nguyên bài kinh điển của nền tảng khác.
- Không có đường tắt: verify.negative phải thử các payload/đường giải hiển nhiên và chứng minh chúng không ra flag.
- Không bắt brute force bằng tay; không cần công cụ trả phí; mọi thứ giải được ngay trong trang lab.
- Lab mới dùng chapter >= 2 (giữ nguyên điều kiện capstone chương 1). Trạng thái lưu theo Db của tenant để Reset Lab xoá sạch.

## Hạ tầng (apps/lab-shop/kit/)

| Module                                                                                                               | Dùng cho                                               |
| -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| workbench (nâng cấp: gửi lặp có biến đếm, công cụ encode/HMAC)                                                       | mọi lab API                                            |
| victim.ts (parse5 + QuickJS: trình duyệt nạn nhân, cookie SameSite, CSP, khung, click) + trang exploit của người học | xss, csrf, clickjacking, dom, oauth, cors, host, cache |
| rawhttp.ts (chuỗi front-end/back-end phân tích byte)                                                                 | smuggling, host header                                 |
| shell.ts (shell ảo)                                                                                                  | cmdi, upload, deser                                    |
| expr.ts (ngôn ngữ biểu thức an toàn)                                                                                 | ssti, deser, nosql where                               |
| socket.ts (kênh WebSocket mô phỏng)                                                                                  | websockets                                             |

## Danh mục lab mới (id — độ khó — nút thắt)

- xss: ch04-xss-reflected A (tên bị lọc thẻ script, còn event handler) · ch04-xss-stored A (đánh giá sản phẩm, moderator đọc) · ch04-xss-js-string P (chuỗi trong script, nháy bị escape nhưng `\` thì không) · ch04-xss-csp-bypass E (CSP chỉ 'self' + endpoint JSONP cũ)
- csrf: ch04-csrf-get-mutation A (link "huỷ cảnh báo" đổi email bằng GET) · ch04-csrf-token-scope P (token không gắn phiên) · ch04-csrf-content-type P (chỉ chặn application/json, text/plain lọt) · ch04-csrf-referer-flaw E (kiểm Referer bằng contains + nạn nhân gửi Referer theo policy của trang)
- clickjacking: ch04-clickjack-basic A · ch04-clickjack-framebuster P (framebuster bị sandbox vô hiệu) · ch04-clickjack-prefill P (điền sẵn bằng query) · ch04-clickjack-multistep E (hai lần bấm, hai toạ độ)
- dom-based: ch04-dom-open-redirect A (token đi theo redirect) · ch04-dom-postmessage P (không kiểm origin) · ch04-dom-postmessage-regex P (regex origin thiếu neo) · ch04-dom-clobbering E (ghi đè cấu hình bằng HTML đã lọc script)
- oauth: ch02-oauth-state A (liên kết tài khoản CSRF) · ch02-oauth-redirect P (redirect_uri so tiền tố + open redirect trên client) · ch02-oauth-email-link P (IdP không xác minh email) · ch02-oauth-token-replay E (token của client khác được chấp nhận + code/scope)
- cors: ch04-cors-reflect A · ch04-cors-null P · ch04-cors-prefix-regex P · (ch04-cors-config đã có)
- authentication: ch02-logout-revocation P
- jwt: ch02-jwt-kid-lookup P
- sql-injection: ch03-sqli-second-order E
- business-logic: ch01-currency-rounding P (đặt id ch02-)
- race-conditions: ch02-race-wallet-withdraw P · ch02-race-multi-endpoint P · ch02-race-webhook-idempotency E (khoá chống trùng dùng lại cho đơn khác)
- graphql: ch05-graphql-suggestions P · ch05-graphql-private A
- llm-security: ch06-llm-system-leak A · ch06-llm-indirect P (duyệt một đằng chạy một nẻo, agent tất định)
- mcp-security: ch06-mcp-authz A · ch06-mcp-path-scope P · ch06-mcp-tool-poisoning P · ch06-mcp-cross-tenant E (cache trả lời nhầm người)
- api-testing: ch05-api-mass-assign A · ch05-api-sspp P · ch05-api-webhook-replay E (JSON trùng khoá, chữ ký đúng)
- information-disclosure: ch01-info-backup-file A · ch01-info-sourcemaps P · ch01-info-timing-oracle E (id đặt ch02-)
- path-traversal: ch05-path-filter P · ch05-path-double-encode P · ch05-path-zip-slip E
- file-upload: ch05-upload-mime A · ch05-upload-extension A · ch05-upload-filename-path P · ch05-upload-polyglot E
- ssrf: ch03-ssrf-localhost A · ch03-ssrf-redirect P · ch03-ssrf-dns-rebinding E
- ssti: ch03-ssti-error-page P · ch03-ssti-email-subject A · ch03-ssti-sandbox E
- os-command-injection: ch03-cmdi-argument-flag P · ch03-cmdi-blind P · ch03-cmdi-filter-bypass E
- xxe: ch03-xxe-xinclude P · ch03-xxe-svg-upload P · ch03-xxe-blind-oob E
- insecure-deserialization: ch03-deser-cookie A · ch03-deser-type-juggle P · ch03-deser-yaml-load P · ch03-deser-gadgets E
- nosql-injection: ch03-nosql-filter-param A · ch03-nosql-update-op P · ch03-nosql-extract E
- prototype-pollution: ch04-proto-query-parse A · ch04-proto-json-patch P · ch04-proto-server E
- request-smuggling: ch05-smuggle-ambiguous-hdr A · ch05-smuggle-clte P · ch05-smuggle-tecl P · ch05-smuggle-te-obfuscation E
- host-header: ch05-host-reset A · ch05-host-x-forwarded P · ch05-host-routing P · ch05-host-dangling-link E
- web-cache: ch04-cache-static-ext A · ch04-cache-deception P · ch04-cache-fat-get E
- websockets: ch04-ws-message A · ch04-ws-cswsh P · ch04-ws-room-idor P · ch04-ws-session-expiry E (gỡ quyền nhưng kênh còn sống)
- cryptography: ch02-crypto-math-random P · ch02-crypto-ecb-mode P · ch02-crypto-nonce-reuse E · ch02-crypto-weak-hash A

## Sửa lab cũ

- ch02-rate-limit-header: gửi lặp có biến đếm trong workbench. ch02-jwt-weak-secret: kèm wordlist + công cụ ký. ch04-proto-merge-basic: lộ tên thuộc tính.
- ch03-cmdi-simple / nosql-auth / xxe-files / ssti-basic: mô phỏng rộng hơn ($(), backtick, $regex, nháy đơn, biểu thức thật).
- hr-directory / rag-scope: đổi cơ chế để không trùng filter-scope.

## Trạng thái

- [x] Cài parse5 8.0.1, quickjs-emscripten 0.32.0
- [x] kit: workbench, lab.ts, client-lab.ts, victim.ts, dom-prelude.ts, shell.ts, expr.ts, gql.ts (còn rawhttp.ts, socket.ts)
- [ ] 99 lab (đã xong và đạt verify 51: xss, csrf, clickjacking, dom, oauth, cors, auth, jwt, sqli, bl, race, graphql, llm, mcp, api, info). Định nghĩa lab nằm ở scratchpad b-*.mjs + mk.mjs
- [ ] sửa lab cũ - [ ] topics.ts/learning path/test đếm - [ ] rà đường tắt - [ ] giải như người dùng
- Triển khai sau (chỉ khi được yêu cầu): LAB_SECRETS_JSON phải có đủ lab mới trên Render.
