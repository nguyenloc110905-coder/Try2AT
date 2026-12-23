# Tài liệu biến môi trường (Try2AT)

Tài liệu phân loại toàn bộ biến môi trường dùng cho Portal, Web, Orchestrator và Lab. Không commit secret thật; dùng `npm run setup` hoặc `.env.example` ở môi trường cục bộ.

## 1. Biến Portal (`apps/portal`)

| Biến                       | Bắt buộc                        | Secret | Mô tả                                                                                   |
| -------------------------- | ------------------------------- | ------ | --------------------------------------------------------------------------------------- |
| `MASTER_SECRET`            | Có (>= 32 ký tự)                | **Có** | Khoá gốc suy `labSecret` và ký cookie phiên `psess`; chỉ Portal giữ                     |
| `PORTAL_PORT`              | Không (`3000`)                  | Không  | Cổng lắng nghe của Portal API                                                           |
| `STORE`                    | Không (`memory`)                | Không  | `memory` (dev/test) hoặc `firestore` (prod/emulator)                                    |
| `STORE_FILE`               | Không (`data/portal.json`)      | Không  | Đường dẫn file JSON khi `STORE=memory`                                                  |
| `INVITES`                  | Có (nếu bật mã mời)             | **Có** | Danh sách `code:uid:name[:staff]` cách nhau bằng dấu phẩy                               |
| `CODE_LOGIN`               | Không (`1`)                     | Không  | `1` cho phép đăng nhập bằng mã mời; `0` tắt                                             |
| `SOCIAL_LOGIN`             | Không (`0`)                     | Không  | `1` bật đăng nhập Google/GitHub/Facebook/Email qua Firebase Auth                        |
| `GITHUB_LOGIN`             | Không (`1`)                     | Không  | `0` ẩn nút GitHub; nút cũng tự ẩn khi Firebase chưa bật GitHub                          |
| `FACEBOOK_LOGIN`           | Không (`1`)                     | Không  | `0` ẩn nút Facebook; nút cũng tự ẩn khi Firebase chưa bật Facebook                      |
| `WEB_ORIGIN`               | Không (`http://localhost:3001`) | Không  | Origin hợp lệ để kiểm tra CSRF                                                          |
| `LAB_URL_TEMPLATE`         | Không (`http://127.0.0.1:4100`) | Không  | Mẫu URL mở lab (`{lab}` thay bằng `labId`)                                              |
| `ALLOW_UNVERIFIED`         | Không (`0`)                     | Không  | `1` cho phép hiện lab chưa có trong `data/health.json` (chỉ dùng dev)                   |
| `SECURE_COOKIES`           | Không (`0`)                     | Không  | `1` đặt cờ `Secure` cho cookie (bật sau HTTPS)                                          |
| `TRUST_PROXY`              | Không (`0`)                     | Không  | `1` tin header `X-Forwarded-*` sau reverse proxy                                        |
| `REQUIRE_RULES_ACCEPTANCE` | Không (`0`)                     | Không  | `1` bắt buộc người học đồng ý `/rules` (`rulesAcceptedAt`) trước khi mở lab (`LEG-017`) |
| `LAB_PROGRESSION`          | Không (`0`)                     | Không  | `1` khóa lab theo thứ tự chương; mặc định mọi lab mở cho mọi tài khoản                  |

## 2. Biến Firebase / Firestore

| Biến                             | Bắt buộc                  | Secret | Mô tả                                                         |
| -------------------------------- | ------------------------- | ------ | ------------------------------------------------------------- |
| `FIREBASE_PROJECT_ID`            | Khi dùng Firestore/Social | Không  | ID project Firebase (`demo-try2at` cho emulator)              |
| `GOOGLE_APPLICATION_CREDENTIALS` | Khi dùng Firestore thật   | **Có** | Đường dẫn JSON Service Account (vai trò Cloud Datastore User) |
| `FIRESTORE_EMULATOR_HOST`        | Khi dùng emulator         | Không  | Ví dụ `127.0.0.1:8080`                                        |
| `FIREBASE_AUTH_EMULATOR_HOST`    | Khi dùng emulator         | Không  | Ví dụ `127.0.0.1:9099`                                        |

## 3. Biến Web (`apps/web` — công khai với trình duyệt)

| Biến                               | Bắt buộc                        | Secret | Mô tả                                       |
| ---------------------------------- | ------------------------------- | ------ | ------------------------------------------- |
| `PORTAL_URL`                       | Không (`http://localhost:3000`) | Không  | URL Portal API cho Next.js rewrite `/api/*` |
| `NEXT_PUBLIC_FIREBASE_API_KEY`     | Khi bật Social Login            | Không  | API key client Firebase                     |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Khi bật Social Login            | Không  | Auth domain Firebase                        |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID`  | Khi bật Social Login            | Không  | Project ID phía client                      |

## 4. Biến Orchestrator & Lab

| Biến                | Bắt buộc                | Secret | Mô tả                                                     |
| ------------------- | ----------------------- | ------ | --------------------------------------------------------- |
| `ORCHESTRATOR_PORT` | Không (`4010`)          | Không  | Cổng lắng nghe của `apps/orchestrator`                    |
| `LAB_ID`            | Có (trong app lab)      | Không  | Mã lab đang chạy                                          |
| `LAB_SECRET`        | Có (trong app lab)      | **Có** | Secret riêng của lab (`labSecret(MASTER_SECRET, LAB_ID)`) |
| `DATA_DIR`          | Không (`data/lab-<id>`) | Không  | Thư mục lưu SQLite theo tenant                            |
