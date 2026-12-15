# Phạm vi secret và dữ liệu nộp flag

Theo quyết định PLN-003 (`docs/04-DECISIONS.md`). Bảng này dùng làm checklist khi
thêm secret hoặc đổi cách ghi submission.

## Ai giữ secret nào

| Thành phần | MASTER_SECRET | labSecret | LAB_API_KEY | Service account Firebase |
|---|:-:|:-:|:-:|:-:|
| Portal server | Có | Tính được mọi lab | Có | Có |
| App lab | Không | Chỉ của chính nó | Có | Không |
| Orchestrator | Không | Không | Không | Không |
| Client (trình duyệt) | Không | Không | Không | Không (chỉ config công khai) |
| Repo, log, wiki | Không | Không | Không | Không |

## Dữ liệu một lần nộp flag

| Trường hợp | Lưu gì | Ai đọc |
|---|---|---|
| Nộp sai thường | `uid`, `labId`, thời điểm, băm có khoá, độ dài | Quản trị viên |
| Nộp đúng | `uid`, `labId`, `correct`, `solvedAt`; không lưu giá trị | Quản trị viên |
| Flag người khác | Như trên + giá trị nguyên văn + `belongsToUid`, `suspicious` | Quản trị viên |
| Nộp lại lab đã giải | Không ghi bản mới | — |

Phản hồi cho người nộp luôn cùng hình dạng với nộp sai khi flag là của người khác.

## Thời hạn

180 ngày cho `submissions` và `hint_notes`; xoá tài khoản xoá ngay.

## Khi nghi lộ

| Nghi lộ | Làm gì |
|---|---|
| Một lab | Tăng `secretVersion` của lab đó, deploy lại lab |
| `MASTER_SECRET` | Sinh mới, cập nhật portal, khởi động lại portal và mọi lab; xem `docs/runbooks/SECRET-LEAK.md` |
| Service account | Thu hồi key, tạo key mới |

Luôn xoay trước, dọn sau.

## Việc kéo theo (chưa làm)

- [ ] `TASKS.md` P0-15: sửa "kèm giá trị" theo bảng trên
- [ ] Schema `lab.yaml`: thêm `secretVersion`
- [ ] `core/crypto.ts` và `docs/FLAG-SYSTEM.md`: thêm version vào `labSecret`
- [ ] `core/store.ts`: đổi cách ghi `submissions`
- [ ] Trang `/privacy`: ghi thời hạn 180 ngày
