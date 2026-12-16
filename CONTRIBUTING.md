# Đóng góp một lab

Một lab mới là một pull request thêm một thư mục `labs/<id>/` gồm: `lab.yaml`, `seed.ts`, `hints.md` (L0–L4), `verify.intended.ts`, `verify.negative.ts`. Lab mẫu: `labs/ch01-orders-idor`.

```
npm install
npx tsx cli/lab.ts lint            # kiểm lab.yaml
npx tsx cli/lab.ts verify <id>     # chạy intended + negative
```

## Trường tuỳ chọn trong `lab.yaml`
```yaml
difficulty: easy        # easy | medium | hard: hiện trên danh sách; so với đánh giá của học viên ở tab Phản hồi
minutes: 30             # thời lượng ước tính
objectives: [ ... ]     # "Bạn sẽ học được": hiện ở trang bài
prerequisites: [id-lab] # phải giải trước; id không tồn tại thì bị bỏ qua, không chặn người học
```

## Quy tắc
- Không flag nào trong repo, seed hay HTML ban đầu. Flag tính bằng `flagFor(secret, userId)` tại chỗ tiết lộ.
- Class A: mọi dữ liệu nằm trong SQLite của tenant (`Tenants`). Không đọc tenant từ tham số request.
- Có khả năng thực thi code thì phải là Class B.
- Giá trị payload phải chỉ tới (id, đường dẫn ẩn, key) nên suy bằng `derive(secret, ...)` theo tenant.
- Chỉ tắt đúng một cơ chế bảo vệ, đúng chỗ bài kiểm tra.
- `verify.negative` phải bắt được rò giữa tenant. Thử phá cố ý lớp tenant để chắc test đỏ.

## Checklist review
- [ ] intended và negative xanh trong CI
- [ ] Không flag trong repo / seed / HTML đầu
- [ ] Phân loại class đúng
- [ ] hints.md đủ L0–L4, L3 không chứa payload sẵn
- [ ] Seed lại từ trắng vẫn chạy đúng
