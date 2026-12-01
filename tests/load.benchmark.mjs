import http from 'node:http';
import crypto from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { initializeApp as initAdminApp, getApps as getAdminApps } from 'firebase-admin/app';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, signInWithCustomToken } from 'firebase/auth';
import {
  getFirestore,
  connectFirestoreEmulator,
  collection,
  query,
  where,
  limit,
  getDocs
} from 'firebase/firestore';
import rpcHandler from '../api/rpc.js';

const PROJECT_ID = process.env.GCLOUD_PROJECT || 'demo-omni-arena';
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
process.env.RATE_LIMIT_TEST_IP_HEADER = '1';

if (getAdminApps().length === 0) {
  initAdminApp({ projectId: PROJECT_ID });
}
const adminDb = getAdminFirestore();
const adminAuth = getAdminAuth();

function pbkdf2Hex(password, salt) {
  return crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha256').toString('hex');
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

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(1));
}

function summarize(samples) {
  const latencies = samples.map((s) => s.ms).sort((a, b) => a - b);
  const total = samples.length;
  const errors = samples.filter((s) => !s.ok).length;
  const http429 = samples.filter((s) => s.status === 429).length;
  const abortedTx = samples.filter((s) => s.aborted).length;
  const sumMs = latencies.reduce((acc, v) => acc + v, 0);
  return {
    count: total,
    okCount: total - errors,
    errPct: total > 0 ? Number(((errors / total) * 100).toFixed(2)) : 0,
    http429,
    abortedTx,
    avgMs: total > 0 ? Number((sumMs / total).toFixed(1)) : 0,
    p50Ms: percentile(latencies, 50),
    p95Ms: percentile(latencies, 95),
    p99Ms: percentile(latencies, 99)
  };
}

async function timedRpc(rpcUrl, token, action, data, clientIp) {
  const headers = {
    'Content-Type': 'application/json',
    'x-test-client-ip': clientIp
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const t0 = performance.now();
  try {
    const resp = await fetch(rpcUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({ action, data })
    });
    const parsed = await resp.json().catch(() => ({}));
    const ms = performance.now() - t0;
    const msg = parsed?.error?.message || '';
    const aborted = resp.status >= 500 && /aborted|contention|transaction/i.test(msg);
    return {
      ok: resp.ok && Boolean(parsed?.ok),
      status: resp.status,
      ms,
      aborted,
      result: parsed?.result,
      error: parsed?.error
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      ms: performance.now() - t0,
      aborted: false,
      error: { message: err.message }
    };
  }
}

async function seedStudents(count, password) {
  const users = [];
  for (let i = 0; i < count; i++) {
    const username = `bench_stu_${String(i).padStart(3, '0')}`;
    const salt = 'fixedbenchsalt1234';
    const passwordHash = pbkdf2Hex(password, salt);
    users.push({ username, passwordHash, salt });
  }

  for (let i = 0; i < users.length; i += 200) {
    const batch = adminDb.batch();
    users.slice(i, i + 200).forEach((u) => {
      batch.set(adminDb.collection('users').doc(u.username), {
        uid: u.username,
        firebaseUid: u.username,
        username: u.username,
        displayName: `Bench ${u.username}`,
        role: 'student',
        status: 'active',
        authProvider: 'password',
        createdAt: new Date().toISOString()
      });
      batch.set(adminDb.collection('userCredentials').doc(u.username), {
        uid: u.username,
        username: u.username,
        passwordHash: u.passwordHash,
        salt: u.salt,
        hashAlgo: 'pbkdf2-sha256-100k',
        updatedAt: new Date().toISOString()
      });
    });
    await batch.commit();
  }

  // Ensure Firebase Auth records exist in chunks of 25
  for (let i = 0; i < users.length; i += 25) {
    await Promise.all(
      users.slice(i, i + 25).map((u) =>
        adminAuth.createUser({ uid: u.username, displayName: u.username }).catch(() => {})
      )
    );
  }
  return users.map((u) => u.username);
}

