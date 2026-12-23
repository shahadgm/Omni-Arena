import crypto from 'node:crypto';
import fs from 'node:fs';
import { promisify } from 'node:util';

const pbkdf2Async = promisify(crypto.pbkdf2);
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getFirestore, FieldValue, FieldPath } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { enforceRateLimits } from './rateLimiter.js';
import {
  clamp,
  sanitizeText,
  validateAndScoreAbandonment,
  scoreTypingSubmission,
  scoreQuizSubmission,
  scoreCrosswordSubmission,
  scoreMapSubmission,
  buildPublicLeaderboardProjection
} from './scoreValidators.js';
import {
  evaluateBlindTypingSubmission,
  evaluateMultiSectionBlindTypingSubmission,
  normalizeBlindText,
  normalizeBlindSections,
  extractBlindSectionPublicMeta,
  combineBlindSectionsText,
  countBlindPassageMetrics
} from './blindTypingScorer.js';
import { createLiveQuizHandlers } from './liveQuizHandlers.js';
import { normalizeQuizQuestion, sanitizePublicQuizQuestion } from './quizQuestions.js';

export class ApiError extends Error {
  constructor(code, message, statusCode) {
    super(message);
    this.code = code;
    this.statusCode = statusCode;
  }
}

function getOrInitAdmin() {
  if (getApps().length === 0) {
    const isEmulator = Boolean(process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST);
    const keyEnv = process.env.FIREBASE_SERVICE_ACCOUNT_KEY || process.env.GOOGLE_APPLICATION_CREDENTIALS;

    if (keyEnv) {
      let serviceAccount;
      const trimmed = keyEnv.trim();
      if (trimmed.startsWith('{')) {
        serviceAccount = JSON.parse(trimmed);
      } else if (trimmed.startsWith('eyJ') && !fs.existsSync(trimmed)) {
        serviceAccount = JSON.parse(Buffer.from(trimmed, 'base64').toString('utf8'));
      } else {
        serviceAccount = JSON.parse(fs.readFileSync(trimmed, 'utf8'));
      }
      initializeApp({ credential: cert(serviceAccount) });
    } else if (isEmulator) {
      initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'demo-omni-arena' });
    } else {
      throw new ApiError(
        'failed-precondition',
        'Server configuration missing FIREBASE_SERVICE_ACCOUNT_KEY environment variable.',
        500
      );
    }
  }
  return {
    db: getFirestore(),
    authAdmin: getAuth()
  };
}

const ALLOWED_GAME_TYPES = new Set([
  'typing',
  'quiz',
  'map',
  'crossword'
]);

async function pbkdf2Hex(password, salt) {
  const derived = await pbkdf2Async(password, salt, 100000, 32, 'sha256');
  return derived.toString('hex');
}

function legacySha256Hex(password) {
  return crypto.createHash('sha256').update(`${password}_omni_arena_salt_2026`).digest('hex');
}

function timingSafeHexEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length || a.length === 0) {
    return false;
  }
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
  } catch {
    return false;
  }
}

function sanitizeDisplayName(name, fallback = 'Contestant') {
  const cleaned = String(name || '')
    .replace(/^guest:/, '')
    .replace(/_[a-f0-9]{6,16}$/i, '')
    .replace(/_[a-z0-9]{5,8}$/, '')
    .trim()
    .slice(0, 50);
  return cleaned || fallback;
}

async function deleteQueryInBatches(db, queryRef) {
  const snapshot = await queryRef.get();
  if (snapshot.empty) return;
  const docs = snapshot.docs;
  for (let i = 0; i < docs.length; i += 400) {
    const batch = db.batch();
    docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
}

async function assertActiveAccount(db, username, prefetchedSnap = null) {
  if (!username || String(username).startsWith('guest:')) return null;
  const clean = String(username).trim().toLowerCase();
  const snap = prefetchedSnap || await db.collection('users').doc(clean).get();
  if (!snap.exists) return null;
  const data = snap.data();

  if (data.status === 'banned') {
    throw new ApiError(
      'permission-denied',
      `This account has been permanently banned: ${data.banReason || 'Violation of platform policies.'}`,
      403
    );
  }
  if (data.status === 'suspended' && data.suspendedUntil) {
    if (new Date(data.suspendedUntil).getTime() > Date.now()) {
      throw new ApiError(
        'permission-denied',
        `This account is suspended until ${new Date(data.suspendedUntil).toLocaleString()}: ${data.banReason || 'Temporary restriction.'}`,
        403
      );
    }
    await snap.ref.update({
      status: 'active',
      suspendedUntil: null,
      bannedAt: null,
      banReason: null,
      updatedAt: new Date().toISOString()
    });
  }
  return { id: snap.id, ...data };
}

async function assertAdmin(db, auth) {
  if (!auth) {
    throw new ApiError('unauthenticated', 'Authentication required.', 401);
  }
  if (auth.token?.isGuest === true) {
    throw new ApiError('permission-denied', 'Administrator privileges required.', 403);
  }
  if (auth.token?.role !== 'admin') {
    throw new ApiError('permission-denied', 'Administrator custom claim required.', 403);
  }
  const username = auth.token?.username;
  if (username) {
    const userDoc = await db.collection('users').doc(String(username).toLowerCase()).get();
    if (!userDoc.exists || userDoc.data().role !== 'admin' || userDoc.data().status === 'banned') {
      throw new ApiError('permission-denied', 'Administrator privileges are revoked or invalid.', 403);
    }
  }
  return auth;
}

async function assertHostAccess(db, auth) {
  if (!auth) {
    throw new ApiError('unauthenticated', 'Please sign in with a registered account to host tournaments.', 401);
  }
  if (auth.token?.isGuest === true || auth.token?.role === 'guest') {
    throw new ApiError('permission-denied', 'Guest accounts cannot create or manage tournaments. Sign in with Google or a registered account.', 403);
  }
  if (auth.token?.username) {
    await assertActiveAccount(db, auth.token.username);
  }
  return auth;
}

async function assertTournamentManager(db, auth, competitionId) {
  const verifiedAuth = await assertHostAccess(db, auth);
  const tRef = db.collection('tournaments').doc(competitionId);
  const tSnap = await tRef.get();
  if (!tSnap.exists) {
    throw new ApiError('not-found', 'Tournament not found.', 404);
  }
  const tData = tSnap.data();
  const isAdmin = verifiedAuth.token?.role === 'admin';
  const callerUsername = String(verifiedAuth.token?.username || '').toLowerCase();
  const isOwner = Boolean(
    (tData.creatorUid && tData.creatorUid === verifiedAuth.uid) ||
    (!tData.creatorUid && tData.createdBy && callerUsername && String(tData.createdBy).toLowerCase() === callerUsername)
  );
  if (!isAdmin && !isOwner) {
    throw new ApiError('permission-denied', 'Only the tournament host or an administrator can view or manage these standings.', 403);
  }
  return { verifiedAuth, tRef, tSnap, tData, isAdmin };
}

function mergeTournamentWithSecret(docSnap, secretData = {}) {
  const s = secretData || {};
  return {
    id: docSnap.id,
    ...docSnap.data(),
    ...(s.accessCode ? { accessCode: s.accessCode } : {}),
    ...(typeof s.blindPassage === 'string' ? {
      blindPassage: s.blindPassage,
      blindPassageMeta: countBlindPassageMetrics(s.blindPassage)
    } : {}),
    ...(Array.isArray(s.blindSections) && s.blindSections.length > 0 ? {
      blindSections: s.blindSections
    } : {}),
    ...(Array.isArray(s.quizAnswerKey) ? { quizQuestions: s.quizAnswerKey } : {}),
    ...(s.crosswordLayout ? { crosswordLayout: s.crosswordLayout } : {})
  };
}

const WEAK_ACCESS_CODES = new Set([
  '123456', '654321', '012345', 'ABCDEF', 'QWERTY', 'ASDFGH', 'ZXCVBN',
  '123123', 'ABCABC', 'OMNI00', 'ADMIN1', 'TEST12', 'TEST01', 'AAAAAA',
  '000000', '111111', '222222', '333333', '444444', '555555', '666666',
  '777777', '888888', '999999'
]);

function normalizeAndValidateAccessCode(rawCode) {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) {
    throw new ApiError(
      'invalid-argument',
      'Private tournament access code must be exactly 6 letters or numbers (e.g., X7K9P2).',
      400
    );
  }
  if (/^(.)\1{5}$/.test(code) || WEAK_ACCESS_CODES.has(code)) {
    throw new ApiError(
      'invalid-argument',
      'That access code is too predictable. Please use a stronger 6-character code or click Generate Code.',
      400
    );
  }
  return code;
}

async function assertAccessCodeAvailable(db, code, excludeTournamentId = null) {
  const [codeSnap, secretSnap, legacySnap] = await Promise.all([
    db.collection('tournamentCodes').doc(code).get(),
    db.collection('tournamentSecrets').where('accessCode', '==', code).limit(2).get(),
    db.collection('tournaments').where('accessCode', '==', code).limit(2).get()
  ]);

  if (codeSnap.exists && codeSnap.data()?.tournamentId !== excludeTournamentId) {
    throw new ApiError(
      'already-exists',
      `Room code "${code}" is already used by another tournament. Choose or generate a unique 6-character code.`,
      409
    );
  }
  const secretConflict = secretSnap.docs.find((d) => d.id !== excludeTournamentId);
  if (secretConflict) {
    throw new ApiError(
      'already-exists',
      `Room code "${code}" is already used by another tournament. Choose or generate a unique 6-character code.`,
      409
    );
  }
  const legacyConflict = legacySnap.docs.find((d) => d.id !== excludeTournamentId);
  if (legacyConflict) {
    throw new ApiError(
      'already-exists',
      `Room code "${code}" is already used by another tournament. Choose or generate a unique 6-character code.`,
      409
    );
  }
}

