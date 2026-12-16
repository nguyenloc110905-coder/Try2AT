#!/usr/bin/env bash
# Autopilot: lấy task kế tiếp trong BACKLOG.md, giao cho worker (claude/gemini),
# kiểm cổng chất lượng, commit trên nhánh riêng. KHÔNG push, KHÔNG đụng main.
#
# Dùng:  autopilot/run.sh            # chạy mãi đến khi hết task hoặc có file autopilot/STOP
#        AUTOPILOT_ONCE=1 autopilot/run.sh   # chỉ một task
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

BACKLOG="${AUTOPILOT_BACKLOG:-autopilot/BACKLOG.md}"
STATE="autopilot/state"
LOGS="autopilot/logs"
BASE="${AUTOPILOT_BASE:-fix/integration-node24-install}"   # nhánh gốc để rẽ, chỉ đọc (không bao giờ là main để ghi)
WT_BASE="${AUTOPILOT_WT_BASE:-$ROOT/../autopilot-worktrees}"
WORKERS="${AUTOPILOT_WORKERS:-claude}"         # thứ tự ưu tiên; hết hạn mức thì chuyển worker kế
MAX_TRIES="${AUTOPILOT_MAX_TRIES:-3}"
TASK_TIMEOUT="${AUTOPILOT_TASK_TIMEOUT:-45m}"
LIMIT_SLEEP="${AUTOPILOT_LIMIT_SLEEP:-1800}"          # giây nghỉ khi mọi worker đều hết hạn mức
IDLE_SLEEP="${AUTOPILOT_IDLE_SLEEP:-600}"
GATES="${AUTOPILOT_GATES:-npm run typecheck && npm test && npm run verify}"
mkdir -p "$STATE" "$LOGS" "$WT_BASE"

log() { printf '[%s] %s\n' "$(date '+%F %T')" "$*" | tee -a "$LOGS/autopilot.log"; }

# Chỉ một bản chạy tại một thời điểm
PIDF="$STATE/.pid"
if [[ -f "$PIDF" ]] && kill -0 "$(cat "$PIDF")" 2>/dev/null; then echo "Autopilot đang chạy ở nơi khác (pid $(cat "$PIDF"))."; exit 1; fi
echo $$ >"$PIDF"; trap 'rm -f "$PIDF"' EXIT

# Task kế tiếp: dòng "- [ ] ID | tiêu đề | chi tiết | phụ thuộc" chưa xong/hỏng và mọi phụ thuộc đã .done
# (phụ thuộc không có trong BACKLOG = task cần người, coi như đã thoả)
next_task() {
  local line id deps d
  while IFS= read -r line; do
    id="$(sed -E 's/^- \[ \] ([^ |]+).*/\1/' <<<"$line")"
    [[ -e "$STATE/$id.done" || -e "$STATE/$id.failed" ]] && continue
    deps="$(awk -F'|' '{gsub(/ /,"",$4); print $4}' <<<"$line")"
    local ok=1
    for d in ${deps//,/ }; do
      grep -q "^- \[ \] $d |" "$BACKLOG" && [[ ! -e "$STATE/$d.done" ]] && { ok=0; break; }
    done
    (( ok )) && { echo "$line"; return 0; }
  done < <(grep -E '^- \[ \] ' "$BACKLOG")
}

# Đã chạm hạn mức thì trả 0
hit_limit() { grep -qiE 'usage limit|rate limit|quota|limit reached|resource_exhausted|429|too many requests|failed to sign in|no longer supported|not logged in|please run .?/login' "$1"; }

run_worker() {  # $1=worker $2=thư mục $3=prompt $4=file log
  local w="$1" dir="$2" prompt="$3" out="$4"
  case "$w" in
    claude)
      (cd "$dir" && timeout "$TASK_TIMEOUT" claude -p "$prompt" \
        --permission-mode acceptEdits --max-turns "${AUTOPILOT_MAX_TURNS:-80}" \
        --allowedTools "Read" "Edit" "Write" "Glob" "Grep" \
          "Bash(npm run *)" "Bash(npm test*)" "Bash(npm install*)" "Bash(npx tsx *)" \
          "Bash(git add *)" "Bash(git commit *)" "Bash(git status*)" "Bash(git diff*)" "Bash(git log*)" \
          "Bash(ls*)" "Bash(mkdir *)" "Bash(cat *)" \
        --disallowedTools "Bash(git push*)" "Bash(git checkout main*)" "Bash(git switch main*)" "Bash(rm -rf *)" "Bash(curl *)" "Bash(wget *)") >"$out" 2>&1 ;;
    gemini)
      # Cờ có thể khác theo phiên bản; kiểm bằng `gemini --help` trên VPS.
      (cd "$dir" && timeout "$TASK_TIMEOUT" gemini -p "$prompt" --approval-mode auto_edit) >"$out" 2>&1 ;;
    fake)  # chỉ để thử luồng điều phối
      (cd "$dir" && echo "fake $(date +%s)" >"autopilot-fake.txt" && git add -A && git commit -qm "Thử autopilot (fake worker)") >"$out" 2>&1 ;;
    *) echo "worker lạ: $w" >"$out"; return 2 ;;
  esac
}

