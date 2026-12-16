# Báo cáo rà soát chữ toàn bộ trang (`PAG-075`)

Đã rà soát toàn bộ 21 tệp trang trong `apps/web/app/` theo quy ước viết chữ giao diện (`DSN-057`): tiếng Việt tự nhiên, nhất quán thuật ngữ, không hiển thị mã trạng thái/từ tiếng Anh thô cho người học, không đổ lỗi người dùng.

## Danh sách mục đã sửa

| Trang                                           | Trước khi sửa                                                                         | Sau khi sửa                                                                              | Lý do                                                           |
| ----------------------------------------------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `apps/web/app/(app)/admin/users/page.tsx`       | Nhãn vai trò hiển thị chuỗi `staff` / `student`, cột `ID`, placeholder `Tên hoặc ID…` | Nhãn `Giảng viên` / `Học viên`, cột `Mã tài khoản`, placeholder `Tên hoặc mã tài khoản…` | Nhất quán với bộ lọc tiếng Việt cùng trang, bỏ từ tiếng Anh thô |
| `apps/web/app/(app)/labs/[id]/writeup/page.tsx` | `Writeup:`, `Writeup chưa mở khoá...`                                                 | `Lời giải chính thức:`, `Lời giải chính thức chưa mở khoá...`                            | Thống nhất với cách gọi `Lời giải (L4)` trên trang bài lab      |
| `apps/web/app/not-found.tsx`                    | `404 — Không tìm thấy trang`                                                          | `Không tìm thấy trang`                                                                   | Bỏ mã HTTP thô khỏi tiêu đề hiển thị cho người dùng             |
| `apps/web/app/maintenance/page.tsx`             | `Portal đang được nâng cấp định kỳ.`                                                  | `Nền tảng đang được nâng cấp định kỳ.`                                                   | Dùng từ tiếng Việt tự nhiên thay vì biệt ngữ nội bộ             |
| `apps/web/app/(app)/home/page.tsx`              | `không tấn công portal`, `Thấy lỗi ở portal?`                                         | `không tấn công trang nền tảng`, `Thấy lỗi trên trang nền tảng?`                         | Tránh trộn từ tiếng Anh `portal` trong hướng dẫn học viên       |
| `apps/web/app/(app)/labs/[id]/page.tsx`         | `không tấn công portal.`                                                              | `không tấn công trang nền tảng.`                                                         | Đồng nhất thuật ngữ với trang chủ                               |

## Các trang còn lại đã kiểm tra đạt quy ước

- `app/page.tsx`, `app/login/page.tsx`, `app/error.tsx`, `app/privacy/page.tsx`, `app/rules/page.tsx`, `app/layout.tsx`
- `app/(app)/layout.tsx`, `app/(app)/labs/page.tsx`, `app/(app)/profile/page.tsx`, `app/(app)/staff/page.tsx`, `app/(app)/design-system/page.tsx`
- `app/(app)/admin/layout.tsx`, `app/(app)/admin/page.tsx`, `app/(app)/admin/stats/page.tsx`, `app/(app)/admin/users/[uid]/page.tsx`