async function performCreateTournament(db, raw, verifiedAuth) {
  if (!raw || typeof raw !== 'object') {
    throw new ApiError('invalid-argument', 'Tournament payload required.', 400);
  }

  const name = String(raw.name || '').trim();
  const gameType = raw.gameType || 'typing';
  if (!name || name.length > 100) {
    throw new ApiError('invalid-argument', 'Tournament name must be 1-100 characters.', 400);
  }
  if (!ALLOWED_GAME_TYPES.has(gameType)) {
    throw new ApiError('invalid-argument', `Unsupported gameType: ${gameType}`, 400);
  }
  if (!raw.startTime || !raw.endTime || new Date(raw.endTime) <= new Date(raw.startTime)) {
    throw new ApiError('invalid-argument', 'End time must be after start time.', 400);
  }

  let validatedAccessCode = '';
  if (raw.isPrivate) {
    validatedAccessCode = normalizeAndValidateAccessCode(raw.accessCode);
    await assertAccessCodeAvailable(db, validatedAccessCode, null);
  }

  const creatorUsername = verifiedAuth.token?.username || verifiedAuth.token?.email || verifiedAuth.uid;
  const activeProfile = !verifiedAuth.token?.isGuest && verifiedAuth.token?.username
    ? await assertActiveAccount(db, verifiedAuth.token.username)
    : null;
  const creatorDisplayName = sanitizeDisplayName(
    activeProfile?.displayName || verifiedAuth.token?.displayName || verifiedAuth.token?.name || creatorUsername,
    'Organizer'
  );
  const isBlindTyping = gameType === 'typing' && raw.typingMode === 'blind';
  let normalizedBlindSections = [];
  if (isBlindTyping) {
    if (Array.isArray(raw.blindSections) && raw.blindSections.length > 0) {
      normalizedBlindSections = normalizeBlindSections(raw.blindSections);
      if (normalizedBlindSections.some((s) => !s.passage.trim())) {
        throw new ApiError('invalid-argument', 'Every Blind Typing language section must have a reference passage.', 400);
      }
      const totalChars = normalizedBlindSections.reduce((acc, s) => acc + s.passage.length, 0);
      if (totalChars > 100000) {
        throw new ApiError('invalid-argument', 'Combined Blind Typing passages must be 100,000 characters or fewer.', 400);
      }
    } else {
      const normalizedPassage = normalizeBlindText(raw.blindPassage);
      if (!normalizedPassage.trim()) {
        throw new ApiError('invalid-argument', 'Reference passage is required for Blind Typing tournaments.', 400);
      }
      if (normalizedPassage.length > 100000) {
        throw new ApiError('invalid-argument', 'Reference passage must be 100,000 characters or fewer.', 400);
      }
    }
  }

  let normalizedQuizQuestions = raw.quizQuestions;
  if (gameType === 'quiz' && Array.isArray(raw.quizQuestions)) {
    try {
      normalizedQuizQuestions = raw.quizQuestions.map((q, idx) => normalizeQuizQuestion(q, idx));
    } catch (err) {
      throw new ApiError('invalid-argument', err.message || 'Invalid quiz question configuration.', 400);
    }
  }

  if (gameType === 'map' && Array.isArray(raw.mapLocations)) {
    const isIndiaCat = String(raw.category || '').startsWith('india-');
    for (let i = 0; i < raw.mapLocations.length; i++) {
      const loc = raw.mapLocations[i];
      const lat = Number(loc?.lat);
      const lng = Number(loc?.lng);
      if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
        throw new ApiError('invalid-argument', `Map location #${i + 1} has out-of-range coordinates.`, 400);
      }
      if (isIndiaCat && (lat < 5 || lat > 38 || lng < 67 || lng > 98)) {
        throw new ApiError('invalid-argument', `Map location "${loc.prompt || loc.name || i + 1}" lies outside India map boundaries.`, 400);
      }
    }
  }

  if (gameType === 'crossword' && raw.crosswordLayout?.result) {
    const bad = raw.crosswordLayout.result.find(
      (r) => !r || r.orientation === 'none' || !Number.isInteger(r.startx) || !Number.isInteger(r.starty)
    );
    if (bad) {
      throw new ApiError('invalid-argument', `Crossword word "${bad.answer || 'entry'}" could not fit on the grid.`, 400);
    }
  }

  const payload = {
    ...raw,
    ...(raw.isPrivate ? { accessCode: validatedAccessCode } : { accessCode: '' }),
    ...(gameType === 'quiz' && Array.isArray(normalizedQuizQuestions) ? { quizQuestions: normalizedQuizQuestions } : {}),
    name,
    gameType,
    ...(gameType === 'typing' ? { typingMode: isBlindTyping ? 'blind' : 'standard' } : {}),
    ...(isBlindTyping ? {
      hideLeaderboard: true,
      resultsReleased: false,
      blindSections: normalizedBlindSections,
      blindPassage: normalizedBlindSections.length > 0
        ? combineBlindSectionsText(normalizedBlindSections)
        : normalizeBlindText(raw.blindPassage),
      blindSectionMeta: normalizedBlindSections.length > 0
        ? extractBlindSectionPublicMeta(normalizedBlindSections)
        : [],
      ...(normalizedBlindSections.length > 0 ? {
        type: (() => {
          const langs = new Set(normalizedBlindSections.map((s) => s.language));
          if (langs.size >= 3) return 'Trilingual';
          if (langs.size === 2) return 'Bilingual';
          return [...langs][0] || raw.type || 'English';
        })()
      } : {})
    } : {}),
    createdBy: creatorUsername,
    creatorName: creatorDisplayName,
    creatorUid: verifiedAuth.uid,
    createdAt: new Date().toISOString()
  };

  const docRef = db.collection('tournaments').doc();
  const publicDoc = sanitizeTournamentForPublic(payload);
  const secretsDoc = buildTournamentSecrets(payload);

  await db.runTransaction(async (tx) => {
    if (validatedAccessCode) {
      const codeRef = db.collection('tournamentCodes').doc(validatedAccessCode);
      const codeSnap = await tx.get(codeRef);
      if (codeSnap.exists) {
        throw new ApiError(
          'already-exists',
          `Room code "${validatedAccessCode}" is already used by another tournament. Choose or generate a unique 6-character code.`,
          409
        );
      }
      tx.set(codeRef, {
        code: validatedAccessCode,
        tournamentId: docRef.id,
        createdAt: payload.createdAt
      });
    }
    tx.set(docRef, publicDoc);
    tx.set(db.collection('tournamentSecrets').doc(docRef.id), secretsDoc);
  });

  return {
    id: docRef.id,
    ...publicDoc,
    ...(secretsDoc.blindPassage ? { blindPassage: secretsDoc.blindPassage } : {})
  };
}

async function performUpdateTournament(db, tournamentId, updates, ownerCheckUid = null) {
  if (!tournamentId || !updates || typeof updates !== 'object') {
    throw new ApiError('invalid-argument', 'tournamentId and updates required.', 400);
  }

  const docRef = db.collection('tournaments').doc(tournamentId);
  const secretRef = db.collection('tournamentSecrets').doc(tournamentId);
  const [snap, secretSnap] = await Promise.all([docRef.get(), secretRef.get()]);
  if (!snap.exists) {
    throw new ApiError('not-found', 'Tournament not found.', 404);
  }

  const existingPublic = snap.data();
  if (ownerCheckUid !== null && existingPublic.creatorUid !== ownerCheckUid) {
    throw new ApiError('permission-denied', 'You can only modify tournaments you created.', 403);
  }

  const existingSecret = secretSnap.exists ? secretSnap.data() : {};
  const {
    createdBy: _cb,
    creatorName: _cn,
    creatorUid: _cuid,
    createdAt: _ca,
    ...safeUpdates
  } = updates;

  if (safeUpdates.gameType && !ALLOWED_GAME_TYPES.has(safeUpdates.gameType)) {
    throw new ApiError('invalid-argument', 'Invalid gameType.', 400);
  }

  const tournamentHasStarted = Boolean(
    existingPublic.startTime && Date.now() >= new Date(existingPublic.startTime).getTime()
  );
  const targetTypingMode = safeUpdates.typingMode || existingPublic.typingMode || 'standard';
  if ((safeUpdates.gameType || existingPublic.gameType || 'typing') === 'typing' && targetTypingMode === 'blind') {
    const hasSectionsField = Object.prototype.hasOwnProperty.call(safeUpdates, 'blindSections');
    const hasPassageField = Object.prototype.hasOwnProperty.call(safeUpdates, 'blindPassage');

    if (hasSectionsField && Array.isArray(safeUpdates.blindSections) && safeUpdates.blindSections.length > 0) {
      const nextSections = normalizeBlindSections(safeUpdates.blindSections);
      if (nextSections.some((s) => !s.passage.trim())) {
        throw new ApiError('invalid-argument', 'Every Blind Typing language section must have a reference passage.', 400);
      }
      const totalChars = nextSections.reduce((acc, s) => acc + s.passage.length, 0);
      if (totalChars > 100000) {
        throw new ApiError('invalid-argument', 'Combined Blind Typing passages must be 100,000 characters or fewer.', 400);
      }
      const prevSections = normalizeBlindSections(existingSecret.blindSections || []);
      const prevSig = JSON.stringify(prevSections);
      const nextSig = JSON.stringify(nextSections);
      if (tournamentHasStarted && prevSig !== nextSig) {
        throw new ApiError(
          'failed-precondition',
          'Reference passage is locked after the tournament begins.',
          412
        );
      }
      safeUpdates.blindSections = nextSections;
      safeUpdates.blindPassage = combineBlindSectionsText(nextSections);
      safeUpdates.blindSectionMeta = extractBlindSectionPublicMeta(nextSections);
    } else if (hasPassageField) {
      const nextPassage = normalizeBlindText(safeUpdates.blindPassage);
      if (!nextPassage.trim()) {
        throw new ApiError('invalid-argument', 'Reference passage cannot be empty for Blind Typing tournaments.', 400);
      }
      const prevPassage = normalizeBlindText(existingSecret.blindPassage || '');
      const prevHadMulti = Array.isArray(existingSecret.blindSections) && existingSecret.blindSections.length > 0;
      if (tournamentHasStarted && (nextPassage !== prevPassage || (hasSectionsField && prevHadMulti))) {
        throw new ApiError(
          'failed-precondition',
          'Reference passage is locked after the tournament begins.',
          412
        );
      }
      safeUpdates.blindPassage = nextPassage;
      if (hasSectionsField) {
        safeUpdates.blindSections = [];
        safeUpdates.blindSectionMeta = [];
      }
    } else if (!existingSecret.blindPassage && !(Array.isArray(existingSecret.blindSections) && existingSecret.blindSections.length > 0)) {
      throw new ApiError('invalid-argument', 'Reference passage is required for Blind Typing tournaments.', 400);
    }
  }

  if (Array.isArray(safeUpdates.quizQuestions)) {
    try {
      safeUpdates.quizQuestions = safeUpdates.quizQuestions.map((q, idx) => normalizeQuizQuestion(q, idx));
    } catch (err) {
      throw new ApiError('invalid-argument', err.message || 'Invalid quiz question configuration.', 400);
    }
  }

  const nextIsPrivate = Boolean(safeUpdates.isPrivate ?? existingPublic.isPrivate);
  const prevCode = String(existingSecret.accessCode || existingPublic.accessCode || '').trim().toUpperCase();
  const codeFieldProvided = Object.prototype.hasOwnProperty.call(safeUpdates, 'accessCode');
  let nextCode = '';

  if (nextIsPrivate) {
    const requestedCode = codeFieldProvided ? String(safeUpdates.accessCode || '').trim().toUpperCase() : prevCode;
    // Allow keeping an untouched legacy code when editing unrelated fields, otherwise strictly enforce 6-char & uniqueness
    if (requestedCode !== prevCode || !prevCode || !existingPublic.isPrivate) {
      nextCode = normalizeAndValidateAccessCode(requestedCode);
      await assertAccessCodeAvailable(db, nextCode, tournamentId);
    } else {
      nextCode = prevCode;
    }
    safeUpdates.accessCode = nextCode;
  } else {
    safeUpdates.accessCode = '';
  }

  const mergedFull = {
    ...existingPublic,
    ...existingSecret,
    ...safeUpdates,
    ...(!Object.prototype.hasOwnProperty.call(safeUpdates, 'quizQuestions') && Array.isArray(existingSecret.quizAnswerKey) && existingSecret.quizAnswerKey.length > 0
      ? { quizQuestions: existingSecret.quizAnswerKey }
      : {}),
    ...(!Object.prototype.hasOwnProperty.call(safeUpdates, 'crosswordLayout') && existingSecret.crosswordLayout
      ? { crosswordLayout: existingSecret.crosswordLayout }
      : {})
  };

  if (Object.prototype.hasOwnProperty.call(safeUpdates, 'showQuizAnswers')) {
    if (safeUpdates.showQuizAnswers === true && Array.isArray(mergedFull.quizAnswerKey)) {
      safeUpdates.quizQuestions = mergedFull.quizAnswerKey;
    }
  }

  const sanitizedUpdate = sanitizeTournamentForPublic({
    ...safeUpdates,
    ...(safeUpdates.typingMode !== undefined ? { typingMode: safeUpdates.typingMode } : (existingPublic.typingMode ? { typingMode: existingPublic.typingMode } : {})),
    ...(mergedFull.typingMode === 'blind' ? { passageConfigured: Boolean(mergedFull.blindPassage), hideLeaderboard: true } : {}),
    isPrivate: Boolean(safeUpdates.isPrivate ?? existingPublic.isPrivate),
    showQuizAnswers: Boolean(safeUpdates.showQuizAnswers ?? existingPublic.showQuizAnswers)
  });

  const secretsUpdate = buildTournamentSecrets(mergedFull);
  if (Object.prototype.hasOwnProperty.call(safeUpdates, 'isPrivate') && !safeUpdates.isPrivate) {
    secretsUpdate.accessCode = FieldValue.delete();
    sanitizedUpdate.hasAccessCode = false;
  }

  await db.runTransaction(async (tx) => {
    if (prevCode && prevCode !== nextCode) {
      const oldCodeRef = db.collection('tournamentCodes').doc(prevCode);
      const oldCodeSnap = await tx.get(oldCodeRef);
      if (oldCodeSnap.exists && oldCodeSnap.data()?.tournamentId === tournamentId) {
        tx.delete(oldCodeRef);
      }
    }
    if (nextIsPrivate && nextCode) {
      const newCodeRef = db.collection('tournamentCodes').doc(nextCode);
      const newCodeSnap = await tx.get(newCodeRef);
      if (newCodeSnap.exists && newCodeSnap.data()?.tournamentId !== tournamentId) {
        throw new ApiError(
          'already-exists',
          `Room code "${nextCode}" is already used by another tournament.`,
          409
        );
      }
      tx.set(newCodeRef, {
        code: nextCode,
        tournamentId,
        updatedAt: new Date().toISOString()
      });
    }
    tx.update(docRef, sanitizedUpdate);
    tx.set(secretRef, secretsUpdate, { merge: true });
  });

  return { ok: true };
}