build_prompt() {  # $1=id $2=title $3=detail $4=ghi chú lần trước
  cat <<EOF
Bạn là một subagent chạy tự động trong repo Try2AT (nền tảng lab bảo mật web). Làm ĐÚNG một task:

TASK $1: $2
Chi tiết: $3

Quy tắc bắt buộc:
- Đang đứng sẵn trên nhánh riêng của task. Không push, không chuyển sang main, không tạo nhánh khác.
- Tài liệu dự án ở .autopilot-docs/ (không commit): đọc CONVENTIONS.md và mục 1 của TASKS.md (12 nguyên tắc bất biến) trước; SPEC-PORTAL.md nếu task thuộc portal; tra BACKLOG-FULL.md theo mã task khi cần. Cũng đọc README.md, docs/ trong repo. Giữ phong cách và ranh giới thư mục hiện có.
- Nhánh gốc có thể đã làm sẵn task này. Nếu đã đủ điều kiện "Xong khi" thì chỉ chạy kiểm chứng rồi git commit --allow-empty -m "$1: đã có sẵn trên nền" (kèm lý do ngắn). Đừng viết lại thứ đã có.
- Quyết định kiến trúc: tuân CONVENTIONS.md. Gặp quyết định còn mở thì ghi câu hỏi trắc nghiệm (3 phương án, nêu phương án đề nghị) vào autopilot/QUESTIONS.md rồi dừng; không đoán, không ghi dòng reviewer/người ký.
- Lab mới: không đặt flag nào trong repo/seed/HTML; flag tính bằng flagFor(secret, userId); Class A dùng SQLite theo tenant.
- Không thêm secret, không ghi .env. Không thêm dependency nặng nếu không cần.
- Xong thì chạy: $GATES — phải xanh. Rồi git add + git commit (thông điệp tiếng Việt, ngắn, nêu mã $1).
- Cuối thông điệp commit thêm dòng: Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
$4
EOF
}

