# Autopilot: subagent chạy liên tục

Vòng lặp: lấy task kế tiếp (đúng thứ tự Sprint 001, rồi phần còn lại của BACKLOG-FULL, tôn trọng phụ thuộc) → worktree riêng + nhánh `feat/<MÃ>-...` → worker (`claude`, hết hạn mức thì `gemini`) → chạy cổng `typecheck + test + verify` → commit. Cổng đỏ thì thử lại tối đa 3 lần rồi đánh dấu hỏng, cần người xem.

Không push, không đụng `main`. Task cần người (PLN, V4, VIS, DSN-001, vai trò PM/DESIGN/INFRA) bị loại; phụ thuộc vào chúng coi như đã thoả.

## Cài trên VPS

```bash
git clone <repo> /srv/Try2AT && cd /srv/Try2AT
npm i -g @anthropic-ai/claude-code   # Gemini CLI không còn đăng nhập cá nhân được, bỏ
claude        # đăng nhập bằng tài khoản Pro một lần
gemini        # đăng nhập bằng tài khoản Google (Ultra) một lần
tmux new -s autopilot 'autopilot/run.sh'          # cách nhanh
# hoặc systemd: sửa User/đường dẫn trong try2at-autopilot.service rồi
# sudo cp autopilot/try2at-autopilot.service /etc/systemd/system/ && sudo systemctl enable --now try2at-autopilot
```

Chạy bằng user thường, không phải root, trên VPS riêng cho việc này, không để khoá Firebase hay `.env` thật ở đó.

## Điều khiển

| Việc | Lệnh |
| --- | --- |
| Dừng sau task hiện tại | `touch autopilot/STOP` |
| Xem tiến độ | `tail -f autopilot/logs/autopilot.log` |
| Task đã xong / hỏng | `ls autopilot/state/*.done`, `ls autopilot/state/*.failed` |
| Chạy lại task hỏng | xoá `autopilot/state/<MÃ>.failed` và `<MÃ>.tries` |
| Câu hỏi worker để lại | các `QUESTIONS.md` trong worktree `../autopilot-worktrees/<MÃ>/autopilot/` |
| Sinh lại backlog | `python3 autopilot/gen-backlog.py` |

Biến môi trường chính: `AUTOPILOT_BASE` (mặc định `fix/integration-node24-install`), `AUTOPILOT_WORKERS`, `AUTOPILOT_MAX_TRIES`, `AUTOPILOT_GATES`, `AUTOPILOT_ONCE=1`.

## Giới hạn cần biết

- Gói Pro có hạn mức theo cửa sổ vài giờ và theo tuần; chạy 24/7 sẽ chạm trần, script nghỉ 30 phút rồi thử lại. Muốn chạy nhanh hơn thì nâng gói hoặc dùng API key.
- Cờ dòng lệnh của `gemini` chưa kiểm trên máy này (chưa cài). Chạy `gemini --help` trên VPS và sửa dòng `gemini` trong `run.sh` nếu cần.
- Đã thử luồng điều phối bằng worker giả (worktree, nhánh, phụ thuộc, trạng thái). Chưa chạy `claude -p` thật.
- Nhánh nào gửi `.autopilot-docs/` không bị commit (nằm trong `info/exclude`).
