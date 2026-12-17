# Firebase Configuration & Deployment Guide

Try2AT uses **Firebase Authentication**, **Cloud Firestore** (server-side Admin SDK only), and **Firebase Hosting** for the portal.

## 1. Architecture & Security Invariants

- **Strict Client Isolation (`firestore.rules`)**: Client browsers have `allow read, write: if false` on all collections. Every read/write goes through the Portal server (`apps/portal`) using the Firebase Admin SDK.
- **No Flag Storage**: Flags are derived dynamically with HMAC from `MASTER_SECRET` + `labId` + `userId`. There is no `flags` collection in Firestore.
- **Role Management**: Admin/staff roles are managed server-side (custom claims / server store), never client-writable.

## 2. Environment Variables

### Server (`.env`)

| Variable                         | Required           | Description                                                                                          |
| -------------------------------- | ------------------ | ---------------------------------------------------------------------------------------------------- |
| `MASTER_SECRET`                  | Yes                | 32+ byte random secret for deriving lab secrets and signing session cookies                          |
| `STORE`                          | Yes                | `memory` (local dev) or `firestore` (production / emulator)                                          |
| `FIREBASE_PROJECT_ID`            | For Firestore/Auth | Firebase project ID (e.g. `try2at-prod`)                                                             |
| `FIRESTORE_DATABASE_ID`          | Optional           | Defaults to `(default)`                                                                              |
| `GOOGLE_APPLICATION_CREDENTIALS` | Prod (Option A)    | Path to service account JSON key                                                                     |
| `FIREBASE_SERVICE_ACCOUNT_JSON`  | Prod (Option B)    | Raw JSON or base64-encoded service account key (for cloud/Docker deploys)                            |
| `SOCIAL_LOGIN`                   | Optional           | Set `1` to enable Firebase Auth ID token verification (Google, GitHub, Facebook, Email/Password)     |
| `LAB_URL_TEMPLATE`               | Yes                | Local multi-lab: `http://127.0.0.1:4100/lab/{lab}` · Production: `https://{lab}.labs.yourdomain.com` |

### Web Client (`apps/web/.env.local`)

| Variable                                   | Description                                                  |
| ------------------------------------------ | ------------------------------------------------------------ |
| `NEXT_PUBLIC_FIREBASE_API_KEY`             | Firebase Web App API key                                     |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`         | `<project-id>.firebaseapp.com`                               |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID`          | Firebase project ID                                          |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`      | `<project-id>.appspot.com`                                   |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Cloud Messaging sender ID                                    |
| `NEXT_PUBLIC_FIREBASE_APP_ID`              | Firebase Web App ID                                          |
| `NEXT_PUBLIC_AUTH_EMULATOR`                | Optional: `http://127.0.0.1:9099` when using local emulators |

## 3. Local Development with Firebase Emulators

```bash
# Start Firestore (8080), Auth (9099), Hosting (5000), and Emulator UI (4000)
npx firebase-tools emulators:start --project demo-try2at
```

Run the portal against the local emulator:

```bash
STORE=firestore FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 npm run dev
```

## 4. Production Deployment

```bash
# 1. Select your Firebase project
npx firebase-tools use <your-project-id>

# 2. Deploy Firestore security rules & composite indexes (including TTL on rate.expireAt)
npx firebase-tools deploy --only firestore:rules,firestore:indexes

# 3. Deploy the web frontend to Firebase Hosting
npx firebase-tools deploy --only hosting
```

## 5. Firestore Collections & Indexes

All collections are defined in `core/schema.ts` and indexed in `firestore.indexes.json`:

- `users` — user profiles, preferences (`handle`, `bio`, `showOnLeaderboard`), timestamps
- `progress` + `progress/{id}/notes` — per-lab active time, attempts, solve timestamps, L3 notes
- `submissions` — indexed by `(uid, ts DESC)`, `(labId, ts DESC)`, `(uid, labId, ts DESC)`
- `events` — indexed by `(uid, ts DESC)`, `(type, ts DESC)` for streaks and 84-day activity heatmaps
- `bookmarks` — indexed by `(uid, createdAt DESC)` for saved labs
- `certificates` — indexed by `(uid, issuedAt DESC)` for topic/path completion certificates
- `rate` — atomic rate-limit counters with automatic Firestore TTL on `expireAt`
- `identities`, `inviteClaims`, `invites`, `reviewQueue`, `meta` — auth linking and operational metadata
