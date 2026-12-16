# Mô hình dữ liệu Firestore (v4)

Nguồn sự thật trong code: `core/schema.ts`. Mọi truy cập đi qua `PortalStore` (`core/store.ts`), chỉ portal giữ credential.
**Không có collection flag**: flag được tính bằng HMAC khi cần, không lưu ở đâu cả.

## Collection

| Collection | Document ID | Trường chính | Ghi chú |
|---|---|---|---|
| `users` | `userId` (do mã mời quy định) | `name`, `role` (`student`\|`staff`), `createdAt`, `lastLoginAt`, `disabled?` | `createdAt` chỉ đặt một lần; `disabled` do thu hồi lời mời |
| `progress` | `{userId}_{labId}` | `uid`, `labId`, `firstOpenAt`, `lastActivityAt`, `activeMinutes`, `wrongSubmits`, `solvedAt?` | Quyết định mở gợi ý L2/L4 |
| `progress/{id}/notes` | tự sinh | `text`, `ts` | Ghi chú "đã thử gì", ≥3 dòng mở L3 |
| `submissions` | tự sinh | `uid`, `labId`, `value`, `correct`, `ts` | Log mọi lần nộp, kèm giá trị |
| `reviewQueue` | tự sinh | `uid`, `labId`, `value`, `ownerUid`, `ts` | Flag của người khác bị nộp lên; người đứng lớp xem, không tự phạt |
| `events` | tự sinh | `uid`, `type` (`login`\|`launch`\|`solve`), `labId?`, `provider?`, `ts` | Nhật ký hoạt động; `solve` chỉ ghi lần giải đầu |
| `identities` | `{provider}_{firebaseUid}` | `userId`, `ts` | Đăng nhập Google/Facebook → tài khoản |
| `invites` | `sha256(mã chuẩn hoá)` | `userId`, `name`, `role`, `label?`, `createdBy`, `createdAt`, `revoked` | Lời mời do người đứng lớp tạo. **Chỉ lưu băm**; mã hiện đúng một lần lúc tạo |
| `feedback` | `{userId}_{labId}` | `uid`, `labId`, `difficulty` (1–5), `comment?`, `ts` | Chỉ gửi được sau khi giải xong; gửi lại thì ghi đè |
| `announcements` | tự sinh | `title`, `body`, `createdBy`, `createdAt` | Hiện trên trang chủ (3 mục mới nhất) |
| `reports` | tự sinh | `uid`, `title`, `body`, `status` (`new`\|`accepted`\|`fixed`\|`rejected`), `note?`, `createdAt`, `updatedAt` | Báo lỗi portal; giới hạn 5 báo cáo/giờ/người |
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

## Vận hành

```
npm run db -- init          # ghi meta/schema, in số document mỗi collection (idempotent)
npm run db -- stats         # phiên bản mô hình + số document
npm run db -- prune         # xoá bộ đếm `rate` đã hết hạn
npm run db -- purge-test    # LIỆT KÊ dữ liệu do test tạo; thêm --yes để xoá đúng các mục đó
```

Dọn dữ liệu: TTL tự động của Firestore cần gói Blaze nên không bật. Dữ liệu `rate` rất nhỏ (cỡ người × lab + IP); chạy `prune` thỉnh thoảng là đủ. Trường `expireAt` đã sẵn để bật TTL sau này (`rate.expireAt`).

## Thay đổi phiên bản
Tăng `SCHEMA_VERSION` trong `core/schema.ts` khi đổi hình dạng document, rồi `npm run db -- init`. Mô hình v3 → v4: thêm `feedback`, `announcements`, `reports`.

Mô hình v2 → v3: thêm collection `invites`, `users.disabled`, và `uid`/`labId` trong `progress`. Quy ước mới: id lab chỉ gồm chữ thường, số, `-` (để tách `{userId}_{labId}` an toàn).

Mô hình v1 → v2: thêm `users.createdAt/lastLoginAt`, collection `events`, `rate.expireAt`, `meta/schema`.

## Lời mời: hai nguồn
1. **`.env` (`INVITES`)**: dùng để khởi tạo người đứng lớp đầu tiên. Không hiện trong giao diện, không thu hồi được từ giao diện.
2. **`invites` (Firestore)**: tạo và thu hồi tại trang "Người đứng lớp → Lời mời". Mã dạng `XXXX-XXXX-XXXX` (60 bit, bỏ ký tự dễ nhầm), không phân biệt hoa thường và dấu gạch. Thu hồi sẽ khoá luôn tài khoản (`users.disabled`), phiên đang mở bị từ chối ở yêu cầu kế tiếp.

## Không lưu, chỉ tính
- **Huy hiệu, chuỗi ngày, lịch hoạt động**: tính từ `progress`, `events`, `notes` mỗi lần xem hồ sơ (`apps/portal/profile.ts`). Không có xếp hạng giữa người học (cố ý).
- **Chứng chỉ**: không có collection. Mã xác thực là chữ ký HMAC ổn định của `{userId, chương, ngày cấp}`; `/verify/<mã>` kiểm chữ ký, không cần tra cứu.
