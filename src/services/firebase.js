import { initializeApp, getApps, getApp } from "firebase/app";
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  connectFirestoreEmulator
} from "firebase/firestore";
import { getAuth, GoogleAuthProvider, connectAuthEmulator } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyA-LCfXc-65kxzcO0Bz3sDL4qFSBVbtlQc",
  authDomain: "omni-arena.vercel.app",
  projectId: "mr-typist",
  storageBucket: "mr-typist.firebasestorage.app",
  messagingSenderId: "542261546961",
  appId: "1:542261546961:web:d2639ceca7566cbbe8df01",
  measurementId: "G-KCRK1N14F3"
};

export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

let _db;
try {
  _db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
  });
} catch (_err) {
  _db = getFirestore(app);
}
export const db = _db;

// Safe initialization of Auth to prevent module-level crashes in restricted environments
let _auth = null;
try {
  _auth = getAuth(app);
} catch (e) {
  console.warn("Firebase Auth deferred initialization:", e);
}
export const auth = _auth;

let _googleProvider = null;
try {
  _googleProvider = new GoogleAuthProvider();
  _googleProvider.setCustomParameters({ prompt: 'select_account' });
} catch (e) {
  console.warn("GoogleAuthProvider deferred initialization:", e);
}
export const googleProvider = _googleProvider;

// Optional local emulator wiring (active only when explicitly configured)
const useEmulators = import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true';
if (useEmulators && typeof window !== 'undefined' && !window.__OMNI_EMULATORS_CONNECTED__) {
  window.__OMNI_EMULATORS_CONNECTED__ = true;
  try {
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
    if (_auth) connectAuthEmulator(_auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  } catch (err) {
    console.warn("Firebase emulator connection warning:", err);
  }
}

export const getSafeAuth = () => {
  if (!_auth) {
    try {
      _auth = getAuth(app);
    } catch (e) {
      console.error("Error creating Firebase Auth instance:", e);
    }
  }
  return _auth;
};

export const getSafeGoogleProvider = () => {
  if (!_googleProvider) {
    try {
      _googleProvider = new GoogleAuthProvider();
      _googleProvider.setCustomParameters({ prompt: 'select_account' });
    } catch (e) {
      console.error("Error creating GoogleAuthProvider:", e);
    }
  }
  return _googleProvider;
};
