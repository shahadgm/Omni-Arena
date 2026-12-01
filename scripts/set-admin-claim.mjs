import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import fs from 'fs';

const keyEnv = process.env.FIREBASE_SERVICE_ACCOUNT_KEY || process.env.GOOGLE_APPLICATION_CREDENTIALS;

if (!keyEnv) {
  console.error('Error: Set FIREBASE_SERVICE_ACCOUNT_KEY or GOOGLE_APPLICATION_CREDENTIALS first.');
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

async function main() {
  const [, , rawUsername, rawAction = 'grant'] = process.argv;
  if (!rawUsername || !['grant', 'revoke'].includes(rawAction)) {
    console.error('Usage: node scripts/set-admin-claim.mjs <username> [grant|revoke]');
    process.exit(1);
  }

  const cleanUsername = rawUsername.trim().toLowerCase();
  const userSnap = await db.collection('users').doc(cleanUsername).get();
  if (!userSnap.exists) {
    console.error(`User "${cleanUsername}" not found in Firestore users collection.`);
    process.exit(1);
  }

  const data = userSnap.data();
  const uid = data.firebaseUid || data.uid || cleanUsername;
  const nextRole = rawAction === 'grant' ? 'admin' : 'student';

  try {
    await authAdmin.getUser(uid);
  } catch (err) {
    if (err?.code === 'auth/user-not-found') {
      await authAdmin.createUser({ uid, displayName: data.displayName || cleanUsername });
    } else {
      throw err;
    }
  }

  await authAdmin.setCustomUserClaims(uid, {
    role: nextRole,
    username: cleanUsername,
    isGuest: false
  });

  await db.collection('users').doc(cleanUsername).update({
    role: nextRole,
    firebaseUid: uid,
    updatedAt: new Date().toISOString()
  });

  await authAdmin.revokeRefreshTokens(uid).catch(() => {});
  console.log(`Updated "${cleanUsername}" (uid=${uid}) -> role="${nextRole}" and refreshed token claims.`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