async function performDeleteTournament(db, tournamentId, ownerCheckUid = null) {
  if (!tournamentId) {
    throw new ApiError('invalid-argument', 'tournamentId required.', 400);
  }
  const tRef = db.collection('tournaments').doc(tournamentId);
  if (ownerCheckUid !== null) {
    const snap = await tRef.get();
    if (!snap.exists) {
      throw new ApiError('not-found', 'Tournament not found.', 404);
    }
    if (snap.data().creatorUid !== ownerCheckUid) {
      throw new ApiError('permission-denied', 'You can only delete tournaments you created.', 403);
    }
  }

  await tRef.delete();
  await db.collection('tournamentSecrets').doc(tournamentId).delete();

  await Promise.all([
    deleteQueryInBatches(db, db.collection('results').where('competitionId', '==', tournamentId)),
    deleteQueryInBatches(db, db.collection('blindTypingResults').where('competitionId', '==', tournamentId)),
    deleteQueryInBatches(db, db.collection('leaderboardEntries').where('competitionId', '==', tournamentId)),
    deleteQueryInBatches(db, db.collection('tournamentAccess').where('tournamentId', '==', tournamentId)),
    deleteQueryInBatches(db, db.collection('tournamentAttempts').where('competitionId', '==', tournamentId)),
    deleteQueryInBatches(db, db.collection('tournamentCodes').where('tournamentId', '==', tournamentId))
  ]);

  return { deleted: true };
}

async function ensureAuthUserWithClaims(authAdmin, uid, { displayName, email }, claims) {
  try {
    await authAdmin.getUser(uid);
  } catch (err) {
    if (err?.code === 'auth/user-not-found') {
      await authAdmin.createUser({
        uid,
        ...(displayName ? { displayName } : {}),
        ...(email ? { email } : {})
      });
    } else {
      throw err;
    }
  }
  await authAdmin.setCustomUserClaims(uid, claims);
}

function sanitizeTournamentForPublic(tournamentData, { stripQuizAnswers = true } = {}) {
  const {
    accessCode: _accessCode,
    blindPassage: _blindPassage,
    blindSections: _blindSections,
    referencePassage: _refPassage,
    passage: _passage,
    blindPassageMeta: _blindPassageMeta,
    ...publicFields
  } = tournamentData;

  if (publicFields.isPrivate) {
    publicFields.hasAccessCode = Boolean(tournamentData.accessCode || tournamentData.hasAccessCode);
  }

  if (publicFields.typingMode === 'blind') {
    delete publicFields.customText;
    publicFields.hideLeaderboard = true;
    publicFields.resultsReleased = Boolean(tournamentData.resultsReleased);
    publicFields.passageConfigured = Boolean(
      tournamentData.blindPassage ||
      (Array.isArray(tournamentData.blindSections) && tournamentData.blindSections.length > 0) ||
      tournamentData.passageConfigured
    );
    if (Array.isArray(tournamentData.blindSections) && tournamentData.blindSections.length > 0) {
      publicFields.blindSectionMeta = extractBlindSectionPublicMeta(tournamentData.blindSections);
    } else if (Array.isArray(tournamentData.blindSectionMeta)) {
      publicFields.blindSectionMeta = extractBlindSectionPublicMeta(tournamentData.blindSectionMeta);
    } else {
      publicFields.blindSectionMeta = [];
    }
  }

  if (stripQuizAnswers && !publicFields.showQuizAnswers && Array.isArray(publicFields.quizQuestions)) {
    publicFields.quizQuestions = publicFields.quizQuestions.map((q, idx) => sanitizePublicQuizQuestion(q, idx));
  }

  if (publicFields.crosswordLayout && Array.isArray(publicFields.crosswordLayout.table)) {
    publicFields.crosswordLayout = {
      ...publicFields.crosswordLayout,
      table: publicFields.crosswordLayout.table.map((rowStr) => String(rowStr).replace(/[^-]/g, '#')),
      result: Array.isArray(publicFields.crosswordLayout.result)
        ? publicFields.crosswordLayout.result.map((r) => ({
            clue: r.clue || '',
            startx: r.startx,
            starty: r.starty,
            orientation: r.orientation,
            position: r.position,
            length: r.answer ? r.answer.length : (r.length || 0)
          }))
        : []
    };
  }

  return publicFields;
}

function buildTournamentSecrets(tournamentData) {
  const secrets = { updatedAt: new Date().toISOString() };
  if (tournamentData.isPrivate && tournamentData.accessCode) {
    secrets.accessCode = String(tournamentData.accessCode).trim().toUpperCase();
  }
  if (tournamentData.typingMode === 'blind') {
    if (Array.isArray(tournamentData.blindSections) && tournamentData.blindSections.length > 0) {
      const normalizedSections = normalizeBlindSections(tournamentData.blindSections);
      secrets.blindSections = normalizedSections;
      secrets.blindPassage = combineBlindSectionsText(normalizedSections);
    } else if (typeof tournamentData.blindPassage === 'string') {
      secrets.blindSections = [];
      secrets.blindPassage = normalizeBlindText(tournamentData.blindPassage);
    }
  }
  if (Array.isArray(tournamentData.quizQuestions) && tournamentData.quizQuestions.length > 0) {
    secrets.quizAnswerKey = tournamentData.quizQuestions;
  }
  if (tournamentData.crosswordLayout) {
    secrets.crosswordLayout = tournamentData.crosswordLayout;
  }
  return secrets;
}

function isSafeDocId(val) {
  return (
    typeof val === 'string' &&
    val.length > 0 &&
    val.length <= 128 &&
    !val.includes('/') &&
    val !== '.' &&
    val !== '..' &&
    !/^__.*__$/.test(val)
  );
}

async function fetchPaginatedDocs(db, collectionName, { orderByField = null, direction = 'desc', cursor = null, pageSize = 50 }) {
  const safeLimit = clamp(Number(pageSize) || 50, 1, 100);
  const colRef = db.collection(collectionName);
  let q = orderByField
    ? colRef.orderBy(orderByField, direction)
    : colRef.orderBy(FieldPath.documentId());

  if (isSafeDocId(cursor)) {
    if (orderByField) {
      const cursorSnap = await colRef.doc(cursor).get();
      if (cursorSnap.exists) {
        q = q.startAfter(cursorSnap);
      }
    } else {
      q = q.startAfter(cursor);
    }
  }

  const snap = await q.limit(safeLimit + 1).get();
  const hasMore = snap.docs.length > safeLimit;
  const docs = hasMore ? snap.docs.slice(0, safeLimit) : snap.docs;
  const nextCursor = hasMore && docs.length > 0 ? docs[docs.length - 1].id : null;

  return {
    docs,
    page: {
      hasMore,
      nextCursor,
      limit: safeLimit
    }
  };
}

async function processBlindTypingSubmission({
  db,
  uid,
  studentId,
  displayName,
  isGuest,
  competitionId,
  tournament,
  secretDoc,
  allowedRetakes,
  hasLegacyConflict,
  submission,
  now,
  nowIso
}) {
  const safeStudentKey = studentId.replace(/[^a-zA-Z0-9:_-]/g, '_');
  const resultDocId = `${competitionId}_${safeStudentKey}`;
  const tRef = db.collection('tournaments').doc(competitionId);
  const attemptRef = db.collection('tournamentAttempts').doc(`${competitionId}_${uid}`);
  const blindResultRef = db.collection('blindTypingResults').doc(resultDocId);
  const legacyResultRef = db.collection('results').doc(resultDocId);

  const isAbandoned = submission?.abandoned === true;
  const providedAttemptId = String(submission?.attemptId || '').trim();
  if (!isAbandoned && !providedAttemptId) {
    throw new ApiError('invalid-argument', 'Valid attemptId is required for Blind Typing submission.', 400);
  }

  const secretSections = Array.isArray(secretDoc?.blindSections) && secretDoc.blindSections.length > 0
    ? normalizeBlindSections(secretDoc.blindSections)
    : [];
  const referencePassage = secretSections.length > 0
    ? combineBlindSectionsText(secretSections)
    : (typeof secretDoc?.blindPassage === 'string' ? secretDoc.blindPassage : null);
  if (!isAbandoned && (!referencePassage || !referencePassage.trim())) {
    throw new ApiError('failed-precondition', 'Reference passage unavailable for evaluation.', 412);
  }

  const allowedClientEvents = new Set([
    'paste_blocked',
    'contextmenu_blocked',
    'tab_blur',
    'fullscreen_exit',
    'auto_submitted_timeout',
    'manual_submitted'
  ]);
  const sanitizedClientEvents = Array.isArray(submission?.clientEvents)
    ? submission.clientEvents
        .slice(0, 20)
        .filter((ev) => ev && allowedClientEvents.has(String(ev.type || '')))
        .map((ev) => ({
          type: String(ev.type),
          atMs: Number(ev.atMs) || now
        }))
    : [];

  const saved = await db.runTransaction(async (tx) => {
    const [attemptSnap, blindSnap, legacyResSnap] = await Promise.all([
      tx.get(attemptRef),
      tx.get(blindResultRef),
      tx.get(legacyResultRef)
    ]);

    if (!attemptSnap.exists) {
      throw new ApiError(
        'failed-precondition',
        'No active started attempt found. Please start the tournament properly before submitting.',
        412
      );
    }

    const attempt = attemptSnap.data();
    if (attempt.uid !== uid) {
      throw new ApiError('permission-denied', 'Attempt ownership verification failed.', 403);
    }

    if (!isAbandoned && attempt.attemptId && providedAttemptId !== attempt.attemptId) {
      throw new ApiError('permission-denied', 'Attempt identifier does not match your active attempt.', 403);
    }

    if (attempt.status !== 'started') {
      throw new ApiError('already-exists', 'You have already submitted a result for this attempt.', 409);
    }

    const hasRetakeToken = allowedRetakes.includes(studentId) || attempt.retakeUsed === true;
    if ((blindSnap.exists || legacyResSnap.exists || hasLegacyConflict) && !hasRetakeToken) {
      throw new ApiError('already-exists', 'Duplicate submission rejected.', 409);
    }

    const startedAtMs = Number(attempt.startedAtMs) || now;
    const timeLimitMin = Math.max(0, Number(tournament.timeLimit) || 0);
    const timeLimitMs = timeLimitMin > 0 ? timeLimitMin * 60 * 1000 : null;
    const endTimeMs = tournament.endTime ? new Date(tournament.endTime).getTime() : null;
    const hardDeadlineMs = Math.min(
      timeLimitMs ? startedAtMs + timeLimitMs : Infinity,
      endTimeMs || Infinity
    );
    const BLIND_GRACE_MS = 15000;

    if (!isAbandoned && Number.isFinite(hardDeadlineMs) && now > hardDeadlineMs + BLIND_GRACE_MS) {
      throw new ApiError(
        'failed-precondition',
        'Submission rejected: your permitted exam time limit has expired.',
        412
      );
    }

    const rawElapsedSec = Math.max(1, Math.floor((now - startedAtMs) / 1000));
    const effectiveElapsedSec = timeLimitMin > 0
      ? clamp(rawElapsedSec, 1, timeLimitMin * 60)
      : clamp(rawElapsedSec, 1, 86400);

    const submittedSectionTexts = secretSections.length > 0
      ? secretSections.map((_, idx) => {
          if (isAbandoned) return '';
          if (Array.isArray(submission?.sectionTexts)) {
            return normalizeBlindText(typeof submission.sectionTexts[idx] === 'string' ? submission.sectionTexts[idx] : '');
          }
          return idx === 0 ? normalizeBlindText(submission?.typedText || '') : '';
        })
      : null;

    const submittedText = isAbandoned
      ? ''
      : (secretSections.length > 0
          ? secretSections
              .map((sec, idx) => `[${sec.label || sec.language}]\n${submittedSectionTexts[idx]}`)
              .join('\n\n')
          : normalizeBlindText(submission?.typedText || ''));

    const metrics = isAbandoned
      ? {
          grossWpm: 0,
          netWpm: 0,
          wpm: 0,
          netSpeed: 0,
          accuracy: 0,
          progress: 0,
          charsTyped: 0,
          referenceChars: referencePassage ? Array.from(normalizeBlindText(referencePassage)).length : 0,
          correctChars: 0,
          incorrectChars: 0,
          totalErrors: 0,
          substitutions: 0,
          insertions: 0,
          deletions: 0,
          unreachedChars: 0,
          timeElapsed: effectiveElapsedSec,
          score: 0,
          displayScore: 0,
          completedPassage: false,
          ...(secretSections.length > 0 ? { sectionResults: [] } : {})
        }
      : (secretSections.length > 0
          ? evaluateMultiSectionBlindTypingSubmission(secretSections, submittedSectionTexts, effectiveElapsedSec)
          : evaluateBlindTypingSubmission(referencePassage, submittedText, effectiveElapsedSec));

    const existingEvents = Array.isArray(attempt.events) ? attempt.events : [];
    const mergedEvents = [
      ...existingEvents,
      ...sanitizedClientEvents,
      { type: isAbandoned ? 'attempt_abandoned' : 'attempt_submitted', atMs: now }
    ].slice(0, 40);

    const blindRecord = {
      uid,
      studentId,
      displayName,
      isGuest,
      competitionId,
      attemptId: attempt.attemptId || providedAttemptId || null,
      gameType: 'typing',
      typingMode: 'blind',
      verifiedByServer: true,
      resultsReleased: Boolean(tournament.resultsReleased),
      submittedText,
      ...metrics,
      completionStatus: isAbandoned
        ? 'voided'
        : (metrics.completedPassage ? 'completed' : 'partial_timeout'),
      events: mergedEvents,
      abandoned: isAbandoned,
      date: nowIso,
      submittedAtMs: now
    };

    tx.set(blindResultRef, blindRecord);
    tx.update(attemptRef, {
      status: 'completed',
      completedAtMs: now,
      submittedAtIso: nowIso,
      isBlindTyping: true,
      events: mergedEvents
    });

    return { attemptId: blindRecord.attemptId };
  });

  if (allowedRetakes.includes(studentId)) {
    await tRef.update({ allowedRetakes: FieldValue.arrayRemove(studentId) }).catch(() => {});
  }

  return {
    ok: true,
    submitted: true,
    blindTyping: true,
    competitionId,
    attemptId: saved.attemptId,
    submittedAt: nowIso,
    message: 'Your submission has been recorded successfully.'
  };
}

