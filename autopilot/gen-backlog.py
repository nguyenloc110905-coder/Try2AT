#!/usr/bin/env python3
"""Sinh autopilot/BACKLOG.md từ docs/BACKLOG-FULL.md, xếp Sprint 001 lên đầu theo đúng thứ tự.
Bỏ task cần người (PM, DESIGN, INFRA, và tiền tố PLN/V4/VIS/DSN) — các task đó coi như đã thoả khi tính phụ thuộc."""
import re, sys, pathlib
d = pathlib.Path(__file__).parent / "docs"
full = (d / "BACKLOG-FULL.md").read_text(encoding="utf-8")
sprint_ids = re.findall(r"^\|\s*\d+\s*\|[^|]*\|\s*([A-Z0-9]+-\d+)\s*·", (d / "Try2AT_V4_Sprint_01.md").read_text(encoding="utf-8"), re.M)
HUMAN_ROLES = {"PM", "DESIGN", "INFRA"}
HUMAN_PREFIX = ("PLN-", "V4-", "VIS-", "DSN-001")
head = re.compile(r"^- \[ \] \*\*([A-Z0-9]+-\d+)\*\* · (.*) · `([A-Z]+)` `([A-Z]+)`(?: ⟵ (.*))?\s*$")
tasks, order, cur = {}, [], None
for ln in full.splitlines():
    m = head.match(ln)
    if m:
        cur = m.group(1)
        deps = re.findall(r"[A-Z0-9]+-\d+", m.group(5) or "")
        tasks[cur] = dict(title=m.group(2), role=m.group(3), size=m.group(4), deps=deps, body=[])
        order.append(cur)
    elif cur and ln.startswith("  "):
        tasks[cur]["body"].append(ln.strip())
    elif ln.strip() == "" or ln.startswith("#"):
        cur = None
sprint = [i for i in sprint_ids if i in tasks]
ids = sprint + [i for i in order if i not in set(sprint)]
def human(i): return tasks[i]["role"] in HUMAN_ROLES or i.startswith(HUMAN_PREFIX)
auto = [i for i in ids if not human(i)]
auto_set = set(auto)
GEMINI_ROLES = {"FE", "CONTENT"}          # Gemini: giao diện, nội dung lab. Claude: BE, SEC, QA
clean = lambda s: s.replace("|", "¦")
def lines(sel):
    r = []
    for i in sel:
        t = tasks[i]
        deps = ",".join(x for x in t["deps"] if x in auto_set)
        r.append(f"- [ ] {i} | {clean(t['title'])} | [{t['role']}/{t['size']}] {clean(' '.join(t['body']))} | {deps}")
    return r
claude = [i for i in auto if tasks[i]["role"] not in GEMINI_ROLES]
gemini = [i for i in auto if tasks[i]["role"] in GEMINI_ROLES]
hdr = lambda lane: ["# Hàng đợi autopilot, làn " + lane + " (sinh bởi gen-backlog.py, đừng sửa tay)", "",
       "Định dạng: `- [ ] MÃ | Tiêu đề | Chi tiết | Phụ thuộc`. Phụ thuộc nằm ở làn kia cũng phải .done trong autopilot/state.", ""]
here = pathlib.Path(__file__).parent
(here / "BACKLOG.md").write_text("\n".join(hdr("Claude (BE/SEC/QA)") + lines(claude)) + "\n", encoding="utf-8")
(here / "BACKLOG-GEMINI.md").write_text("\n".join(hdr("Gemini (FE/CONTENT)") + lines(gemini)) + "\n", encoding="utf-8")
print(f"tổng {len(order)}, tự động {len(auto)} (Claude {len(claude)}, Gemini {len(gemini)}), cần người {len(order)-len(auto)}")
