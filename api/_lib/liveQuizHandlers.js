import crypto from 'node:crypto';
import { enforceRateLimits } from './rateLimiter.js';
import { clamp, sanitizeText } from './scoreValidators.js';
import {
  normalizeQuizQuestion,
  sanitizePublicQuizQuestion,
  buildLiveQuizRevealPayload,
  evaluateQuizQuestionAnswer
} from './quizQuestions.js';

const JOIN_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const LIVE_QUIZ_STALE_MS = 6 * 60 * 60 * 1000;

async function autoEndIfStale(sessionRef, sessionData, nowMs = Date.now()) {
  if (!sessionData || sessionData.status === 'ended') return sessionData;
  const lastActivity = Number(sessionData.updatedAtMs || sessionData.createdAtMs || 0);
  if (lastActivity > 0 && nowMs - lastActivity > LIVE_QUIZ_STALE_MS) {
    const patch = {
      status: 'ended',
      registrationStatus: 'closed',
      autoEndedReason: 'inactivity_timeout',
      updatedAtMs: nowMs
    };
    await sessionRef.update(patch).catch(() => {});
    return { ...sessionData, ...patch };
  }
  return sessionData;
}

function generateJoinCode(len = 6) {
  let out = '';
  for (let i = 0; i < len; i++) {
    out += JOIN_CODE_CHARS.charAt(crypto.randomInt(JOIN_CODE_CHARS.length));
  }
  return out;
}

function buildRankedLeaderboard(participantsList) {
  const eligible = participantsList
    .filter((p) => p.status === 'approved')
    .sort((a, b) => {
      const scoreDiff = (Number(b.score) || 0) - (Number(a.score) || 0);
      if (scoreDiff !== 0) return scoreDiff;
      const correctDiff = (Number(b.correctCount) || 0) - (Number(a.correctCount) || 0);
      if (correctDiff !== 0) return correctDiff;
      return (Number(a.joinedAtMs) || 0) - (Number(b.joinedAtMs) || 0);
    });

  let lastRank = 1;
  return eligible.map((p, idx) => {
    if (idx > 0) {
      const prev = eligible[idx - 1];
      if (
        (Number(p.score) || 0) !== (Number(prev.score) || 0) ||
        (Number(p.correctCount) || 0) !== (Number(prev.correctCount) || 0)
      ) {
        lastRank = idx + 1;
      }
    }
    return {
      rank: lastRank,
      uid: p.uid,
      name: p.name,
      identifier: p.identifier || '',
      score: Number(p.score) || 0,
      correctCount: Number(p.correctCount) || 0,
      answeredCount: Number(p.answeredCount) || 0,
      lastDelta: Number(p.lastDelta) || 0,
      lastSubmittedQ: typeof p.lastSubmittedQ === 'number' ? p.lastSubmittedQ : -1
    };
  });
}

