import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { initializeApp as initAdminApp, getApps as getAdminApps } from 'firebase-admin/app';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { initializeApp, deleteApp } from 'firebase/app';
import {
  getAuth,
  connectAuthEmulator,
  signInWithCustomToken,
  signOut
} from 'firebase/auth';
import {
  getFirestore,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where
} from 'firebase/firestore';
import rpcHandler from '../api/rpc.js';

const PROJECT_ID = process.env.GCLOUD_PROJECT || 'demo-omni-arena';
const FIRESTORE_HOST = '127.0.0.1:8080';
const AUTH_HOST = '127.0.0.1:9099';

process.env.FIRESTORE_EMULATOR_HOST = FIRESTORE_HOST;
process.env.FIREBASE_AUTH_EMULATOR_HOST = AUTH_HOST;
process.env.RATE_LIMIT_TEST_IP_HEADER = '1';

if (getAdminApps().length === 0) {
  initAdminApp({ projectId: PROJECT_ID });
}
const adminDb = getAdminFirestore();
const adminAuth = getAdminAuth();

const clientConfig = {
  apiKey: 'demo-api-key',
  authDomain: `${PROJECT_ID}.firebaseapp.com`,
  projectId: PROJECT_ID
};

function createClientSdk(name) {
  const app = initializeApp(clientConfig, name);
  const auth = getAuth(app);
  const db = getFirestore(app);
  connectAuthEmulator(auth, `http://${AUTH_HOST}`, { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  return { app, auth, db };
}

function startLocalRpcServer() {
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    req.body = chunks.length > 0 ? Buffer.concat(chunks).toString('utf8') : undefined;

    const wrappedRes = {
      statusCode: 200,
      setHeader(k, v) {
        res.setHeader(k, v);
        return this;
      },
      status(code) {
        this.statusCode = code;
        res.statusCode = code;
        return this;
      },
      json(obj) {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(obj));
        return this;
      },
      end(body) {
        res.end(body);
        return this;
      }
    };

    await rpcHandler(req, wrappedRes);
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}/api/rpc` });
    });
  });
}

async function callRpc(rpcUrl, client, action, data = {}, extraHeaders = {}) {
  const headers = { 'Content-Type': 'application/json', ...extraHeaders };
  if (client?.auth?.currentUser) {
    const token = await client.auth.currentUser.getIdToken();
    headers.Authorization = `Bearer ${token}`;
  }
  const resp = await fetch(rpcUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify({ action, data })
  });
  const parsed = await resp.json();
  if (!resp.ok || !parsed?.ok) {
    const err = new Error(parsed?.error?.message || `HTTP ${resp.status}`);
    err.code = parsed?.error?.code || 'internal';
    err.statusCode = resp.status;
    throw err;
  }
  return parsed.result;
}

async function expectPermissionDenied(promise, label) {
  let failed = false;
  try {
    await promise;
  } catch (err) {
    const code = err?.code || '';
    if (
      code.includes('permission-denied') ||
      code.includes('unauthenticated') ||
      code.includes('PERMISSION_DENIED') ||
      code.includes('already-exists') ||
      code.includes('failed-precondition')
    ) {
      failed = true;
    } else {
      throw new Error(`${label} failed with unexpected error code "${code}": ${err.message}`);
    }
  }
  assert.equal(failed, true, `Expected denial for: ${label}`);
}

function pbkdf2Hex(password, salt) {
  return crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha256').toString('hex');
}

async function runTests() {
  console.log('=== Omni Arena Security Emulator Test Suite (Vercel RPC + Firestore Rules) ===');

  const { server: rpcServer, url: rpcUrl } = await startLocalRpcServer();
  const anonClient = createClientSdk('anon-client');
  const studentClient = createClientSdk('student-client');
  const student2Client = createClientSdk('student2-client');
  const guestClient = createClientSdk('guest-client');
  const guest2Client = createClientSdk('guest2-client');
  const adminClient = createClientSdk('admin-client');

  try {
    const adminPass = 'AdminStrong#2026!';
    const adminSalt = crypto.randomBytes(16).toString('hex');
    await adminDb.collection('users').doc('master_admin').set({
      uid: 'master_admin',
      firebaseUid: 'master_admin',
      username: 'master_admin',
      displayName: 'Master Admin',
      role: 'admin',
      status: 'active',
      createdAt: new Date().toISOString()
    });
    await adminDb.collection('userCredentials').doc('master_admin').set({
      uid: 'master_admin',
      username: 'master_admin',
      passwordHash: pbkdf2Hex(adminPass, adminSalt),
      salt: adminSalt,
      hashAlgo: 'pbkdf2-sha256-100k'
    });

    const legacyPass = 'legacy1234';
    await adminDb.collection('users').doc('legacy_ali').set({
      username: 'legacy_ali',
      displayName: 'Legacy Ali',
      role: 'student',
      passwordHash: pbkdf2Hex(legacyPass, 'legacy_ali'),
      salt: 'legacy_ali',
      createdAt: new Date().toISOString()
    });

    await adminAuth.createUser({ uid: 'master_admin', displayName: 'Master Admin' }).catch(() => {});
    await adminAuth.setCustomUserClaims('master_admin', { role: 'admin', username: 'master_admin', isGuest: false });

    // ---------------------------------------------------------
    // 1. UNAUTHENTICATED ACCESS TESTS
    // ---------------------------------------------------------
    await expectPermissionDenied(getDoc(doc(anonClient.db, 'users', 'master_admin')), 'anon read users');
    await expectPermissionDenied(getDoc(doc(anonClient.db, 'userCredentials', 'master_admin')), 'anon read userCredentials');
    await expectPermissionDenied(getDoc(doc(anonClient.db, 'rateLimits', 'bucket_1')), 'anon read rateLimits');
    await expectPermissionDenied(setDoc(doc(anonClient.db, 'rateLimits', 'bucket_1'), { count: 0 }), 'anon write rateLimits');
    await expectPermissionDenied(getDocs(collection(anonClient.db, 'results')), 'anon list results');
    await expectPermissionDenied(getDocs(collection(anonClient.db, 'feedback')), 'anon list feedback');
    await expectPermissionDenied(getDoc(doc(anonClient.db, 'tournamentSecrets', 't1')), 'anon read tournamentSecrets');
    await expectPermissionDenied(setDoc(doc(anonClient.db, 'tournaments', 'fake'), { name: 'Hacked' }), 'anon write tournament');
    await expectPermissionDenied(setDoc(doc(anonClient.db, 'results', 'fake'), { competitionId: 'c1', studentId: 'x', score: 999 }), 'anon write result');
    await expectPermissionDenied(
      setDoc(doc(anonClient.db, 'feedback', 'fb0'), {
        uid: 'none',
        type: 'bug',
        message: 'Anon bug report',
        status: 'new',
        createdAt: new Date().toISOString()
      }),
      'anon create feedback'
    );
    console.log('[PASS] 1. Unauthenticated read/write restrictions enforced.');

    // ---------------------------------------------------------
    // 2. REGISTRATION, LEGACY LOGIN MIGRATION & USER ISOLATION
    // ---------------------------------------------------------
    const s1Auth = await callRpc(rpcUrl, anonClient, 'authRegister', {
      username: 'student_one',
      password: 'Password!123',
      displayName: 'Student One'
    });
    await signInWithCustomToken(studentClient.auth, s1Auth.customToken);

    await expectPermissionDenied(
      callRpc(rpcUrl, anonClient, 'authRegister', {
        username: 'legacy_ali',
        password: 'Password!999',
        displayName: 'Collision Test'
      }),
      'prevent overwriting existing legacy username'
    );

    const legacyLogin = await callRpc(rpcUrl, anonClient, 'authLogin', {
      username: 'legacy_ali',
      password: legacyPass
    });
    await signInWithCustomToken(student2Client.auth, legacyLogin.customToken);
    const scrubbedLegacy = (await adminDb.collection('users').doc('legacy_ali').get()).data();
    assert.equal(scrubbedLegacy.passwordHash, undefined, 'Legacy passwordHash should be removed from users doc');
    assert.equal(scrubbedLegacy.salt, undefined, 'Legacy salt should be removed from users doc');
    assert.equal((await adminDb.collection('userCredentials').doc('legacy_ali').get()).exists, true, 'Credential moved to userCredentials');

    const ownProfile = await getDoc(doc(studentClient.db, 'users', 'student_one'));
    assert.equal(ownProfile.exists(), true, 'Student should read own profile');
    assert.equal(ownProfile.data().passwordHash, undefined, 'Profile has zero passwordHash');

    await expectPermissionDenied(getDoc(doc(studentClient.db, 'users', 'legacy_ali')), 'student read other user');
    await expectPermissionDenied(getDoc(doc(studentClient.db, 'userCredentials', 'student_one')), 'student read own userCredentials');
    await expectPermissionDenied(updateDoc(doc(studentClient.db, 'users', 'student_one'), { role: 'admin' }), 'student direct role escalation');
    console.log('[PASS] 2. User isolation, password hash protection, and legacy migration verified.');

    // ---------------------------------------------------------
    // 3. ADMINISTRATOR AUTHENTICATION & AUTHORIZATION
    // ---------------------------------------------------------
    await expectPermissionDenied(
      callRpc(rpcUrl, studentClient, 'adminCreateTournament', {
        tournament: { name: 'Unauthorized Room', gameType: 'quiz', startTime: '2020-01-01T00:00:00Z', endTime: '2099-01-01T00:00:00Z' }
      }),
      'student calls adminCreateTournament'
    );
    await expectPermissionDenied(
      callRpc(rpcUrl, studentClient, 'adminModerateUser', {
        username: 'legacy_ali',
        action: 'ban'
      }),
      'student calls adminModerateUser'
    );

    const adminRes = await callRpc(rpcUrl, anonClient, 'authLogin', { username: 'master_admin', password: adminPass });
    await signInWithCustomToken(adminClient.auth, adminRes.customToken);
    const adminTokenRes = await adminClient.auth.currentUser.getIdTokenResult(true);
    assert.equal(adminTokenRes.claims.role, 'admin', 'Verified Firebase admin custom claim issued');

    const nowIso = new Date(Date.now() - 60000).toISOString();
    const futureIso = new Date(Date.now() + 3600000).toISOString();

    const quizTournament = await callRpc(rpcUrl, adminClient, 'adminCreateTournament', {
      tournament: {
        name: 'Verified Quiz Championship',
        gameType: 'quiz',
        isPrivate: false,
        showQuizAnswers: false,
        startTime: nowIso,
        endTime: futureIso,
        quizQuestions: [
          {
            type: 'mcq',
            question: 'Capital of France?',
            options: ['London', 'Paris', 'Rome', 'Berlin'],
            correctOptionIndex: 1,
            points: 5
          },
          {
            type: 'text',
            question: '2 + 2 = ?',
            correctAnswer: '4',
            points: 3
          }
        ]
      }
    });

    const privateTournament = await callRpc(rpcUrl, adminClient, 'adminCreateTournament', {
      tournament: {
        name: 'Private Invite Sprint',
        gameType: 'typing',
        isPrivate: true,
        accessCode: 'OMNI99',
        startTime: nowIso,
        endTime: futureIso,
        customText: [{ language: 'English', text: 'hello world test', dir: 'ltr' }]
      }
    });

    const publicQuizSnap = await getDoc(doc(anonClient.db, 'tournaments', quizTournament.id));
    assert.equal(publicQuizSnap.data().quizQuestions[0].correctOptionIndex, undefined, 'Quiz answer index stripped from public doc');
    const publicPrivSnap = await getDoc(doc(anonClient.db, 'tournaments', privateTournament.id));
    assert.equal(publicPrivSnap.data().accessCode, undefined, 'Access code stripped from public doc');

    await expectPermissionDenied(deleteDoc(doc(studentClient.db, 'tournaments', quizTournament.id)), 'student direct delete tournament');
    await expectPermissionDenied(
      callRpc(rpcUrl, studentClient, 'adminDeleteTournament', { tournamentId: quizTournament.id }),
      'student callable delete tournament'
    );
    console.log('[PASS] 3. Admin custom claims, secret stripping, and tournament ACLs verified.');

    // ---------------------------------------------------------
    // 4. TRUSTED SERVER SCORE GRADING & ANTI-TAMPERING
    // ---------------------------------------------------------
    await callRpc(rpcUrl, studentClient, 'startTournamentAttempt', { competitionId: quizTournament.id });

    const gradedQuizRes = await callRpc(rpcUrl, studentClient, 'submitTournamentResult', {
      competitionId: quizTournament.id,
      submission: {
        score: 99999,
        accuracy: 100,
        answers: [
          { origIdx: 0, answer: 1 },
          { origIdx: 1, answer: '99' }
        ]
      }
    });

    assert.equal(gradedQuizRes.score, 5, 'Server recomputed authoritative quiz score (ignored forged 99999)');
    assert.equal(gradedQuizRes.accuracy, 50, 'Server recomputed accuracy (50%)');
    assert.equal(gradedQuizRes.quizDetails[0].correctAnswer, undefined, 'Correct answer key hidden in response when !showQuizAnswers');

    await expectPermissionDenied(
      callRpc(rpcUrl, studentClient, 'submitTournamentResult', {
        competitionId: quizTournament.id,
        submission: { answers: [{ origIdx: 0, answer: 1 }, { origIdx: 1, answer: '4' }] }
      }),
      'duplicate quiz submission'
    );

    await expectPermissionDenied(
      updateDoc(doc(studentClient.db, 'results', gradedQuizRes.id), { score: 99999 }),
      'student tamper own result doc'
    );
    await expectPermissionDenied(
      updateDoc(doc(studentClient.db, 'leaderboardEntries', gradedQuizRes.id), { score: 99999 }),
      'student tamper own leaderboardEntry doc'
    );
    console.log('[PASS] 4. Server-authoritative score calculation and duplicate/tamper protection verified.');

    // ---------------------------------------------------------
    // 5. GUEST RESTRICTIONS & PRIVATE CODE ENFORCEMENT
    // ---------------------------------------------------------
    await expectPermissionDenied(
      callRpc(rpcUrl, anonClient, 'createGuestSession', { displayName: 'student_one' }),
      'guest impersonating registered username'
    );

    const gRes = await callRpc(rpcUrl, anonClient, 'createGuestSession', { displayName: 'Guest Racer' });
    assert.match(gRes.user.username, /^guest:guest_racer_[a-f0-9]{12}$/, 'CSPRNG guest handle generated');
    await signInWithCustomToken(guestClient.auth, gRes.customToken);

    await expectPermissionDenied(
      callRpc(rpcUrl, guestClient, 'startTournamentAttempt', { competitionId: privateTournament.id }),
      'guest entering locked private tournament'
    );
    await expectPermissionDenied(
      callRpc(rpcUrl, guestClient, 'submitTournamentResult', {
        competitionId: privateTournament.id,
        submission: { sectionInputs: ['hello world test'], timeElapsedSecs: 10 }
      }),
      'guest submitting to locked private tournament'
    );

    await callRpc(rpcUrl, guestClient, 'joinTournamentByCode', {
      tournamentId: privateTournament.id,
      code: 'OMNI99'
    });
    await callRpc(rpcUrl, guestClient, 'startTournamentAttempt', { competitionId: privateTournament.id });
    const gTyping = await callRpc(rpcUrl, guestClient, 'submitTournamentResult', {
      competitionId: privateTournament.id,
      submission: { sectionInputs: ['hello world test'], timeElapsedSecs: 12 }
    });
    assert.equal(gTyping.verifiedByServer, true);
    assert.equal(gTyping.accuracy, 100);
    console.log('[PASS] 5. Guest CSPRNG identity, impersonation prevention, and private unlock rules verified.');

    // ---------------------------------------------------------
    // 6. HIDDEN LEADERBOARD RULES, ADMIN MARK GRANT, FEEDBACK & CLEANUP
    // ---------------------------------------------------------
    await expectPermissionDenied(
      setDoc(doc(studentClient.db, 'feedback', 'direct_bypass'), {
        uid: studentClient.auth.currentUser.uid,
        type: 'review',
        category: 'typing',
        title: 'Direct Client Bypass Attempt',
        message: 'Should be rejected by rules',
        rating: 5,
        status: 'new',
        createdAt: new Date().toISOString()
      }),
      'student direct client create feedback'
    );

    const createdFb = await callRpc(rpcUrl, studentClient, 'submitFeedback', {
      type: 'review',
      category: 'typing',
      title: 'Great!',
      message: 'Really fast and smooth platform!',
      rating: 5,
      name: 'Student One',
      deviceInfo: 'Sensitive-UA-String'
    });
    const fbId = createdFb.id;
    const ownFbSnap = await getDoc(doc(studentClient.db, 'feedback', fbId));
    assert.equal(ownFbSnap.exists(), true, 'Author should be able to read own feedback');
    await expectPermissionDenied(getDoc(doc(student2Client.db, 'feedback', fbId)), 'other student reading feedback');
    await expectPermissionDenied(getDoc(doc(studentClient.db, 'rateLimits', 'any')), 'student read rateLimits');
    const pubReviews = (await callRpc(rpcUrl, anonClient, 'getPublicReviews', { limitCount: 3 })).reviews;
    assert.equal(pubReviews.length, 1);
    assert.equal(pubReviews[0].deviceInfo, undefined, 'getPublicReviews does not expose deviceInfo');
    assert.equal(pubReviews[0].submittedBy, undefined, 'getPublicReviews does not expose submittedBy');

    await callRpc(rpcUrl, adminClient, 'adminUpdateTournament', {
      tournamentId: quizTournament.id,
      updates: { hideLeaderboard: true }
    });
    await expectPermissionDenied(
      getDocs(query(collection(studentClient.db, 'leaderboardEntries'), where('competitionId', '==', quizTournament.id))),
      'student reading hidden leaderboardEntries'
    );
    const adminBoardSnap = await getDocs(
      query(collection(adminClient.db, 'leaderboardEntries'), where('competitionId', '==', quizTournament.id))
    );
    assert.equal(adminBoardSnap.size, 1, 'Admin can read hidden leaderboardEntries');

    await callRpc(rpcUrl, adminClient, 'adminGrantQuizMark', { entryId: gradedQuizRes.id, questionIndex: 1 });
    const updatedLb = (await adminDb.collection('leaderboardEntries').doc(gradedQuizRes.id).get()).data();
    assert.equal(updatedLb.score, 8, 'Admin grantQuizMark updated score server-side cleanly');

    await callRpc(rpcUrl, adminClient, 'adminAllowStudentRetake', {
      competitionId: quizTournament.id,
      studentId: 'student_one'
    });
    const deletedRes = await adminDb.collection('results').doc(gradedQuizRes.id).get();
    assert.equal(deletedRes.exists, false, 'Retake cleared prior attempt');

    await callRpc(rpcUrl, adminClient, 'adminDeleteTournament', { tournamentId: privateTournament.id });
    assert.equal((await adminDb.collection('tournaments').doc(privateTournament.id).get()).exists, false);
    console.log('[PASS] 6. Hidden leaderboard rule, feedback privacy/RPC, admin mark/retake/delete verified.');

    // ---------------------------------------------------------
    // 7. SPARK TRANSACTIONAL RATE LIMITING & ADMIN PAGINATION
    // ---------------------------------------------------------
    const rlHeaders = { 'x-test-client-ip': '198.51.100.42' };

    // Concurrent login burst test (limit per ip+account is 8 / 15m): fire 11 concurrent wrong logins
    const burstOutcomes = await Promise.all(
      Array.from({ length: 11 }, () =>
        callRpc(
          rpcUrl,
          anonClient,
          'authLogin',
          { username: 'legacy_ali', password: 'wrong-password-123' },
          rlHeaders
        ).catch((err) => err)
      )
    );
    const rateLimitedCount = burstOutcomes.filter((e) => e?.statusCode === 429 && e?.code === 'resource-exhausted').length;
    const authRejectedCount = burstOutcomes.filter((e) => e?.statusCode === 401).length;
    assert.equal(authRejectedCount, 8, 'Exactly 8 attempts allowed before transactional limit triggers');
    assert.equal(rateLimitedCount, 3, 'Remaining 3 concurrent attempts atomically blocked with 429');

    // Spoofed x-forwarded-for cannot bypass x-vercel-forwarded-for / socket limit
    await assert.rejects(
      callRpc(
        rpcUrl,
        anonClient,
        'authLogin',
        { username: 'legacy_ali', password: 'wrong-password-123' },
        { ...rlHeaders, 'x-forwarded-for': '203.0.113.99' }
      ),
      (err) => err?.statusCode === 429 && err?.code === 'resource-exhausted',
      'Spoofed x-forwarded-for must not bypass rate limit'
    );

    // Lazy expiration reset check without cron/Cloud Scheduler
    const rlSnap = await adminDb.collection('rateLimits').where('bucket', '==', 'login_ip_acct').get();
    await Promise.all(
      rlSnap.docs.map((d) => d.ref.update({ resetAtMs: Date.now() - 1000 }))
    );
    const afterExpiryRes = await callRpc(
      rpcUrl,
      anonClient,
      'authLogin',
      { username: 'legacy_ali', password: legacyPass },
      rlHeaders
    );
    assert.ok(afterExpiryRes.customToken, 'Expired rate limit window lazily reset in-place cleanly');

    // Feedback rate limit check (uid limit is 5 / 15m; studentClient created 1 earlier)
    for (let i = 0; i < 4; i++) {
      await callRpc(
        rpcUrl,
        studentClient,
        'submitFeedback',
        { type: 'suggestion', message: `Test suggestion #${i}`, name: 'Student One' },
        { 'x-test-client-ip': '198.51.100.77' }
      );
    }
    await assert.rejects(
      callRpc(
        rpcUrl,
        studentClient,
        'submitFeedback',
        { type: 'suggestion', message: '6th suggestion should be rate limited', name: 'Student One' },
        { 'x-test-client-ip': '198.51.100.77' }
      ),
      (err) => err?.statusCode === 429 && err?.code === 'resource-exhausted',
      '6th feedback submission within 15m must hit 429 rate limit'
    );

    // Admin pagination check (3 users total: master_admin, legacy_ali, student_one)
    const page1 = await callRpc(rpcUrl, adminClient, 'adminGetData', { scope: 'users', limit: 2 });
    assert.equal(page1.users.length, 2, 'First admin users page bounded to limit=2');
    assert.equal(page1.usersPage.hasMore, true, 'First page reports hasMore=true');
    assert.ok(page1.usersPage.nextCursor, 'First page returns nextCursor');

    const page2 = await callRpc(rpcUrl, adminClient, 'adminGetData', {
      scope: 'users',
      limit: 2,
      cursor: page1.usersPage.nextCursor
    });
    assert.equal(page2.users.length, 1, 'Second admin users page returns remaining 1 user');
    assert.equal(page2.usersPage.hasMore, false, 'Second page reports hasMore=false');
    const seenUsers = new Set([...page1.users, ...page2.users].map((u) => u.username));
    assert.equal(seenUsers.size, 3, 'Paginated pages contain distinct non-overlapping records');

    const reservedRes = await callRpc(rpcUrl, anonClient, 'checkUsernameAvailability', { username: '__reserved__' });
    assert.equal(reservedRes.exists, false, 'Reserved Firestore doc ID __reserved__ handled safely without 500');

    console.log('[PASS] 7. Transactional rate limiting, anti-spoof IP handling, lazy expiration, and admin pagination verified.');

    // ---------------------------------------------------------
    // 8. PHASE 2 REGRESSION: ATTEMPT LOCKS, TIMER INTEGRITY, ENGINE GRADING & MODERATION
    // ---------------------------------------------------------
    const typingTourney = await callRpc(rpcUrl, adminClient, 'adminCreateTournament', {
      tournament: {
        name: 'Official Typing Audit Cup',
        gameType: 'typing',
        isPrivate: false,
        startTime: new Date(Date.now() - 60000).toISOString(),
        endTime: new Date(Date.now() + 3600000).toISOString(),
        customText: [{ language: 'English', text: 'omni arena spark test', dir: 'ltr' }]
      }
    });

    // 8a. Cannot submit without calling startTournamentAttempt first
    await assert.rejects(
      callRpc(rpcUrl, student2Client, 'submitTournamentResult', {
        competitionId: typingTourney.id,
        submission: { sectionInputs: ['omni arena spark test'], timeElapsedSecs: 5 }
      }),
      (err) => err?.statusCode === 412 && err?.code === 'failed-precondition',
      'Must reject submission without started attempt'
    );

    // 8b. Start attempt, then verify cannot restart to reset startedAtMs
    await callRpc(rpcUrl, student2Client, 'startTournamentAttempt', { competitionId: typingTourney.id });
    await expectPermissionDenied(
      callRpc(rpcUrl, student2Client, 'startTournamentAttempt', { competitionId: typingTourney.id }),
      'cannot restart started attempt to reset timer'
    );

    // 8c. Backdate attempt start time on server by 15s and verify client cannot forge timeElapsed=1s
    const attemptDocRef = adminDb.collection('tournamentAttempts').doc(`${typingTourney.id}_legacy_ali`);
    await attemptDocRef.update({ startedAtMs: Date.now() - 15000 });

    // First verify omitting sectionInputs while sending forged wpm=260 fails to bypass grading
    // Test this on studentClient
    await callRpc(rpcUrl, studentClient, 'startTournamentAttempt', { competitionId: typingTourney.id });
    const bypassedTyping = await callRpc(rpcUrl, studentClient, 'submitTournamentResult', {
      competitionId: typingTourney.id,
      submission: { wpm: 260, accuracy: 100, progress: 100, charsTyped: 5000, timeElapsedSecs: 1 }
    });
    assert.equal(bypassedTyping.score, 0, 'Omitting sectionInputs when customText exists yields 0 score');
    assert.equal(bypassedTyping.wpm, 0, 'Omitting sectionInputs ignores forged WPM');

    // Legitimate submit from student2 with forged client timeElapsedSecs=1 uses server clock (~15s)
    const validTyping = await callRpc(rpcUrl, student2Client, 'submitTournamentResult', {
      competitionId: typingTourney.id,
      submission: { studentId: 'student_one', sectionInputs: ['omni arena spark test'], timeElapsedSecs: 1 }
    });
    assert.equal(validTyping.studentId, 'legacy_ali', 'Cannot spoof another studentId in submission payload');
    assert.ok(validTyping.timeElapsed >= 14, `Server elapsed clock (${validTyping.timeElapsed}s) overrides forged 1s`);
    assert.equal(validTyping.accuracy, 100);

    // 8d. Other engine checks (Crossword, Map, Logic Puzzle + Practice)
    const cwTourney = await callRpc(rpcUrl, adminClient, 'adminCreateTournament', {
      tournament: {
        name: 'Official Crossword Audit',
        gameType: 'crossword',
        startTime: new Date(Date.now() - 60000).toISOString(),
        endTime: new Date(Date.now() + 3600000).toISOString(),
        crosswordLayout: {
          table: ['CAT'],
          result: [{ answer: 'CAT', startx: 1, starty: 1, orientation: 'across', position: 1, clue: 'Pet' }]
        }
      }
    });
    const publicCwSnap = (await getDoc(doc(student2Client.db, 'tournaments', cwTourney.id))).data();
    assert.equal(publicCwSnap.crosswordLayout.table[0], '###', 'Crossword board letters masked in public doc');
    assert.equal(publicCwSnap.crosswordLayout.result[0].answer, undefined, 'Crossword word answer stripped from public doc');
    await callRpc(rpcUrl, student2Client, 'startTournamentAttempt', { competitionId: cwTourney.id });
    const cwRes = await callRpc(rpcUrl, student2Client, 'submitTournamentResult', {
      competitionId: cwTourney.id,
      submission: { userInputs: { '0,0': 'C', '0,1': 'A', '0,2': 'T' }, timeElapsed: 1 }
    });
    assert.equal(cwRes.displayScore, 1);

    const practiceRes = await callRpc(rpcUrl, studentClient, 'submitTournamentResult', {
      competitionId: 'practice-english-1m',
      submission: { wpm: 72, accuracy: 96, progress: 100, charsTyped: 360, timeElapsed: 60, score: 69.12 }
    });
    assert.equal(practiceRes.isPractice, true);

    // 8e. Suspension / Ban enforcement blocks login and active submissions
    await callRpc(rpcUrl, adminClient, 'adminModerateUser', {
      username: 'legacy_ali',
      action: 'suspend',
      durationHours: 1,
      reason: 'Audit suspension test'
    });
    await expectPermissionDenied(
      callRpc(rpcUrl, anonClient, 'authLogin', { username: 'legacy_ali', password: legacyPass }, { 'x-test-client-ip': '198.51.100.88' }),
      'suspended user cannot log in'
    );
    await callRpc(rpcUrl, adminClient, 'adminModerateUser', { username: 'legacy_ali', action: 'reactivate' });

    console.log('[PASS] 8. Phase 2 regression (unstarted submit, timer forgery, cross-user attempt, all engines, suspension) verified.');

    // ---------------------------------------------------------
    // 9. REMOVED PUZZLE & STRATEGY FORMATS REJECTION
    // ---------------------------------------------------------
    // Re-login student2Client after Suite 8 suspension revoked its prior refresh/ID token
    const relogin2 = await callRpc(rpcUrl, anonClient, 'authLogin', {
      username: 'legacy_ali',
      password: legacyPass
    }, { 'x-test-client-ip': '198.51.100.99' });
    await signInWithCustomToken(student2Client.auth, relogin2.customToken);

    // Removed game types (logic puzzles & strategy) must be rejected cleanly by server allow-list
    for (const removedType of ['nonogram', 'shikaku', 'sudoku', 'logic-puzzle', 'pathlock', 'crownlock']) {
      await assert.rejects(
        callRpc(rpcUrl, adminClient, 'adminCreateTournament', {
          tournament: { name: 'Removed Format Test', gameType: removedType }
        }),
        (err) => err?.statusCode === 400,
        `Removed format "${removedType}" must be rejected by server allow-list (400)`
      );
    }
    await assert.rejects(
      callRpc(rpcUrl, studentClient, 'createStrategyMatch', { gameType: 'pathlock' }),
      (err) => err?.statusCode === 404 || err?.statusCode === 400,
      'Removed strategy RPC createStrategyMatch must not exist'
    );
    console.log('[PASS] 9. Removed puzzle & strategy formats/RPCs rejection verified.');

    // ---------------------------------------------------------
    // 10. BLIND TYPING EXAMINATION SECURITY, SECRECY & STANDINGS ISOLATION
    // ---------------------------------------------------------
    const futureStart = new Date(Date.now() + 600000).toISOString();
    const futureEnd = new Date(Date.now() + 3600000).toISOString();
    const secretPassageText = 'Confidential passage line one: accuracy beats haste.\n\nSecond paragraph; verify punctuation & spacing!';

    // 1 & 2. Organizer creates Blind Typing tournament with protected reference passage
    const blindTourney = await callRpc(rpcUrl, adminClient, 'adminCreateTournament', {
      tournament: {
        name: 'National Blind Typing Exam 2026',
        gameType: 'typing',
        typingMode: 'blind',
        type: 'English',
        blindPassage: secretPassageText,
        timeLimit: 2,
        startTime: futureStart,
        endTime: futureEnd
      }
    });
    assert.equal(blindTourney.typingMode, 'blind');
    assert.equal(blindTourney.hideLeaderboard, true);
    assert.equal(blindTourney.resultsReleased, false);

    // Public tournaments doc MUST NOT expose blindPassage
    const pubBlindSnap = await getDoc(doc(anonClient.db, 'tournaments', blindTourney.id));
    assert.equal(pubBlindSnap.exists(), true);
    assert.equal(pubBlindSnap.data().blindPassage, undefined, 'Public tournament doc must never include blindPassage');
    assert.equal(pubBlindSnap.data().customText, undefined);

    // Contestants CANNOT read tournamentSecrets
    await expectPermissionDenied(
      getDoc(doc(studentClient.db, 'tournamentSecrets', blindTourney.id)),
      'student reading blind passage secret'
    );

    // 3. Organizer edits passage before start, retrieves via adminGetTournament
    const updatedPassageText = 'Updated exam sheet: Type every comma, semicolon; and newline!\n\nFinal line here.';
    await callRpc(rpcUrl, adminClient, 'adminUpdateTournament', {
      tournamentId: blindTourney.id,
      updates: { blindPassage: updatedPassageText }
    });
    const adminFetchedBlind = await callRpc(rpcUrl, adminClient, 'adminGetTournament', {
      tournamentId: blindTourney.id
    });
    assert.equal(adminFetchedBlind.blindPassage, updatedPassageText, 'Admin retrieves exact updated passage for printing');

    // Move startTime into past -> passage becomes LOCKED
    await adminDb.collection('tournaments').doc(blindTourney.id).update({
      startTime: new Date(Date.now() - 60000).toISOString()
    });
    await assert.rejects(
      callRpc(rpcUrl, adminClient, 'adminUpdateTournament', {
        tournamentId: blindTourney.id,
        updates: { blindPassage: 'Tampered after start!' }
      }),
      (err) => err?.statusCode === 412,
      'Passage modification after tournament start must be rejected (412)'
    );

    // 4, 5 & 6. Contestant joins & starts attempt -> response MUST NOT contain passage
    const startBlind = await callRpc(rpcUrl, studentClient, 'startTournamentAttempt', {
      competitionId: blindTourney.id
    });
    assert.ok(startBlind.attemptId, 'Start response includes attemptId');
    assert.equal(startBlind.competitionId, blindTourney.id);
    assert.equal(startBlind.timeLimitMinutes, 2);
    assert.equal(startBlind.canSubmit, true);
    assert.equal(startBlind.blindPassage, undefined, 'Attempt start response must never contain blindPassage');
    assert.ok(!JSON.stringify(startBlind).includes('Updated exam sheet'), 'No passage text leaked in start response');

    // Re-starting attempt while active is rejected (409)
    await assert.rejects(
      callRpc(rpcUrl, studentClient, 'startTournamentAttempt', { competitionId: blindTourney.id }),
      (err) => err?.statusCode === 409,
      'Multiple active Blind Typing attempts blocked (409)'
    );

    // Log advisory attempt event
    await callRpc(rpcUrl, studentClient, 'logBlindTypingEvent', {
      competitionId: blindTourney.id,
      attemptId: startBlind.attemptId,
      eventType: 'paste_blocked'
    });

    // 14. Student 2 cannot submit Student 1's attemptId
    await callRpc(rpcUrl, student2Client, 'startTournamentAttempt', { competitionId: blindTourney.id });
    await assert.rejects(
      callRpc(rpcUrl, student2Client, 'submitBlindTyping', {
        competitionId: blindTourney.id,
        attemptId: startBlind.attemptId,
        typedText: updatedPassageText
      }),
      (err) => err?.statusCode === 403,
      'Submitting another contestant attemptId must fail (403)'
    );

    // 7, 8 & 9. Student 1 submits typed text (missing one 'm' in 'comma' -> 1 deletion) + forged score attempt rejected
    await adminDb.collection('tournamentAttempts').doc(`${blindTourney.id}_${studentClient.auth.currentUser.uid}`).update({
      startedAtMs: Date.now() - 25000
    });
    const blindTyped = 'Updated exam sheet: Type every coma, semicolon; and newline!\n\nFinal line here.';
    const blindRes = await callRpc(rpcUrl, studentClient, 'submitTournamentResult', {
      competitionId: blindTourney.id,
      submission: {
        attemptId: startBlind.attemptId,
        typedText: blindTyped,
        wpm: 250,
        accuracy: 100,
        score: 99999
      }
    });
    assert.equal(blindRes.ok, true);
    assert.equal(blindRes.submitted, true);
    assert.equal(blindRes.blindTyping, true);
    assert.equal(blindRes.message, 'Your submission has been recorded successfully.');
    assert.equal(blindRes.wpm, undefined, 'Contestant submit response must hide WPM');
    assert.equal(blindRes.netWpm, undefined, 'Contestant submit response must hide Net WPM');
    assert.equal(blindRes.accuracy, undefined, 'Contestant submit response must hide accuracy');
    assert.equal(blindRes.score, undefined, 'Contestant submit response must hide score');
    assert.ok(!JSON.stringify(blindRes).includes('Updated exam sheet'), 'Submit response must not leak reference passage');

    // 15. Duplicate submission rejected (409)
    await assert.rejects(
      callRpc(rpcUrl, studentClient, 'submitBlindTyping', {
        competitionId: blindTourney.id,
        attemptId: startBlind.attemptId,
        typedText: updatedPassageText
      }),
      (err) => err?.statusCode === 409,
      'Duplicate Blind Typing submission rejected (409)'
    );

    // 15b. Expired attempt submission rejected (412)
    await adminDb.collection('tournamentAttempts').doc(`${blindTourney.id}_${student2Client.auth.currentUser.uid}`).update({
      startedAtMs: Date.now() - (5 * 60 * 1000) // 5 min elapsed > 2 min limit + 15s grace
    });
    const s2AttemptDoc = (await adminDb.collection('tournamentAttempts').doc(`${blindTourney.id}_${student2Client.auth.currentUser.uid}`).get()).data();
    await assert.rejects(
      callRpc(rpcUrl, student2Client, 'submitBlindTyping', {
        competitionId: blindTourney.id,
        attemptId: s2AttemptDoc.attemptId,
        typedText: updatedPassageText
      }),
      (err) => err?.statusCode === 412,
      'Expired Blind Typing attempt rejected (412)'
    );

    // 11 & 12. Result leakage & contestant privilege checks
    await expectPermissionDenied(
      getDoc(doc(studentClient.db, 'blindTypingResults', `${blindTourney.id}_student_one`)),
      'contestant reading own unreleased blindTypingResults directly denied'
    );
    await expectPermissionDenied(
      getDocs(query(collection(studentClient.db, 'blindTypingResults'), where('competitionId', '==', blindTourney.id))),
      'contestant querying blindTypingResults collection denied'
    );
    const leakedLb = await adminDb.collection('leaderboardEntries').where('competitionId', '==', blindTourney.id).get();
    assert.equal(leakedLb.empty, true, 'Blind Typing must never write entries to public leaderboardEntries');
    const leakedRes = await adminDb.collection('results').where('competitionId', '==', blindTourney.id).get();
    assert.equal(leakedRes.empty, true, 'Blind Typing must never write scores to public/student results collection');

    await assert.rejects(
      callRpc(rpcUrl, studentClient, 'adminGetBlindTypingResults', { competitionId: blindTourney.id }),
      (err) => err?.statusCode === 403,
      'Normal contestant blocked from organizer Blind Typing standings RPC (403)'
    );
    await assert.rejects(
      callRpc(rpcUrl, studentClient, 'adminToggleBlindResultsRelease', { competitionId: blindTourney.id, released: true }),
      (err) => err?.statusCode === 403,
      'Normal contestant blocked from toggling Blind Typing result release (403)'
    );

    // 10 & 13. Organizer views private standings & verifies forged metrics ignored, exact alignment metrics stored
    const orgStandings = await callRpc(rpcUrl, adminClient, 'adminGetBlindTypingResults', {
      competitionId: blindTourney.id
    });
    assert.equal(orgStandings.referencePassage, updatedPassageText);
    assert.equal(orgStandings.results.length, 1);
    const row = orgStandings.results[0];
    assert.equal(row.deletions, 1);
    assert.equal(row.totalErrors, 1);
    assert.ok(row.netWpm < 250, 'Forged WPM ignored in favor of authoritative server scoring');
    assert.ok(row.events.some((e) => e.type === 'paste_blocked'), 'Attempt audit event preserved for organizer inspection');

    // Optional release: contestant can ONLY read own released row via released filter, NEVER student2 or unreleased
    await callRpc(rpcUrl, adminClient, 'adminToggleBlindResultsRelease', {
      competitionId: blindTourney.id,
      released: true
    });
    const ownReleasedSnap = await getDocs(
      query(
        collection(studentClient.db, 'blindTypingResults'),
        where('uid', '==', studentClient.auth.currentUser.uid),
        where('resultsReleased', '==', true)
      )
    );
    assert.equal(ownReleasedSnap.size, 1, 'Released own Blind Typing row readable by owner');
    await expectPermissionDenied(
      getDoc(doc(student2Client.db, 'blindTypingResults', `${blindTourney.id}_student_one`)),
      'cross-user blindTypingResults read denied even after release'
    );

    // 16. Existing Standard Typing tournament remains unaffected
    const stdSnap = await adminDb.collection('leaderboardEntries').where('competitionId', '==', typingTourney.id).get();
    assert.equal(stdSnap.empty, false, 'Standard typing tournaments still publish normally to leaderboardEntries');

    // 17. Multi-Language Blind Typing (Trilingual English + Kannada + Arabic) secrecy, lock & per-section scoring
    const multiBlindSections = [
      { id: 'p1', language: 'English', label: 'English Part', passage: 'Translate accurately.' },
      { id: 'p2', language: 'Kannada', label: 'Kannada Part', passage: 'ಕನ್ನಡ ಪರೀಕ್ಷೆ' },
      { id: 'p3', language: 'Arabic', label: 'Arabic Part', passage: 'الاختبار العربي' }
    ];
    const multiBlindTourney = await callRpc(rpcUrl, adminClient, 'adminCreateTournament', {
      tournament: {
        name: 'Trilingual Blind Exam 2026',
        gameType: 'typing',
        typingMode: 'blind',
        type: 'Multilingual',
        blindSections: multiBlindSections,
        timeLimit: 3,
        startTime: futureStart,
        endTime: futureEnd
      }
    });
    assert.equal(multiBlindTourney.type, 'Trilingual');
    assert.equal(Array.isArray(multiBlindTourney.blindSectionMeta), true);
    assert.equal(multiBlindTourney.blindSectionMeta.length, 3);
    assert.equal(multiBlindTourney.blindSections, undefined, 'Create response must not leak secret blindSections');

    const pubMultiSnap = await getDoc(doc(anonClient.db, 'tournaments', multiBlindTourney.id));
    assert.equal(pubMultiSnap.data().blindSections, undefined, 'Public doc must never include blindSections');
    assert.equal(pubMultiSnap.data().blindPassage, undefined, 'Public doc must never include blindPassage');
    assert.deepEqual(
      pubMultiSnap.data().blindSectionMeta,
      [
        { id: 'p1', index: 0, language: 'English', label: 'English Part', dir: 'ltr' },
        { id: 'p2', index: 1, language: 'Kannada', label: 'Kannada Part', dir: 'ltr' },
        { id: 'p3', index: 2, language: 'Arabic', label: 'Arabic Part', dir: 'rtl' }
      ],
      'Public blindSectionMeta must contain only non-secret navigation metadata'
    );
    assert.equal(JSON.stringify(pubMultiSnap.data()).includes('ಕನ್ನಡ ಪರೀಕ್ಷೆ'), false);

    // Move startTime into past -> multi-section lock rejects blindSections changes
    await adminDb.collection('tournaments').doc(multiBlindTourney.id).update({
      startTime: new Date(Date.now() - 60000).toISOString()
    });
    await assert.rejects(
      callRpc(rpcUrl, adminClient, 'adminUpdateTournament', {
        tournamentId: multiBlindTourney.id,
        updates: { blindSections: [{ id: 'p1', language: 'English', passage: 'Tampered' }] }
      }),
      (err) => err?.statusCode === 412,
      'Multi-section Blind Typing update after start must be rejected (412)'
    );

    const startMultiBlind = await callRpc(rpcUrl, studentClient, 'startTournamentAttempt', {
      competitionId: multiBlindTourney.id
    });
    assert.equal(startMultiBlind.blindSectionMeta.length, 3);
    assert.equal(JSON.stringify(startMultiBlind).includes('الاختبار العربي'), false);

    await adminDb.collection('tournamentAttempts').doc(`${multiBlindTourney.id}_${studentClient.auth.currentUser.uid}`).update({
      startedAtMs: Date.now() - 30000
    });
    const submitMultiRes = await callRpc(rpcUrl, studentClient, 'submitBlindTyping', {
      competitionId: multiBlindTourney.id,
      attemptId: startMultiBlind.attemptId,
      typedText: 'Translate accurately.\n\nಕನ್ನಡ ಪರೀಕ್ಷೆ\n\nالاختبار العربي',
      sectionTexts: ['Translate accurately.', 'ಕನ್ನಡ ಪರೀಕ್ಷೆ', 'الاختبار العربي']
    });
    assert.equal(submitMultiRes.ok, true);
    assert.equal(submitMultiRes.submitted, true);
    assert.equal(submitMultiRes.blindTyping, true);
    assert.equal(submitMultiRes.sectionResults, undefined, 'Contestant confirmation must not leak section breakdown');

    const multiOrgStandings = await callRpc(rpcUrl, adminClient, 'adminGetBlindTypingResults', {
      competitionId: multiBlindTourney.id
    });
    assert.equal(multiOrgStandings.referenceSections.length, 3);
    assert.equal(multiOrgStandings.results.length, 1);
    assert.equal(multiOrgStandings.results[0].sectionResults.length, 3);
    assert.equal(multiOrgStandings.results[0].accuracy, 100);
    assert.equal(multiOrgStandings.results[0].sectionResults[1].language, 'Kannada');
    assert.equal(multiOrgStandings.results[0].sectionResults[2].dir, 'rtl');

    console.log('[PASS] 10. Blind Typing secrecy, server alignment scoring, multi-language sections, private standings, and anti-leakage verified.');

    // =========================================================================
    // 11. MEMBER TOURNAMENT HOSTING OWNERSHIP, STABLE GUEST ID, & ABANDON TIME
    // =========================================================================
    await assert.rejects(
      callRpc(rpcUrl, guestClient, 'hostCreateTournament', {
        tournament: {
          name: 'Guest Illegal Cup',
          gameType: 'typing',
          startTime: new Date(Date.now() - 60000).toISOString(),
          endTime: new Date(Date.now() + 3600000).toISOString()
        }
      }),
      (err) => err?.statusCode === 403,
      'Guests cannot create hosted tournaments (403)'
    );

    const hostedTourney = await callRpc(rpcUrl, studentClient, 'hostCreateTournament', {
      tournament: {
        name: 'Member Hosted Quiz Cup',
        gameType: 'quiz',
        quizQuestions: [{ question: '2+2?', options: ['3', '4'], correctOptionIndex: 1, points: 1 }],
        startTime: new Date(Date.now() - 60000).toISOString(),
        endTime: new Date(Date.now() + 3600000).toISOString()
      }
    });
    assert.ok(hostedTourney.id);
    const hostedList = await callRpc(rpcUrl, studentClient, 'hostGetTournaments', {});
    assert.ok(hostedList.tournaments.some((t) => t.id === hostedTourney.id));

    await assert.rejects(
      callRpc(rpcUrl, student2Client, 'hostUpdateTournament', {
        tournamentId: hostedTourney.id,
        updates: { name: 'Hijacked Cup' }
      }),
      (err) => err?.statusCode === 403,
      'Other member cannot update another creator tournament (403)'
    );
    await assert.rejects(
      callRpc(rpcUrl, student2Client, 'hostDeleteTournament', {
        tournamentId: hostedTourney.id
      }),
      (err) => err?.statusCode === 403,
      'Other member cannot delete another creator tournament (403)'
    );

    await callRpc(rpcUrl, studentClient, 'hostUpdateTournament', {
      tournamentId: hostedTourney.id,
      updates: { name: 'Member Hosted Quiz Cup v2' }
    });
    const fetchedHosted = await callRpc(rpcUrl, studentClient, 'hostGetTournament', {
      tournamentId: hostedTourney.id
    });
    assert.equal(fetchedHosted.name, 'Member Hosted Quiz Cup v2');
    assert.equal(fetchedHosted.quizQuestions[0].correctOptionIndex, 1);

    // Abandonment stores timeElapsed: 0 (never null)
    await callRpc(rpcUrl, student2Client, 'startTournamentAttempt', { competitionId: hostedTourney.id });
    const abandonRes = await callRpc(rpcUrl, student2Client, 'submitTournamentResult', {
      competitionId: hostedTourney.id,
      submission: { abandoned: true }
    });
    assert.equal(abandonRes.timeElapsed, 0);
    const abandonLb = await adminDb.collection('leaderboardEntries').doc(abandonRes.id).get();
    assert.equal(abandonLb.data().timeElapsed, 0);

    await callRpc(rpcUrl, studentClient, 'hostDeleteTournament', {
      tournamentId: hostedTourney.id
    });

    // Stable per-device guest ID verification
    const stableDevId = 'dev_test_device_token_1234567890';
    const gA = await callRpc(rpcUrl, anonClient, 'createGuestSession', { displayName: 'RepeatGuest', deviceId: stableDevId });
    const gB = await callRpc(rpcUrl, anonClient, 'createGuestSession', { displayName: 'RepeatGuest', deviceId: stableDevId });
    assert.equal(gA.user.uid, gB.user.uid, 'Same device + guest name produces stable guest UID');
    assert.equal(gA.user.username, gB.user.username, 'Same device + guest name produces stable guest handle');

    console.log('[PASS] 11. Member tournament hosting ownership, abandon timeElapsed=0, and stable device guest ID verified.');

    // 12. Reality Show Live Quiz: security isolation, registration window enforcement, timer, scoring, and moderation
    await assert.rejects(
      callRpc(rpcUrl, guestClient, 'createLiveQuizSession', {
        title: 'Guest Denied Show',
        questions: [{ type: 'mcq', question: '2+2?', options: ['3', '4', '5', '6'], correctOptionIndex: 1 }]
      }),
      (err) => err?.statusCode === 403,
      'Guests must not be allowed to host Live Quiz sessions (403)'
    );

    const liveSessionRes = await callRpc(rpcUrl, studentClient, 'createLiveQuizSession', {
      title: 'Grand Reality Quiz Finals',
      defaultDurationSec: 30,
      requireApproval: false,
      allowMultipleSubmissions: false,
      questions: [
        {
          type: 'mcq',
          section: 'Science',
          question: 'Which planet has the most prominent ring system?',
          options: ['Mars', 'Saturn', 'Venus', 'Mercury'],
          correctOptionIndex: 1,
          points: 10,
          timeLimitSec: 25
        },
        {
          type: 'text',
          section: 'Capitals',
          question: 'Capital city of Japan?',
          correctAnswer: 'Tokyo',
          points: 5,
          timeLimitSec: 20
        }
      ]
    });
    const lqId = liveSessionRes.sessionId;
    const lqCode = liveSessionRes.joinCode;
    assert.ok(lqId && lqCode);
    assert.equal(liveSessionRes.registrationStatus, 'open');
    assert.equal(liveSessionRes.quizStarted, false);

    // Direct client reads of liveQuizSecrets must be denied for contestants and unauthenticated users
    await expectPermissionDenied(
      getDoc(doc(student2Client.db, 'liveQuizSecrets', lqId)),
      'Non-host member denied direct read on liveQuizSecrets'
    );
    await expectPermissionDenied(
      getDoc(doc(guestClient.db, 'liveQuizSecrets', lqId)),
      'Guest denied direct read on liveQuizSecrets'
    );
    await expectPermissionDenied(
      setDoc(doc(guestClient.db, 'liveQuizSessions', lqId), { status: 'hacked' }),
      'Direct client write to liveQuizSessions denied'
    );

    // Contestants join while registration is open
    const joinedG1 = await callRpc(rpcUrl, guestClient, 'joinLiveQuizSession', {
      joinCode: lqCode,
      name: 'Alice Contestant',
      identifier: 'C-101'
    });
    assert.equal(joinedG1.participant.status, 'approved');

    const joinedS2 = await callRpc(rpcUrl, student2Client, 'joinLiveQuizSession', {
      joinCode: lqCode,
      name: 'Bob Contestant',
      identifier: 'C-102'
    });
    assert.equal(joinedS2.participant.status, 'approved');

    const g2Res = await callRpc(rpcUrl, anonClient, 'createGuestSession', { displayName: 'Guest Two' });
    await signInWithCustomToken(guest2Client.auth, g2Res.customToken);

    // Close registration before starting -> blocks new entrant, allows existing participant reconnect
    const closedReg = await callRpc(rpcUrl, studentClient, 'controlLiveQuizRegistration', {
      sessionId: lqId,
      action: 'close'
    });
    assert.equal(closedReg.session.registrationStatus, 'closed');

    await assert.rejects(
      callRpc(rpcUrl, guest2Client, 'joinLiveQuizSession', {
        joinCode: lqCode,
        name: 'Late Intruder',
        identifier: 'C-999'
      }),
      (err) => err?.statusCode === 412 && /Registration is closed/i.test(err.message),
      'Closed registration blocks new candidate joins (412)'
    );

    const reconnG1 = await callRpc(rpcUrl, guestClient, 'joinLiveQuizSession', {
      sessionId: lqId,
      name: 'Alice Contestant',
      identifier: 'C-101'
    });
    assert.equal(reconnG1.reconnected, true, 'Existing candidate can reconnect even when registration is closed');

    // Reopen registration before quiz starts -> new candidate can now enter
    const reopenedReg = await callRpc(rpcUrl, studentClient, 'controlLiveQuizRegistration', {
      sessionId: lqId,
      action: 'reopen'
    });
    assert.equal(reopenedReg.session.registrationStatus, 'open');

    const joinedG2 = await callRpc(rpcUrl, guest2Client, 'joinLiveQuizSession', {
      joinCode: lqCode,
      name: 'Charlie Latecomer',
      identifier: 'C-103'
    });
    assert.equal(joinedG2.participant.status, 'approved');

    // Start quiz -> permanently closes registration, loads Q1 without leaking correctOptionIndex
    const startedState = await callRpc(rpcUrl, studentClient, 'controlLiveQuizSession', {
      sessionId: lqId,
      action: 'start_quiz'
    });
    assert.equal(startedState.session.quizStarted, true);
    assert.equal(startedState.session.registrationStatus, 'closed');
    assert.equal(startedState.session.status, 'question');
    assert.equal(startedState.session.currentQuestionIndex, 0);
    assert.equal(startedState.session.currentQuestion.correctOptionIndex, undefined, 'Public currentQuestion must not leak answer index');

    // Reopening registration after quiz started is rejected permanently
    await assert.rejects(
      callRpc(rpcUrl, studentClient, 'controlLiveQuizRegistration', {
        sessionId: lqId,
        action: 'reopen'
      }),
      (err) => err?.statusCode === 412,
      'Cannot reopen registration after quiz has started (412)'
    );

    // Submitting before timer starts is rejected
    await assert.rejects(
      callRpc(rpcUrl, guestClient, 'submitLiveQuizAnswer', {
        sessionId: lqId,
        questionIndex: 0,
        answer: 1
      }),
      (err) => err?.statusCode === 412,
      'Submissions rejected while timer is still idle (412)'
    );

    // Non-host candidate cannot control session
    await assert.rejects(
      callRpc(rpcUrl, guestClient, 'controlLiveQuizSession', {
        sessionId: lqId,
        action: 'timer_start'
      }),
      (err) => err?.statusCode === 403,
      'Candidate cannot execute organizer session controls (403)'
    );

    // Host starts timer -> candidates submit -> duplicate rejected -> timer paused blocks submission
    await callRpc(rpcUrl, studentClient, 'controlLiveQuizSession', { sessionId: lqId, action: 'timer_start' });
    const ansG1 = await callRpc(rpcUrl, guestClient, 'submitLiveQuizAnswer', {
      sessionId: lqId,
      questionIndex: 0,
      answer: 1
    });
    assert.equal(ansG1.ok, true);
    assert.equal(ansG1.isCorrect, undefined, 'Answer acknowledgement must not leak correctness to candidate');

    await assert.rejects(
      callRpc(rpcUrl, guestClient, 'submitLiveQuizAnswer', {
        sessionId: lqId,
        questionIndex: 0,
        answer: 2
      }),
      (err) => err?.statusCode === 409,
      'Duplicate answer rejected when allowMultipleSubmissions is false (409)'
    );

    await callRpc(rpcUrl, student2Client, 'submitLiveQuizAnswer', {
      sessionId: lqId,
      questionIndex: 0,
      answer: 0
    });

    await callRpc(rpcUrl, studentClient, 'controlLiveQuizSession', { sessionId: lqId, action: 'timer_pause' });
    await assert.rejects(
      callRpc(rpcUrl, guest2Client, 'submitLiveQuizAnswer', {
        sessionId: lqId,
        questionIndex: 0,
        answer: 1
      }),
      (err) => err?.statusCode === 412,
      'Submissions rejected while timer is paused (412)'
    );

    await callRpc(rpcUrl, studentClient, 'controlLiveQuizSession', { sessionId: lqId, action: 'timer_adjust', deltaSec: 5 });
    await callRpc(rpcUrl, studentClient, 'controlLiveQuizSession', { sessionId: lqId, action: 'close_question' });
    const revealedQ1 = await callRpc(rpcUrl, studentClient, 'controlLiveQuizSession', {
      sessionId: lqId,
      action: 'reveal_answer'
    });
    assert.equal(revealedQ1.session.revealedAnswer.correctOptionIndex, 1);
    assert.deepEqual(revealedQ1.session.revealedAnswer.stats.optionCounts, [1, 1, 0, 0]);

    // Toggle leaderboard ON -> shows scores -> Toggle OFF -> hides public leaderboard without losing host scores
    const lbShown = await callRpc(rpcUrl, studentClient, 'controlLiveQuizSession', {
      sessionId: lqId,
      action: 'toggle_leaderboard',
      show: true
    });
    assert.equal(lbShown.session.leaderboard[0].name, 'Alice Contestant');
    assert.equal(lbShown.session.leaderboard[0].score, 10);

    const lbHidden = await callRpc(rpcUrl, studentClient, 'controlLiveQuizSession', {
      sessionId: lqId,
      action: 'toggle_leaderboard',
      show: false
    });
    assert.equal(lbHidden.session.leaderboard.length, 0);
    const hostStateDuringHide = await callRpc(rpcUrl, studentClient, 'getLiveQuizHostState', { sessionId: lqId });
    assert.equal(hostStateDuringHide.organizerLeaderboard[0].score, 10, 'Hiding leaderboard preserves underlying scores');

    // Disqualify guest2Client -> immediately blocked from submitting Q2
    await callRpc(rpcUrl, studentClient, 'moderateLiveQuizParticipant', {
      sessionId: lqId,
      targetUid: guest2Client.auth.currentUser.uid,
      action: 'disqualify'
    });

    // Advance manually to Q2 (text question) & verify text answer + end quiz standings
    const q2State = await callRpc(rpcUrl, studentClient, 'controlLiveQuizSession', {
      sessionId: lqId,
      action: 'next_question'
    });
    assert.equal(q2State.session.currentQuestionIndex, 1);
    assert.equal(q2State.session.currentQuestion.type, 'text');
    assert.equal(q2State.session.currentQuestion.correctAnswer, undefined, 'Text answer key must stay secret');

    await callRpc(rpcUrl, studentClient, 'controlLiveQuizSession', { sessionId: lqId, action: 'timer_start' });
    await assert.rejects(
      callRpc(rpcUrl, guest2Client, 'submitLiveQuizAnswer', {
        sessionId: lqId,
        questionIndex: 1,
        answer: 'Tokyo'
      }),
      (err) => err?.statusCode === 403,
      'Disqualified participant cannot submit further answers (403)'
    );

    await callRpc(rpcUrl, student2Client, 'submitLiveQuizAnswer', {
      sessionId: lqId,
      questionIndex: 1,
      answer: 'tokyo'
    });

    const endedRes = await callRpc(rpcUrl, studentClient, 'controlLiveQuizSession', {
      sessionId: lqId,
      action: 'end_quiz'
    });
    assert.equal(endedRes.session.status, 'ended');
    assert.equal(endedRes.session.leaderboard.length, 2, 'Disqualified contestant excluded from final standings');
    assert.equal(endedRes.session.leaderboard[0].score, 10);
    assert.equal(endedRes.session.leaderboard[1].score, 5);

    // Clean up test Live Quiz documents
    await Promise.all([
      adminDb.recursiveDelete(adminDb.collection('liveQuizSessions').doc(lqId)),
      adminDb.collection('liveQuizSecrets').doc(lqId).delete().catch(() => {})
    ]);

    console.log('[PASS] 12. Reality Show Live Quiz security, registration control, timer, scoring, and moderation verified.');

    // 13. Multi-format Quiz Types (TF, Multi-Text, Match Pairs, Fill-in-Blank) across Tournaments & Live Show
    const multiQuizTourney = await callRpc(rpcUrl, studentClient, 'hostCreateTournament', {
      tournament: {
        name: 'Multi-Format Knowledge Open',
        gameType: 'quiz',
        showQuizAnswers: false,
        startTime: new Date(Date.now() - 60000).toISOString(),
        endTime: new Date(Date.now() + 3600000).toISOString(),
        quizQuestions: [
          { type: 'tf', question: 'Earth orbits the Sun.', correctAnswerBool: true, points: 5 },
          { type: 'text', question: 'Chemical symbol for Water?', acceptedAnswers: ['H2O', 'h2o'], points: 5 },
          {
            type: 'match',
            question: 'Match country to capital',
            pairs: [
              { left: 'India', right: 'New Delhi' },
              { left: 'Japan', right: 'Tokyo' },
              { left: 'France', right: 'Paris' }
            ],
            points: 10
          },
          {
            type: 'blank',
            question: 'A score is [20/twenty] years and half a dozen is [6/six].',
            template: 'A score is [20/twenty] years and half a dozen is [6/six].',
            points: 10
          }
        ]
      }
    });
    const mqId = multiQuizTourney.id;
    const pubTourneySnap = await getDoc(doc(guestClient.db, 'tournaments', mqId));
    const pubQs = pubTourneySnap.data().quizQuestions;
    assert.equal(pubQs.length, 4);
    assert.equal(pubQs[0].correctAnswerBool, undefined, 'TF secret must be stripped on public tournament');
    assert.equal(pubQs[2].pairs, undefined, 'Match pairs must be stripped on public tournament');
    assert.ok(Array.isArray(pubQs[2].leftItems) && Array.isArray(pubQs[2].rightOptions) && pubQs[2].rightOptions.length === 3);
    assert.equal(pubQs[3].blanks, undefined, 'Blank answers must be stripped on public tournament');
    assert.ok(!pubQs[3].question.includes('[20/twenty]'), 'Blank brackets stripped on public prompt');

    await callRpc(rpcUrl, guestClient, 'startTournamentAttempt', { competitionId: mqId });
    const multiSubmit = await callRpc(rpcUrl, guestClient, 'submitTournamentResult', {
      competitionId: mqId,
      submission: {
        answers: [
          { origIdx: 0, answer: true },
          { origIdx: 1, answer: 'H2O' },
          { origIdx: 2, answer: ['New Delhi', 'Tokyo', 'Paris'] },
          { origIdx: 3, answer: ['twenty', '6'] }
        ]
      }
    });
    assert.equal(multiSubmit.score, 30, 'Authoritative server awards full 30 pts across tf + text + match + blank');

    await callRpc(rpcUrl, studentClient, 'hostDeleteTournament', { tournamentId: mqId });

    // Also verify all new types in Live Show Quiz (tf, match, blank) end-to-end
    const multiLive = await callRpc(rpcUrl, studentClient, 'createLiveQuizSession', {
      title: 'Multi-Format Live Show',
      questions: [
        { type: 'tf', question: 'Pacific is the largest ocean.', correctAnswerBool: true, points: 5 },
        {
          type: 'match',
          question: 'Match capitals',
          pairs: [{ left: 'India', right: 'New Delhi' }, { left: 'Japan', right: 'Tokyo' }],
          points: 10
        },
        {
          type: 'blank',
          question: 'One century has [100/hundred] years.',
          template: 'One century has [100/hundred] years.',
          points: 5
        }
      ]
    });
    const mlId = multiLive.sessionId;
    await callRpc(rpcUrl, guestClient, 'joinLiveQuizSession', { joinCode: multiLive.joinCode, name: 'Multi Guest' });
    const mlStarted = await callRpc(rpcUrl, studentClient, 'controlLiveQuizSession', { sessionId: mlId, action: 'start_quiz' });
    assert.equal(mlStarted.session.currentQuestion.correctAnswerBool, undefined);
    await callRpc(rpcUrl, studentClient, 'controlLiveQuizSession', { sessionId: mlId, action: 'timer_start' });
    await callRpc(rpcUrl, guestClient, 'submitLiveQuizAnswer', { sessionId: mlId, questionIndex: 0, answer: true });
    await callRpc(rpcUrl, studentClient, 'controlLiveQuizSession', { sessionId: mlId, action: 'next_question' });
    await callRpc(rpcUrl, studentClient, 'controlLiveQuizSession', { sessionId: mlId, action: 'timer_start' });
    await callRpc(rpcUrl, guestClient, 'submitLiveQuizAnswer', { sessionId: mlId, questionIndex: 1, answer: ['New Delhi', 'Tokyo'] });
    await callRpc(rpcUrl, studentClient, 'controlLiveQuizSession', { sessionId: mlId, action: 'next_question' });
    await callRpc(rpcUrl, studentClient, 'controlLiveQuizSession', { sessionId: mlId, action: 'timer_start' });
    await callRpc(rpcUrl, guestClient, 'submitLiveQuizAnswer', { sessionId: mlId, questionIndex: 2, answer: ['hundred'] });
    const mlEnd = await callRpc(rpcUrl, studentClient, 'controlLiveQuizSession', { sessionId: mlId, action: 'end_quiz' });
    assert.equal(mlEnd.session.leaderboard[0].score, 20, 'Live quiz awards full 20 pts across tf + match + blank');

    await Promise.all([
      adminDb.recursiveDelete(adminDb.collection('liveQuizSessions').doc(mlId)),
      adminDb.collection('liveQuizSecrets').doc(mlId).delete().catch(() => {})
    ]);

    // Image upload security & XSS validation checks (Spark-compatible quizImages collection)
    await assert.rejects(
      callRpc(rpcUrl, guestClient, 'uploadQuizImage', { dataUrl: 'data:image/png;base64,AAAA' }),
      (err) => err?.statusCode === 403,
      'Guests cannot upload quiz images (403)'
    );
    await assert.rejects(
      callRpc(rpcUrl, studentClient, 'uploadQuizImage', { dataUrl: 'data:image/svg+xml;base64,PHN2Zz4=' }),
      (err) => err?.statusCode === 400,
      'SVG image uploads must be rejected to prevent stored XSS (400)'
    );
    const tinyPngBase64 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const uploadedImg = await callRpc(rpcUrl, studentClient, 'uploadQuizImage', { dataUrl: tinyPngBase64 });
    assert.ok(uploadedImg.imageId && uploadedImg.imageUrl === `quizimg://${uploadedImg.imageId}`);
    const publicImgSnap = await getDoc(doc(anonClient.db, 'quizImages', uploadedImg.imageId));
    assert.equal(publicImgSnap.data().dataUrl, tinyPngBase64);
    await expectPermissionDenied(
      setDoc(doc(guestClient.db, 'quizImages', 'hacked_img'), { dataUrl: tinyPngBase64 }),
      'Direct client write to quizImages denied'
    );
    await expectPermissionDenied(
      deleteDoc(doc(student2Client.db, 'quizImages', uploadedImg.imageId)),
      'Direct client delete on quizImages denied'
    );
    await adminDb.collection('quizImages').doc(uploadedImg.imageId).delete().catch(() => {});

    console.log('[PASS] 13. Multi-format quiz types (TF, Match, Blank, Multi-Text) & Spark quiz image security verified.');

    // ---------------------------------------------------------
    // 14. ROOM CODE SECURITY, MAP SERVER GRADING, & RESIGN/FEEDBACK REGRESSIONS
    // ---------------------------------------------------------
    for (const badCode of ['631', 'SAMAD', '123456', 'EEEEEE']) {
      await assert.rejects(
        callRpc(rpcUrl, studentClient, 'hostCreateTournament', {
          tournament: {
            name: `Bad Code ${badCode}`,
            gameType: 'typing',
            isPrivate: true,
            accessCode: badCode,
            startTime: new Date(Date.now() - 60000).toISOString(),
            endTime: new Date(Date.now() + 3600000).toISOString()
          }
        }),
        (err) => err?.statusCode === 400,
        `Weak or short room code "${badCode}" must be rejected (400)`
      );
    }

    const firstUnique = await callRpc(rpcUrl, studentClient, 'hostCreateTournament', {
      tournament: {
        name: 'First Unique Room',
        gameType: 'typing',
        isPrivate: true,
        accessCode: 'UNIQ77',
        startTime: new Date(Date.now() - 60000).toISOString(),
        endTime: new Date(Date.now() + 3600000).toISOString()
      }
    });
    assert.ok(firstUnique.id);
    await assert.rejects(
      callRpc(rpcUrl, studentClient, 'hostCreateTournament', {
        tournament: {
          name: 'Second Duplicate Room',
          gameType: 'crossword',
          isPrivate: true,
          accessCode: 'UNIQ77',
          startTime: new Date(Date.now() - 60000).toISOString(),
          endTime: new Date(Date.now() + 3600000).toISOString()
        }
      }),
      (err) => err?.statusCode === 409,
      'Duplicate room code "UNIQ77" must be rejected (409)'
    );

    // Authoritative Map verification rejects forged ok:true without matching coords
    const mapAuditTourney = await callRpc(rpcUrl, adminClient, 'adminCreateTournament', {
      tournament: {
        name: 'Audit Map Integrity Cup',
        gameType: 'map',
        category: 'india-states',
        questionType: 'find-on-map',
        mapLocations: [{ prompt: 'Spot India', lat: 20.5937, lng: 78.9629, radiusKm: 500 }],
        startTime: new Date(Date.now() - 60000).toISOString(),
        endTime: new Date(Date.now() + 3600000).toISOString()
      }
    });
    await callRpc(rpcUrl, studentClient, 'startTournamentAttempt', { competitionId: mapAuditTourney.id });
    const forgedMapRes = await callRpc(rpcUrl, studentClient, 'submitTournamentResult', {
      competitionId: mapAuditTourney.id,
      submission: {
        mapDetails: [{ name: 'Spot India', ok: true, clickedCoords: { lat: 51.5, lng: -0.1 } }]
      }
    });
    assert.equal(forgedMapRes.score, 0, 'Far-away coordinates must score 0 even when client sends ok=true');

    // Admin feedback status transition RPC check
    const fbCreated = await callRpc(rpcUrl, guestClient, 'submitFeedback', {
      type: 'bug',
      message: 'Audit regression bug ticket'
    });
    const fbResolved = await callRpc(rpcUrl, adminClient, 'adminUpdateFeedbackStatus', {
      feedbackId: fbCreated.id,
      status: 'resolved'
    });
    assert.equal(fbResolved.status, 'resolved');

    // Anti-cheat tournament telemetry logging & summary on submit
    const antiCheatTourney = await callRpc(rpcUrl, adminClient, 'adminCreateTournament', {
      tournament: {
        name: 'Proctored Telemetry Check',
        gameType: 'quiz',
        quizQuestions: [
          { type: 'tf', question: 'Water boils at 100C at 1 atm.', correctAnswerBool: true, timeLimitSec: 30, points: 1 }
        ],
        startTime: new Date(Date.now() - 60000).toISOString(),
        endTime: new Date(Date.now() + 3600000).toISOString()
      }
    });
    const acAttempt = await callRpc(rpcUrl, studentClient, 'startTournamentAttempt', { competitionId: antiCheatTourney.id });
    await callRpc(rpcUrl, studentClient, 'logTournamentEvent', {
      competitionId: antiCheatTourney.id,
      attemptId: acAttempt.attemptId,
      eventType: 'tab_blur'
    });
    await callRpc(rpcUrl, studentClient, 'logTournamentEvent', {
      competitionId: antiCheatTourney.id,
      attemptId: acAttempt.attemptId,
      eventType: 'paste_blocked'
    });
    const acResult = await callRpc(rpcUrl, studentClient, 'submitTournamentResult', {
      competitionId: antiCheatTourney.id,
      submission: { answers: [true] }
    });
    assert.equal(acResult.antiCheat.strikes, 1);
    assert.equal(acResult.antiCheat.violationCount, 2);

    console.log('[PASS] 14. Room code uniqueness/strength, server map grading, feedback resolution, and anti-cheat telemetry verified.');

    // =========================================================================
    // 15. TOURNAMENT HOST LEADERBOARD & MANAGEMENT ACCESS (NON-ADMIN HOSTS)
    // =========================================================================
    const activeStartIso = new Date(Date.now() - 60000).toISOString();
    const activeEndIso = new Date(Date.now() + 3600000).toISOString();

    const hostHiddenQuiz = await callRpc(rpcUrl, studentClient, 'hostCreateTournament', {
      tournament: {
        name: 'Member Hosted Hidden Quiz',
        gameType: 'quiz',
        hideLeaderboard: true,
        startTime: activeStartIso,
        endTime: activeEndIso,
        quizQuestions: [
          { type: 'tf', question: 'Sun rises in east?', correctAnswer: true, options: ['True', 'False'], points: 2 }
        ]
      }
    });

    const hostBlindExam = await callRpc(rpcUrl, studentClient, 'hostCreateTournament', {
      tournament: {
        name: 'Member Hosted Blind Exam',
        gameType: 'typing',
        typingMode: 'blind',
        type: 'English',
        blindPassage: 'Host can always review blind standings.',
        timeLimit: 2,
        startTime: activeStartIso,
        endTime: activeEndIso
      }
    });

    // Contestant (student2Client) plays both
    await callRpc(rpcUrl, student2Client, 'startTournamentAttempt', { competitionId: hostHiddenQuiz.id });
    const s2QuizRes = await callRpc(rpcUrl, student2Client, 'submitTournamentResult', {
      competitionId: hostHiddenQuiz.id,
      submission: { answers: [true] }
    });
    assert.equal(s2QuizRes.score, 2);

    const s2BlindStart = await callRpc(rpcUrl, student2Client, 'startTournamentAttempt', { competitionId: hostBlindExam.id });
    await adminDb.collection('tournamentAttempts').doc(`${hostBlindExam.id}_${student2Client.auth.currentUser.uid}`).update({
      startedAtMs: Date.now() - 20000
    });
    await callRpc(rpcUrl, student2Client, 'submitBlindTyping', {
      competitionId: hostBlindExam.id,
      attemptId: s2BlindStart.attemptId,
      typedText: 'Host can always review blind standings.'
    });

    // Non-host contestant CANNOT read hostHiddenQuiz via hostGetLeaderboard or manage it
    await assert.rejects(
      callRpc(rpcUrl, student2Client, 'hostGetLeaderboard', { competitionId: hostHiddenQuiz.id }),
      (err) => err?.statusCode === 403,
      'Non-host contestant blocked from hostGetLeaderboard (403)'
    );
    await assert.rejects(
      callRpc(rpcUrl, student2Client, 'adminGetBlindTypingResults', { competitionId: hostBlindExam.id }),
      (err) => err?.statusCode === 403,
      'Non-host contestant blocked from host Blind Typing standings (403)'
    );
    await assert.rejects(
      callRpc(rpcUrl, student2Client, 'adminAllowStudentRetake', {
        competitionId: hostHiddenQuiz.id,
        studentId: 'legacy_ali'
      }),
      (err) => err?.statusCode === 403,
      'Non-host contestant blocked from allowing retake (403)'
    );

    // Host (non-admin studentClient) CAN view hidden leaderboard, quizDetails, blind standings, toggle release, and allow retake
    const hostLb = await callRpc(rpcUrl, studentClient, 'hostGetLeaderboard', { competitionId: hostHiddenQuiz.id });
    assert.equal(hostLb.entries.length, 1);
    assert.equal(hostLb.entries[0].score, 2);
    assert.ok(Array.isArray(hostLb.entries[0].quizDetails), 'Host receives quizDetails for grading');

    const hostBlindStandings = await callRpc(rpcUrl, studentClient, 'adminGetBlindTypingResults', {
      competitionId: hostBlindExam.id
    });
    assert.equal(hostBlindStandings.results.length, 1);
    assert.equal(hostBlindStandings.results[0].accuracy, 100);

    const releaseByHost = await callRpc(rpcUrl, studentClient, 'adminToggleBlindResultsRelease', {
      competitionId: hostBlindExam.id,
      released: true
    });
    assert.equal(releaseByHost.resultsReleased, true);

    const retakeByHost = await callRpc(rpcUrl, studentClient, 'adminAllowStudentRetake', {
      competitionId: hostHiddenQuiz.id,
      studentId: 'legacy_ali'
    });
    assert.equal(retakeByHost.ok, true);

    console.log('[PASS] 15. Non-admin tournament host leaderboard, blind standings, retake, and ACL isolation verified.');

    await signOut(anonClient.auth).catch(() => {});
    console.log('\nALL EMULATOR SECURITY TESTS PASSED (15/15 SUITES).');
  } finally {
    rpcServer.close();
    await Promise.all([
      deleteApp(anonClient.app),
      deleteApp(studentClient.app),
      deleteApp(student2Client.app),
      deleteApp(guestClient.app),
      deleteApp(guest2Client.app),
      deleteApp(adminClient.app)
    ]);
  }
}

runTests().catch((err) => {
  console.error('\nSECURITY EMULATOR TEST FAILED:', err);
  process.exit(1);
});
