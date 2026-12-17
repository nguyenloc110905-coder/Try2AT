# Runbook: Database Backup, Restore, Retention & User Export

This runbook covers operational procedures for backing up, restoring, pruning, and exporting Try2AT Portal data in both **Cloud Firestore** (staging/production) and **MemoryStore JSON** (local/single-node dev).

---

## 1. Backup Policy & RPO / RTO Targets

| Environment | Primary Store                      | Backup Mechanism                      | Frequency                               | Retention                                | Target RPO / RTO                               |
| ----------- | ---------------------------------- | ------------------------------------- | --------------------------------------- | ---------------------------------------- | ---------------------------------------------- |
| Production  | Cloud Firestore                    | Firestore PITR + Scheduled GCS Export | Continuous PITR (7 days) + Daily export | 30 daily exports in versioned GCS bucket | RPO <= 1 min (PITR) / 24h (GCS); RTO <= 30 min |
| Staging     | Cloud Firestore                    | Manual/weekly GCS export              | Weekly                                  | 14 days                                  | Best effort                                    |
| Local Dev   | `MemoryStore` (`data/portal.json`) | Local file copy                       | On demand                               | Local                                    | Immediate                                      |

> **Security Note:** Expected lab flags are NEVER stored in the database (derived via HMAC from `MASTER_SECRET`). Backups still contain learner PII, hashed API tokens (`tokenHash`), and `submissions` logs — backup buckets MUST enforce uniform bucket-level access, CMEK/Google-managed encryption at rest, and least-privilege IAM.

---

## 2. Cloud Firestore Backup Procedures

### 2.1 Manual Full Export to Google Cloud Storage

```powershell
# Export all 16 Try2AT Schema v4 collections to a dated GCS prefix
$ts = Get-Date -Format "yyyyMMdd-HHmmss"
gcloud firestore export "gs://<BACKUP_BUCKET>/firestore/$ts" `
  --project="<FIREBASE_PROJECT_ID>" `
  --database="(default)"
```

### 2.2 Enable Automated Daily Exports & PITR (One-Time Setup)

```powershell
# Enable 7-day Point-in-Time Recovery (PITR)
gcloud firestore databases update `
  --project="<FIREBASE_PROJECT_ID>" `
  --database="(default)" `
  --enable-pitr

# Create a daily Firestore backup schedule (7-day retention)
gcloud firestore backups schedules create `
  --project="<FIREBASE_PROJECT_ID>" `
  --database="(default)" `
  --recurrence=daily `
  --retention=7d
```

---

## 3. Cloud Firestore Restore Procedures

### 3.1 Restore from GCS Export (Targeted or Full)

> **Warning:** Importing overwrites existing documents with matching document IDs. For incident recovery, prefer restoring into a staging database first or pausing Portal traffic before restoring production.

```powershell
# Full restore from a GCS export prefix
gcloud firestore import "gs://<BACKUP_BUCKET>/firestore/<TIMESTAMP>" `
  --project="<FIREBASE_PROJECT_ID>" `
  --database="(default)"

# Targeted restore of specific collections only (e.g., users & progress)
gcloud firestore import "gs://<BACKUP_BUCKET>/firestore/<TIMESTAMP>" `
  --project="<FIREBASE_PROJECT_ID>" `
  --database="(default)" `
  --collection-ids="users,progress"
```

### 3.2 Restore from Managed Firestore Backup

```powershell
# List available managed backups
gcloud firestore backups list --project="<FIREBASE_PROJECT_ID>" --location="<LOCATION>"

# Restore into a new verification database before cutover
gcloud firestore databases restore `
  --project="<FIREBASE_PROJECT_ID>" `
  --source-backup="projects/<FIREBASE_PROJECT_ID>/locations/<LOCATION>/backups/<BACKUP_ID>" `
  --destination-database="restore-verify"
```

---

## 4. Local `MemoryStore` Snapshot & Restore

```powershell
# Snapshot
Copy-Item data\portal.json "data\portal.backup-$(Get-Date -Format 'yyyyMMdd-HHmmss').json"

# Restore (stop portal process first)
Copy-Item data\portal.backup-<TIMESTAMP>.json data\portal.json -Force
```

---

## 5. Post-Restore Verification Checklist

Run these checks immediately after any restore:

```powershell
# 1. Verify schema version, applied migrations, and counts for all 16 collections
npm.cmd run db -- stats

# 2. Preview any pending idempotent schema migrations (no writes)
npm.cmd run db -- migrate --dry-run

# 3. Apply pending migrations if restoring from an older schema snapshot
npm.cmd run db -- migrate

# 4. Redeploy indexes and confirm Firestore rules integrity
firebase deploy --only firestore:indexes --project <FIREBASE_PROJECT_ID> --non-interactive

# 5. Verify flag security invariants and portal health endpoint
npm.cmd run check:flags
```

---

## 6. Retention Pruning & GDPR User Export (`DAT-054`, `DAT-055`)

### 6.1 Prune Expired Rate Counters & Old Submissions (Dry-Run First)

```powershell
# Dry-run: inspect how many rate counters and submissions (>90 days) would be deleted
npm.cmd run db -- prune --days 90 --dry-run

# Execute retention deletion
npm.cmd run db -- prune --days 90
```

### 6.2 Export All Data for a Single User (`DAT-055` / `LEG-008`)

```powershell
# CLI export (admin/ops)
npm.cmd run db -- export-user <uid> --out "exports/user-<uid>.json"
```

Learners can also self-export via `GET /api/me/export` (downloads `try2at-export-<uid>.json`, excluding `tokenHash`) and self-erase via `DELETE /api/me` (or staff via `DELETE /api/admin/users/:uid`).