while :; do
  [[ -e autopilot/STOP ]] && { log "Thấy autopilot/STOP, dừng."; break; }
  line="$(next_task)"
  if [[ -z "$line" ]]; then
    log "Hết task. Nghỉ ${IDLE_SLEEP}s (thêm task vào $BACKLOG)."
    [[ -n "${AUTOPILOT_ONCE:-}" ]] && break
    sleep "$IDLE_SLEEP"; continue
  fi

  id="$(sed -E 's/^- \[ \] ([^ |]+).*/\1/' <<<"$line")"
  title="$(awk -F'|' '{gsub(/^ +| +$/,"",$2); print $2}' <<<"$line")"
  detail="$(awk -F'|' '{gsub(/^ +| +$/,"",$3); print $3}' <<<"$line")"
  slug="$(sed 's/đ/d/g;s/Đ/D/g' <<<"$title" | iconv -f utf8 -t ascii//TRANSLIT 2>/dev/null | tr '[:upper:] ' '[:lower:]-' | tr -cd 'a-z0-9-' | sed 's/--*/-/g' | cut -c1-40)"
  branch="feat/$id-$slug"
  old="$(git for-each-ref --format='%(refname:short)' "refs/heads/*/$id-*" | head -1)"; [[ -n "$old" ]] && branch="$old"   # dùng lại nhánh có sẵn của task
  wt="$WT_BASE/$id"
  tries=$(cat "$STATE/$id.tries" 2>/dev/null || echo 0)

  if [[ ! -d "$wt" ]]; then
    git worktree add -q -b "$branch" "$wt" "$BASE" 2>>"$LOGS/autopilot.log" \
      || git worktree add -q "$wt" "$branch" 2>>"$LOGS/autopilot.log" \
      || { log "$id: không tạo được worktree"; touch "$STATE/$id.failed"; continue; }
  fi
  rm -rf "$wt/.autopilot-docs"; cp -r "$ROOT/autopilot/docs" "$wt/.autopilot-docs"
  ex="$(git -C "$wt" rev-parse --git-path info/exclude)"; grep -qx ".autopilot-docs/" "$ex" 2>/dev/null || echo ".autopilot-docs/" >>"$ex"
  log "$id: bắt đầu ($title) trên $branch, lần $((tries+1))/$MAX_TRIES"

  if [[ -z "${AUTOPILOT_SKIP_INSTALL:-}" && ! -d "$wt/node_modules" ]]; then
    (cd "$wt" && npm ci --no-audit --no-fund) >"$LOGS/$id.install.log" 2>&1 || log "$id: npm ci lỗi, xem $LOGS/$id.install.log"
  fi

  note=""; [[ -f "$STATE/$id.lastfail" ]] && note="Lần trước cổng chất lượng đỏ, sửa lỗi sau rồi chạy lại:
$(tail -n 40 "$STATE/$id.lastfail")"
  prompt="$(build_prompt "$id" "$title" "$detail" "$note")"

  ran=""; limited=1
  for w in $WORKERS; do
    command -v "$w" >/dev/null 2>&1 || [[ "$w" == fake ]] || { log "$id: không có '$w', bỏ qua"; continue; }
    out="$LOGS/$id.$w.$(date +%H%M%S).log"
    run_worker "$w" "$wt" "$prompt" "$out"; rc=$?
    if grep -qiE 'failed to authenticate|oauth session expired|not logged in' "$out" && [[ "$w" == claude ]]; then
      log "$id: $w CHƯA ĐĂNG NHẬP (xem $out). Chạy 'claude' trong terminal, gõ /login, rồi chạy lại autopilot."; touch "$STATE/AUTH_NEEDED"; exit 3
    fi
    if hit_limit "$out" && [[ $rc -ne 0 ]]; then log "$id: $w hết hạn mức, thử worker kế"; continue; fi
    ran="$w"; limited=0; break
  done

  if (( limited )); then
    log "$id: mọi worker hết hạn mức hoặc không có. Nghỉ ${LIMIT_SLEEP}s rồi thử lại (không tính lần)."
    [[ -n "${AUTOPILOT_ONCE:-}" ]] && break
    sleep "$LIMIT_SLEEP"; continue
  fi

  echo $((tries+1)) >"$STATE/$id.tries"
  commits=$(git -C "$wt" rev-list --count "$BASE..HEAD" 2>/dev/null || echo 0)
  if (( commits > 0 )) && (cd "$wt" && bash -c "$GATES") >"$LOGS/$id.gates.log" 2>&1; then
    touch "$STATE/$id.done"; rm -f "$STATE/$id.lastfail"
    log "$id: XONG bởi $ran, $commits commit trên $branch (chưa push)."
  else
    tail -n 40 "$LOGS/$id.gates.log" >"$STATE/$id.lastfail" 2>/dev/null || echo "Không có commit nào." >"$STATE/$id.lastfail"
    if (( tries + 1 >= MAX_TRIES )); then
      touch "$STATE/$id.failed"; log "$id: THẤT BẠI sau $MAX_TRIES lần, cần người xem $branch."
    else
      log "$id: cổng chưa xanh hoặc chưa commit, sẽ thử lại."
    fi
  fi
  [[ -n "${AUTOPILOT_ONCE:-}" ]] && break
done
