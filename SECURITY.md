# Security Policy & Responsible Disclosure (`Try2AT`)

We take the security of the Try2AT Web Security Academy platform and our learners' data seriously (`SEC-042` – `SEC-046`).

---

## 1. Scope Statement (`SEC-043`)

- **IN SCOPE for Learning & Exploitation**: Dedicated ephemeral lab instances launched through your Try2AT learner session (`*.try2at-labs.net` or local `localhost:4100`). These environments are intentionally vulnerable for educational practice.
- **STRICTLY OUT OF SCOPE for Unauthorized Testing**:
  - The Try2AT Portal web application and Portal API (`/api/*`).
  - Firebase Authentication, Firestore, Cloud Functions, and Cloud Storage backends.
  - The Lab Orchestrator, VPS hosts, container daemon, and CI/CD infrastructure.
  - Other learners' accounts, lab instances, or personal data.

Attempting to attack the Portal, exfiltrate `MASTER_SECRET`, escape lab containers, or access another learner's tenant violates the Try2AT Code of Conduct. If you accidentally discover a platform security issue while learning, please stop testing immediately and report it responsibly below.

---

## 2. Reporting a Security Vulnerability (`SEC-042`)

Please **do NOT** open a public GitHub Issue for security vulnerabilities.

- **Security Contact**: `security@try2at.academy`
- **What to include**:
  1. Affected component or endpoint URL.
  2. Minimal proof-of-concept reproduction steps (without accessing other users' data or disrupting service).
  3. Estimated impact and any suggested remediation.

### Response & Remediation SLAs (`SEC-045`)

| Milestone / Severity                                                         | Target SLA                            |
| :--------------------------------------------------------------------------- | :------------------------------------ |
| Initial acknowledgement                                                      | Within **24 hours**                   |
| Triage & severity confirmation                                               | Within **72 hours**                   |
| **Critical** (RCE, container escape, auth bypass, secret exposure)           | Patch deployed within **24–48 hours** |
| **High** (Privilege escalation, cross-user PII access, stored XSS on Portal) | Patch deployed within **7 days**      |
| **Medium** (CSRF bypass, rate-limit bypass, information disclosure)          | Patch deployed within **30 days**     |
| **Low** (Hardening improvements, non-exploitable misconfigurations)          | Patch deployed within **90 days**     |

---

## 3. Safe Harbor & Researcher Recognition (`SEC-044`)

- Good-faith researchers who follow this policy, avoid accessing or modifying other learners' data, and give us a reasonable window to remediate before public disclosure will not face legal action or account penalties from Try2AT.
- With the reporter's explicit opt-in consent, we credit verified security disclosures on our Security Acknowledgments page (reporters may choose a handle, real name, or remain anonymous).

---

## 4. Learner Data Breach Notification Process (`SEC-046`)

If a security incident results in confirmed or reasonably suspected unauthorized access to learner personal data:

1. **Containment & Forensic Preservation (0–4 hours)**: Isolate affected systems, rotate compromised credentials (`docs/runbooks/SECRET-LEAK.md`), and preserve immutable audit logs.
2. **Impact Assessment (4–24 hours)**: Identify exact affected accounts, data categories exposed (e.g. display name, email, handle — noting that passwords are never stored by Try2AT when using federated auth, and flags are never stored in databases), and root cause.
3. **Learner & Regulatory Notification (within 72 hours)**: Notify all affected learners directly via email and Portal security notice with clear, plain-language details:
   - What happened and when it was detected and contained.
   - What specific data fields were (and were not) affected.
   - Actions Try2AT has already taken (session revocation, token invalidation, security patch).
   - Recommended protective steps for learners (re-authenticating, rotating any personal API tokens).
   - Dedicated contact email (`security@try2at.academy`) for follow-up questions.
4. **Postmortem**: Publish a blameless incident summary and track preventive engineering actions to completion.
