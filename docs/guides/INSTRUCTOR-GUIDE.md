# Try2AT Instructor & Operator Guide

Operational guide for instructors, teaching assistants, and platform administrators managing cohorts through the Try2AT Admin Console (`/admin`) and operational runbooks.

---

## 1. Access & Role Separation

- Administrative routes under `/admin` and `/api/admin/*` require a staff account (`role: 'staff'`).
- Standard learners never see `/admin` links in navigation and receive `403 Forbidden` on any admin API endpoint.
- Every state-changing admin action (invite creation, role change, user suspension, maintenance toggle, review resolution) is recorded in the immutable `auditLogs` collection with actor UID, timestamp, target, and action metadata.

---

## 2. Admin Console Modules (`/admin`)

| Route                | Capabilities                                                                                                                                                          |
| :------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/admin`             | Platform health summary, active learners, solve velocity, and quick links                                                                                             |
| `/admin/users`       | Search learners, view progress, inspect rules acceptance timestamps (`LEG-018`), export sanitized CSV (`ADM-018` formula-injection safe), suspend/reactivate accounts |
| `/admin/users/[uid]` | Individual learner timeline: solves, reflection notes, submission history, linked auth providers                                                                      |
| `/admin/invites`     | Generate, list, and revoke cohort invite codes with role and expiration controls                                                                                      |
| `/admin/labs`        | Toggle lab availability, inspect per-lab solve counts, L3 hint usage rates, and median solve times                                                                    |
| `/admin/lab-checks`  | Live 4-stage verifier status (`health.json` / nightly verify results) for every lab                                                                                   |
| `/admin/suspicious`  | Academic integrity review queue (neutral signal triage)                                                                                                               |
| `/admin/stats`       | Cohort completion funnels, weekly active users, difficulty calibration metrics                                                                                        |
| `/admin/audit`       | Filterable audit trail of all staff and security-relevant events                                                                                                      |

---

## 3. Neutral Academic Integrity Review Queue (`/admin/suspicious`)

Try2AT's anti-cheat telemetry (`docs/ANTI-CHEAT.md`) flags **statistical signals**, never automated accusations.

### Signal Types

- **Cross-user flag submission:** Account A submitted a flag cryptographically derived for Account B.
- **Anomalous solve velocity:** Lab solved in an implausibly short interval after first launch without prior progression.
- **Brute-force / rate-limit bursts:** Repeated invalid flag submissions exceeding normal thresholds.

### Mandatory Human-in-the-Loop Triage

1. Open the flagged item in `/admin/suspicious` and inspect the learner's full timeline (launch events, notes, previous attempts).
2. Always treat automated signals as prompts for a **neutral conversation** with the learner before taking disciplinary action.
3. Never apply automated bans or score revocation; every resolution (`dismissed`, `clarified`, `warning`, `reset_lab_progress`) requires an explicit human decision and written rationale recorded in `auditLogs`.

---

## 4. Lab Health Monitoring & Calibration

- Monitor `/admin/lab-checks` and nightly CI (`nightly-verify.yml`). A failing lab check indicates either a broken seed, unintended flag exposure on initial load, or a regression in intended/negative verification.
- Use `/admin/stats` to calibrate lab difficulty:
  - **L3 unlock rate > 60%:** Lab brief or L1/L2 hints likely need clearer signposting.
  - **Median solve time < 2 minutes on Practitioner/Expert:** Consider whether the vulnerability is overly exposed or misclassified in difficulty.
  - **Zero solves despite high launches:** Inspect lab runtime logs and run `npx tsx cli/lab.ts verify <lab-id>`.

---

## 5. Maintenance Mode & Incident Escalation

- **Planned Maintenance:** Enable maintenance mode via environment/admin toggle so learners see the clean `/maintenance` page with expected return time instead of raw 502/503 errors.
- **Operational Runbooks:** For any production incident (Portal unreachable, lab launch failure, disk full, suspected secret leak, or container compromise), consult the indexed playbook directory immediately: [docs/runbooks/README.md](../runbooks/README.md).
- **Data Privacy Inquiries:** Direct learner data export or deletion requests to self-service controls at `/profile`, or verify completion via audit logs per [DATA-RETENTION-AND-GDPR.md](../legal/DATA-RETENTION-AND-GDPR.md).
