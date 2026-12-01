# Omni Arena Security & Auth Migration Plan

**Firebase Project:** `mr-typist` (Spark Plan / Firestore Standard)  
**Trusted Backend:** Vercel Serverless Functions ([api/rpc.js](file:///C:/Users/ACADEMICS/.gemini/antigravity/scratch/typing-competition/api/rpc.js))  
**Hosting:** Vercel (`https://omni-arena.vercel.app/`)

---

## 1. Objectives & Non-Destructive Constraints

- Move authentication, admin authorization, private code checks, and official score grading onto **Firebase Authentication + Custom Claims + Vercel Serverless Functions (`/api/rpc`)**.
- Keep `mr-typist` on the **free Spark plan** (no Cloud Functions Blaze billing required).
- Enforce least-privilege access in **`firestore.rules`** with zero permissive fallbacks.
- **Zero data loss:**
  - Preserve all existing `users`, `tournaments`, `results`, and `feedback` records.
  - Keep existing `username` keys as canonical identifiers (`studentId` / `createdBy`) so historical leaderboard results and authored tournaments remain linked.
  - Preserve Google Sign-In and guest participation (`role: 'guest'`).

---

## 2. Collection & Schema Evolution

| Collection | Visibility | Access Model | Notes |
| --- | --- | --- | --- |
| `users/{username}` | Private (Owner + Admin read) | Server-Only write (`allow write: if false`) | Strips `passwordHash`, `salt`, `email`, `googleUid` from `users`. |
| `userCredentials/{username}` | Server-Only | Admin SDK only (`allow read, write: if false`) | Holds salted PBKDF2 hashes, CSPRNG salts, legacy hash markers, and `googleUid`/`email`. |
| `tournaments/{id}` | Public metadata read | Admin RPC write (`allow write: if false`) | Strips `accessCode` and quiz answer keys (`correctOptionIndex`, `correctAnswer`) when `!showQuizAnswers`. |
| `tournamentSecrets/{id}` | Admin / Server-Only | `allow read: if isAdmin(); allow write: if false;` | Stores `accessCode`, authoritative `quizAnswerKey`, and `crosswordLayout` solution. |
| `tournamentAccess/{id_uid}` | Owner + Admin read | Server-Only write (`allow write: if false`) | Records verified private room unlocks granted by `joinTournamentByCode`. |
| `tournamentAttempts/{id_uid}` | Owner + Admin read | Server-Only write (`allow write: if false`) | Stores server `startedAtMs` timestamp and single-attempt lock state. |
| `results/{resultId}` | Owner + Admin read | Server-Only write (`allow write: if false`) | Holds full server-validated result, quiz/map/puzzle details, and `uid`. |
| `leaderboardEntries/{resultId}` | Conditional Public read | Server-Only write (`allow write: if false`) | Public projection with display metrics only; blocked by rule if `hideLeaderboard == true` and caller is not admin. |
| `feedback/{id}` | Owner + Admin read | Server-Only create (`allow create: if false`); Admin update/delete | Created exclusively via `/api/rpc` `submitFeedback` (enforcing transactional rate limiting & input validation); `getPublicReviews` strips `deviceInfo`/`submittedBy`. |
| `rateLimits/{bucketId}` | Server-Only | Admin SDK only (`allow read, write: if false`) | Stores atomic fixed-window rate-limit counters (`bucket`, `count`, `windowMs`, `resetAtMs`, `updatedAtMs`) reused lazily across expired windows. |

---

## 3. Authentication & Custom Claims Flow

1. **Username / Password (`authRegister`, `authLogin` on `/api/rpc`):**
   - Registration enforces >= 8 char passwords and uses 16-byte CSPRNG salt + PBKDF2-SHA256 (100,000 iterations).
   - Login verifies against `userCredentials/{username}` OR legacy `users/{username}.passwordHash` (supporting both legacy `legacySha256` and old `username`-salted PBKDF2).
   - Upon legacy login, credentials are automatically re-hashed (if `legacySha256`) and moved to `userCredentials/{username}`, and `passwordHash`/`salt` are removed from `users/{username}`.
   - Issues a Firebase Custom Token containing `{ role, username, isGuest: false }`. The frontend calls `signInWithCustomToken(auth, token)`.
2. **Google Sign-In (`signInWithPopup` + `authSyncGoogle` on `/api/rpc`):**
   - Client completes Google Sign-In, sends Firebase ID token via `Authorization: Bearer <token>` to `/api/rpc` (`authSyncGoogle`).
   - Server verifies JWT with `checkRevoked: true`, checks ban/suspension status, links or provisions `users/{username}` + `userCredentials/{username}`, sets Custom Claims `{ role, username, isGuest: false }`, and the client calls `getIdToken(true)`.
3. **Guest Participation (`createGuestSession` on `/api/rpc`):**
   - Replaces predictable `Math.random().toString(36)` client tokens with server-generated `crypto.randomBytes(6)` handles + `crypto.randomBytes(12)` UIDs.
   - Issues a Firebase Custom Token with `{ role: 'guest', isGuest: true, username: guestHandle, displayName }`.
   - Rejects guest names that collide with existing registered accounts or banned handles.
4. **Administrator Privileges:**
   - Hardcoded passkeys and `localStorage.isAdmin` flags are removed completely.
   - Admin access requires Firebase ID Token custom claim `role === 'admin'`, verified cryptographically via `verifyIdToken(idToken, true)` and cross-checked with `users/{username}.role === 'admin'`.
   - Provision admins via CLI only: `node scripts/set-admin-claim.mjs <username>`.

---

## 4. Production Cutover Sequence

1. **Set Vercel Environment Variable (`FIREBASE_SERVICE_ACCOUNT_KEY`):**
   - Generate a private key JSON in **Firebase Console -> Project Settings -> Service accounts -> Generate new private key**.
   - Add `FIREBASE_SERVICE_ACCOUNT_KEY` (the full JSON content or base64-encoded JSON) in **Vercel -> Project Settings -> Environment Variables** (Production & Preview).
2. **Deploy Vercel Backend & Frontend First or Together After Migration Prep:**
   - Run migration locally from `C:\Users\ACADEMICS\.gemini\antigravity\scratch\typing-competition`:
     ```powershell
     $env:FIREBASE_SERVICE_ACCOUNT_KEY = "C:\path\to\mr-typist-firebase-adminsdk.json"
     node scripts/migrate-auth-and-secrets.mjs --dry-run
     node scripts/migrate-auth-and-secrets.mjs
     ```
   - Push to `origin master` (deploys `/api/rpc.js` + updated frontend to Vercel).
3. **Deploy Least-Privilege Firestore Rules:**
   ```powershell
   npx -y firebase-tools@latest deploy --only firestore:rules --project mr-typist
   ```

---

## 5. Firebase Spark Free-Plan Architecture & Rate Limiting Limitations

### Spark Compatibility Summary
- **Zero Blaze-only dependencies:** No Cloud Functions, Cloud Run, Cloud Scheduler, paid Extensions, or paid Google Cloud APIs are used or required.
- **Admin SDK on Spark:** Using `firebase-admin` inside Vercel Serverless Functions (`/api/rpc`) uses standard Firestore/Auth quotas and requires **no Firebase billing upgrade**.
- **Quota Efficiency:**
  - `adminGetData` paginates (`limit <= 100`, cursor-based) and uses targeted `db.getAll(...)` for `tournamentSecrets` on the active page only, rather than full-collection scans.
  - `AdminDashboard` lazily fetches Users and Feedback tabs only when opened, with cursor-based **Load More** controls.
  - Client Firestore queries (`getTournaments`, `getLeaderboard`, `getStudentHistory`, `getUserTournaments`, `hasParticipated`) use explicit `limit(...)` bounds and zero `onSnapshot` listeners.

### Firestore Transactional Rate Limiting Limitations
1. **Spark Quota Consumption:** Every rate-limited RPC performs a Firestore transaction (`1–3` document reads + `1–3` writes on allowed requests; blocked requests skip writes once the bucket is saturated). Heavy DDoS traffic directly hitting `/api/rpc` still consumes Firestore reads (against Spark's `50,000` reads / `20,000` writes daily quota).
2. **Fixed-Window Edge Burst:** Fixed windows (`resetAtMs = now + windowMs`) allow up to ~2x burst right across a window reset boundary compared to sliding-log limiters.
3. **Shared Classroom / School NAT IPs:** Multiple contestants on the same Wi-Fi/school network share one public IPv4 address. Limits pair tight per-account/per-UID buckets with higher per-IP flood ceilings so classroom cohorts are not accidentally locked out.
4. **No Scheduled Cleanup / TTL Policy:** Expired windows overwrite their own deterministic document ID lazily on the next request from that key (`bucket_<sha256(key)>`). Rarely-seen one-off IP buckets remain as small Firestore documents unless manually pruned later, instead of triggering scheduled cleanup jobs.
5. **Transaction Contention:** High concurrency on a single hot key (e.g., global per-IP key during a large school launch) may experience Firestore transaction retries.
