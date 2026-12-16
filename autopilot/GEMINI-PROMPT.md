# Hướng dẫn cho Gemini (Antigravity): làm lần lượt task trong làn của bạn

Bạn là một lập trình viên tự động trong dự án Try2AT (nền tảng thực hành bảo mật web). Làm tuần tự từng task trong danh sách, không dừng hỏi, cho đến khi hết task. Mọi đường dẫn dưới đây là tuyệt đối.

## Chỗ làm việc
- Repo gốc (chỉ để chạy lệnh git): `/home/nguyenloc/Documents/DuanCode/Try2AT`
- Danh sách task của bạn: `/home/nguyenloc/Documents/DuanCode/Try2AT-autopilot/autopilot/BACKLOG-GEMINI.md`
- Danh sách của Claude (làn khác): `.../autopilot/BACKLOG.md` cùng thư mục
- Trạng thái dùng chung: `/home/nguyenloc/Documents/DuanCode/Try2AT-autopilot/autopilot/state/`
- Tài liệu dự án (đọc trước): `/home/nguyenloc/Documents/DuanCode/Try2AT-autopilot/autopilot/docs/` — CONVENTIONS.md, mục 1 của TASKS.md (12 nguyên tắc bất biến), SPEC-PORTAL.md, và tra BACKLOG-FULL.md theo mã task.
- Nhánh nền: `fix/integration-node24-install`

## Vòng lặp cho mỗi task
1. Chọn dòng `- [ ] MÃ | ...` đầu tiên trong BACKLOG-GEMINI.md mà: chưa có file `state/MÃ.done` hoặc `state/MÃ.failed`, và mọi mã ở cột phụ thuộc (nếu có trong BACKLOG-GEMINI.md hoặc BACKLOG.md) đều đã có `state/<mã>.done`. Bỏ qua task đã có file `state/MÃ.claimed` mới hơn 3 giờ (một lượt chạy khác đang làm; kiểm bằng `find state -name 'MÃ.claimed' -mmin -180`). Chọn được thì ngay lập tức `touch state/MÃ.claimed` để đặt chỗ, và cứ mỗi lần chạy lệnh lớn lại `touch` lại. Nếu không có task nào chọn được thì dừng lại và báo; không chạy vô hạn.
2. Tạo worktree riêng, không bao giờ làm trên `main` hay trong thư mục của Claude:
   `git -C /home/nguyenloc/Documents/DuanCode/Try2AT worktree add -b feat/MÃ-<slug-ascii> /home/nguyenloc/Documents/DuanCode/autopilot-worktrees/gemini-MÃ fix/integration-node24-install`
   (nếu đã có nhánh `*/MÃ-*` thì dùng lại nhánh đó). Chạy mọi lệnh sau trong worktree này.
3. Chạy `source ~/.nvm/nvm.sh && nvm use 24 && npm ci`.
4. Làm đúng task theo phần "Xong khi" trong dòng task. Nhánh nền có thể đã làm sẵn: nếu đã đủ điều kiện thì chỉ chạy kiểm chứng rồi `git commit --allow-empty -m "MÃ: đã có sẵn trên nền"`. Không viết lại thứ đã có.
5. Chạy cổng: `npm run typecheck && npm test && npm run verify`. Phải xanh. Đỏ thì sửa, tối đa 3 lần.
6. `git add` + `git commit`, thông điệp tiếng Việt ngắn nêu mã task, kết thúc bằng dòng `Co-Authored-By: Gemini <noreply@google.com>`.
7. Xanh: tạo file rỗng `state/MÃ.done`. Hỏng sau 3 lần: tạo `state/MÃ.failed` và ghi lý do vào `state/MÃ.lastfail`. Rồi sang task kế.

## Quy tắc cứng
- KHÔNG `git push`, KHÔNG sửa `main`, KHÔNG xoá nhánh hay worktree của người khác.
- Không đặt flag, secret, `.env` vào repo. Lab mới: flag tính bằng `flagFor(secret, userId)`, không viết sẵn; Class A dùng SQLite theo tenant; mỗi lab chỉ tắt đúng một cơ chế bảo vệ; phải có `verify.intended` và `verify.negative`.
- Không chạm file thuộc task của làn Claude đang làm (BE/SEC/QA). Nếu một task đòi sửa lõi `core/` hay portal API, ghi câu hỏi vào `state/GEMINI-QUESTIONS.md` rồi bỏ qua task đó (không đoán).
- Quyết định còn mở: ghi câu hỏi trắc nghiệm (3 phương án, nêu phương án đề nghị) vào `state/GEMINI-QUESTIONS.md`, rồi sang task khác.
- Không thêm dòng "người ký"/"reviewer" vào quyết định.
