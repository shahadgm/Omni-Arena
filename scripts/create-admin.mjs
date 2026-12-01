import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import crypto from 'crypto';
import fs from 'fs';

const keyEnv = process.env.FIREBASE_SERVICE_ACCOUNT_KEY || process.env.GOOGLE_APPLICATION_CREDENTIALS;

if (!keyEnv) {
  console.error('Error: Service account key environment variable not set.');
  console.error('Set FIREBASE_SERVICE_ACCOUNT_KEY or GOOGLE_APPLICATION_CREDENTIALS to your service account key path or JSON string.');
  console.error('\nPowerShell Example:');
  console.error('  $env:FIREBASE_SERVICE_ACCOUNT_KEY = "C:\\path\\to\\serviceAccountKey.json"');
  console.error('  node scripts/create-admin.mjs <username> <password> [displayName]\n');
  process.exit(1);
}

let serviceAccount;
try {
  if (keyEnv.trim().startsWith('{')) {
    serviceAccount = JSON.parse(keyEnv);
  } else {
    serviceAccount = JSON.parse(fs.readFileSync(keyEnv, 'utf-8'));
  }
} catch (err) {
  console.error('Failed to parse service account key:', err.message);
  process.exit(1);
}

if (getApps().length === 0) {
  initializeApp({
    credential: cert(serviceAccount)
  });
}

const db = getFirestore();
const authAdmin = getAuth();

function hashPassword(password, salt) {
  return crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha256').toString('hex');
}

async function createAdmin() {
  const [, , rawUsername, password, rawDisplayName] = process.argv;

  if (!rawUsername || !password) {
    console.error('Usage: node scripts/create-admin.mjs <username> <password> [displayName]');
    process.exit(1);
  }

  const cleanUsername = rawUsername.toLowerCase().trim();
  const displayName = (rawDisplayName || rawUsername).trim();

  if (!/^[a-z0-9_-]{3,30}$/.test(cleanUsername)) {
    console.error('Error: Username must be 3-30 lowercase alphanumeric characters, underscores, or hyphens.');
    process.exit(1);
  }

  if (password.length < 8) {
    console.error('Error: Admin password must be at least 8 characters.');
    process.exit(1);
  }

  try {
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(password, salt);
    const now = new Date().toISOString();

    await db.collection('userCredentials').doc(cleanUsername).set({
      uid: cleanUsername,
      username: cleanUsername,
      passwordHash,
      salt,
      hashAlgo: 'pbkdf2-sha256-100k',
      updatedAt: now
    }, { merge: true });

    await db.collection('users').doc(cleanUsername).set({
      uid: cleanUsername,
      firebaseUid: cleanUsername,
      username: cleanUsername,
      displayName,
      role: 'admin',
      status: 'active',
      passwordHash: FieldValue.delete(),
      salt: FieldValue.delete(),
      createdAt: now
    }, { merge: true });

    try {
      await authAdmin.getUser(cleanUsername);
    } catch (err) {
      if (err?.code === 'auth/user-not-found') {
        await authAdmin.createUser({ uid: cleanUsername, displayName });
      } else {
        throw err;
      }
    }

    await authAdmin.setCustomUserClaims(cleanUsername, {
      role: 'admin',
      username: cleanUsername,
      isGuest: false
    });

    console.log(`\nSuccessfully provisioned admin account & Firebase Custom Claims!`);
    console.log(`Username: ${cleanUsername}`);
    console.log(`Display Name: ${displayName}`);
    console.log(`Claims: { role: 'admin', username: '${cleanUsername}', isGuest: false }`);
    process.exit(0);
  } catch (err) {
    console.error('Failed to create admin account:', err);
    process.exit(1);
  }
}

createAdmin();
