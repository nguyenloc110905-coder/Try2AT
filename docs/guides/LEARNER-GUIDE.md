# Try2AT Learner Guide

Welcome to **Try2AT Web Security Academy**. This guide explains how to set up your account, launch isolated security labs, use built-in practice tools, progress through hints effectively, and earn verifiable certificates.

---

## 1. Getting Started & Onboarding

1. **Create an account or sign in** at `/login` using Google, GitHub, Facebook, Email/Password, or an instructor-issued invite code.
2. **Review and accept the Academy Rules of Engagement** at `/rules`. Read every clause carefully: all testing is strictly limited to your assigned lab origin.
3. **Explore the catalog** at `/labs`:
   - Filter by **Topic** (31 OWASP/CWE/API/LLM/MCP categories), **Difficulty** (`Apprentice`, `Practitioner`, `Expert`), or **Completion Status**.
   - Try the **Daily Featured Lab** on `/home` or switch on **Mystery Lab Challenge** to practice vulnerability identification without knowing the category upfront.

---

## 2. How Isolated & VPS-Less Labs Work

When you click **Access the lab** on any lab page (`/labs/[id]`):

- **Class A Labs (Instant / VPS-Less):** Portal issues a short-lived signed launch token (`?t=...`) pointing to an isolated per-tenant SQLite database dedicated exclusively to your account. Changes you make (orders, comments, modified profiles) cannot affect any other learner.
- **Class B Labs (Ephemeral Container):** For labs involving server-side code execution or OS-level behavior, `apps/orchestrator` spins up a dedicated sandboxed container with a fresh filesystem and automatic idle expiration.
- **Dynamic Per-User Flags:** Every flag has the format `FLAG{<20 lowercase hex>}` and is cryptographically unique to your account. Submitting another learner's flag will fail verification and trigger an academic integrity review signal.
- **Resetting a Lab:** If you break your lab state, click **Reset lab** in the Portal or Academy Chrome bar to wipe and deterministically re-seed your private instance.

---

## 3. Academy Chrome & Built-In Practice Tools

Every Class A lab includes the **Academy Chrome** bar at the top of the storefront or internal app, giving you quick access to:

- **Instance Status & Reset:** See the active lab identifier, session timer, and one-click reset.
- **Webmail Client (`/tools/webmail`):** Captures simulated outbound emails (password resets, email verification links, account notifications) inside your isolated tenant — no real external email is ever sent.
- **Response Sandbox / Lure server (`/tools/sandbox`):** Host controlled HTML/JS/CSS responses with custom headers (`Content-Type`, `Access-Control-Allow-Origin`) to practice CSRF, CORS, clickjacking, and client-side exploits safely inside the lab boundary.
- **Webhook Inspector (`/tools/webhook`):** Generates a tenant-scoped callback URL to observe outbound SSRF, blind XSS, or webhook requests in real time without exposing your local machine to the internet.

You do not need a desktop proxy for Try2AT labs: the workspace beside the target app has its own tools. They work only on Try2AT labs, not on other sites. The Gate holds links, forms and script calls made by the target page; tick **Hold at the lab server** to also hold the first page load and files.

- **Traffic:** every request the target made, ready to inspect or reuse.
- **Gate:** close it to hold the target page's requests, then edit, forward or drop each one (scripts, forms and file uploads included). Tick **Hold answers too** to edit what comes back. Rewrite rules change matching text in every request. Cookies are added by the browser, so edit those in Forge or hold at the lab server.
- **Forge:** write one request by hand and replay it as often as you like. One button turns a GET into a POST and back.
- **Volley (Pro):** mark spots in a request and fire payload lists at them. **Sweep** tries one spot at a time, **Clone** puts the same payload everywhere, **Lockstep** walks several lists together, **Matrix** tries every combination. **All at once** fires them together to race the server.
- **Radar:** probe every field of the Forge request, read what captured traffic already gives away, and trace where your input lands in the page.
- **Echo:** your private out-of-band address for blind labs. When the lab looks it up or requests it, the arrival shows here. It is simulated and never leaves the lab.
- **Cipher:** encode, decode, hash and sign; **Mirror** compares two messages and **Dice** judges how random a set of tokens is. Cipher also builds a cross-site request page for the Lure server.

---

## 4. Progressive Hints (`L0–L4`) & Reflection Notes Philosophy

Try2AT is designed to build independent security analysis skills rather than copy-paste payload habits:

| Level                         | What You Receive                                                                    | When to Use It                                                           |
| :---------------------------- | :---------------------------------------------------------------------------------- | :----------------------------------------------------------------------- |
| **L0 — Concept**              | Core vulnerability principle without naming specific app routes                     | Before starting, to refresh fundamentals                                 |
| **L1 — Observation Area**     | Which workflow or feature area deserves closer inspection                           | When stuck during reconnaissance                                         |
| **L2 — Guided Investigation** | A prompt to help test your hypothesis against what you observed                     | When you found the endpoint but missed the flaw                          |
| **L3 — Technique**            | A relevant technique; some labs also include a reference                            | After writing a brief reflection note on what you already tried          |
| **L4 — Official Writeup**     | Complete 5-part walkthrough (Context, Observation, Reasoning, Exploit, Remediation) | Unlocks immediately after solving, or after the configured unlock window |

> **Reflection Notes:** Your personal notes on each lab help you document hypotheses, request anomalies, and remediation lessons. Note that instructors in cohort deployments can review notes and submission logs to support learning and verify academic integrity (see [Privacy Policy](../legal/PRIVACY-POLICY.md)).

---

## 5. Progress, Hall of Fame & Verifiable Certificates

- **Progress Analytics (`/progress`):** Track your 84-day activity heatmap, weekly goal, active study streak, difficulty distribution, and Learning Path completion.
- **Public Profile & Hall of Fame (`/leaderboard`):** Leaderboard participation is **opt-in** from `/profile` (`Show on Hall of Fame`). You can toggle visibility off at any time.
- **Certificates (`/verify/[certId]`):** Completing a Learning Path issues a downloadable PDF certificate containing a public verification URL that employers or instructors can validate without logging in.
- **Data Portability & Deletion (`/profile`):** Export all your stored data as JSON or permanently delete your account at any time.

---

## 6. Common Newcomer Questions Resolved (`DOC-044` / `DOC-045`)

- **"My lab link shows Instance Expired":** Idle labs automatically reclaim resources. Click **Re-launch lab** on the expired screen to spin up a fresh instance.
- **"Flag rejected even though I saw it in a screenshot":** Flags are bound to your account (`HMAC(labSecret, userId)`). Re-run the exploit in your own session to retrieve your personal flag, and ensure you paste the full `FLAG{...}` token without extra surrounding text.
- **"Why did L3 ask for a note first?":** Writing a 1-sentence hypothesis before unlocking L3 dramatically improves retention and helps instructors spot where lab instructions are unclear.
- **"Can I use Burp Suite or OWASP ZAP?":** Yes, strictly against your assigned lab origin (`localhost:4100` / `*.lab.example.com`). Never proxy active scanners against the Academy Portal itself (`/api/*`).
