# Quy trình review và bảo vệ nhánh `main`

## 1. Quy tắc bắt buộc trên GitHub Branch Protection (`main`)

Admin repo (`@nguyenloc110905-coder`) bật tại **Settings → Branches → Branch protection rules (`main`)**:

1. **Require a pull request before merging**
   - Tối thiểu **1 approval** cho PR thường; **2 approval** cho PR chạm phạm vi bảo mật trọng yếu (`/core/`, `/firestore.rules`, `/apps/portal/`, `/apps/lab-shop/`, `/labs/`).
   - Bật **Require review from Code Owners** (`.github/CODEOWNERS`).
   - Bật **Dismiss stale pull request approvals when new commits are pushed**.
2. **Require status checks to pass before merging**
   - Bật check `verify` (từ workflow `.github/workflows/verify.yml`).
3. **Do not allow bypassing the above settings** (áp dụng cho cả admin khi merge code thường).

## 2. Kiểm chứng khi đã bật trên GitHub

- Mở PR thử vào `main` khi chưa có approval hoặc khi CI `verify` chưa xanh → nút **Merge pull request** bị khoá.
