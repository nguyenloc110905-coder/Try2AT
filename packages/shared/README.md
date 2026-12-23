# @try2at/shared

Hằng số, kiểu và hàm tiện ích **thuần** dùng chung giữa các app. Không phụ thuộc
runtime cụ thể (không Node fs/http, không express, không DOM).

```ts
import { parseCookies } from '@try2at/shared';
```

Hiện có:

- `parseCookies(header)` — parse chuỗi header `Cookie` thành map; dùng ở portal và lab-shop.
