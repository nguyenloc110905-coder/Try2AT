# Data Retention, GDPR Rights & Breach Notification

Operational specification for retention windows, scheduled data cleanup, learner export/deletion workflows, breach notification timelines, and stage-gate legal reviews (`LEG-003` – `LEG-008`, `LEG-031`, `LEG-033` – `LEG-035`).

---

## 1. Data Retention Policy & Purge Schedule (`LEG-003` – `LEG-006`)

Retention windows match production Firestore TTL indexes (`firestore.indexes.json`), log sink configurations, and `cli/db.ts` maintenance scripts:

| Data Category                                       | Retention Window                                                                | Purge Mechanism                                             | Reference |
| :-------------------------------------------------- | :------------------------------------------------------------------------------ | :---------------------------------------------------------- | :-------- |
| **Sessions (`sessions`)**                           | 7 days (or immediate on logout / revocation)                                    | Firestore TTL on `expiresAt` + explicit session delete      | `LEG-003` |
| **Rate-Limit Buckets (`rateLimits`)**               | 15 minutes – 24 hours                                                           | Firestore TTL on `expiresAt`                                | `LEG-003` |
| **Reflection Notes (`notes`)**                      | 365 days after last update (or immediate on account deletion)                   | Scheduled purge job (`cli/db.ts` / Cloud Scheduler)         | `LEG-004` |
| **Flag Submission History (`submissions`)**         | 180 days (or immediate on account deletion)                                     | Scheduled purge job (`cli/db.ts` / Cloud Scheduler)         | `LEG-005` |
| **Structured Application & Access Logs**            | 30 days (hot) / 90 days max (security audit archive)                            | Cloud Logging / container log rotation automatic expiration | `LEG-006` |
| **Class A Tenant SQLite Files**                     | Ephemeral (reaped after idle TTL or lab reset; max 24h)                         | Multi-Lab Hub / serverless tmp cleanup                      | `LEG-003` |
| **Class B Sandbox Containers**                      | Ephemeral (30–60 min idle TTL; destroyed immediately on stop)                   | `apps/orchestrator` reaper                                  | `LEG-003` |
| **Active Account Profile, Progress & Certificates** | Duration of active account until learner self-deletes or cohort archive expires | Immediate purge via `DELETE /api/me`                        | `LEG-007` |

---

## 2. Learner Self-Service GDPR Controls (`LEG-007`, `LEG-008`)

### Right of Access & Data Portability (`GET /api/me/export`)

- Available directly from `/profile` (**Export my data**).
- Returns `Content-Disposition: attachment; filename="try2at-export-<uid>.json"` containing a human- and machine-readable JSON snapshot of all collections owned by the caller: `user`, `progress`, `notes`, `submissions`, `events`, `reviews`, `identities`, and `certificates`.
- Strictly scoped to the authenticated session UID; cross-user leakage is covered by automated integration tests (`apps/portal/me-account.test.ts` and `apps/portal/e2e-journey.test.ts`).

### Right to Erasure (`DELETE /api/me`)

- Available from `/profile` with a **two-step explicit confirmation dialog** to prevent accidental deletion.
- Calls `store.deleteUserData(uid)` which atomically removes the user document, progress, notes, submissions, events, reviews, linked identities, active sessions, API tokens, and clears the `psess` cookie.
- Post-deletion verification confirms `GET /api/me` returns `401`, public profile `/u/[handle]` returns `404`, and zero sibling user records are affected.

---

## 3. Data Breach Notification & Incident Record (`LEG-031`, `LEG-033`)

If unauthorized access, accidental exposure, or loss of learner personal data is detected:

### Notification Timeline

1. **T + 0 to 1 hour:** Contain the exposure immediately following [docs/runbooks/INCIDENT-RESPONSE.md](../runbooks/INCIDENT-RESPONSE.md) and [docs/runbooks/SECRET-LEAK.md](../runbooks/SECRET-LEAK.md).
2. **T + 4 hours:** Complete initial scope assessment (which collections, which user IDs, whether credentials/sessions were exposed).
3. **T <= 24 hours:** Notify internal leadership / institutional data protection officer and revoke all potentially affected sessions.
4. **T <= 72 hours:** Deliver clear written notification to affected learners (and relevant supervisory authority when legally mandated under GDPR Art. 33 / Vietnam PDPD).

### Learner Notification Template (`LEG-031`)

```text
Subject: [Try2AT Security Notice] Important information about your account data

Summary of incident: On <DATE/TIME UTC>, we identified <CONCISE DESCRIPTION>.
Data affected: <EXACT FIELDS AFFECTED, e.g., display names and reflection notes; confirm what was NOT affected>.
Actions we have taken: <CONTAINMENT, SECRET ROTATION, SESSION REVOCATION, FIX DEPLOYED>.
Recommended steps for you: <e.g., Sign in again, rotate any linked API tokens>.
Contact: <SECURITY_CONTACT_EMAIL / INSTRUCTOR_CHANNEL>.
```

### Data Incident Log (`LEG-033`)

Every data-related incident is recorded in a restricted operational log (`docs/runbooks/incidents/` or private incident tracker — never committing real learner PII to Git) with:

- Incident ID, discovery timestamp, containment timestamp, root cause, affected data categories, count of affected accounts, notification timestamp, and preventive action items.

---

## 4. Stage-Gate Privacy & External-Cohort Checklists (`LEG-034`, `LEG-035`)

### Before Every Release Gate (`LEG-034`)

- [ ] New Firestore collections or fields documented in [PRIVACY-POLICY.md](PRIVACY-POLICY.md) and `docs/DATA-MODEL.md`.
- [ ] `GET /api/me/export` and `DELETE /api/me` cover any newly added user-scoped collection.
- [ ] `firestore.rules` remains strict deny-all for client SDK access.
- [ ] Retention TTLs configured for any new ephemeral collection or log stream.
- [ ] Automated check `core/docs-legal.test.ts` confirms zero real PII in sample seed data.

### Before Onboarding External Learners Outside the Core Team (`LEG-035`)

- [ ] Public `/privacy`, `/rules`, and `/terms` pages verified accessible without authentication.
- [ ] `REQUIRE_RULES_ACCEPTANCE=1` enabled in production Portal config so learners must accept Rules of Engagement before launching their first lab (`LEG-017`).
- [ ] Designated security disclosure contact and data protection contact published on `/privacy` and `/rules`.
- [ ] Log retention and automated note/submission purge jobs verified active in production environment.
- [ ] Backup encryption and restore drill validated per [docs/runbooks/BACKUP-RESTORE.md](../runbooks/BACKUP-RESTORE.md).