export const handlers = {
  async authRegister({ data, clientIp }) {
    const { db, authAdmin } = getOrInitAdmin();
    const cleanUsername = String(data?.username || '').trim().toLowerCase();
    const password = String(data?.password || '');
    const cleanDisplayName = sanitizeDisplayName(data?.displayName || cleanUsername, cleanUsername);

    if (!/^[a-z0-9_-]{3,30}$/.test(cleanUsername) || !isSafeDocId(cleanUsername)) {
      throw new ApiError(
        'invalid-argument',
        'Username must be 3-30 characters long and contain only letters, numbers, hyphens, and underscores.',
        400
      );
    }
    if (password.length < 8) {
      throw new ApiError('invalid-argument', 'Password must be at least 8 characters long.', 400);
    }

    await enforceRateLimits(
      db,
      [{ bucket: 'register_ip', key: clientIp, max: 15, windowMs: 30 * 60 * 1000 }],
      ApiError
    );

    const userRef = db.collection('users').doc(cleanUsername);
    const credRef = db.collection('userCredentials').doc(cleanUsername);

    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = await pbkdf2Hex(password, salt);
    const createdAt = new Date().toISOString();

    await db.runTransaction(async (tx) => {
      const [uSnap, cSnap] = await Promise.all([tx.get(userRef), tx.get(credRef)]);
      if (uSnap.exists || cSnap.exists) {
        throw new ApiError('already-exists', 'Username already exists. Please pick a different one.', 409);
      }

      tx.set(userRef, {
        uid: cleanUsername,
        firebaseUid: cleanUsername,
        username: cleanUsername,
        displayName: cleanDisplayName,
        role: 'student',
        status: 'active',
        authProvider: 'password',
        createdAt
      });

      tx.set(credRef, {
        uid: cleanUsername,
        username: cleanUsername,
        passwordHash,
        salt,
        hashAlgo: 'pbkdf2-sha256-100k',
        updatedAt: createdAt
      });
    });

    const claims = { role: 'student', username: cleanUsername, isGuest: false };
    await ensureAuthUserWithClaims(authAdmin, cleanUsername, { displayName: cleanDisplayName }, claims);
    const customToken = await authAdmin.createCustomToken(cleanUsername, claims);

    return {
      customToken,
      user: {
        uid: cleanUsername,
        username: cleanUsername,
        displayName: cleanDisplayName,
        role: 'student',
        authProvider: 'password'
      }
    };
  },

  async authLogin({ data, clientIp }) {
    const { db, authAdmin } = getOrInitAdmin();
    const cleanUsername = String(data?.username || '').trim().toLowerCase();
    const password = String(data?.password || '');

    if (!cleanUsername || !password) {
      throw new ApiError('invalid-argument', 'Please enter both username and password.', 400);
    }

    await enforceRateLimits(
      db,
      [
        { bucket: 'login_ip_acct', key: `${clientIp}:${cleanUsername}`, max: 8, windowMs: 15 * 60 * 1000 },
        { bucket: 'login_acct', key: cleanUsername, max: 15, windowMs: 15 * 60 * 1000 }
      ],
      ApiError
    );

    const recordFailedLoginAttempt = async () => {
      await enforceRateLimits(
        db,
        [{ bucket: 'login_ip_fail', key: clientIp, max: 40, windowMs: 15 * 60 * 1000 }],
        ApiError
      );
    };

    if (!isSafeDocId(cleanUsername)) {
      await recordFailedLoginAttempt();
      throw new ApiError('unauthenticated', 'Invalid username or password.', 401);
    }

    const userRef = db.collection('users').doc(cleanUsername);
    const credRef = db.collection('userCredentials').doc(cleanUsername);
    const [userSnap, credSnap] = await Promise.all([userRef.get(), credRef.get()]);

    if (!userSnap.exists) {
      await recordFailedLoginAttempt();
      throw new ApiError('unauthenticated', 'Invalid username or password.', 401);
    }

    const userData = userSnap.data();
    await assertActiveAccount(db, cleanUsername, userSnap);

    const credData = credSnap.exists ? credSnap.data() : null;
    const storedHash = credData?.passwordHash || userData.passwordHash || '';
    const storedSalt = credData?.salt || userData.salt || cleanUsername;

    if (!storedHash || storedHash === 'google_oauth_auth') {
      await recordFailedLoginAttempt();
      throw new ApiError('unauthenticated', 'Invalid username or password.', 401);
    }

    const modernCandidate = await pbkdf2Hex(password, storedSalt);
    const matchedModern = timingSafeHexEqual(storedHash, modernCandidate);

    let matchedLegacyPbkdf2 = false;
    let matchedLegacySha = false;
    if (!matchedModern) {
      const legacyPbkdf2Candidate = storedSalt === cleanUsername
        ? modernCandidate
        : await pbkdf2Hex(password, cleanUsername);
      matchedLegacyPbkdf2 = timingSafeHexEqual(storedHash, legacyPbkdf2Candidate);
      if (!matchedLegacyPbkdf2) {
        const legacyShaCandidate = legacySha256Hex(password);
        matchedLegacySha = timingSafeHexEqual(storedHash, legacyShaCandidate);
      }
    }

    if (!matchedModern && !matchedLegacyPbkdf2 && !matchedLegacySha) {
      await recordFailedLoginAttempt();
      throw new ApiError('unauthenticated', 'Invalid username or password.', 401);
    }

    if (!credData || userData.passwordHash || matchedLegacySha) {
      const newSalt = matchedLegacySha ? crypto.randomBytes(16).toString('hex') : storedSalt;
      const newHash = matchedLegacySha ? await pbkdf2Hex(password, newSalt) : storedHash;
      await credRef.set({
        uid: userData.uid || cleanUsername,
        username: cleanUsername,
        passwordHash: newHash,
        salt: newSalt,
        hashAlgo: 'pbkdf2-sha256-100k',
        updatedAt: new Date().toISOString()
      }, { merge: true });

      if (userData.passwordHash || userData.salt) {
        await userRef.update({
          passwordHash: FieldValue.delete(),
          salt: FieldValue.delete()
        });
      }
    }

    const role = userData.role === 'admin' ? 'admin' : 'student';
    const firebaseUid = userData.firebaseUid || userData.uid || cleanUsername;
    const displayName = userData.displayName || cleanUsername;
    const claims = { role, username: cleanUsername, displayName, isGuest: false };

    if (!userData.firebaseUid) {
      await ensureAuthUserWithClaims(authAdmin, firebaseUid, { displayName }, claims);
      await userRef.update({ firebaseUid }).catch(() => {});
    }
    const customToken = await authAdmin.createCustomToken(firebaseUid, claims);

    return {
      customToken,
      user: {
        uid: firebaseUid,
        username: cleanUsername,
        displayName,
        role,
        authProvider: userData.authProvider || 'password'
      }
    };
  },

  async authSyncGoogle({ auth }) {
    const { db, authAdmin } = getOrInitAdmin();
    if (!auth) {
      throw new ApiError('unauthenticated', 'Firebase Google Authentication required.', 401);
    }

    const provider = auth.token?.firebase?.sign_in_provider;
    const isEmulator = Boolean(process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST);
    if (provider !== 'google.com' && !isEmulator) {
      throw new ApiError('permission-denied', 'Verified Google sign-in token required.', 403);
    }

    const uid = auth.uid;
    const email = (auth.token?.email || '').toLowerCase();
    const displayNameFromToken = auth.token?.name || '';

    let matchedUsername = null;
    let matchedUserData = null;

    const credByUid = await db.collection('userCredentials').where('googleUid', '==', uid).limit(1).get();
    if (!credByUid.empty) {
      matchedUsername = credByUid.docs[0].id;
    } else if (email && auth.token?.email_verified !== false) {
      const credByEmail = await db.collection('userCredentials').where('email', '==', email).limit(1).get();
      if (!credByEmail.empty) {
        matchedUsername = credByEmail.docs[0].id;
      }
    }

    if (!matchedUsername) {
      const legacyByUid = await db.collection('users').where('googleUid', '==', uid).limit(1).get();
      if (!legacyByUid.empty) {
        matchedUsername = legacyByUid.docs[0].id;
      } else if (email && auth.token?.email_verified !== false) {
        const legacyByEmail = await db.collection('users').where('email', '==', email).limit(1).get();
        if (!legacyByEmail.empty) {
          matchedUsername = legacyByEmail.docs[0].id;
        }
      }
    }

    if (matchedUsername) {
      await assertActiveAccount(db, matchedUsername);
      const uSnap = await db.collection('users').doc(matchedUsername).get();
      matchedUserData = uSnap.data() || {};

      await db.collection('userCredentials').doc(matchedUsername).set({
        uid,
        username: matchedUsername,
        googleUid: uid,
        ...(email ? { email } : {}),
        updatedAt: new Date().toISOString()
      }, { merge: true });

      await db.collection('users').doc(matchedUsername).set({
        firebaseUid: uid,
        username: matchedUsername,
        displayName: matchedUserData.displayName || sanitizeDisplayName(displayNameFromToken, matchedUsername),
        role: matchedUserData.role === 'admin' ? 'admin' : 'student',
        status: matchedUserData.status || 'active',
        authProvider: 'google'
      }, { merge: true });

      if (matchedUserData.passwordHash || matchedUserData.salt || matchedUserData.email || matchedUserData.googleUid) {
        await db.collection('users').doc(matchedUsername).update({
          passwordHash: FieldValue.delete(),
          salt: FieldValue.delete(),
          email: FieldValue.delete(),
          googleUid: FieldValue.delete()
        });
      }

      const role = matchedUserData.role === 'admin' ? 'admin' : 'student';
      await authAdmin.setCustomUserClaims(uid, { role, username: matchedUsername, isGuest: false });

      return {
        user: {
          uid,
          username: matchedUsername,
          displayName: matchedUserData.displayName || sanitizeDisplayName(displayNameFromToken, matchedUsername),
          role,
          authProvider: 'google'
        }
      };
    }

    const emailPrefix = (email ? email.split('@')[0] : 'user')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '_')
      .slice(0, 20);
    const baseUsername = emailPrefix.length >= 3 ? emailPrefix : `user_${uid.slice(0, 6).toLowerCase()}`;
    let finalUsername = baseUsername;

    const existing = await db.collection('users').doc(finalUsername).get();
    if (existing.exists) {
      finalUsername = `${baseUsername.slice(0, 22)}_${crypto.randomBytes(3).toString('hex')}`;
    }

    const cleanDisplayName = sanitizeDisplayName(displayNameFromToken, finalUsername);
    const createdAt = new Date().toISOString();

    await db.runTransaction(async (tx) => {
      tx.set(db.collection('users').doc(finalUsername), {
        firebaseUid: uid,
        uid: finalUsername,
        username: finalUsername,
        displayName: cleanDisplayName,
        role: 'student',
        status: 'active',
        authProvider: 'google',
        createdAt
      });
      tx.set(db.collection('userCredentials').doc(finalUsername), {
        uid,
        username: finalUsername,
        googleUid: uid,
        ...(email ? { email } : {}),
        createdAt
      });
    });

    await authAdmin.setCustomUserClaims(uid, { role: 'student', username: finalUsername, isGuest: false });

    return {
      user: {
        uid,
        username: finalUsername,
        displayName: cleanDisplayName,
        role: 'student',
        authProvider: 'google'
      }
    };
  },

  async createGuestSession({ data, clientIp }) {
    const { db, authAdmin } = getOrInitAdmin();
    const rawName = String(data?.displayName || '').trim();
    const cleanDisplayName = sanitizeDisplayName(rawName, '');
    if (cleanDisplayName.length < 2) {
      throw new ApiError('invalid-argument', 'Contestant name must be at least 2 characters.', 400);
    }

    await enforceRateLimits(
      db,
      [{ bucket: 'guest_ip', key: clientIp, max: 250, windowMs: 15 * 60 * 1000 }],
      ApiError
    );

    const lowerName = cleanDisplayName.toLowerCase();
    if (/^[a-z0-9_-]{3,30}$/.test(lowerName) && isSafeDocId(lowerName)) {
      const existing = await db.collection('users').doc(lowerName).get();
      if (existing.exists) {
        const existingData = existing.data();
        if (existingData.status === 'banned' || existingData.status === 'suspended') {
          throw new ApiError('permission-denied', 'This contestant identifier is restricted.', 403);
        }
        throw new ApiError(
          'already-exists',
          'This name matches a registered account. Please sign in with Account Sign In.',
          409
        );
      }
    }

    const deviceIdRaw = String(data?.deviceId || '').trim();
    const validDeviceId = /^[a-zA-Z0-9_-]{12,80}$/.test(deviceIdRaw) ? deviceIdRaw : '';
    const slug = lowerName.replace(/[^a-z0-9_-]/g, '_').slice(0, 24) || 'guest';

    let randomSuffix;
    let guestUid;
    if (validDeviceId) {
      const digest = crypto.createHash('sha256').update(`${validDeviceId}::${lowerName}`).digest('hex');
      randomSuffix = digest.slice(0, 12);
      guestUid = `guest_${digest.slice(0, 24)}`;
    } else {
      randomSuffix = crypto.randomBytes(6).toString('hex');
      guestUid = `guest_${crypto.randomBytes(12).toString('hex')}`;
    }
    const guestHandle = `guest:${slug}_${randomSuffix}`;

    const claims = {
      role: 'guest',
      isGuest: true,
      username: guestHandle,
      displayName: cleanDisplayName
    };

    await ensureAuthUserWithClaims(authAdmin, guestUid, { displayName: cleanDisplayName }, claims);
    const customToken = await authAdmin.createCustomToken(guestUid, claims);

    return {
      customToken,
      user: {
        uid: guestUid,
        username: guestHandle,
        displayName: cleanDisplayName,
        role: 'guest',
        authProvider: 'guest'
      }
    };
  },

  async checkUsernameAvailability({ data, clientIp }) {
    const { db } = getOrInitAdmin();
    const clean = String(data?.username || '').trim().toLowerCase();
    if (!clean) return { exists: false };

    await enforceRateLimits(
      db,
      [{ bucket: 'uname_check_ip', key: clientIp, max: 120, windowMs: 5 * 60 * 1000 }],
      ApiError
    );
    if (!isSafeDocId(clean)) {
      return { exists: false, isBanned: false, isSuspended: false };
    }
    const snap = await db.collection('users').doc(clean).get();
    if (!snap.exists) return { exists: false, isBanned: false, isSuspended: false };
    const uData = snap.data();
    const isSuspendedNow = uData.status === 'suspended' && uData.suspendedUntil && new Date(uData.suspendedUntil) > new Date();
    return {
      exists: true,
      isBanned: uData.status === 'banned',
      isSuspended: Boolean(isSuspendedNow)
    };
  },

  async adminCreateTournament({ auth, data }) {
    const { db } = getOrInitAdmin();
    const verifiedAuth = await assertAdmin(db, auth);
    return performCreateTournament(db, data?.tournament, verifiedAuth);
  },

  async hostCreateTournament({ auth, data }) {
    const { db } = getOrInitAdmin();
    const verifiedAuth = await assertHostAccess(db, auth);
    await enforceRateLimits(
      db,
      [{ bucket: 'host_create_uid', key: verifiedAuth.uid, max: 20, windowMs: 10 * 60 * 1000 }],
      ApiError
    );
    return performCreateTournament(db, data?.tournament, verifiedAuth);
  },

  async adminUpdateTournament({ auth, data }) {
    const { db } = getOrInitAdmin();
    await assertAdmin(db, auth);
    return performUpdateTournament(db, String(data?.tournamentId || '').trim(), data?.updates, null);
  },

  async hostUpdateTournament({ auth, data }) {
    const { db } = getOrInitAdmin();
    const verifiedAuth = await assertHostAccess(db, auth);
    const ownerCheckUid = verifiedAuth.token?.role === 'admin' ? null : verifiedAuth.uid;
    return performUpdateTournament(db, String(data?.tournamentId || '').trim(), data?.updates, ownerCheckUid);
  },

  async adminDeleteTournament({ auth, data }) {
    const { db } = getOrInitAdmin();
    await assertAdmin(db, auth);
    return performDeleteTournament(db, String(data?.tournamentId || '').trim(), null);
  },

  async hostDeleteTournament({ auth, data }) {
    const { db } = getOrInitAdmin();
    const verifiedAuth = await assertHostAccess(db, auth);
    const ownerCheckUid = verifiedAuth.token?.role === 'admin' ? null : verifiedAuth.uid;
    return performDeleteTournament(db, String(data?.tournamentId || '').trim(), ownerCheckUid);
  },

  async adminResetLeaderboard({ auth, data }) {
    const { db } = getOrInitAdmin();
    const competitionId = String(data?.competitionId || '').trim();
    if (!competitionId) {
      throw new ApiError('invalid-argument', 'competitionId required.', 400);
    }
    await assertTournamentManager(db, auth, competitionId);

    await Promise.all([
      deleteQueryInBatches(db, db.collection('results').where('competitionId', '==', competitionId)),
      deleteQueryInBatches(db, db.collection('blindTypingResults').where('competitionId', '==', competitionId)),
      deleteQueryInBatches(db, db.collection('leaderboardEntries').where('competitionId', '==', competitionId)),
      deleteQueryInBatches(db, db.collection('tournamentAttempts').where('competitionId', '==', competitionId))
    ]);

    return { reset: true };
  },

  async adminAllowStudentRetake({ auth, data }) {
    const { db } = getOrInitAdmin();
    const competitionId = String(data?.competitionId || '').trim();
    const studentId = String(data?.studentId || '').trim();
    if (!competitionId || !studentId) {
      throw new ApiError('invalid-argument', 'competitionId and studentId required.', 400);
    }

    const { tRef } = await assertTournamentManager(db, auth, competitionId);

    await Promise.all([
      deleteQueryInBatches(
        db,
        db.collection('results').where('competitionId', '==', competitionId).where('studentId', '==', studentId)
      ),
      deleteQueryInBatches(
        db,
        db.collection('blindTypingResults').where('competitionId', '==', competitionId).where('studentId', '==', studentId)
      ),
      deleteQueryInBatches(
        db,
        db.collection('leaderboardEntries').where('competitionId', '==', competitionId).where('studentId', '==', studentId)
      ),
      deleteQueryInBatches(
        db,
        db.collection('tournamentAttempts').where('competitionId', '==', competitionId).where('studentId', '==', studentId)
      )
    ]);

    await tRef.update({
      allowedRetakes: FieldValue.arrayUnion(studentId)
    });

    return { ok: true };
  },

  async adminGrantQuizMark({ auth, data }) {
    const { db } = getOrInitAdmin();
    const verifiedCaller = await assertHostAccess(db, auth);
    const entryId = String(data?.entryId || '').trim();
    const questionIndex = data?.questionIndex;
    if (!entryId || !Number.isInteger(questionIndex) || questionIndex < 0) {
      throw new ApiError('invalid-argument', 'Valid entryId and questionIndex required.', 400);
    }

    const resultRef = db.collection('results').doc(entryId);
    const lbRef = db.collection('leaderboardEntries').doc(entryId);
    const preSnap = await resultRef.get();
    if (!preSnap.exists) {
      throw new ApiError('not-found', 'Result entry not found.', 404);
    }
    const preEntry = preSnap.data();
    if (verifiedCaller.token?.role !== 'admin') {
      await assertTournamentManager(db, auth, String(preEntry.competitionId || '').trim());
    }

    const updated = await db.runTransaction(async (tx) => {
      const snap = await tx.get(resultRef);
      if (!snap.exists) {
        throw new ApiError('not-found', 'Result entry not found.', 404);
      }
      const entry = snap.data();
      if (!Array.isArray(entry.quizDetails) || !entry.quizDetails[questionIndex]) {
        throw new ApiError('invalid-argument', 'Question index not found in result.', 400);
      }
      if (entry.quizDetails[questionIndex].isCorrect) {
        return entry;
      }

      const qDetails = entry.quizDetails.map((q, idx) =>
        idx === questionIndex ? { ...q, isCorrect: true, pointsAwarded: q.maxPoints } : q
      );
      const newCorrectAnswers = qDetails.filter((q) => q.isCorrect).length;
      const newScore = qDetails.reduce((sum, q) => sum + (q.pointsAwarded || 0), 0);
      const totalQuestions = entry.totalQuestions || qDetails.length || 1;
      const newAccuracy = Math.round((newCorrectAnswers / totalQuestions) * 100);

      const patch = {
        quizDetails: qDetails,
        correctAnswers: newCorrectAnswers,
        score: newScore,
        displayScore: newScore,
        accuracy: newAccuracy
      };

      tx.update(resultRef, patch);
      tx.set(lbRef, {
        score: newScore,
        displayScore: newScore,
        correctAnswers: newCorrectAnswers,
        accuracy: newAccuracy
      }, { merge: true });

      return { ...entry, ...patch };
    });

    return { id: entryId, ...updated };
  },

  async adminModerateUser({ auth, data }) {
    const { db, authAdmin } = getOrInitAdmin();
    const caller = await assertAdmin(db, auth);
    const target = String(data?.username || '').trim().toLowerCase();
    const action = String(data?.action || '').trim();
    const reason = sanitizeText(data?.reason || '', 300);

    if (!target || !['suspend', 'ban', 'reactivate', 'delete'].includes(action)) {
      throw new ApiError('invalid-argument', 'Valid target username and action required.', 400);
    }
    if (target === 'admin' || target === String(caller.token?.username || '').toLowerCase()) {
      throw new ApiError('permission-denied', 'Cannot moderate master admin or your own active admin account.', 403);
    }

    const userRef = db.collection('users').doc(target);
    const userSnap = await userRef.get();
    if (!userSnap.exists) {
      throw new ApiError('not-found', 'Target user not found.', 404);
    }
    const userData = userSnap.data();
    if (userData.role === 'admin' && action !== 'reactivate') {
      throw new ApiError('permission-denied', 'Cannot suspend, ban, or delete another administrator.', 403);
    }

    const targetUid = userData.firebaseUid || userData.uid || target;

    if (action === 'suspend') {
      const hours = Number(data?.durationHours);
      if (!hours || Number.isNaN(hours) || hours <= 0 || hours > 8760) {
        throw new ApiError('invalid-argument', 'Duration hours must be between 0 and 8760.', 400);
      }
      const suspendedUntil = new Date(Date.now() + hours * 3600 * 1000).toISOString();
      await userRef.update({
        status: 'suspended',
        suspendedUntil,
        banReason: reason || 'Suspended by admin',
        updatedAt: new Date().toISOString()
      });
      await authAdmin.revokeRefreshTokens(targetUid).catch(() => {});
      return { username: target, status: 'suspended', suspendedUntil };
    }

    if (action === 'ban') {
      await userRef.update({
        status: 'banned',
        bannedAt: new Date().toISOString(),
        banReason: reason || 'Permanently banned by admin',
        updatedAt: new Date().toISOString()
      });
      await authAdmin.revokeRefreshTokens(targetUid).catch(() => {});
      return { username: target, status: 'banned' };
    }

    if (action === 'reactivate') {
      await userRef.update({
        status: 'active',
        suspendedUntil: null,
        bannedAt: null,
        banReason: null,
        updatedAt: new Date().toISOString()
      });
      return { username: target, status: 'active' };
    }

    await userRef.delete();
    await db.collection('userCredentials').doc(target).delete().catch(() => {});
    await authAdmin.deleteUser(targetUid).catch(() => {});
    return { username: target, deleted: true };
  },

  async adminGetData({ auth, data }) {
    const { db } = getOrInitAdmin();
    await assertAdmin(db, auth);
    const scope = String(data?.scope || 'all');
    const pageSize = clamp(Number(data?.limit) || 50, 1, 100);
    const cursor = typeof data?.cursor === 'string' && data.cursor.trim() ? data.cursor.trim() : null;

    const out = {};
    if (scope === 'all' || scope === 'tournaments') {
      const { docs: tDocs, page: tPage } = await fetchPaginatedDocs(db, 'tournaments', {
        orderByField: 'startTime',
        direction: 'desc',
        cursor: scope === 'tournaments' ? cursor : null,
        pageSize
      });

      const secretRefs = tDocs.map((d) => db.collection('tournamentSecrets').doc(d.id));
      const secretSnaps = secretRefs.length > 0 ? await db.getAll(...secretRefs) : [];
      const secretsMap = new Map();
      secretSnaps.forEach((docSnap) => {
        if (docSnap.exists) {
          secretsMap.set(docSnap.id, docSnap.data());
        }
      });

      out.tournaments = tDocs.map((docSnap) => mergeTournamentWithSecret(docSnap, secretsMap.get(docSnap.id)));
      out.tournamentsPage = tPage;
    }

    if (scope === 'all' || scope === 'users') {
      const { docs: uDocs, page: uPage } = await fetchPaginatedDocs(db, 'users', {
        orderByField: null,
        cursor: scope === 'users' ? cursor : null,
        pageSize
      });
      out.users = uDocs.map((docSnap) => {
        const d = docSnap.data();
        return {
          username: docSnap.id,
          displayName: d.displayName || docSnap.id,
          role: d.role || 'student',
          status: d.status || 'active',
          suspendedUntil: d.suspendedUntil || null,
          bannedAt: d.bannedAt || null,
          banReason: d.banReason || '',
          createdAt: d.createdAt || null
        };
      }).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      out.usersPage = uPage;
    }

    if (scope === 'all' || scope === 'feedback') {
      const { docs: fDocs, page: fPage } = await fetchPaginatedDocs(db, 'feedback', {
        orderByField: 'createdAt',
        direction: 'desc',
        cursor: scope === 'feedback' ? cursor : null,
        pageSize
      });
      out.feedback = fDocs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
      out.feedbackPage = fPage;
    }

    return out;
  },

  async adminGetTournament({ auth, data }) {
    const { db } = getOrInitAdmin();
    await assertAdmin(db, auth);
    const tournamentId = String(data?.tournamentId || '').trim();
    if (!tournamentId) throw new ApiError('invalid-argument', 'tournamentId required.', 400);

    const [tSnap, sSnap] = await Promise.all([
      db.collection('tournaments').doc(tournamentId).get(),
      db.collection('tournamentSecrets').doc(tournamentId).get()
    ]);
    if (!tSnap.exists) return null;

    return mergeTournamentWithSecret(tSnap, sSnap.exists ? sSnap.data() : {});
  },

  async hostGetTournaments({ auth }) {
    const { db } = getOrInitAdmin();
    const verifiedAuth = await assertHostAccess(db, auth);
    const snap = await db.collection('tournaments').where('creatorUid', '==', verifiedAuth.uid).limit(50).get();
    if (snap.empty) return { tournaments: [] };

    const secretRefs = snap.docs.map((d) => db.collection('tournamentSecrets').doc(d.id));
    const secretSnaps = secretRefs.length > 0 ? await db.getAll(...secretRefs) : [];
    const secretsMap = new Map();
    secretSnaps.forEach((docSnap) => {
      if (docSnap.exists) secretsMap.set(docSnap.id, docSnap.data());
    });

    const tournaments = snap.docs
      .map((docSnap) => mergeTournamentWithSecret(docSnap, secretsMap.get(docSnap.id)))
      .sort((a, b) => (b.createdAt || b.startTime || '').localeCompare(a.createdAt || a.startTime || ''));

    return { tournaments };
  },

  async hostGetTournament({ auth, data }) {
    const { db } = getOrInitAdmin();
    const verifiedAuth = await assertHostAccess(db, auth);
    const tournamentId = String(data?.tournamentId || '').trim();
    if (!tournamentId) throw new ApiError('invalid-argument', 'tournamentId required.', 400);

    const [tSnap, sSnap] = await Promise.all([
      db.collection('tournaments').doc(tournamentId).get(),
      db.collection('tournamentSecrets').doc(tournamentId).get()
    ]);
    if (!tSnap.exists) return null;

    const tData = tSnap.data();
    if (tData.creatorUid !== verifiedAuth.uid && verifiedAuth.token?.role !== 'admin') {
      throw new ApiError('permission-denied', 'You can only edit tournaments you created.', 403);
    }

    return mergeTournamentWithSecret(tSnap, sSnap.exists ? sSnap.data() : {});
  },

  async hostGetLeaderboard({ auth, data }) {
    const { db } = getOrInitAdmin();
    const competitionId = String(data?.competitionId || '').trim();
    if (!competitionId || competitionId.startsWith('practice-')) {
      throw new ApiError('invalid-argument', 'Valid tournament competitionId is required.', 400);
    }

    await assertTournamentManager(db, auth, competitionId);

    const maxEntries = Math.min(Math.max(Number(data?.limit) || 200, 1), 500);
    const [lbSnap, resSnap] = await Promise.all([
      db.collection('leaderboardEntries').where('competitionId', '==', competitionId).limit(maxEntries).get(),
      db.collection('results').where('competitionId', '==', competitionId).limit(maxEntries).get()
    ]);

    const detailMap = new Map();
    resSnap.docs.forEach((docSnap) => {
      detailMap.set(docSnap.id, docSnap.data());
    });

    const rawData = lbSnap.docs.map((docSnap) => {
      const row = { id: docSnap.id, ...docSnap.data() };
      const full = detailMap.get(docSnap.id);
      if (full) {
        if (full.quizDetails) row.quizDetails = full.quizDetails;
        if (full.mapDetails) row.mapDetails = full.mapDetails;
      }
      return row;
    });

    rawData.sort((a, b) => {
      const scoreDiff = (b.score || 0) - (a.score || 0);
      if (scoreDiff !== 0) return scoreDiff;
      const accDiff = (b.accuracy || 0) - (a.accuracy || 0);
      if (accDiff !== 0) return accDiff;
      const progDiff = (b.progress || 0) - (a.progress || 0);
      if (progDiff !== 0) return progDiff;
      if (typeof a.timeElapsed === 'number' && typeof b.timeElapsed === 'number' && a.timeElapsed !== b.timeElapsed) {
        return a.timeElapsed - b.timeElapsed;
      }
      const charsDiff = (b.charsTyped || 0) - (a.charsTyped || 0);
      if (charsDiff !== 0) return charsDiff;
      return (b.wpm || 0) - (a.wpm || 0);
    });

    const seen = new Set();
    const entries = rawData.filter((entry) => {
      const key = String(entry.studentId || entry.id).toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    return { entries };
  },

  async joinTournamentByCode({ auth, data, clientIp }) {
    const { db } = getOrInitAdmin();
    if (!auth) {
      throw new ApiError('unauthenticated', 'Please sign in or enter as a guest first.', 401);
    }

    const cleanCode = String(data?.code || '').trim().toUpperCase();
    const targetTournamentId = data?.tournamentId ? String(data.tournamentId).trim() : null;
    if (!cleanCode) {
      throw new ApiError('invalid-argument', 'Tournament access code is required.', 400);
    }

    await enforceRateLimits(
      db,
      [{ bucket: 'join_code_uid', key: auth.uid, max: 10, windowMs: 10 * 60 * 1000 }],
      ApiError
    );

    if (!auth.token?.isGuest && auth.token?.username) {
      await assertActiveAccount(db, auth.token.username);
    }

    let matchedTournament = null;

    if (targetTournamentId) {
      const [tSnap, sSnap] = await Promise.all([
        db.collection('tournaments').doc(targetTournamentId).get(),
        db.collection('tournamentSecrets').doc(targetTournamentId).get()
      ]);
      if (!tSnap.exists) {
        throw new ApiError('not-found', 'Tournament not found.', 404);
      }
      const storedCode = String(sSnap.data()?.accessCode || tSnap.data()?.accessCode || '').trim().toUpperCase();
      if (storedCode && storedCode !== cleanCode) {
        throw new ApiError('permission-denied', 'Incorrect tournament code. Please check and try again.', 403);
      }
      matchedTournament = { id: tSnap.id, ...tSnap.data() };
    } else {
      const secretSnap = await db.collection('tournamentSecrets').where('accessCode', '==', cleanCode).limit(1).get();
      if (!secretSnap.empty) {
        const tId = secretSnap.docs[0].id;
        const tSnap = await db.collection('tournaments').doc(tId).get();
        if (tSnap.exists) {
          matchedTournament = { id: tSnap.id, ...tSnap.data() };
        }
      } else {
        const legacySnap = await db.collection('tournaments').where('accessCode', '==', cleanCode).limit(1).get();
        if (!legacySnap.empty) {
          matchedTournament = { id: legacySnap.docs[0].id, ...legacySnap.docs[0].data() };
        }
      }
    }

    if (!matchedTournament) {
      throw new ApiError('not-found', `No tournament found matching code "${cleanCode}".`, 404);
    }

    await db.collection('tournamentAccess').doc(`${matchedTournament.id}_${auth.uid}`).set({
      tournamentId: matchedTournament.id,
      uid: auth.uid,
      studentId: auth.token?.username || auth.uid,
      grantedAt: new Date().toISOString()
    });

    return sanitizeTournamentForPublic(matchedTournament);
  },

  async startTournamentAttempt({ auth, data, clientIp }) {
    const { db } = getOrInitAdmin();
    if (!auth) {
      throw new ApiError('unauthenticated', 'Please sign in or enter as a guest before joining.', 401);
    }

    const competitionId = String(data?.competitionId || '').trim();
    if (!competitionId || competitionId.startsWith('practice-')) {
      return { ok: true, isPractice: true };
    }

    const uid = auth.uid;
    await enforceRateLimits(
      db,
      [{ bucket: 'start_attempt_uid', key: uid, max: 15, windowMs: 5 * 60 * 1000 }],
      ApiError
    );
    const isAdmin = auth.token?.role === 'admin';
    const studentId = auth.token?.username || uid;
    const safeStudentKey = studentId.replace(/[^a-zA-Z0-9:_-]/g, '_');

    if (!auth.token?.isGuest && auth.token?.username) {
      await assertActiveAccount(db, auth.token.username);
    }

    const tRef = db.collection('tournaments').doc(competitionId);
    const accessRef = db.collection('tournamentAccess').doc(`${competitionId}_${uid}`);
    const resultRef = db.collection('results').doc(`${competitionId}_${safeStudentKey}`);
    const attemptRef = db.collection('tournamentAttempts').doc(`${competitionId}_${uid}`);

    // Pre-read shared tournament config & legacy check outside transaction to eliminate cross-student lock contention
    const [tSnap, accessSnap, legacyResultSnap] = await Promise.all([
      tRef.get(),
      accessRef.get(),
      db.collection('results').where('competitionId', '==', competitionId).where('studentId', '==', studentId).limit(1).get()
    ]);

    if (!tSnap.exists) {
      throw new ApiError('not-found', 'Tournament not found.', 404);
    }

    const t = tSnap.data();
    const now = Date.now();
    if (t.startTime && now < new Date(t.startTime).getTime()) {
      throw new ApiError('failed-precondition', 'This tournament has not started yet.', 412);
    }
    if (t.endTime && now > new Date(t.endTime).getTime()) {
      throw new ApiError('failed-precondition', 'This tournament has already concluded.', 412);
    }

    if (t.isPrivate && !isAdmin && !accessSnap.exists) {
      throw new ApiError('permission-denied', 'Private tournament access code has not been verified.', 403);
    }

    const allowedRetakes = Array.isArray(t.allowedRetakes) ? t.allowedRetakes : [];
    const hasRetake = allowedRetakes.includes(studentId);
    if (!legacyResultSnap.empty && !hasRetake) {
      throw new ApiError('already-exists', 'You have already submitted an attempt for this tournament.', 409);
    }

    const blindResultRef = db.collection('blindTypingResults').doc(`${competitionId}_${safeStudentKey}`);
    const attemptId = crypto.randomUUID();
    const timeLimitMinutes = Math.max(0, Number(t.timeLimit) || 0);
    const endTimeMs = t.endTime ? new Date(t.endTime).getTime() : null;
    const attemptWindowMs = timeLimitMinutes > 0 ? timeLimitMinutes * 60 * 1000 : null;
    const maxSubmitAtMs = attemptWindowMs
      ? (endTimeMs ? Math.min(endTimeMs, now + attemptWindowMs) : now + attemptWindowMs)
      : endTimeMs;

    await db.runTransaction(async (tx) => {
      const [attemptSnap, resultSnap, blindResSnap] = await Promise.all([
        tx.get(attemptRef),
        tx.get(resultRef),
        tx.get(blindResultRef)
      ]);

      if ((resultSnap.exists || blindResSnap.exists) && !hasRetake) {
        throw new ApiError('already-exists', 'You have already submitted an attempt for this tournament.', 409);
      }

      if (attemptSnap.exists && !hasRetake) {
        throw new ApiError(
          'already-exists',
          'An attempt for this tournament has already been started or completed. Contact an administrator for a retake.',
          409
        );
      }

      tx.set(attemptRef, {
        attemptId,
        uid,
        studentId,
        competitionId,
        gameType: t.gameType || 'typing',
        typingMode: t.typingMode || 'standard',
        durationMinutes: timeLimitMinutes,
        startedAtMs: now,
        startedAtIso: new Date(now).toISOString(),
        maxSubmitAtMs,
        status: 'started',
        retakeUsed: hasRetake,
        events: [{ type: 'attempt_started', atMs: now }]
      });
    });

    if (hasRetake) {
      await tRef.update({
        allowedRetakes: FieldValue.arrayRemove(studentId)
      });
    }

    return {
      ok: true,
      attemptId,
      competitionId,
      tournamentId: competitionId,
      startedAtMs: now,
      timeLimitMinutes,
      maxSubmitAtMs,
      canSubmit: true,
      typingMode: t.typingMode || 'standard',
      ...(t.typingMode === 'blind' && Array.isArray(t.blindSectionMeta) && t.blindSectionMeta.length > 0
        ? { blindSectionMeta: extractBlindSectionPublicMeta(t.blindSectionMeta) }
        : {})
    };
  },

  async submitTournamentResult({ auth, data, clientIp }) {
    const { db } = getOrInitAdmin();
    if (!auth) {
      throw new ApiError('unauthenticated', 'Authenticated session required to record results.', 401);
    }

    const competitionId = String(data?.competitionId || '').trim();
    const submission = data?.submission || {};
    if (!competitionId) {
      throw new ApiError('invalid-argument', 'competitionId is required.', 400);
    }

    const uid = auth.uid;
    await enforceRateLimits(
      db,
      [{ bucket: 'submit_res_uid', key: uid, max: 20, windowMs: 5 * 60 * 1000 }],
      ApiError
    );
    const isGuest = auth.token?.isGuest === true;
    const isAdmin = auth.token?.role === 'admin';
    const studentId = auth.token?.username || uid;
    let activeProfile = null;
    if (!isGuest && auth.token?.username) {
      activeProfile = await assertActiveAccount(db, auth.token.username);
    }
    const displayName = sanitizeDisplayName(
      activeProfile?.displayName || auth.token?.displayName || studentId,
      'Contestant'
    );

    const nowIso = new Date().toISOString();

    if (competitionId.startsWith('practice-')) {
      const score = clamp(Number(submission.score) || 0, 0, 1000000);
      const displayScore = submission.displayScore !== undefined
        ? clamp(Number(submission.displayScore) || 0, 0, 100000)
        : score;
      const accuracy = clamp(Math.round(Number(submission.accuracy) || 0), 0, 100);
      const wpm = clamp(Math.round(Number(submission.wpm) || 0), 0, 260);
      const progress = clamp(Math.round(Number(submission.progress) || 0), 0, 100);
      const charsTyped = clamp(Math.round(Number(submission.charsTyped) || 0), 0, 50000);
      const timeElapsed = clamp(Math.round(Number(submission.timeElapsed) || 0), 0, 86400);

      const practiceRef = db.collection('results').doc();
      const practiceResult = {
        uid,
        studentId,
        displayName,
        isGuest,
        isPractice: true,
        verifiedByServer: true,
        competitionId,
        score: Number(score.toFixed(2)),
        displayScore,
        wpm,
        accuracy,
        progress,
        charsTyped,
        timeElapsed,
        ...(typeof submission.correctAnswers === 'number' ? { correctAnswers: clamp(submission.correctAnswers, 0, 500) } : {}),
        ...(typeof submission.totalQuestions === 'number' ? { totalQuestions: clamp(submission.totalQuestions, 0, 500) } : {}),
        ...(submission.drillMinutes ? { drillMinutes: clamp(Number(submission.drillMinutes) || 1, 1, 60) } : {}),
        date: nowIso
      };

      const batch = db.batch();
      batch.set(practiceRef, practiceResult);
      batch.set(
        db.collection('leaderboardEntries').doc(practiceRef.id),
        buildPublicLeaderboardProjection(competitionId, practiceResult)
      );
      await batch.commit();

      return { id: practiceRef.id, ...practiceResult };
    }

    const safeStudentKey = studentId.replace(/[^a-zA-Z0-9:_-]/g, '_');
    const resultDocId = `${competitionId}_${safeStudentKey}`;
    const tRef = db.collection('tournaments').doc(competitionId);
    const sRef = db.collection('tournamentSecrets').doc(competitionId);
    const accessRef = db.collection('tournamentAccess').doc(`${competitionId}_${uid}`);
    const attemptRef = db.collection('tournamentAttempts').doc(`${competitionId}_${uid}`);
    const resultRef = db.collection('results').doc(resultDocId);
    const lbRef = db.collection('leaderboardEntries').doc(resultDocId);

    // Pre-read tournament, secrets, access, and legacy result checks OUTSIDE transaction so all 200+ concurrent submissions touch 100% disjoint per-student documents
    const [tSnap, sSnap, accessSnap, legacyResSnap] = await Promise.all([
      tRef.get(),
      sRef.get(),
      accessRef.get(),
      db.collection('results').where('competitionId', '==', competitionId).where('studentId', '==', studentId).limit(1).get()
    ]);

    if (!tSnap.exists) {
      throw new ApiError('not-found', 'Tournament not found.', 404);
    }

    const tournament = tSnap.data();
    const secretDoc = sSnap.exists ? sSnap.data() : {};
    const now = Date.now();

    if (tournament.startTime && now < new Date(tournament.startTime).getTime()) {
      throw new ApiError('failed-precondition', 'Tournament has not started yet.', 412);
    }
    if (tournament.endTime && now > new Date(tournament.endTime).getTime() + 120000) {
      throw new ApiError('failed-precondition', 'Tournament submission window has closed.', 412);
    }

    if (tournament.isPrivate && !isAdmin && !accessSnap.exists) {
      throw new ApiError('permission-denied', 'Private tournament access verification required.', 403);
    }

    const allowedRetakes = Array.isArray(tournament.allowedRetakes) ? tournament.allowedRetakes : [];
    const hasLegacyConflict = !legacyResSnap.empty && !allowedRetakes.includes(studentId);
    const gType = tournament.gameType || 'typing';

    const isBlindTyping = gType === 'typing' && tournament.typingMode === 'blind';

    if (isBlindTyping) {
      return processBlindTypingSubmission({
        db,
        uid,
        studentId,
        displayName,
        isGuest,
        competitionId,
        tournament,
        secretDoc,
        allowedRetakes,
        hasLegacyConflict,
        submission: {
          ...submission,
          attemptId: submission.attemptId || data?.attemptId || null,
          typedText: submission.typedText ?? data?.typedText ?? '',
          ...(Array.isArray(submission.sectionTexts)
            ? { sectionTexts: submission.sectionTexts }
            : (Array.isArray(data?.sectionTexts) ? { sectionTexts: data.sectionTexts } : {}))
        },
        now,
        nowIso
      });
    }

    const savedResult = await db.runTransaction(async (tx) => {
      const [attemptSnap, existingResSnap] = await Promise.all([
        tx.get(attemptRef),
        tx.get(resultRef)
      ]);

      if (!attemptSnap.exists) {
        throw new ApiError(
          'failed-precondition',
          'No active started attempt found. Please start the tournament properly before submitting.',
          412
        );
      }

      const attempt = attemptSnap.data();
      if (attempt.uid !== uid) {
        throw new ApiError('permission-denied', 'Attempt ownership verification failed.', 403);
      }
      if (attempt.status !== 'started') {
        throw new ApiError('already-exists', 'You have already submitted a result for this attempt.', 409);
      }

      const hasRetakeToken = allowedRetakes.includes(studentId) || attempt.retakeUsed === true;

      if ((existingResSnap.exists || hasLegacyConflict) && !hasRetakeToken) {
        throw new ApiError('already-exists', 'Duplicate submission rejected.', 409);
      }

      const serverElapsedSec = Math.max(1, Math.floor((now - (Number(attempt.startedAtMs) || now)) / 1000));
      const violationEventTypes = new Set([
        'paste_blocked',
        'copy_blocked',
        'cut_blocked',
        'contextmenu_blocked',
        'shortcut_blocked',
        'tab_blur',
        'tab_hidden',
        'fullscreen_exit',
        'auto_submitted_anticheat'
      ]);
      const attemptEvents = Array.isArray(attempt.events) ? attempt.events : [];
      const recordedViolations = attemptEvents.filter((ev) => ev && violationEventTypes.has(ev.type));
      const strikeCount = recordedViolations.filter((ev) =>
        ['tab_blur', 'tab_hidden', 'fullscreen_exit'].includes(ev.type)
      ).length;
      const antiCheatVoided = Boolean(
        submission.abandoned === true ||
        submission.antiCheatVoided === true ||
        attemptEvents.some((ev) => ev && ev.type === 'auto_submitted_anticheat')
      );
      const antiCheatSummary = {
        violationCount: recordedViolations.length,
        strikes: strikeCount,
        voidedByAntiCheat: antiCheatVoided,
        eventTypes: [...new Set(recordedViolations.map((ev) => ev.type))].slice(0, 10)
      };

      let validatedMetrics;

      if (submission.abandoned === true) {
        validatedMetrics = validateAndScoreAbandonment();
      } else if (gType === 'quiz') {
        validatedMetrics = scoreQuizSubmission(tournament, secretDoc, submission, serverElapsedSec);
      } else if (gType === 'crossword') {
        validatedMetrics = scoreCrosswordSubmission(tournament, secretDoc, submission, serverElapsedSec);
      } else if (gType === 'map') {
        validatedMetrics = scoreMapSubmission(tournament, submission, serverElapsedSec);
      } else {
        validatedMetrics = scoreTypingSubmission(tournament, submission, serverElapsedSec);
      }

      const fullResult = {
        uid,
        studentId,
        displayName,
        isGuest,
        isPractice: false,
        verifiedByServer: true,
        competitionId,
        gameType: gType,
        ...validatedMetrics,
        antiCheat: antiCheatSummary,
        antiCheatFlags: antiCheatSummary.violationCount,
        antiCheatVoided: antiCheatSummary.voidedByAntiCheat,
        date: nowIso
      };

      tx.set(resultRef, fullResult);
      tx.set(lbRef, buildPublicLeaderboardProjection(competitionId, fullResult));
      tx.update(attemptRef, { status: 'completed', completedAtMs: now });

      return {
        fullResult,
        canReturnQuizKey: Boolean(tournament.showQuizAnswers || isAdmin)
      };
    });

    if (allowedRetakes.includes(studentId) || !legacyResSnap.empty) {
      const cleanupBatch = db.batch();
      let hasCleanup = false;
      if (allowedRetakes.includes(studentId)) {
        cleanupBatch.update(tRef, { allowedRetakes: FieldValue.arrayRemove(studentId) });
        hasCleanup = true;
      }
      legacyResSnap.docs.forEach((docSnap) => {
        if (docSnap.id !== resultDocId) {
          cleanupBatch.delete(docSnap.ref);
          cleanupBatch.delete(db.collection('leaderboardEntries').doc(docSnap.id));
          hasCleanup = true;
        }
      });
      if (hasCleanup) {
        await cleanupBatch.commit();
      }
    }

    const clientPayload = { id: resultDocId, ...savedResult.fullResult };
    if (!savedResult.canReturnQuizKey && Array.isArray(clientPayload.quizDetails)) {
      clientPayload.quizDetails = clientPayload.quizDetails.map(({ correctAnswer: _ca, ...rest }) => rest);
    }

    return clientPayload;
  },

  async submitBlindTyping({ auth, data, clientIp }) {
    return handlers.submitTournamentResult({
      auth,
      clientIp,
      data: {
        competitionId: data?.competitionId,
        attemptId: data?.attemptId,
        submission: {
          attemptId: data?.attemptId,
          typedText: data?.typedText ?? '',
          ...(Array.isArray(data?.sectionTexts) ? { sectionTexts: data.sectionTexts } : {}),
          clientEvents: data?.clientEvents,
          abandoned: data?.abandoned === true
        }
      }
    });
  },

  async logBlindTypingEvent({ auth, data }) {
    return handlers.logTournamentEvent({ auth, data });
  },

  async logTournamentEvent({ auth, data }) {
    const { db } = getOrInitAdmin();
    if (!auth) throw new ApiError('unauthenticated', 'Authentication required.', 401);

    const competitionId = String(data?.competitionId || '').trim();
    const attemptId = String(data?.attemptId || '').trim();
    const eventType = String(data?.eventType || '').trim();
    const allowed = new Set([
      'paste_blocked',
      'copy_blocked',
      'cut_blocked',
      'contextmenu_blocked',
      'shortcut_blocked',
      'tab_blur',
      'tab_hidden',
      'fullscreen_exit',
      'auto_submitted_anticheat'
    ]);
    if (!competitionId || !attemptId || !allowed.has(eventType)) {
      throw new ApiError('invalid-argument', 'Valid competitionId, attemptId, and eventType are required.', 400);
    }

    await enforceRateLimits(
      db,
      [{ bucket: 'tourney_event_uid', key: auth.uid, max: 50, windowMs: 5 * 60 * 1000 }],
      ApiError
    );

    const attemptRef = db.collection('tournamentAttempts').doc(`${competitionId}_${auth.uid}`);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(attemptRef);
      if (!snap.exists) return;
      const attempt = snap.data();
      if (attempt.uid !== auth.uid || attempt.status !== 'started') return;
      if (attempt.attemptId && attempt.attemptId !== attemptId) return;
      const prev = Array.isArray(attempt.events) ? attempt.events : [];
      if (prev.length >= 35) return;
      tx.update(attemptRef, {
        events: [...prev, { type: eventType, atMs: Date.now() }]
      });
    });

    return { ok: true };
  },

  async adminGetBlindTypingResults({ auth, data }) {
    const { db } = getOrInitAdmin();
    const competitionId = String(data?.competitionId || '').trim();
    if (!competitionId) {
      throw new ApiError('invalid-argument', 'competitionId is required.', 400);
    }

    const { tournament } = await assertTournamentManager(db, auth, competitionId);

    const [sSnap, resSnap] = await Promise.all([
      db.collection('tournamentSecrets').doc(competitionId).get(),
      db.collection('blindTypingResults').where('competitionId', '==', competitionId).limit(500).get()
    ]);

    const referenceSections = sSnap.exists && Array.isArray(sSnap.data()?.blindSections)
      ? normalizeBlindSections(sSnap.data().blindSections)
      : [];
    const referencePassage = referenceSections.length > 0
      ? combineBlindSectionsText(referenceSections)
      : (sSnap.exists && typeof sSnap.data()?.blindPassage === 'string'
          ? sSnap.data().blindPassage
          : '');

    const rawRows = resSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    // Deterministic Exam Ranking Rule: Non-abandoned -> Net WPM desc -> Accuracy desc -> Errors asc -> Time asc -> Chars desc
    rawRows.sort((a, b) => {
      if (Boolean(a.abandoned) !== Boolean(b.abandoned)) return a.abandoned ? 1 : -1;
      const netDiff = (Number(b.netWpm) || 0) - (Number(a.netWpm) || 0);
      if (netDiff !== 0) return netDiff;
      const accDiff = (Number(b.accuracy) || 0) - (Number(a.accuracy) || 0);
      if (accDiff !== 0) return accDiff;
      const errDiff = (Number(a.totalErrors) || 0) - (Number(b.totalErrors) || 0);
      if (errDiff !== 0) return errDiff;
      const timeDiff = (Number(a.timeElapsed) || 0) - (Number(b.timeElapsed) || 0);
      if (timeDiff !== 0) return timeDiff;
      return (Number(b.charsTyped) || 0) - (Number(a.charsTyped) || 0);
    });

    let lastRank = 1;
    const ranked = rawRows.map((row, idx) => {
      if (idx === 0) return { ...row, rank: 1 };
      const prev = rawRows[idx - 1];
      const exactTie =
        Boolean(row.abandoned) === Boolean(prev.abandoned) &&
        (Number(row.netWpm) || 0) === (Number(prev.netWpm) || 0) &&
        (Number(row.accuracy) || 0) === (Number(prev.accuracy) || 0) &&
        (Number(row.totalErrors) || 0) === (Number(prev.totalErrors) || 0) &&
        (Number(row.timeElapsed) || 0) === (Number(prev.timeElapsed) || 0);
      if (!exactTie) lastRank = idx + 1;
      return { ...row, rank: lastRank };
    });

    return {
      tournament,
      referencePassage,
      referenceSections,
      referenceMeta: countBlindPassageMetrics(referencePassage),
      results: ranked,
      scoringFormula: 'Net WPM = max(0, Gross WPM - Errors/min); Accuracy = Correct Chars / Submitted Chars × 100'
    };
  },

  async adminToggleBlindResultsRelease({ auth, data }) {
    const { db } = getOrInitAdmin();
    const competitionId = String(data?.competitionId || '').trim();
    const released = Boolean(data?.released);
    if (!competitionId) {
      throw new ApiError('invalid-argument', 'competitionId is required.', 400);
    }

    const { tRef } = await assertTournamentManager(db, auth, competitionId);

    const resSnap = await db.collection('blindTypingResults').where('competitionId', '==', competitionId).get();
    const batch = db.batch();
    batch.update(tRef, { resultsReleased: released });
    resSnap.docs.forEach((docSnap) => {
      batch.update(docSnap.ref, { resultsReleased: released });
    });
    await batch.commit();

    return { ok: true, resultsReleased: released };
  },

  async submitFeedback({ auth, data, clientIp }) {
    const { db } = getOrInitAdmin();
    const rawType = String(data?.type || 'suggestion').trim().toLowerCase();
    const allowedTypes = new Set(['bug', 'suggestion', 'review']);
    if (!allowedTypes.has(rawType)) {
      throw new ApiError('invalid-argument', 'Invalid feedback type.', 400);
    }

    const message = sanitizeText(data?.message || '', 3000);
    if (message.length < 3) {
      throw new ApiError('invalid-argument', 'Feedback message must be at least 3 characters long.', 400);
    }

    const rateBuckets = [
      { bucket: 'feedback_ip', key: clientIp, max: 20, windowMs: 15 * 60 * 1000 }
    ];
    if (auth?.uid) {
      rateBuckets.push({ bucket: 'feedback_uid', key: auth.uid, max: 5, windowMs: 15 * 60 * 1000 });
    } else {
      rateBuckets.push({ bucket: 'feedback_anon_ip', key: clientIp, max: 5, windowMs: 15 * 60 * 1000 });
    }
    await enforceRateLimits(db, rateBuckets, ApiError);

    if (auth?.uid && !auth.token?.isGuest && auth.token?.username) {
      await assertActiveAccount(db, auth.token.username);
    }

    const rawRating = data?.rating;
    let rating = null;
    if (rawType === 'review' && rawRating !== null && rawRating !== undefined && rawRating !== '') {
      const parsedRating = Number.parseInt(rawRating, 10);
      if (Number.isNaN(parsedRating) || parsedRating < 1 || parsedRating > 5) {
        throw new ApiError('invalid-argument', 'Rating must be between 1 and 5.', 400);
      }
      rating = parsedRating;
    }

    const displayName = sanitizeDisplayName(
      data?.name || data?.displayName || auth?.token?.displayName || 'Anonymous',
      'Anonymous'
    ).slice(0, 60);

    const payload = {
      uid: auth?.uid || null,
      type: rawType,
      category: sanitizeText(data?.category || 'general', 50) || 'general',
      title: sanitizeText(data?.title || '', 200),
      message,
      rating,
      submittedBy: String(auth?.token?.username || auth?.uid || 'anonymous').slice(0, 80),
      displayName,
      status: 'new',
      createdAt: new Date().toISOString(),
      deviceInfo: sanitizeText(data?.deviceInfo || '', 160)
    };

    const docRef = await db.collection('feedback').add(payload);
    return { id: docRef.id, ...payload };
  },

  async adminUpdateFeedbackStatus({ auth, data }) {
    const { db } = getOrInitAdmin();
    await assertAdmin(db, auth);
    const feedbackId = String(data?.feedbackId || '').trim();
    const nextStatus = String(data?.status || '').trim().toLowerCase();
    if (!feedbackId || !isSafeDocId(feedbackId) || !['new', 'resolved', 'closed'].includes(nextStatus)) {
      throw new ApiError('invalid-argument', 'Valid feedbackId and status (new, resolved, or closed) are required.', 400);
    }
    const ref = db.collection('feedback').doc(feedbackId);
    const snap = await ref.get();
    if (!snap.exists) {
      throw new ApiError('not-found', 'Feedback entry not found.', 404);
    }
    const updatedAt = new Date().toISOString();
    await ref.update({
      status: nextStatus,
      resolvedAt: nextStatus === 'new' ? null : updatedAt
    });
    return { id: feedbackId, status: nextStatus, resolvedAt: nextStatus === 'new' ? null : updatedAt };
  },

  async getPublicReviews({ data }) {
    const { db } = getOrInitAdmin();
    const maxItems = clamp(Number(data?.limitCount) || 3, 1, 10);
    const snap = await db.collection('feedback').where('type', '==', 'review').limit(50).get();
    const reviews = snap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          type: 'review',
          category: d.category || 'general',
          title: d.title || '',
          message: d.message || '',
          rating: Number(d.rating) || 0,
          displayName: sanitizeDisplayName(d.displayName, 'Contestant'),
          createdAt: d.createdAt || null
        };
      })
      .filter((r) => r.rating >= 4)
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
      .slice(0, maxItems);

    return { reviews };
  },

  async uploadQuizImage({ auth, data }) {
    const { db } = getOrInitAdmin();
    const verifiedAuth = await assertHostAccess(db, auth);
    await enforceRateLimits(
      db,
      [{ bucket: 'quiz_img_upload_uid', key: verifiedAuth.uid, max: 40, windowMs: 10 * 60 * 1000 }],
      ApiError
    );

    const dataUrl = String(data?.dataUrl || '').trim();
    const mimeMatch = dataUrl.match(/^data:(image\/(?:webp|jpeg|jpg|png|gif));base64,([A-Za-z0-9+/=]+)$/);
    if (!mimeMatch) {
      throw new ApiError(
        'invalid-argument',
        'Image must be a compressed WebP, JPEG, PNG, or GIF upload.',
        400
      );
    }
    if (dataUrl.length > 260000) {
      throw new ApiError(
        'invalid-argument',
        'Compressed image exceeds 250 KB limit. Please choose a smaller image.',
        400
      );
    }

    const docRef = db.collection('quizImages').doc();
    await docRef.set({
      dataUrl,
      contentType: mimeMatch[1] === 'image/jpg' ? 'image/jpeg' : mimeMatch[1],
      uploaderUid: verifiedAuth.uid,
      createdAtMs: Date.now()
    });

    return {
      imageId: docRef.id,
      imageUrl: `quizimg://${docRef.id}`
    };
  },

  ...createLiveQuizHandlers({
    getOrInitAdmin,
    ApiError,
    assertActiveAccount,
    assertHostAccess,
    sanitizeDisplayName
  })
};

export async function verifyBearerAuth(authHeader) {
  if (!authHeader || typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken) return null;

  const { authAdmin } = getOrInitAdmin();
  try {
    const decoded = await authAdmin.verifyIdToken(idToken, true);
    return { uid: decoded.uid, token: decoded };
  } catch (_err) {
    throw new ApiError('unauthenticated', 'Invalid or revoked authentication token.', 401);
  }
}