async function clearCollectionDocs(name) {
  const snap = await adminDb.collection(name).get();
  for (let i = 0; i < snap.docs.length; i += 400) {
    const batch = adminDb.batch();
    snap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
}

async function runTier(rpcUrl, studentClient, adminClient, adminToken, nStudents, sharedSchoolIp) {
  // Clean per-tier mutable collections so each tier starts deterministically
  await Promise.all([
    clearCollectionDocs('tournamentAttempts'),
    clearCollectionDocs('results'),
    clearCollectionDocs('leaderboardEntries'),
    clearCollectionDocs('rateLimits')
  ]);

  const compId = `bench_tourney_${nStudents}`;
  const sampleText = 'The quick brown fox jumps over the lazy dog during Omni Arena benchmark testing.';
  await adminDb.collection('tournaments').doc(compId).set({
    name: `Benchmark Cup (${nStudents} students)`,
    gameType: 'typing',
    isPrivate: false,
    hideLeaderboard: false,
    startTime: new Date(Date.now() - 60000).toISOString(),
    endTime: new Date(Date.now() + 3600000).toISOString(),
    customText: [{ language: 'English', text: sampleText, dir: 'ltr' }],
    createdBy: 'bench_admin',
    createdAt: new Date().toISOString()
  });

  const sharedDb = studentClient.db;
  const studentAppList = [];
  const password = 'BenchPass#2026';

  const loginSamples = [];
  const listSamples = [];
  const startSamples = [];
  const submitSamples = [];
  const leaderboardSamples = [];
  const historySamples = [];
  const adminSamples = [];

  let clientReadDocs = 0;
  const wallStart = performance.now();

  // Execute concurrent student journeys behind shared school NAT IP with realistic 0-1200ms classroom ramp
  await Promise.all(
    Array.from({ length: nStudents }, async (_, idx) => {
      const username = `bench_stu_${String(idx).padStart(3, '0')}`;
      const staggerMs = Math.floor((idx / Math.max(1, nStudents - 1)) * 1200);
      if (staggerMs > 0) await new Promise((r) => setTimeout(r, staggerMs));

      // 1. Login
      const loginRes = await timedRpc(rpcUrl, null, 'authLogin', { username, password }, sharedSchoolIp);
      loginSamples.push(loginRes);
      if (!loginRes.ok || !loginRes.result?.customToken) return;

      // Exchange custom token for real Firebase ID Token using isolated lightweight app pool (or REST signInWithCustomToken)
      const tokenResp = await fetch(
        `http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=demo-api-key`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: loginRes.result.customToken, returnSecureToken: true })
        }
      );
      const tokenJson = await tokenResp.json();
      const idToken = tokenJson.idToken;
      if (!idToken) return;

      // 2. List Tournaments (simulated client query pattern from dbService.getTournaments)
      const tList0 = performance.now();
      try {
        const tSnap = await getDocs(query(collection(sharedDb, 'tournaments'), limit(100)));
        clientReadDocs += tSnap.size;
        listSamples.push({ ok: true, status: 200, ms: performance.now() - tList0, aborted: false });
      } catch (e) {
        listSamples.push({ ok: false, status: 500, ms: performance.now() - tList0, aborted: false, error: e });
      }

      // 3. Start Tournament Attempt
      const startRes = await timedRpc(rpcUrl, idToken, 'startTournamentAttempt', { competitionId: compId }, sharedSchoolIp);
      startSamples.push(startRes);
      if (!startRes.ok) return;

      // Brief play simulation (150ms) before submission
      await new Promise((r) => setTimeout(r, 150));

      // 4. Submit Result
      const subRes = await timedRpc(
        rpcUrl,
        idToken,
        'submitTournamentResult',
        { competitionId: compId, submission: { sectionInputs: [sampleText], timeElapsedSecs: 15 } },
        sharedSchoolIp
      );
      submitSamples.push(subRes);

      // 5. Fetch Leaderboard (client query on leaderboardEntries)
      const lb0 = performance.now();
      try {
        const lbSnap = await getDocs(
          query(collection(sharedDb, 'leaderboardEntries'), where('competitionId', '==', compId), limit(200))
        );
        clientReadDocs += lbSnap.size;
        leaderboardSamples.push({ ok: true, status: 200, ms: performance.now() - lb0, aborted: false });
      } catch (e) {
        leaderboardSamples.push({ ok: false, status: 500, ms: performance.now() - lb0, aborted: false, error: e });
      }

      // 6. Fetch Student History (authenticated client query on own results using individual student app for accurate rules)
      const sApp = initializeApp(
        { apiKey: 'demo-api-key', authDomain: `${PROJECT_ID}.firebaseapp.com`, projectId: PROJECT_ID },
        `hist_${nStudents}_${idx}`
      );
      studentAppList.push(sApp);
      const sAuth = getAuth(sApp);
      const sDb = getFirestore(sApp);
      connectAuthEmulator(sAuth, 'http://127.0.0.1:9099', { disableWarnings: true });
      connectFirestoreEmulator(sDb, '127.0.0.1', 8080);
      await signInWithCustomToken(sAuth, loginRes.result.customToken);

      const h0 = performance.now();
      try {
        const hSnap = await getDocs(query(collection(sDb, 'results'), where('uid', '==', username), limit(100)));
        clientReadDocs += hSnap.size;
        historySamples.push({ ok: true, status: 200, ms: performance.now() - h0, aborted: false });
      } catch (e) {
        historySamples.push({ ok: false, status: 500, ms: performance.now() - h0, aborted: false, error: e });
      }
    })
  );

  // 7. Admin Dashboard paginated load (3 calls: tournaments p1, users p1, feedback p1)
  for (const scope of ['tournaments', 'users', 'feedback']) {
    const aRes = await timedRpc(rpcUrl, adminToken, 'adminGetData', { scope, limit: 50 }, sharedSchoolIp);
    adminSamples.push(aRes);
  }

  const totalWallSec = (performance.now() - wallStart) / 1000;
  await Promise.all(studentAppList.map((a) => deleteApp(a).catch(() => {})));

  const allOps = [
    ...loginSamples,
    ...listSamples,
    ...startSamples,
    ...submitSamples,
    ...leaderboardSamples,
    ...historySamples,
    ...adminSamples
  ];
  const overall = summarize(allOps);

  const [resultsCount, lbCount, attemptsCount, rlCount] = await Promise.all([
    adminDb.collection('results').count().get(),
    adminDb.collection('leaderboardEntries').count().get(),
    adminDb.collection('tournamentAttempts').count().get(),
    adminDb.collection('rateLimits').count().get()
  ]);

  return {
    students: nStudents,
    wallSec: Number(totalWallSec.toFixed(2)),
    rps: Number((allOps.length / totalWallSec).toFixed(1)),
    overall,
    clientReadDocs,
    createdDocs: {
      results: resultsCount.data().count,
      leaderboardEntries: lbCount.data().count,
      tournamentAttempts: attemptsCount.data().count,
      rateLimits: rlCount.data().count
    },
    breakdown: {
      authLogin: summarize(loginSamples),
      listTournaments: summarize(listSamples),
      startAttempt: summarize(startSamples),
      submitResult: summarize(submitSamples),
      leaderboard: summarize(leaderboardSamples),
      studentHistory: summarize(historySamples),
      adminDashboard: summarize(adminSamples)
    }
  };
}

