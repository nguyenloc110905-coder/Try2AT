---
name: Báo lỗi (Bug Report)
about: Báo cáo sự cố, lỗi kỹ thuật hoặc hành vi sai lệch trong nền tảng hoặc bài lab
title: '[Bug]: '
labels: ['bug']
---

## Mô tả ngắn gọn

Mô tả rõ lỗi gặp phải trong 1–2 câu.

## Bước tái hiện (Steps to Reproduce)

1. Mở trang / chạy lệnh `...`
2. Thực hiện thao tác `...`
3. Quan sát kết quả `...`

## Kỳ vọng (Expected Behavior)

Mô tả hành vi đúng mong muốn theo tài liệu hoặc thiết kế.

## Thực tế (Actual Behavior)

Mô tả kết quả thực tế xảy ra (đính kèm log lỗi đã xóa secret/flag nếu có).

## Môi trường (Environment)

- Hệ điều hành (OS): (VD: Windows 11 / Ubuntu 24.04 / macOS 15)
- Phiên bản Node.js (`node -v`): (VD: v24.12.x)
- Trình duyệt (nếu lỗi UI): (VD: Chrome 131)
- Chế độ lưu trữ (`STORE`): `memory` | `firestore` | `emulator`
- Commit / nhánh hiện tại (`git rev-parse --short HEAD`):

## Ảnh chụp màn hình / Log bổ sung (tùy chọn)

> Lưu ý bảo mật: KHÔNG dán `MASTER_SECRET`, `LAB_SECRET`, cookie phiên hoặc giá trị `FLAG{...}` thật vào issue.
