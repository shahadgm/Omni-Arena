import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import fs from 'fs';

const isDryRun = process.argv.includes('--dry-run');
const keyEnv = process.env.FIREBASE_SERVICE_ACCOUNT_KEY || process.env.GOOGLE_APPLICATION_CREDENTIALS;

if (!keyEnv) {
  console.error('Error: Set FIREBASE_SERVICE_ACCOUNT_KEY or GOOGLE_APPLICATION_CREDENTIALS before running migration.');
  process.exit(1);
}

const serviceAccount = keyEnv.trim().startsWith('{')
  ? JSON.parse(keyEnv)
  : JSON.parse(fs.readFileSync(keyEnv, 'utf-8'));

if (getApps().length === 0) {
  initializeApp({
    credential: cert(serviceAccount)
  });
}

const db = getFirestore();
const authAdmin = getAuth();

const LEGACY_INITIAL_ADMINS = new Set(['admin', 'shahad', 'shahadgm']);

async function migrateUsers() {
  const snap = await db.collection('users').get();
  let migratedCount = 0;

  for (const docSnap of snap.docs) {
    const username = docSnap.id;
    const d = docSnap.data();
    const role = (d.role === 'admin' || LEGACY_INITIAL_ADMINS.has(username.toLowerCase())) ? 'admin' : 'student';
    const uid = d.googleUid || d.firebaseUid || d.uid || username;

    if (d.passwordHash || d.salt || d.email || d.googleUid) {
      migratedCount++;
      if (!isDryRun) {
        await db.collection('userCredentials').doc(username).set({
          uid,
          username,
          ...(d.passwordHash && d.passwordHash !== 'google_oauth_auth' ? { passwordHash: d.passwordHash } : {}),
          ...(d.salt ? { salt: d.salt } : {}),
          ...(d.email ? { email: String(d.email).toLowerCase() } : {}),
          ...(d.googleUid ? { googleUid: d.googleUid } : {}),
          migratedAt: new Date().toISOString()
        }, { merge: true });

        await docSnap.ref.set({
          uid: d.uid || username,
          firebaseUid: uid,
          username,
          displayName: d.displayName || username,
          role,
          status: d.status || 'active',
          authProvider: d.googleUid ? 'google' : (d.authProvider || 'password')
        }, { merge: true });

        await docSnap.ref.update({
          passwordHash: FieldValue.delete(),
          salt: FieldValue.delete(),
          email: FieldValue.delete(),
          googleUid: FieldValue.delete()
        });
      }
    }

    if (!isDryRun) {
      try {
        await authAdmin.getUser(uid);
      } catch (err) {
        if (err?.code === 'auth/user-not-found') {
          await authAdmin.createUser({
            uid,
            displayName: d.displayName || username,
            ...(d.email ? { email: String(d.email).toLowerCase() } : {})
          });
        }
      }
      await authAdmin.setCustomUserClaims(uid, {
        role,
        username,
        isGuest: false
      });
    }
  }

  console.log(`[Users] Scanned ${snap.size}, credential-scrubbed ${migratedCount}${isDryRun ? ' (dry-run)' : ''}.`);
}

async function migrateTournaments() {
  const snap = await db.collection('tournaments').get();
  let migratedCount = 0;

  for (const docSnap of snap.docs) {
    const t = docSnap.data();
    const needsSecretMove = Boolean(t.accessCode || (!t.showQuizAnswers && Array.isArray(t.quizQuestions) && t.quizQuestions.some(q => q.correctOptionIndex !== undefined || q.correctAnswer !== undefined)));

    if (needsSecretMove) {
      migratedCount++;
      if (!isDryRun) {
        const secretPayload = { updatedAt: new Date().toISOString() };
        if (t.accessCode) secretPayload.accessCode = String(t.accessCode).trim().toUpperCase();
        if (Array.isArray(t.quizQuestions) && t.quizQuestions.length > 0) secretPayload.quizAnswerKey = t.quizQuestions;
        if (t.crosswordLayout) secretPayload.crosswordLayout = t.crosswordLayout;

        await db.collection('tournamentSecrets').doc(docSnap.id).set(secretPayload, { merge: true });

        const updatePatch = {
          hasAccessCode: Boolean(t.isPrivate && t.accessCode),
          accessCode: FieldValue.delete()
        };
        if (!t.showQuizAnswers && Array.isArray(t.quizQuestions)) {
          updatePatch.quizQuestions = t.quizQuestions.map((q) => ({
            question: q.question || '',
            type: q.type || 'mcq',
            options: Array.isArray(q.options) ? q.options : [],
            section: q.section || 'General',
            timeLimitSec: Number(q.timeLimitSec) || 30,
            points: Number(q.points) || 1
          }));
        }
        await docSnap.ref.update(updatePatch);
      }
    }
  }

  console.log(`[Tournaments] Scanned ${snap.size}, secured ${migratedCount}${isDryRun ? ' (dry-run)' : ''}.`);
}

async function backfillLeaderboardProjections() {
  const snap = await db.collection('results').get();
  let count = 0;

  for (let i = 0; i < snap.docs.length; i += 400) {
    const chunk = snap.docs.slice(i, i + 400);
    const batch = db.batch();
    for (const docSnap of chunk) {
      const r = docSnap.data();
      count++;
      if (!isDryRun) {
        if (!r.uid && r.studentId && !String(r.studentId).startsWith('guest:')) {
          batch.update(docSnap.ref, { uid: String(r.studentId).toLowerCase() });
        }
        batch.set(db.collection('leaderboardEntries').doc(docSnap.id), {
          competitionId: r.competitionId,
          studentId: r.studentId || 'unknown',
          displayName: r.displayName || 'Contestant',
          isGuest: Boolean(r.isGuest || (r.studentId && String(r.studentId).startsWith('guest:'))),
          score: Number(r.score) || 0,
          displayScore: r.displayScore !== undefined ? r.displayScore : (Number(r.score) || 0),
          wpm: Number(r.wpm) || 0,
          accuracy: Number(r.accuracy) || 0,
          progress: Number(r.progress) || 0,
          charsTyped: Number(r.charsTyped) || 0,
          timeElapsed: typeof r.timeElapsed === 'number' ? r.timeElapsed : null,
          correctAnswers: typeof r.correctAnswers === 'number' ? r.correctAnswers : null,
          totalQuestions: typeof r.totalQuestions === 'number' ? r.totalQuestions : null,
          sectionDetails: Array.isArray(r.sectionDetails) ? r.sectionDetails : null,
          abandoned: Boolean(r.abandoned),
          date: r.date || null
        }, { merge: true });
      }
    }
    if (!isDryRun) await batch.commit();
  }

  console.log(`[Leaderboard] Backfilled ${count} projections${isDryRun ? ' (dry-run)' : ''}.`);
}

async function run() {
  console.log(`Starting Omni Arena security migration (${isDryRun ? 'DRY RUN' : 'LIVE'})...`);
  await migrateUsers();
  await migrateTournaments();
  await backfillLeaderboardProjections();
  console.log('Migration completed cleanly.');
  process.exit(0);
}

run().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
