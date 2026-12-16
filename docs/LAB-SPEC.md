# Đặc tả `lab.yaml` (`core/spec.ts`)

Mỗi bài lab nằm tại `labs/<id>/lab.yaml` với `id` khớp tên thư mục (`^[a-z0-9]+(?:-[a-z0-9]+)*$`).

## Trường bắt buộc

- `id`: định danh duy nhất của lab (trùng tên thư mục).
- `chapter`: số thứ tự chương.
- `class`: `'A'` (multi-tenant SQLite) hoặc `'B'` (container riêng).
- `template`, `theme`: template app và giao diện (vd `shop`, `minimart`).
- `mode`: `'guided'` hoặc `'capstone'` (capstone không được khai báo `tags`).
- `title`: tiêu đề hiển thị.
- `seed`, `hints`, `verify.intended`, `verify.negative`: đường dẫn các file bắt buộc tồn tại trong thư mục lab.
- `flag`: `'hmac'` hoặc `'container-env'`.

## Trường tuỳ chọn

- `version`: phiên bản định dạng (`1` mặc định).
- `tags`: mảng nhãn chuyên đề (chỉ dùng cho `guided`).
- `modules`: danh sách module nghiệp vụ bật kèm.
- `brief`: file Markdown mô tả chi tiết bài lab.
