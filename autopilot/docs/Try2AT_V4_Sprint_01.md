# Sprint 001 | Kế hoạch bắt đầu
## Sprint 001 · 2026-12-14 – 2026-12-25
38 task · Lộc: 30/32h / Anh: 32/32h / Tuấn: 24/28h / Triển: 32/32h / Tuyết: 21/24h
| STT | Owner | Task | h | Phụ thuộc |
|---:|---|---|---:|---|
| 1 | Lộc | PLN-001 · Thống nhất tên Try2AT và nguồn sự thật | 6 | — |
| 2 | Tuấn | REP-001 · Chọn trình quản lý gói và phiên bản Node | 2 | — |
| 3 | Tuấn | REP-002 · Khởi tạo workspace gốc | 2 | PLN-001, REP-001 |
| 4 | Triển | V4-001 · Chốt lịch làm việc, tài khoản Jira và trách nhiệm | 2 | PLN-001 |
| 5 | Anh | DAT-001 · Chốt danh sách collection | 6 | — |
| 6 | Lộc | PLN-003 · Chốt phạm vi secret và lưu submission | 6 | — |
| 7 | Anh | INF-003 · Chọn vùng đặt Firestore | 2 | — |
| 8 | Anh | INF-001 · Tạo Firebase project cho môi trường dev | 2 | INF-003 |
| 9 | Anh | INF-002 · Tạo Firebase project cho môi trường prod | 2 | INF-001, INF-003 |
| 10 | Anh | INF-007 · Cấu hình Firebase CLI cho hai môi trường | 2 | INF-002 |
| 11 | Tuyết | REP-021 · Prettier và `.editorconfig` | 2 | REP-002 |
| 12 | Anh | INF-008 · Dựng Firebase emulator cục bộ | 6 | INF-007, REP-002 |
| 13 | Tuyết | REP-022 · Script định dạng và kiểm tra định dạng | 0.5 | REP-021 |
| 14 | Triển | HNT-001 · Chốt định dạng `hints.md` bốn mức | 6 | — |
| 15 | Tuyết | REP-023 · Cài pre-commit hook | 2 | REP-022 |
| 16 | Tuyết | REP-005 · Tạo `apps/orchestrator` rỗng | 2 | REP-002 |
| 17 | Tuấn | REP-003 · Tạo `apps/portal` | 6 | REP-002 |
| 18 | Anh | PLN-006 · Chốt runtime portal và kết nối riêng | 6 | — |
| 19 | Triển | V4-003 · Bộ tiêu chí nghiệm thu MVP và traceability | 6 | PLN-001 |
| 20 | Triển | V4-002 · Bản đồ hành trình người học và giảng viên | 6 | PLN-001 |
| 21 | Tuyết | REP-004 · Tạo `apps/lab-shop` rỗng | 2 | REP-002 |
| 22 | Lộc | PLN-004 · Chốt phương án cách ly Class A/B | 6 | — |
| 23 | Lộc | PLN-002 · Chốt ranh giới giao tiếp Portal–Lab | 6 | — |
| 24 | Anh | V4-004 · Chốt stack còn mở: ORM, DB lab, template, test | 6 | PLN-001 |
| 25 | Triển | VIS-001 · Thu thập tham chiếu từ nền tảng học tương tự | 6 | — |
| 26 | Triển | DSN-001 · Thu thập tham chiếu và chốt hướng thị giác | 6 | VIS-001 |
| 27 | Tuấn | REP-010 · `tsconfig` gốc với `strict: true` | 2 | REP-002 |
| 28 | Tuyết | REP-008 · Tạo `labs/` và `infra/` | 0.5 | REP-002 |
| 29 | Lộc | DAT-016 · Khung file rules và cấu trúc chung | 6 | DAT-001, PLN-003 |
| 30 | Tuyết | REP-009 · Tài liệu cấu trúc thư mục | 2 | REP-008 |
| 31 | Tuấn | REP-011 · `tsconfig` cho từng package | 2 | REP-010 |
| 32 | Tuyết | REP-037 · `.env.example` đầy đủ | 2 | REP-002 |
| 33 | Tuyết | V4-006 · Onboarding junior bằng PR nhỏ | 4 | REP-002 |
| 34 | Tuấn | REP-006 · Tạo `packages/lab-contract` | 2 | REP-002 |
| 35 | Tuấn | REP-007 · Tạo `packages/shared` | 2 | REP-002 |
| 36 | Tuấn | REP-012 · Đường dẫn import tuyệt đối | 2 | REP-011 |
| 37 | Tuấn | V4-007 · Thiết lập quy trình review và bảo vệ nhánh | 4 | REP-002 |
| 38 | Tuyết | V4-026 · Chuẩn hóa tài liệu kỹ thuật cho người mới | 4 | V4-006 |

## Cách vận hành
Dùng JQL `project = TR2 AND labels = "plan-sprint-001"`. Gán người theo owner label. Task cùng sprint vẫn phải chờ dependency. Sau Sprint 1 đo giờ thực tế, hiệu chỉnh backlog. Không coi toàn bộ lịch dài hạn là cam kết.
