# Runbook: Hết đĩa trên VPS (`OBS-042`)

## 1. Dấu hiệu nhận biết

- Ghi SQLite (`data/lab-*`), log container hoặc `npm run build` báo `ENOSPC: no space left on device`.

## 2. Kiểm tra nhanh

```bash
df -h
du -sh data/* .next/ /var/lib/docker/
```

## 3. Khắc phục ngay

1. Dọn sản phẩm build và dữ liệu tạm cũ bằng `npx tsx cli/clean.ts` (hoặc `docker system prune -f` nếu chạy container).
2. Xoá dữ liệu `rate` hết hạn trên Firestore: `npm run db -- prune`.
3. Xoá các thư mục SQLite lab cũ không còn dùng trong `data/lab-*` (không xoá dữ liệu người học đang phiên thực hành).

## 4. Hậu kiểm

- Kiểm tra `df -h` còn trống >= 20% và `GET /healthz` trả `200`.
