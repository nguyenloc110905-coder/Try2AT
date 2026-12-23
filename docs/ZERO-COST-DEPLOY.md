# Zero-Cost Production Deployment Guide (Vercel Free + Render Free + Firebase Spark)

> **Hướng dẫn triển khai Production miễn phí 0 USD (không cần thẻ tín dụng)** cho **Try2AT Web Security Academy** sử dụng:
>
> - **Frontend (`apps/web`, Next.js 15)** trên **Vercel Free (Hobby)**
> - **Backend (`try2at-portal` & `try2at-lab-hub`)** trên **Render Free Blueprint (`render.yaml`)**
> - **Auth & Database** trên **Firebase Spark (`try2at-18d1b`)** (Firestore + Firebase Auth)

---

## 1. Kiến trúc triển khai 0 USD / Architecture Overview

```text
Browser (HTTPS)
   │
   ▼
Vercel Free (`apps/web` · Next.js 15 · region sin1)
   ├── Static & SSR Academy UI (31 topics, 248 curated scenarios, 141 live labs)
   └── Same-origin rewrite `/api/*` ──▶ Render Free: `try2at-portal`
                                            ├── Express API (`apps/portal/server.ts`)
                                            ├── Firebase Spark Auth + Firestore (`try2at-18d1b`)
                                            └── Signed tenant launch ──▶ Render Free: `try2at-lab-hub`
                                                                           └── 147 isolated Class A labs (`MULTI_LAB=1`, `LAB_STORAGE=memory`)
```

### Nguyên tắc bảo mật bắt buộc / Mandatory Security Boundaries

1. **Không bao giờ commit secret thật** vào Git, `vercel.json`, hoặc `render.yaml`. Toàn bộ biến bí mật trong `render.yaml` đều đặt `sync: false`.
2. **Tách biệt khóa (`FLG-021`)**: `MASTER_SECRET` **chỉ** tồn tại ở `try2at-portal`. Dịch vụ `try2at-lab-hub` **chỉ** nhận `LAB_SECRETS_JSON` đã suy dẫn riêng cho từng lab — tuyệt đối không cấp `MASTER_SECRET` cho Lab Hub.
3. **Firestore Deny-All**: Giữ nguyên `firestore.rules` ở chế độ deny-all với client SDK; mọi thao tác đọc/ghi dữ liệu đi qua `try2at-portal` bằng Service Account (Admin SDK). Xem thêm [FIREBASE-SETUP.md](FIREBASE-SETUP.md) và [ENV.md](ENV.md).

---

## 2. Bước 1 — Chuẩn bị Firebase Spark (`try2at-18d1b`) / Step 1: Firebase Spark Setup

1. Mở [Firebase Console](https://console.firebase.google.com/) và chọn project **`try2at-18d1b`** (gói **Spark — 0 USD**, không cần thẻ tín dụng).
2. **Firestore Database**:
   - Tạo database ở chế độ Production (khuyên dùng region `asia-southeast1` gần Việt Nam).
   - Xác nhận `firestore.rules` từ chối toàn bộ truy cập trực tiếp từ trình duyệt (xem [FIREBASE-SETUP.md](FIREBASE-SETUP.md)).
3. **Firebase Authentication**:
   - Bật nhà cung cấp **Google** và **Email/Password**.
   - Thêm domain Vercel của bạn (ví dụ `try2at.vercel.app`) vào **Authentication → Settings → Authorized domains**.
   - Bật **GitHub** (nút GitHub trên trang đăng nhập chỉ hiện sau khi làm xong ba bước này):
     1. Mở [GitHub → Settings → Developer settings → OAuth Apps → New OAuth App](https://github.com/settings/developers). **Homepage URL** là domain của web (ví dụ `https://try2at.online`); **Authorization callback URL** là `https://try2at-18d1b.firebaseapp.com/__/auth/handler`.
     2. Tạo **Client secret** trong OAuth App vừa tạo.
     3. Vào **Firebase Authentication → Sign-in method → Add new provider → GitHub**, bật lên, dán Client ID và Client secret rồi lưu. Secret chỉ nằm trong Firebase, không đưa vào Render, Vercel hay Git.
4. **Web App Config (dành cho Vercel)**:
   - Vào **Project Settings → General → Your apps → Web app** và ghi lại:
     - `NEXT_PUBLIC_FIREBASE_API_KEY`
     - `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` (ví dụ `try2at-18d1b.firebaseapp.com`)
     - `NEXT_PUBLIC_FIREBASE_PROJECT_ID` (`try2at-18d1b`)
5. **Service Account JSON (dành cho `try2at-portal` trên Render)**:
   - Vào **Project Settings → Service accounts → Generate new private key** để tải file JSON.
   - Chuẩn bị nội dung JSON một dòng (minified) để dán vào biến môi trường `FIREBASE_SERVICE_ACCOUNT_JSON` trên Render. Không lưu file JSON này vào kho mã nguồn.

---

## 3. Bước 2 — Sinh khóa cục bộ / Step 2: Generate Secrets Locally

Chạy trên máy cá nhân (không lưu kết quả vào Git):

```bash
# 1. Sinh MASTER_SECRET (>= 32 ký tự hex ngẫu nhiên) và INTERNAL_API_KEY
node -e "console.log('MASTER_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log('INTERNAL_API_KEY=' + require('crypto').randomBytes(24).toString('hex'))"
```

Sau khi có `MASTER_SECRET`, sinh `LAB_SECRETS_JSON` cho toàn bộ 147 lab đang hoạt động mà không lộ `MASTER_SECRET` sang `try2at-lab-hub`:

```bash
# 2. Sinh LAB_SECRETS_JSON bằng hàm dẫn xuất HMAC chuẩn của dự án
MASTER_SECRET="<dán-master-secret-vừa-tạo>" npx tsx -e "
import { labSecret } from './core/crypto.ts';
import { listLabIds } from './core/spec.ts';
const out = Object.fromEntries(listLabIds().map((id) => [id, labSecret(process.env.MASTER_SECRET!, id)]));
console.log(JSON.stringify(out));
"
```

---

## 4. Bước 3 — Triển khai Backend trên Render Free (`render.yaml`) / Step 3: Deploy Render Blueprint

1. Đăng nhập [Render Dashboard](https://dashboard.render.com/) bằng tài khoản GitHub (gói Free không cần thẻ tín dụng).
2. Chọn **New → Blueprint** và kết nối tới repository Try2AT.
3. Render sẽ tự đọc file `render.yaml` ở thư mục gốc và đề xuất tạo 2 dịch vụ Free (region `singapore`):
   - **`try2at-portal`** (`dist/apps/portal/server.mjs`, `STORE=firestore`, `OPEN_SIGNUP=1`, `SOCIAL_LOGIN=1`)
   - **`try2at-lab-hub`** (`dist/apps/lab-shop/server.mjs`, `MULTI_LAB=1`, `LAB_STORAGE=memory`, `DATA_ROOT=:memory:`)
   - Cả hai dùng **Build Command** `npm ci --include=dev && npm run build:server`. Bản dựng sẵn khởi động nhanh hơn khoảng một nửa so với chạy TypeScript trực tiếp. Nếu dịch vụ được tạo tay trước đây, hãy đối chiếu **Settings → Build & Deploy** với `render.yaml`.
4. Điền các biến `sync: false` trong quá trình khởi tạo Blueprint (hoặc tại tab **Environment** của từng dịch vụ):

### Biến cần nhập cho `try2at-portal`

| Biến                            | Giá trị mẫu / Mô tả                                                                       |
| :------------------------------ | :---------------------------------------------------------------------------------------- |
| `MASTER_SECRET`                 | Chuỗi 64 ký tự hex tạo ở Bước 2                                                           |
| `INTERNAL_API_KEY`              | Chuỗi 48 ký tự hex tạo ở Bước 2                                                           |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Nội dung minified JSON của Firebase Service Account                                       |
| `WEB_ORIGIN`                    | URL public của Vercel frontend, ví dụ `https://try2at.vercel.app` (không có dấu `/` cuối) |
| `LAB_URL_TEMPLATE`              | `https://try2at-lab-hub.onrender.com/lab/{lab}` (thay đúng subdomain Render của bạn)      |

### Biến cần nhập cho `try2at-lab-hub`

| Biến               | Giá trị mẫu / Mô tả                                                    |
| :----------------- | :--------------------------------------------------------------------- |
| `WEB_ORIGIN`       | URL public của Vercel frontend, ví dụ `https://try2at.vercel.app`      |
| `LAB_SECRETS_JSON` | Chuỗi JSON sinh ra từ Bước 2 (chỉ chứa `labSecret` riêng của từng lab) |

5. Nhấn **Apply** và đợi cả 2 dịch vụ đạt trạng thái **Live** (`/healthz` trả về HTTP 200).
   - Kiểm tra nhanh:
     - `https://<your-portal>.onrender.com/api/healthz`
     - `https://<your-lab-hub>.onrender.com/healthz` (phải hiển thị `{"ok":true,"labs":147}`)

---

## 5. Bước 4 — Triển khai Frontend trên Vercel Free (`vercel.json`) / Step 4: Deploy Web on Vercel

1. Đăng nhập [Vercel Dashboard](https://vercel.com/) bằng GitHub (gói **Hobby — 0 USD**).
2. Chọn **Add New → Project** và import repository Try2AT.
3. Giữ nguyên **Root Directory** là thư mục gốc `.` — file `vercel.json` đã cấu hình sẵn:
   - `framework`: `nextjs`
   - `installCommand`: `npm ci`
   - `buildCommand`: `npm run web:build`
   - `outputDirectory`: `apps/web/.next`
   - `regions`: `["sin1"]`
4. Thêm các **Environment Variables** trên Vercel (cho môi trường Production):

| Biến                               | Giá trị                                                                          |
| :--------------------------------- | :------------------------------------------------------------------------------- |
| `PORTAL_API_URL`                   | `https://<your-portal>.onrender.com` (Render URL của `try2at-portal`)            |
| `LAB_ORIGIN`                       | `https://<your-lab-hub>.onrender.com` (để CSP `frame-src` cho phép mở lab nhúng) |
| `NEXT_PUBLIC_FIREBASE_API_KEY`     | API key Web App từ Bước 1                                                        |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | `try2at-18d1b.firebaseapp.com`                                                   |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID`  | `try2at-18d1b`                                                                   |

5. Nhấn **Deploy**. Sau khi có domain thật (ví dụ `https://try2at.vercel.app`):
   - Cập nhật lại `WEB_ORIGIN` trên cả `try2at-portal` và `try2at-lab-hub` khớp chính xác domain Vercel.
   - Thêm domain Vercel vào **Firebase Authentication → Authorized domains**.

---

## 6. Kiểm tra sau triển khai / Post-Deploy Verification Checklist

- [ ] Mở trang chủ Vercel: giao diện Academy hiển thị đầy đủ **31 chủ đề**, **248 kịch bản thực hành**, và **141 live labs** (6 lab còn lại chỉ dùng trong bài thi).
- [ ] Đăng nhập bằng Google (Firebase Auth): phiên cookie `psess` (`HttpOnly`, `Secure`, `SameSite=Lax`) được cấp qua rewrite `/api/*` cùng origin.
- [ ] Đăng nhập bằng GitHub, nếu đã bật ở Bước 1.
- [ ] Dùng một tài khoản free mới, xác nhận không lab nào bị khóa ở trang Labs.
- [ ] Chấp nhận `/rules` (Rules of Engagement), sau đó mở thử một lab (ví dụ `ch01-orders-idor` hoặc `ch03-file-viewer`).
- [ ] Xác nhận lab khởi chạy ổn định trên `try2at-lab-hub` với bộ nhớ riêng theo từng người học (`LAB_STORAGE=memory`, `DATA_ROOT=:memory:`).
- [ ] Nộp flag động từ lab về Portal và kiểm tra tiến độ được lưu bền vững trên Firestore.

---

## 7. Lưu ý vận hành gói miễn phí / Free-Tier Operational Notes

- **Cold start trên Render Free**: Dịch vụ Render Free tự ngủ sau 15 phút không có lưu lượng; request đầu tiên sau khi ngủ mất khoảng 40–50 giây để khởi động lại (đo ngày 2026-12-24, trước khi có bản dựng sẵn). Trang chủ gọi đánh thức Portal, trang Home và Labs gọi đánh thức Lab Hub, và web hiện thông báo khi phải chờ. Không giữ cả hai dịch vụ thức 24/7: hai dịch vụ sẽ vượt 750 giờ miễn phí mỗi tháng.
- **Bộ nhớ tạm của Lab Hub (`:memory:`)**: Khi `try2at-lab-hub` restart, trạng thái phiên lab in-memory sẽ tự làm mới sạch sẽ; toàn bộ tiến độ giải bài, điểm số, và chứng chỉ của học viên vẫn an toàn tuyệt đối trong **Firestore** của `try2at-portal`.
- **Nâng cấp sau này**: Khi lượng người học tăng cao, bạn có thể chuyển đổi trơn tru sang Cloud Run hoặc VPS theo [INFRASTRUCTURE.md](INFRASTRUCTURE.md) và [runbooks/DEPLOYMENT.md](runbooks/DEPLOYMENT.md) mà không cần thay đổi mã nguồn.
