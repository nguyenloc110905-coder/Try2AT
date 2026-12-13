# @try2at/lab-contract

Kiểu và hợp đồng dùng chung cho `lab.yaml`, chia sẻ giữa portal và công cụ
(core/cli). Chỉ chứa kiểu thuần (không phụ thuộc Node), nên mọi phía import được.

```ts
import type { LabSpec, LabClass } from '@try2at/lab-contract';
```

Bộ nạp và kiểm tra `lab.yaml` (đọc file, dựng `LabSpec`) nằm ở `core/spec.ts`;
package này chỉ giữ hợp đồng kiểu, là nguồn sự thật về hình dạng một lab.