async function main() {
  console.log('=== Omni Arena Load & Spark Resource Benchmark (Local Emulators + Vercel RPC Handler) ===');
  const { server: rpcServer, url: rpcUrl } = await startLocalRpcServer();
  const anonClient = initializeApp(
    { apiKey: 'demo-api-key', authDomain: `${PROJECT_ID}.firebaseapp.com`, projectId: PROJECT_ID },
    'bench-anon'
  );
  const anonDb = getFirestore(anonClient);
  connectFirestoreEmulator(anonDb, '127.0.0.1', 8080);

  const adminApp = initializeApp(
    { apiKey: 'demo-api-key', authDomain: `${PROJECT_ID}.firebaseapp.com`, projectId: PROJECT_ID },
    'bench-admin'
  );
  const adminAuthClient = getAuth(adminApp);
  connectAuthEmulator(adminAuthClient, 'http://127.0.0.1:9099', { disableWarnings: true });

  try {
    await adminDb.collection('users').doc('bench_admin').set({
      uid: 'bench_admin',
      firebaseUid: 'bench_admin',
      username: 'bench_admin',
      displayName: 'Bench Admin',
      role: 'admin',
      status: 'active',
      createdAt: new Date().toISOString()
    });
    await adminAuth.createUser({ uid: 'bench_admin', displayName: 'Bench Admin' }).catch(() => {});
    await adminAuth.setCustomUserClaims('bench_admin', { role: 'admin', username: 'bench_admin', isGuest: false });
    const customAdminTok = await adminAuth.createCustomToken('bench_admin', {
      role: 'admin',
      username: 'bench_admin',
      isGuest: false
    });
    await signInWithCustomToken(adminAuthClient, customAdminTok);
    const adminIdToken = await adminAuthClient.currentUser.getIdToken();

    await seedStudents(200, 'BenchPass#2026');

    const tiers = [25, 50, 100, 200];
    const reports = [];
    for (const n of tiers) {
      const rep = await runTier(
        rpcUrl,
        { db: anonDb },
        adminAuthClient,
        adminIdToken,
        n,
        '198.51.100.10'
      );
      reports.push(rep);
      console.log(`\n--- Tier: ${n} Simultaneous Students (Shared School NAT IP) ---`);
      console.log(
        `Wall: ${rep.wallSec}s | Overall RPS: ${rep.rps} | Ops: ${rep.overall.count} | Err: ${rep.overall.errPct}% | 429s: ${rep.overall.http429} | AbortedTx: ${rep.overall.abortedTx}`
      );
      console.log(
        `Overall Latency -> Avg: ${rep.overall.avgMs}ms | P50: ${rep.overall.p50Ms}ms | P95: ${rep.overall.p95Ms}ms | P99: ${rep.overall.p99Ms}ms`
      );
      console.log(`Client Firestore Docs Read: ${rep.clientReadDocs} | Created Docs:`, JSON.stringify(rep.createdDocs));
      for (const [opName, st] of Object.entries(rep.breakdown)) {
        console.log(
          `  ${opName.padEnd(16)} count=${String(st.count).padStart(3)} err=${String(st.errPct).padStart(5)}% 429=${st.http429} avg=${String(st.avgMs).padStart(6)}ms p50=${String(st.p50Ms).padStart(6)}ms p95=${String(st.p95Ms).padStart(6)}ms p99=${String(st.p99Ms).padStart(6)}ms`
        );
      }
    }

    console.log('\nBENCHMARK_JSON=' + JSON.stringify(reports));
  } finally {
    rpcServer.close();
    await Promise.all([deleteApp(anonClient), deleteApp(adminApp)]);
  }
}

main().catch((err) => {
  console.error('Benchmark failed:', err);
  process.exit(1);
});