export function createLiveQuizHandlers({
  getOrInitAdmin,
  ApiError,
  assertActiveAccount,
  assertHostAccess,
  sanitizeDisplayName
}) {
  return {
    async createLiveQuizSession({ auth, data }) {
      const { db } = getOrInitAdmin();
      const verifiedAuth = await assertHostAccess(db, auth);
      await enforceRateLimits(
        db,
        [{ bucket: 'livequiz_create_uid', key: verifiedAuth.uid, max: 25, windowMs: 10 * 60 * 1000 }],
        ApiError
      );

      const title = sanitizeText(String(data?.title || '').trim(), 120);
      if (!title) {
        throw new ApiError('invalid-argument', 'Live quiz title is required (1–120 characters).', 400);
      }

      const defaultDurationSec = clamp(Math.round(Number(data?.defaultDurationSec) || 30), 5, 600);
      const allowMultipleSubmissions = Boolean(data?.allowMultipleSubmissions);
      const requireApproval = Boolean(data?.requireApproval);
      const rawQuestions = Array.isArray(data?.questions) ? data.questions : [];
      if (rawQuestions.length === 0 || rawQuestions.length > 100) {
        throw new ApiError('invalid-argument', 'Provide between 1 and 100 questions.', 400);
      }

      let normalizedQuestions;
      try {
        normalizedQuestions = rawQuestions.map((q, idx) =>
          normalizeQuizQuestion(q, idx, { defaultDurationSec, defaultPoints: 1 })
        );
      } catch (err) {
        throw new ApiError('invalid-argument', err.message || 'Invalid quiz question definition.', 400);
      }

      // Ensure unique 6-character join code across non-ended live quiz sessions
      let joinCode = '';
      for (let attempt = 0; attempt < 8; attempt++) {
        const candidate = generateJoinCode(6);
        const clash = await db.collection('liveQuizSessions')
          .where('joinCode', '==', candidate)
          .limit(3)
          .get();
        const hasActiveClash = clash.docs.some((d) => d.data().status !== 'ended');
        if (!hasActiveClash) {
          joinCode = candidate;
          break;
        }
      }
      if (!joinCode) {
        throw new ApiError('internal', 'Unable to allocate unique join code. Please try again.', 500);
      }

      const nowMs = Date.now();
      const hostName = sanitizeDisplayName(
        verifiedAuth.token?.displayName || verifiedAuth.token?.name || verifiedAuth.token?.username || 'Quiz Master',
        'Quiz Master'
      );

      const sessionRef = db.collection('liveQuizSessions').doc();
      const secretRef = db.collection('liveQuizSecrets').doc(sessionRef.id);

      const sessionDoc = {
        sessionId: sessionRef.id,
        joinCode,
        title,
        hostUid: verifiedAuth.uid,
        hostName,
        status: 'lobby',
        registrationStatus: 'open',
        quizStarted: false,
        defaultDurationSec,
        allowMultipleSubmissions,
        requireApproval,
        totalQuestions: normalizedQuestions.length,
        currentQuestionIndex: -1,
        currentQuestion: null,
        revealedAnswer: null,
        timer: {
          status: 'idle',
          durationSec: defaultDurationSec,
          remainingMs: defaultDurationSec * 1000,
          startedAtMs: null,
          endsAtMs: null,
          updatedAtMs: nowMs
        },
        showLeaderboard: false,
        leaderboard: [],
        participantCount: 0,
        pendingCount: 0,
        answerCountForCurrentQ: 0,
        createdAtMs: nowMs,
        updatedAtMs: nowMs
      };

      const secretDoc = {
        sessionId: sessionRef.id,
        hostUid: verifiedAuth.uid,
        questions: normalizedQuestions,
        organizerLeaderboard: [],
        createdAtMs: nowMs,
        updatedAtMs: nowMs
      };

      const batch = db.batch();
      batch.set(sessionRef, sessionDoc);
      batch.set(secretRef, secretDoc);
      await batch.commit();

      return {
        ...sessionDoc,
        questions: normalizedQuestions
      };
    },

    async getHostLiveQuizSessions({ auth }) {
      const { db } = getOrInitAdmin();
      const verifiedAuth = await assertHostAccess(db, auth);
      const isAdmin = verifiedAuth.token?.role === 'admin';
      const queryRef = isAdmin
        ? db.collection('liveQuizSessions').limit(60)
        : db.collection('liveQuizSessions').where('hostUid', '==', verifiedAuth.uid).limit(60);

      const snap = await queryRef.get();
      const nowMs = Date.now();
      const sessions = await Promise.all(
        snap.docs.map(async (d) => {
          const checked = await autoEndIfStale(d.ref, d.data(), nowMs);
          return { id: d.id, ...checked };
        })
      );
      sessions.sort((a, b) => (Number(b.createdAtMs) || 0) - (Number(a.createdAtMs) || 0));

      return { sessions };
    },

    async getLiveQuizHostState({ auth, data }) {
      const { db } = getOrInitAdmin();
      const verifiedAuth = await assertHostAccess(db, auth);
      const sessionId = String(data?.sessionId || '').trim();
      if (!sessionId) throw new ApiError('invalid-argument', 'sessionId required.', 400);

      const sessionRef = db.collection('liveQuizSessions').doc(sessionId);
      const secretRef = db.collection('liveQuizSecrets').doc(sessionId);
      const [sSnap, secSnap, partSnap] = await Promise.all([
        sessionRef.get(),
        secretRef.get(),
        sessionRef.collection('participants').get()
      ]);

      if (!sSnap.exists) {
        throw new ApiError('not-found', 'Live quiz session not found.', 404);
      }

      const session = sSnap.data();
      const isAdmin = verifiedAuth.token?.role === 'admin';
      if (session.hostUid !== verifiedAuth.uid && !isAdmin) {
        throw new ApiError('permission-denied', 'Only the quiz host or administrator can manage this session.', 403);
      }

      const secret = secSnap.exists ? secSnap.data() : { questions: [], organizerLeaderboard: [] };
      const participants = partSnap.docs
        .map((d) => d.data())
        .sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0) || (Number(a.joinedAtMs) || 0) - (Number(b.joinedAtMs) || 0));

      let currentAnswers = [];
      if (session.currentQuestionIndex >= 0) {
        const ansSnap = await sessionRef
          .collection('answers')
          .where('questionIndex', '==', session.currentQuestionIndex)
          .get();
        currentAnswers = ansSnap.docs.map((d) => d.data());
      }

      return {
        session,
        questions: secret.questions || [],
        organizerLeaderboard: secret.organizerLeaderboard || [],
        participants,
        currentAnswers,
        serverNowMs: Date.now()
      };
    },

    async getLiveQuizByCode({ auth, data }) {
      const { db } = getOrInitAdmin();
      const joinCode = String(data?.joinCode || data?.code || '').trim().toUpperCase();
      if (!joinCode || joinCode.length < 4) {
        throw new ApiError('invalid-argument', 'Please enter a valid 6-character live quiz code.', 400);
      }

      const snap = await db.collection('liveQuizSessions')
        .where('joinCode', '==', joinCode)
        .limit(5)
        .get();

      if (snap.empty) {
        throw new ApiError('not-found', `No live quiz found for code "${joinCode}". Check the code with your quiz master.`, 404);
      }

      const docSnap = snap.docs.find((d) => d.data().status !== 'ended') || snap.docs[0];
      const session = await autoEndIfStale(docSnap.ref, docSnap.data());

      let participant = null;
      if (auth?.uid) {
        const partSnap = await db
          .collection('liveQuizSessions')
          .doc(docSnap.id)
          .collection('participants')
          .doc(auth.uid)
          .get();
        if (partSnap.exists) {
          participant = partSnap.data();
        }
      }

      return {
        sessionId: docSnap.id,
        joinCode: session.joinCode,
        title: session.title,
        hostName: session.hostName,
        status: session.status,
        registrationStatus: session.registrationStatus || 'open',
        quizStarted: Boolean(session.quizStarted),
        requireApproval: Boolean(session.requireApproval),
        alreadyJoined: Boolean(participant),
        participantStatus: participant?.status || null
      };
    },

    async joinLiveQuizSession({ auth, data }) {
      const { db } = getOrInitAdmin();
      if (!auth) {
        throw new ApiError('unauthenticated', 'Session authentication required before joining.', 401);
      }

      const uid = auth.uid;
      await enforceRateLimits(
        db,
        [{ bucket: 'livequiz_join_uid', key: uid, max: 30, windowMs: 5 * 60 * 1000 }],
        ApiError
      );

      if (auth.token?.isGuest !== true && auth.token?.username) {
        await assertActiveAccount(db, auth.token.username);
      }

      const joinCode = String(data?.joinCode || data?.code || '').trim().toUpperCase();
      let sessionId = String(data?.sessionId || '').trim();
      if (!sessionId && !joinCode) {
        throw new ApiError('invalid-argument', 'Session ID or join code is required.', 400);
      }

      if (!sessionId && joinCode) {
        const snap = await db.collection('liveQuizSessions')
          .where('joinCode', '==', joinCode)
          .limit(5)
          .get();
        if (snap.empty) {
          throw new ApiError('not-found', `No live quiz found for code "${joinCode}". Check the code and retry.`, 404);
        }
        const match = snap.docs.find((d) => d.data().status !== 'ended') || snap.docs[0];
        sessionId = match.id;
      }

      const cleanName = sanitizeDisplayName(
        data?.name || auth.token?.displayName || auth.token?.username || 'Contestant',
        ''
      );
      if (cleanName.length < 2) {
        throw new ApiError('invalid-argument', 'Please enter your full name (minimum 2 characters).', 400);
      }
      const cleanIdentifier = sanitizeText(String(data?.identifier || '').trim(), 40);

      const sessionRef = db.collection('liveQuizSessions').doc(sessionId);
      const secretRef = db.collection('liveQuizSecrets').doc(sessionId);
      const partRef = sessionRef.collection('participants').doc(uid);

      const result = await db.runTransaction(async (tx) => {
        const [sSnap, secSnap, pSnap, allPartsSnap] = await Promise.all([
          tx.get(sessionRef),
          tx.get(secretRef),
          tx.get(partRef),
          tx.get(sessionRef.collection('participants'))
        ]);

        if (!sSnap.exists) {
          throw new ApiError('not-found', 'Live quiz session does not exist.', 404);
        }

        const session = sSnap.data();
        const secret = secSnap.exists ? secSnap.data() : { questions: [], organizerLeaderboard: [] };
        const nowMs = Date.now();

        if (pSnap.exists) {
          const existing = pSnap.data();
          if (['removed', 'rejected', 'disqualified'].includes(existing.status)) {
            throw new ApiError(
              'permission-denied',
              existing.status === 'disqualified'
                ? 'You have been disqualified from this quiz session by the organizer.'
                : 'You were removed or declined from this quiz session by the organizer.',
              403
            );
          }
          const updatedPart = {
            ...existing,
            lastSeenAtMs: nowMs
          };
          tx.update(partRef, { lastSeenAtMs: nowMs });
          return { session, participant: updatedPart, reconnected: true, serverNowMs: nowMs };
        }

        // Auto-close abandoned sessions inactive > 6 hours
        const lastActivity = Number(session.updatedAtMs || session.createdAtMs || 0);
        if (session.status !== 'ended' && lastActivity > 0 && nowMs - lastActivity > LIVE_QUIZ_STALE_MS) {
          tx.update(sessionRef, {
            status: 'ended',
            registrationStatus: 'closed',
            autoEndedReason: 'inactivity_timeout',
            updatedAtMs: nowMs
          });
          throw new ApiError('failed-precondition', 'This live quiz session has ended due to inactivity.', 412);
        }

        // Enforce server-side registration restrictions for new entrants
        if (session.status === 'ended') {
          throw new ApiError('failed-precondition', 'This live quiz session has already ended.', 412);
        }
        if (session.quizStarted === true || session.registrationStatus !== 'open') {
          throw new ApiError('failed-precondition', 'Registration is closed.', 412);
        }

        const allParts = allPartsSnap.docs.map((d) => d.data());
        const dupName = allParts.find(
          (p) =>
            ['approved', 'pending'].includes(p.status) &&
            p.name &&
            p.name.trim().toLowerCase() === cleanName.toLowerCase()
        );
        if (dupName) {
          throw new ApiError('already-exists', `The name "${cleanName}" is already registered in this live quiz. Please add an initial or identifier.`, 409);
        }
        if (cleanIdentifier) {
          const dupId = allParts.find(
            (p) =>
              ['approved', 'pending'].includes(p.status) &&
              p.identifier &&
              p.identifier.toLowerCase() === cleanIdentifier.toLowerCase()
          );
          if (dupId) {
            throw new ApiError('already-exists', `Participant ID "${cleanIdentifier}" is already registered in this session.`, 409);
          }
        }

        const initialStatus = session.requireApproval ? 'pending' : 'approved';
        const participantDoc = {
          uid,
          studentId: auth.token?.username || uid,
          name: cleanName,
          identifier: cleanIdentifier,
          isGuest: auth.token?.isGuest === true,
          status: initialStatus,
          score: 0,
          correctCount: 0,
          answeredCount: 0,
          lastDelta: 0,
          lastSubmittedQ: -1,
          joinedAtMs: nowMs,
          lastSeenAtMs: nowMs,
          tabSwitchCount: 0,
          clipboardBlockedCount: 0
        };

        const nextParts = [...allParts, participantDoc];
        const participantCount = nextParts.filter((p) => p.status === 'approved').length;
        const pendingCount = nextParts.filter((p) => p.status === 'pending').length;
        const organizerLeaderboard = buildRankedLeaderboard(nextParts);

        tx.set(partRef, participantDoc);
        tx.update(sessionRef, {
          participantCount,
          pendingCount,
          ...(session.showLeaderboard ? { leaderboard: organizerLeaderboard } : {}),
          updatedAtMs: nowMs
        });
        tx.update(secretRef, {
          organizerLeaderboard,
          updatedAtMs: nowMs
        });

        return {
          session: {
            ...session,
            participantCount,
            pendingCount
          },
          participant: participantDoc,
          reconnected: false,
          serverNowMs: nowMs
        };
      });

      return result;
    },

    async controlLiveQuizRegistration({ auth, data }) {
      const { db } = getOrInitAdmin();
      const verifiedAuth = await assertHostAccess(db, auth);
      const sessionId = String(data?.sessionId || '').trim();
      const action = String(data?.action || '').trim().toLowerCase();
      if (!sessionId || !['open', 'reopen', 'close'].includes(action)) {
        throw new ApiError('invalid-argument', 'Valid sessionId and registration action (open/reopen/close) required.', 400);
      }

      const sessionRef = db.collection('liveQuizSessions').doc(sessionId);
      const updated = await db.runTransaction(async (tx) => {
        const sSnap = await tx.get(sessionRef);
        if (!sSnap.exists) {
          throw new ApiError('not-found', 'Live quiz session not found.', 404);
        }
        const session = sSnap.data();
        const isAdmin = verifiedAuth.token?.role === 'admin';
        if (session.hostUid !== verifiedAuth.uid && !isAdmin) {
          throw new ApiError('permission-denied', 'Only the quiz host can manage registration.', 403);
        }
        if (session.status === 'ended') {
          throw new ApiError('failed-precondition', 'Cannot change registration after the quiz has ended.', 412);
        }

        const wantOpen = action === 'open' || action === 'reopen';
        if (wantOpen && session.quizStarted === true) {
          throw new ApiError(
            'failed-precondition',
            'Registration cannot be reopened after the quiz has started.',
            412
          );
        }

        const nextReg = wantOpen ? 'open' : 'closed';
        const nowMs = Date.now();
        tx.update(sessionRef, {
          registrationStatus: nextReg,
          updatedAtMs: nowMs
        });

        return {
          ...session,
          registrationStatus: nextReg,
          updatedAtMs: nowMs
        };
      });

      return { session: updated, serverNowMs: Date.now() };
    },

    async moderateLiveQuizParticipant({ auth, data }) {
      const { db } = getOrInitAdmin();
      const verifiedAuth = await assertHostAccess(db, auth);
      const sessionId = String(data?.sessionId || '').trim();
      const targetUid = String(data?.targetUid || '').trim();
      const action = String(data?.action || '').trim().toLowerCase();

      const statusMap = {
        approve: 'approved',
        reject: 'rejected',
        remove: 'removed',
        disqualify: 'disqualified'
      };
      const nextStatus = statusMap[action];
      if (!sessionId || !targetUid || !nextStatus) {
        throw new ApiError('invalid-argument', 'sessionId, targetUid, and valid moderation action required.', 400);
      }

      const sessionRef = db.collection('liveQuizSessions').doc(sessionId);
      const secretRef = db.collection('liveQuizSecrets').doc(sessionId);
      const partRef = sessionRef.collection('participants').doc(targetUid);

      const out = await db.runTransaction(async (tx) => {
        const [sSnap, secSnap, pSnap, allPartsSnap] = await Promise.all([
          tx.get(sessionRef),
          tx.get(secretRef),
          tx.get(partRef),
          tx.get(sessionRef.collection('participants'))
        ]);

        if (!sSnap.exists) throw new ApiError('not-found', 'Live quiz session not found.', 404);
        if (!pSnap.exists) throw new ApiError('not-found', 'Participant not found.', 404);

        const session = sSnap.data();
        const isAdmin = verifiedAuth.token?.role === 'admin';
        if (session.hostUid !== verifiedAuth.uid && !isAdmin) {
          throw new ApiError('permission-denied', 'Only the quiz host can moderate participants.', 403);
        }

        const nowMs = Date.now();
        const updatedPart = {
          ...pSnap.data(),
          status: nextStatus,
          ...(nextStatus === 'disqualified' ? { score: 0, correctCount: 0, lastDelta: 0 } : {}),
          moderatedAtMs: nowMs
        };

        const nextParts = allPartsSnap.docs.map((d) => (d.id === targetUid ? updatedPart : d.data()));
        const participantCount = nextParts.filter((p) => p.status === 'approved').length;
        const pendingCount = nextParts.filter((p) => p.status === 'pending').length;
        const organizerLeaderboard = buildRankedLeaderboard(nextParts);

        tx.set(partRef, updatedPart);
        tx.update(sessionRef, {
          participantCount,
          pendingCount,
          ...(session.showLeaderboard || session.status === 'ended' ? { leaderboard: organizerLeaderboard } : {}),
          updatedAtMs: nowMs
        });
        if (secSnap.exists) {
          tx.update(secretRef, {
            organizerLeaderboard,
            updatedAtMs: nowMs
          });
        }

        return {
          participant: updatedPart,
          participantCount,
          pendingCount,
          organizerLeaderboard
        };
      });

      return out;
    },

    async controlLiveQuizSession({ auth, data }) {
      const { db } = getOrInitAdmin();
      const verifiedAuth = await assertHostAccess(db, auth);
      const sessionId = String(data?.sessionId || '').trim();
      const action = String(data?.action || '').trim();
      if (!sessionId || !action) {
        throw new ApiError('invalid-argument', 'sessionId and action are required.', 400);
      }

      const sessionRef = db.collection('liveQuizSessions').doc(sessionId);
      const secretRef = db.collection('liveQuizSecrets').doc(sessionId);

      const updated = await db.runTransaction(async (tx) => {
        const [sSnap, secSnap, allPartsSnap] = await Promise.all([
          tx.get(sessionRef),
          tx.get(secretRef),
          tx.get(sessionRef.collection('participants'))
        ]);

        if (!sSnap.exists || !secSnap.exists) {
          throw new ApiError('not-found', 'Live quiz session not found.', 404);
        }

        const session = sSnap.data();
        const secret = secSnap.data();
        const isAdmin = verifiedAuth.token?.role === 'admin';
        if (session.hostUid !== verifiedAuth.uid && !isAdmin) {
          throw new ApiError('permission-denied', 'Only the quiz host can control this session.', 403);
        }

        const questions = Array.isArray(secret.questions) ? secret.questions : [];
        const allParts = allPartsSnap.docs.map((d) => d.data());
        const organizerLeaderboard = buildRankedLeaderboard(allParts);
        const nowMs = Date.now();

        let currentAnswersForQ = [];
        if (['close_question', 'reveal_answer', 'end_quiz'].includes(action) && session.currentQuestionIndex >= 0) {
          const ansSnap = await tx.get(
            sessionRef.collection('answers').where('questionIndex', '==', session.currentQuestionIndex)
          );
          currentAnswersForQ = ansSnap.docs.map((d) => d.data());
        }

        const nextSession = { ...session, updatedAtMs: nowMs };
        const timer = { ...(session.timer || {}) };

        if (action === 'start_quiz') {
          if (session.quizStarted || session.status !== 'lobby') {
            throw new ApiError('failed-precondition', 'Quiz has already started.', 412);
          }
          if (questions.length === 0) {
            throw new ApiError('failed-precondition', 'Quiz has no questions configured.', 412);
          }
          const q0 = questions[0];
          const dur = clamp(Number(q0.timeLimitSec) || session.defaultDurationSec || 30, 5, 600);
          nextSession.quizStarted = true;
          nextSession.registrationStatus = 'closed';
          nextSession.status = 'question';
          nextSession.currentQuestionIndex = 0;
          nextSession.currentQuestion = sanitizePublicQuizQuestion(q0, 0);
          nextSession.revealedAnswer = null;
          nextSession.answerCountForCurrentQ = 0;
          nextSession.timer = {
            status: 'idle',
            durationSec: dur,
            remainingMs: dur * 1000,
            startedAtMs: null,
            endsAtMs: null,
            updatedAtMs: nowMs
          };
        } else if (action === 'timer_start' || action === 'timer_resume') {
          if (session.status !== 'question') {
            throw new ApiError('failed-precondition', 'Timer can only run while a question is open.', 412);
          }
          const rem = Math.max(0, Number(timer.remainingMs) || 0);
          if (rem <= 0) {
            throw new ApiError('failed-precondition', 'Timer is at 0s. Increase or reset the timer first.', 412);
          }
          nextSession.timer = {
            ...timer,
            status: 'running',
            startedAtMs: nowMs,
            endsAtMs: nowMs + rem,
            updatedAtMs: nowMs
          };
        } else if (action === 'timer_pause') {
          if (timer.status === 'running') {
            const rem = Math.max(0, (Number(timer.endsAtMs) || nowMs) - nowMs);
            nextSession.timer = {
              ...timer,
              status: rem > 0 ? 'paused' : 'expired',
              remainingMs: rem,
              startedAtMs: null,
              endsAtMs: null,
              updatedAtMs: nowMs
            };
            if (rem <= 0 && nextSession.status === 'question') {
              nextSession.status = 'locked';
            }
          }
        } else if (action === 'timer_adjust') {
          const deltaSec = clamp(Math.round(Number(data?.deltaSec) || 0), -300, 300);
          const deltaMs = deltaSec * 1000;
          let curRem = timer.status === 'running'
            ? Math.max(0, (Number(timer.endsAtMs) || nowMs) - nowMs)
            : Math.max(0, Number(timer.remainingMs) || 0);
          const nextRem = Math.max(0, curRem + deltaMs);
          const nextDurSec = Math.max(Number(timer.durationSec) || 5, Math.ceil(nextRem / 1000));

          if (timer.status === 'running') {
            nextSession.timer = {
              ...timer,
              durationSec: nextDurSec,
              remainingMs: nextRem,
              status: nextRem > 0 ? 'running' : 'expired',
              startedAtMs: nextRem > 0 ? nowMs : null,
              endsAtMs: nextRem > 0 ? nowMs + nextRem : null,
              updatedAtMs: nowMs
            };
            if (nextRem <= 0 && nextSession.status === 'question') {
              nextSession.status = 'locked';
            }
          } else {
            const nextTimerStatus = nextRem <= 0
              ? 'expired'
              : (timer.status === 'expired' ? 'paused' : (timer.status || 'idle'));
            nextSession.timer = {
              ...timer,
              durationSec: nextDurSec,
              remainingMs: nextRem,
              status: nextTimerStatus,
              startedAtMs: null,
              endsAtMs: null,
              updatedAtMs: nowMs
            };
            if (nextRem > 0 && nextSession.status === 'locked') {
              nextSession.status = 'question';
            } else if (nextRem <= 0 && nextSession.status === 'question') {
              nextSession.status = 'locked';
            }
          }
        } else if (action === 'timer_reset') {
          if (!['question', 'locked'].includes(session.status) || session.currentQuestionIndex < 0) {
            throw new ApiError('failed-precondition', 'No active question to reset timer for.', 412);
          }
          const curQ = questions[session.currentQuestionIndex];
          const baseDur = clamp(Number(curQ?.timeLimitSec) || session.defaultDurationSec || 30, 5, 600);
          nextSession.status = 'question';
          nextSession.timer = {
            status: 'idle',
            durationSec: baseDur,
            remainingMs: baseDur * 1000,
            startedAtMs: null,
            endsAtMs: null,
            updatedAtMs: nowMs
          };
        } else if (action === 'close_question') {
          if (!['question', 'locked'].includes(session.status)) {
            throw new ApiError('failed-precondition', 'Question is not currently open.', 412);
          }
          nextSession.status = 'locked';
          nextSession.timer = {
            ...timer,
            status: 'expired',
            remainingMs: 0,
            startedAtMs: null,
            endsAtMs: null,
            updatedAtMs: nowMs
          };
        } else if (action === 'reveal_answer') {
          if (!['question', 'locked', 'revealed'].includes(session.status) || session.currentQuestionIndex < 0) {
            throw new ApiError('failed-precondition', 'No active question to reveal.', 412);
          }
          const curQ = questions[session.currentQuestionIndex];
          nextSession.status = 'revealed';
          nextSession.timer = {
            ...timer,
            status: 'expired',
            remainingMs: 0,
            startedAtMs: null,
            endsAtMs: null,
            updatedAtMs: nowMs
          };
          nextSession.revealedAnswer = buildLiveQuizRevealPayload(curQ, currentAnswersForQ);
        } else if (action === 'toggle_leaderboard') {
          const show = Boolean(data?.show);
          nextSession.showLeaderboard = show;
          nextSession.leaderboard = show ? organizerLeaderboard : [];
        } else if (action === 'next_question') {
          if (!session.quizStarted || session.status === 'ended') {
            throw new ApiError('failed-precondition', 'Quiz is not active.', 412);
          }
          const nextIdx = (Number(session.currentQuestionIndex) || 0) + 1;
          if (nextIdx >= questions.length) {
            throw new ApiError('failed-precondition', 'Already at the final question. Click End Quiz to conclude.', 412);
          }
          const nextQ = questions[nextIdx];
          const dur = clamp(Number(nextQ.timeLimitSec) || session.defaultDurationSec || 30, 5, 600);
          nextSession.status = 'question';
          nextSession.currentQuestionIndex = nextIdx;
          nextSession.currentQuestion = sanitizePublicQuizQuestion(nextQ, nextIdx);
          nextSession.revealedAnswer = null;
          nextSession.answerCountForCurrentQ = 0;
          nextSession.timer = {
            status: 'idle',
            durationSec: dur,
            remainingMs: dur * 1000,
            startedAtMs: null,
            endsAtMs: null,
            updatedAtMs: nowMs
          };
        } else if (action === 'end_quiz') {
          nextSession.status = 'ended';
          nextSession.registrationStatus = 'closed';
          nextSession.showLeaderboard = true;
          nextSession.leaderboard = organizerLeaderboard;
          nextSession.timer = {
            ...timer,
            status: 'expired',
            remainingMs: 0,
            startedAtMs: null,
            endsAtMs: null,
            updatedAtMs: nowMs
          };
          if (session.currentQuestionIndex >= 0 && questions[session.currentQuestionIndex] && !nextSession.revealedAnswer) {
            nextSession.revealedAnswer = buildLiveQuizRevealPayload(questions[session.currentQuestionIndex], currentAnswersForQ);
          }
        } else {
          throw new ApiError('invalid-argument', `Unknown control action: ${action}`, 400);
        }

        if (nextSession.showLeaderboard || nextSession.status === 'ended') {
          nextSession.leaderboard = organizerLeaderboard;
        }

        tx.set(sessionRef, nextSession);
        tx.update(secretRef, {
          organizerLeaderboard,
          updatedAtMs: nowMs
        });

        return { session: nextSession, organizerLeaderboard, serverNowMs: nowMs };
      });

      return updated;
    },

    async submitLiveQuizAnswer({ auth, data }) {
      const { db } = getOrInitAdmin();
      if (!auth) {
        throw new ApiError('unauthenticated', 'Authenticated session required.', 401);
      }
      const uid = auth.uid;
      await enforceRateLimits(
        db,
        [{ bucket: 'livequiz_ans_uid', key: uid, max: 60, windowMs: 2 * 60 * 1000 }],
        ApiError
      );

      const sessionId = String(data?.sessionId || '').trim();
      const questionIndex = data?.questionIndex;
      if (!sessionId || !Number.isInteger(questionIndex) || questionIndex < 0) {
        throw new ApiError('invalid-argument', 'Valid sessionId and questionIndex are required.', 400);
      }

      const sessionRef = db.collection('liveQuizSessions').doc(sessionId);
      const secretRef = db.collection('liveQuizSecrets').doc(sessionId);
      const partRef = sessionRef.collection('participants').doc(uid);
      const ansRef = sessionRef.collection('answers').doc(`${questionIndex}_${uid}`);

      const res = await db.runTransaction(async (tx) => {
        const [sSnap, secSnap, pSnap, aSnap, allPartsSnap, curAnsSnap] = await Promise.all([
          tx.get(sessionRef),
          tx.get(secretRef),
          tx.get(partRef),
          tx.get(ansRef),
          tx.get(sessionRef.collection('participants')),
          tx.get(sessionRef.collection('answers').where('questionIndex', '==', questionIndex))
        ]);

        if (!sSnap.exists || !secSnap.exists) {
          throw new ApiError('not-found', 'Live quiz session not found.', 404);
        }
        if (!pSnap.exists) {
          throw new ApiError('permission-denied', 'You are not registered in this live quiz session.', 403);
        }

        const participant = pSnap.data();
        if (participant.status !== 'approved') {
          throw new ApiError(
            'permission-denied',
            participant.status === 'pending'
              ? 'Your entry is pending organizer approval.'
              : 'You have been removed or disqualified from this session.',
            403
          );
        }

        const session = sSnap.data();
        const secret = secSnap.data();
        const nowMs = Date.now();

        if (session.status !== 'question' || session.currentQuestionIndex !== questionIndex) {
          throw new ApiError('failed-precondition', 'Submissions are closed for this question.', 412);
        }

        const timer = session.timer || {};
        if (timer.status !== 'running') {
          throw new ApiError(
            'failed-precondition',
            timer.status === 'idle'
              ? 'Waiting for the quiz master to start the timer.'
              : 'Submissions are closed because the timer is paused or expired.',
            412
          );
        }

        if (nowMs > Number(timer.endsAtMs) + 1500) {
          throw new ApiError('failed-precondition', 'Time has expired for this question.', 412);
        }

        if (aSnap.exists && !session.allowMultipleSubmissions) {
          throw new ApiError('already-exists', 'You have already submitted an answer for this question.', 409);
        }

        const question = (secret.questions || [])[questionIndex];
        if (!question) {
          throw new ApiError('not-found', 'Question definition missing on server.', 404);
        }

        const graded = evaluateQuizQuestionAnswer(question, data?.answer);
        const qType = question.type || 'mcq';
        const isEmptyLiveAnswer =
          graded.invalid ||
          (qType === 'mcq' && typeof graded.answer !== 'number') ||
          (qType === 'tf' && typeof graded.answer !== 'boolean') ||
          (qType === 'text' && !String(graded.answer || '').trim()) ||
          ((qType === 'match' || qType === 'blank') &&
            (!Array.isArray(graded.answer) || graded.answer.some((v) => !String(v || '').trim())));
        if (isEmptyLiveAnswer) {
          throw new ApiError('invalid-argument', 'Please complete your answer before submitting.', 400);
        }

        const prevAns = aSnap.exists ? aSnap.data() : null;
        const prevPoints = prevAns ? (Number(prevAns.pointsAwarded) || 0) : 0;
        const prevCorrect = prevAns ? (prevAns.isCorrect ? 1 : 0) : 0;

        const nextScore = Math.max(0, (Number(participant.score) || 0) - prevPoints + graded.pointsAwarded);
        const nextCorrectCount = Math.max(0, (Number(participant.correctCount) || 0) - prevCorrect + (graded.isCorrect ? 1 : 0));
        const nextAnsweredCount = prevAns ? (Number(participant.answeredCount) || 0) : (Number(participant.answeredCount) || 0) + 1;

        const updatedParticipant = {
          ...participant,
          score: nextScore,
          correctCount: nextCorrectCount,
          answeredCount: nextAnsweredCount,
          lastDelta: graded.pointsAwarded,
          lastSubmittedQ: questionIndex,
          lastSeenAtMs: nowMs
        };

        const answerDoc = {
          uid,
          participantName: participant.name,
          questionIndex,
          answer: graded.answer,
          isCorrect: graded.isCorrect,
          pointsAwarded: graded.pointsAwarded,
          submittedAtMs: nowMs
        };

        const nextParts = allPartsSnap.docs.map((d) => (d.id === uid ? updatedParticipant : d.data()));
        const organizerLeaderboard = buildRankedLeaderboard(nextParts);
        const answerCountForCurrentQ = prevAns ? curAnsSnap.size : curAnsSnap.size + 1;

        tx.set(ansRef, answerDoc);
        tx.set(partRef, updatedParticipant);
        tx.update(sessionRef, {
          answerCountForCurrentQ,
          ...(session.showLeaderboard ? { leaderboard: organizerLeaderboard } : {}),
          updatedAtMs: nowMs
        });
        tx.update(secretRef, {
          organizerLeaderboard,
          updatedAtMs: nowMs
        });

        return {
          ok: true,
          questionIndex,
          submittedAtMs: nowMs,
          replaced: Boolean(prevAns)
        };
      });

      return res;
    },

    async reportLiveQuizProctorEvent({ auth, data }) {
      const { db } = getOrInitAdmin();
      if (!auth) throw new ApiError('unauthenticated', 'Authentication required.', 401);

      const sessionId = String(data?.sessionId || '').trim();
      const eventType = String(data?.eventType || '').trim();
      const allowedEvents = new Set(['tab_switch', 'clipboard_blocked']);
      if (!sessionId || !allowedEvents.has(eventType)) {
        throw new ApiError('invalid-argument', 'Valid sessionId and eventType are required.', 400);
      }

      await enforceRateLimits(
        db,
        [{ bucket: 'lq_proctor_uid', key: `${sessionId}_${auth.uid}`, max: 30, windowMs: 5 * 60 * 1000 }],
        ApiError
      );

      const sessionRef = db.collection('liveQuizSessions').doc(sessionId);
      const partRef = sessionRef.collection('participants').doc(auth.uid);

      await db.runTransaction(async (tx) => {
        const [sSnap, pSnap] = await Promise.all([tx.get(sessionRef), tx.get(partRef)]);
        if (!sSnap.exists || !pSnap.exists) return;
        const session = sSnap.data();
        const participant = pSnap.data();
        if (session.status !== 'question' || participant.status !== 'approved') return;

        const nowMs = Date.now();
        const nextTabCount = eventType === 'tab_switch'
          ? (Number(participant.tabSwitchCount) || 0) + 1
          : (Number(participant.tabSwitchCount) || 0);
        const nextClipCount = eventType === 'clipboard_blocked'
          ? (Number(participant.clipboardBlockedCount) || 0) + 1
          : (Number(participant.clipboardBlockedCount) || 0);

        tx.update(partRef, {
          tabSwitchCount: nextTabCount,
          clipboardBlockedCount: nextClipCount,
          lastProctorEvent: { type: eventType, atMs: nowMs }
        });
      });

      return { ok: true };
    }
  };
}
