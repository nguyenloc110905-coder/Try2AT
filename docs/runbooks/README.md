# Runbook Index (`docs/runbooks/`)

All Try2AT operational incident playbooks follow the standard 4-stage framework (`OBS-038`):
**Symptoms → Diagnosis → Mitigation & Recovery → Verification & Prevention**.

Find any runbook in under 60 seconds (`OBS-048`):

| Scenario / Alert                                                                  | Runbook                                                                                                                        | Covers                          |
| :-------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------- | :------------------------------ |
| Incident triage, severity levels, on-call roster, rollback & postmortem template  | [INCIDENT-RESPONSE.md](INCIDENT-RESPONSE.md)                                                                                   | `OBS-038`, `OBS-049`, `OBS-050` |
| Portal unreachable / 5xx spike / `/api/healthz` failure                           | [INCIDENT-RESPONSE.md#portal-unreachable](INCIDENT-RESPONSE.md#portal-unreachable)                                             | `OBS-039`                       |
| Lab fails to launch / `verify --all` failure                                      | [INCIDENT-RESPONSE.md#lab-launch-failure](INCIDENT-RESPONSE.md#lab-launch-failure)                                             | `OBS-040`                       |
| Orchestrator queue backlog / high RAM                                             | [INCIDENT-RESPONSE.md#queue-backlog](INCIDENT-RESPONSE.md#queue-backlog)                                                       | `OBS-041`                       |
| VPS disk full / Docker image cleanup                                              | [DISK-FULL.md](DISK-FULL.md)                                                                                                   | `OBS-042`                       |
| Backup & Firestore disaster recovery drill                                        | [BACKUP-RESTORE.md](BACKUP-RESTORE.md)                                                                                         | `OBS-043`                       |
| Suspected secret leak (`MASTER_SECRET`, `LAB_SECRET`, `INTERNAL_API_KEY`, SA key) | [SECRET-LEAK.md](SECRET-LEAK.md)                                                                                               | `OBS-044`                       |
| Suspected container compromise / escape (P0)                                      | [INCIDENT-RESPONSE.md#container-compromise](INCIDENT-RESPONSE.md#container-compromise)                                         | `OBS-045`                       |
| Suspected host VPS compromise (P0)                                                | [INCIDENT-RESPONSE.md#38-suspected-host-vps-compromise-obs-046](INCIDENT-RESPONSE.md#38-suspected-host-vps-compromise-obs-046) | `OBS-046`                       |
| Deployment, rollback & full infrastructure rebuild from scratch                   | [DEPLOYMENT.md](DEPLOYMENT.md)                                                                                                 | `OBS-047`                       |
