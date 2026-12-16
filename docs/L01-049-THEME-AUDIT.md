# Rà soát phân công theme Chương 1 — Không trùng theme liền nhau (`L01-049`)

- **Phạm vi**: 4 bài lab hướng dẫn (`guided`) của Chương 1 (khớp bảng phân công `THM-035`) và bài thi tổng hợp cuối chương (`capstone`).
- **Quy tắc kiểm tra**: Không có hai bài lab liền nhau nào trong chuỗi học sử dụng cùng một `theme`, và bài thi cuối chương sử dụng theme riêng (`marketplace`) chưa xuất hiện trong 4 bài lab trước đó.
- **Kết luận**: **Đạt** — cả 4 cặp liền kề đều dùng theme khác nhau và file thực tế hiện có trong repo (`labs/ch01-orders-idor/lab.yaml`) khớp hoàn toàn với phân công.

## 1. Bảng phân công theme Chương 1 theo thứ tự

| Thứ tự   | Mã lab                     | Chế độ (`mode`) | Chủ đề lỗ hổng                                                | Theme (`lab.yaml`) | Thương hiệu / Bối cảnh              | Nguồn phân công                |
| -------- | -------------------------- | --------------- | ------------------------------------------------------------- | ------------------ | ----------------------------------- | ------------------------------ |
| Lab 1    | `ch01-orders-idor`         | `guided`        | Truy cập trực tiếp đối tượng không kiểm quyền (IDOR đơn hàng) | `minimart`         | MiniMart — Tạp hóa                  | `THM-035`                      |
| Lab 2    | `ch01-profile-mass-assign` | `guided`        | Gán thuộc tính hàng loạt (Mass Assignment)                    | `fashion`          | Linen & Loom — Thời trang           | `THM-035`                      |
| Lab 3    | `ch01-admin-access`        | `guided`        | Thiếu kiểm tra quyền theo chức năng / khu quản trị            | `electronics`      | VoltTech — Điện tử                  | `THM-035`                      |
| Lab 4    | `ch01-checkout-workflow`   | `guided`        | Bỏ bước trong luồng nghiệp vụ thanh toán                      | `bookstore`        | Hiệu Sách Phố Cổ — Nhà sách         | `THM-035`                      |
| Capstone | `ch01-capstone`            | `capstone`      | Bài thi tổng hợp cuối Chương 1                                | `marketplace`      | Theme riêng (chưa dùng trong 4 lab) | Rà soát `L01-049` (khác Lab 4) |

Chuỗi theme tuần tự toàn Chương 1:

`minimart` → `fashion` → `electronics` → `bookstore` → `marketplace`

Cả 5 bài trong Chương 1 sử dụng 5 theme đôi một khác nhau (không trùng liền kề và không lặp lại trong toàn chương).

## 2. Kết quả rà soát từng cặp liền kề

| Cặp liền kề      | Bài trước (`theme`)                    | Bài sau (`theme`)                      | Trùng theme? | Kết quả |
| ---------------- | -------------------------------------- | -------------------------------------- | ------------ | ------- |
| Lab 1 ↔ Lab 2    | `ch01-orders-idor` (`minimart`)        | `ch01-profile-mass-assign` (`fashion`) | Không        | Đạt     |
| Lab 2 ↔ Lab 3    | `ch01-profile-mass-assign` (`fashion`) | `ch01-admin-access` (`electronics`)    | Không        | Đạt     |
| Lab 3 ↔ Lab 4    | `ch01-admin-access` (`electronics`)    | `ch01-checkout-workflow` (`bookstore`) | Không        | Đạt     |
| Lab 4 ↔ Capstone | `ch01-checkout-workflow` (`bookstore`) | `ch01-capstone` (`marketplace`)        | Không        | Đạt     |

Tổng hợp: **4/4 cặp liền kề đạt yêu cầu** (`minimart ≠ fashion`, `fashion ≠ electronics`, `electronics ≠ bookstore`, `bookstore ≠ marketplace`).

## 3. Đối chiếu thực tế với `labs/*/lab.yaml` trong repo

Kết quả quét thư mục `labs/` tại thời điểm rà soát:

| Đường dẫn `lab.yaml`                     | Trạng thái trong repo | `theme` thực tế | `theme` theo bảng phân công | Kiểm chứng file theme (`apps/lab-shop/themes/`)                    | Kết quả đối chiếu |
| ---------------------------------------- | --------------------- | --------------- | --------------------------- | ------------------------------------------------------------------ | ----------------- |
| `labs/ch01-orders-idor/lab.yaml`         | Đã tồn tại            | `minimart`      | `minimart`                  | Đã có `minimart.json` (`brand: "MiniMart"`, tạp hoá online)        | Khớp              |
| `labs/ch01-profile-mass-assign/lab.yaml` | Chưa khởi tạo         | —               | `fashion`                   | Khởi tạo cùng task lab / bộ theme tương ứng                        | Chờ khởi tạo      |
| `labs/ch01-admin-access/lab.yaml`        | Chưa khởi tạo         | —               | `electronics`               | Khởi tạo cùng task lab / bộ theme tương ứng                        | Chờ khởi tạo      |
| `labs/ch01-checkout-workflow/lab.yaml`   | Chưa khởi tạo         | —               | `bookstore`                 | Khởi tạo cùng task lab / bộ theme tương ứng                        | Chờ khởi tạo      |
| `labs/ch01-capstone/lab.yaml`            | Chưa khởi tạo         | —               | `marketplace`               | Khởi tạo cùng bài thi cuối chương (dùng theme riêng `marketplace`) | Chờ khởi tạo      |

Chi tiết kiểm chứng trực tiếp trên `labs/ch01-orders-idor/lab.yaml`:

- `id`: `ch01-orders-idor`
- `chapter`: `1`
- `template`: `shop`
- `theme`: `minimart`
- `mode`: `guided`
- File theme tương ứng `apps/lab-shop/themes/minimart.json`: `brand = "MiniMart"`, `tagline = "Tạp hoá online, giao trong ngày"`.

## 4. Kiểm chứng tự động

Quy tắc không trùng theme liền nhau và đối chiếu `labs/*/lab.yaml` được kiểm chứng tự động tại `apps/lab-shop/themes/l01-049-audit.test.ts`:

```bash
npx tsx --test apps/lab-shop/themes/l01-049-audit.test.ts
```
