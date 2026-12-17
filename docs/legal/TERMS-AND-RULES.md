# Terms of Service & Academy Rules of Engagement

Legal scope, acceptable use rules, responsible disclosure boundary, collaboration guidelines, enforcement levels, and rules-update workflow for **Try2AT Web Security Academy** (`LEG-011` – `LEG-019`).

Public web pages: [`/rules`](../../apps/web/app/rules/page.tsx) and [`/terms`](../../apps/web/app/terms/page.tsx).

---

## 1. Authorized Sandbox-Only Scope (`LEG-011`, `LEG-012`)

Try2AT provides deliberately vulnerable web applications solely for legal, defensive, and educational security training inside isolated sandbox environments.

- **Authorized Targets ONLY:** You may run security tests, proxies (e.g., Burp Suite, OWASP ZAP), and exploit scripts **strictly against the isolated lab origin opened via "Access the lab"** (such as `localhost:4100` in local mode or your assigned `*.lab.example.com` sandbox).
- **Strictly Prohibited External Testing:** Applying techniques practiced on Try2AT against any website, API, network, or organization without explicit prior written authorization is illegal and strictly prohibited.

| Allowed Examples                                                                             | Prohibited Examples                                                                            |
| :------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------- |
| Intercepting and modifying checkout requests inside your assigned MiniMart lab instance      | Running SQL injection or IDOR tests against a real e-commerce store without written permission |
| Using the built-in Response Sandbox and Webhook Inspector to practice CSRF/SSRF inside a lab | Probing external cloud metadata endpoints or third-party webhooks outside the lab sandbox      |
| Testing authentication bypasses against seeded synthetic accounts (`alice@minimart.local`)   | Attempting credential stuffing or account enumeration against real user accounts               |

---

## 2. Academy Portal Out-of-Scope & Responsible Disclosure (`LEG-013`)

- **Out of Scope:** The Try2AT Academy Portal (`apps/web`, `apps/portal`, `/api/*`, Firebase authentication endpoints, admin console `/admin/*`, orchestrator control plane, and other learners' lab instances) are **explicitly out of scope for offensive testing**.
- **Responsible Disclosure Channel:** If you accidentally encounter a security issue or platform bug in the Portal itself, **stop testing immediately** and report it responsibly via `SECURITY.md` or your cohort instructor channel. Do not exploit, exfiltrate data, or publicly disclose platform vulnerabilities prior to remediation.

---

## 3. Collaboration vs. Answer Sharing (`LEG-014`)

Peer learning is encouraged; copying exploits or flags undermines learning and violates academic integrity.

| Encouraged Collaboration (Allowed)                                                      | Unacceptable Sharing (Prohibited)                                                                  |
| :-------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------- |
| Discussing general vulnerability concepts (equivalent to L0/L1 hints)                   | Sharing your `FLAG{...}` string or submitting another learner's flag                               |
| Explaining how to read HTTP headers, cookies, or browser DevTools network tabs          | Posting copy-paste exploit scripts or step-by-step spoilers for active capstone exams              |
| Reviewing defensive patches and remediation patterns after both learners solved the lab | Sharing account credentials, session cookies, or API tokens to solve labs on someone else's behalf |

---

## 4. Graduated Enforcement Outcomes (`LEG-015`)

Automated telemetry never imposes automatic bans. Every integrity or rules-violation signal is reviewed by a human instructor or administrator following a graduated response:

1. **Level 1 — Educational Clarification:** Neutral conversation with the learner to clarify scope boundaries or resolve false positives.
2. **Level 2 — Formal Written Warning & Lab Reset:** Recorded warning in `auditLogs` and reset of affected lab solve progress.
3. **Level 3 — Temporary Account Suspension:** Temporary loss of lab launch privileges during remediation or investigation.
4. **Level 4 — Permanent Removal:** Permanent account revocation for deliberate attacks against the Portal, other learners, or unauthorized external systems.

---

## 5. Pre-Lab Acceptance & Rules Versioning Workflow (`LEG-017`, `LEG-018`, `LEG-019`)

- **Pre-Lab Acceptance Gate (`LEG-017`):** Learners scroll through and confirm the Rules of Engagement at `/rules`, recording `rulesAcceptedAt` and `rulesVersion` via `POST /api/me/accept-rules`. When `REQUIRE_RULES_ACCEPTANCE=1` is enabled on Portal, `POST /api/labs/:id/launch` returns `403 rules_not_accepted` until acceptance is recorded.
- **Instructor Visibility (`LEG-018`):** Acceptance timestamps and accepted versions are visible to instructors via `/admin/users` and recorded in `auditLogs`.
- **Procedure When Rules Change (`LEG-019`):**
  1. Increment `RULES_VERSION` (e.g., `2026.1 -> 2026.2`) in `apps/web/app/rules/page.tsx` and update `docs/legal/TERMS-AND-RULES.md`.
  2. Summarize material changes in a changelog notice at the top of `/rules`.
  3. Notify active learners via in-app banner / cohort announcement and require re-confirmation before launching new labs under the updated version.
