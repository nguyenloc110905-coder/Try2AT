# Mô hình dữ liệu Firestore (v2)

Nguồn sự thật trong code: `core/schema.ts`. Mọi truy cập đi qua `PortalStore` (`core/store.ts`), chỉ portal giữ credential.
**Không có collection flag**: flag được tính bằng HMAC khi cần, không lưu ở đâu cả.

## Collection

| Collection | Document ID | Trường chính | Ghi chú |
|---|---|---|---|
| `users` | `userId` (do mã mời quy định) | `name`, `role` (`student`\|`staff`), `createdAt`, `lastLoginAt` | `createdAt` chỉ đặt một lần |
| `progress` | `{userId}_{labId}` | `firstOpenAt`, `lastActivityAt`, `activeMinutes`, `wrongSubmits`, `solvedAt?` | Quyết định mở gợi ý L2/L4 |
| `progress/{id}/notes` | tự sinh | `text`, `ts` | Ghi chú "đã thử gì", ≥3 dòng mở L3 |
| `submissions` | tự sinh | `uid`, `labId`, `value`, `correct`, `ts` | Log mọi lần nộp, kèm giá trị |
| `reviewQueue` | tự sinh | `uid`, `labId`, `value`, `ownerUid`, `ts` | Flag của người khác bị nộp lên; người đứng lớp xem, không tự phạt |
| `events` | tự sinh | `uid`, `type` (`login`\|`launch`\|`solve`), `labId?`, `provider?`, `ts` | Nhật ký hoạt động; `solve` chỉ ghi lần giải đầu |
| `identities` | `{provider}_{firebaseUid}` | `userId`, `ts` | Đăng nhập Google/Facebook → tài khoản |
| `inviteClaims` | `sha256(mã mời)` | `identity`, `ts` | Một mã chỉ gắn với một danh tính (nguyên tử) |
| `rate` | `submit_{uid}_{labId}`, `login_{ip}`, `social_{ip}` | `start`, `n`, `expireAt` | Giới hạn tốc độ; xem "Dọn dữ liệu" |
| `meta` | `schema` | `version`, `collections`, `createdAt`, `updatedAt` | Phiên bản mô hình |

Catalog lab **không** nằm trong Firestore: `lab.yaml` + `data/health.json` là nguồn duy nhất, để khỏi có hai bản sự thật.

## Truy vấn và index
Không cần composite index. `listSubmissions` lọc theo một trường rồi sắp xếp trong bộ nhớ (tối đa 500 dòng); `reviewQueue` và `events` sắp theo `ts` (index một trường tự động).

## Truy cập và bảo mật
- Client không bao giờ nói chuyện trực tiếp với Firestore; portal dùng Admin SDK (bỏ qua rules).
- `firestore.rules`: từ chối tất cả (lớp dự phòng). Database Enterprise của dự án này từ chối upload rules, nhưng không có rules thì client cũng bị chặn (đã kiểm: request ẩn danh trả 403).
- Service account chỉ cần vai trò **Cloud Datastore User**. Chỉ portal được mount khoá; app lab và admin bot không bao giờ có.

## Những gì KHÔNG lưu (DAT-009)

Mỗi dòng dưới đây là quyết định, không phải việc chưa kịp làm. Thêm một dòng vào danh
sách "có lưu" thì phải xem lại danh sách này.

| Không lưu | Vì sao | Thay bằng |
|---|---|---|
| Flag, ở bất kỳ dạng nào | Flag suy ra từ `labSecret` và `uid`, lưu là tạo ra đường lấy flag (QĐ-04) | Tính lại khi cần |
| Mật khẩu | Do Firebase Auth giữ dưới dạng băm; ứng dụng không bao giờ chạm tới | `uid` của Firebase |
| Mã mời dạng gốc | Lộ bản sao lưu là lộ mọi lời mời chưa dùng | Chỉ lưu băm (`inviteClaims`) |
| Token, ID token, cookie phiên | Lưu token là tạo ra thứ để đánh cắp | Xác minh mỗi request |
| `MASTER_SECRET`, `labSecret`, khoá nội bộ, service account | Chỉ nằm ở biến môi trường của portal | Biến môi trường |
| Giá trị người học gõ khi nộp sai thường | Có thể chứa flag của người khác hoặc thứ nhạy cảm | Băm có khoá và độ dài (PLN-003); nguyên văn chỉ cho flag của người khác |
| Giá trị flag ở lần nộp đúng | Không cần, đã có `solvedAt` | `correct: true`, `solvedAt` |
| Địa chỉ IP thô, lâu dài | Chỉ cần để giới hạn tần suất | Khoá `rate` có `expireAt`, xoá bằng `prune` |
| Số điện thoại, ngày sinh, địa chỉ, ảnh đại diện | Không dùng tới | Không thu thập |
| Nội dung request và payload khai thác trong app lab | Dữ liệu lab là dữ liệu giả, không phải dữ liệu người học | Chỉ nằm trong SQLite của tenant, xoá khi reset |
| Dữ liệu tenant của lab trên portal | Ranh giới portal và lab | Chỉ lab giữ |
| Secret, token, flag trong log | Nguyên tắc `CONVENTIONS.md` 8.3 | Bộ lọc log và test |

Thời hạn giữ những gì **có** lưu: 180 ngày cho `submissions` và ghi chú; xoá tài khoản
xoá ngay mọi bản ghi của người đó.

## Vận hành

```
npm run db -- init          # ghi meta/schema, in số document mỗi collection (idempotent)
npm run db -- stats         # phiên bản mô hình + số document
npm run db -- prune         # xoá bộ đếm `rate` đã hết hạn
npm run db -- purge-test    # LIỆT KÊ dữ liệu do test tạo; thêm --yes để xoá đúng các mục đó
```

Dọn dữ liệu: TTL tự động của Firestore cần gói Blaze nên không bật. Dữ liệu `rate` rất nhỏ (cỡ người × lab + IP); chạy `prune` thỉnh thoảng là đủ. Trường `expireAt` đã sẵn để bật TTL sau này (`rate.expireAt`).

## Thay đổi phiên bản
Tăng `SCHEMA_VERSION` trong `core/schema.ts` khi đổi hình dạng document, rồi `npm run db -- init`. Mô hình v1 → v2: thêm `users.createdAt/lastLoginAt`, collection `events`, `rate.expireAt`, `meta/schema`.
