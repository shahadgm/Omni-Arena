import crypto from 'node:crypto';
import { enforceRateLimits } from './rateLimiter.js';
import {
  PATHLOCK_CONFIG,
  createPathlockState,
  applyPathlockAction,
  resignPathlockPlayer,
  applyPathlockTimeout
} from './strategy/pathlockEngine.js';
import {
  CROWNLOCK_CONFIG,
  createCrownlockState,
  applyCrownlockAction,
  eliminateCrownlockPlayer
} from './strategy/crownlockEngine.js';
import { chooseStrategyBotAction } from './strategy/strategyBot.js';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomCode(len = 6) {
  let code = '';
  for (let i = 0; i < len; i++) {
    code += CODE_CHARS.charAt(crypto.randomInt(CODE_CHARS.length));
  }
  return code;
}

function buildEngineStateFromMatch(match) {
  return {
    variant: match.gameType,
    boardSize: match.boardSize,
    crownPos: match.crownPos || null,
    status: match.status,
    currentTurn: match.currentTurn,
    turnNumber: match.turnNumber || 1,
    winnerIndex: match.winnerIdx ?? null,
    winReason: match.winReason || null,
    barricades: Array.isArray(match.barricades) ? match.barricades : [],
    turnStartedAtMs: match.turnStartedAtMs,
    players: Array.isArray(match.players) ? match.players : [],
    lastAction: match.lastAction || null
  };
}

function formatStrategyNotation(action, boardSize) {
  if (!action || typeof action !== 'object') return '';
  if (action.type === 'move') {
    const file = String.fromCharCode(97 + (action.c || 0));
    const rank = boardSize - (action.r || 0);
    return `${file}${rank}`;
  }
  if (action.type === 'barricade') {
    const file = String.fromCharCode(97 + (action.col || 0));
    const rank = boardSize - 1 - (action.row || 0);
    return `${file}${rank}${String(action.dir || 'H').toLowerCase()}`;
  }
  return '';
}

function mergeEngineStateIntoDoc(match, nextState, seats, participantUids, nowMs, newMoves = []) {
  const prevHistory = Array.isArray(match.moveHistory) ? match.moveHistory : [];
  const moveHistory = newMoves.length > 0 ? [...prevHistory, ...newMoves] : prevHistory;
  const moveCount = newMoves.length > 0
    ? (match.moveCount || 0) + newMoves.length
    : ((match.moveCount || 0) + (nextState.lastAction && ['move', 'barricade'].includes(nextState.lastAction.type) ? 1 : 0));
  return {
    ...match,
    seats,
    participantUids,
    status: nextState.status,
    currentTurn: nextState.currentTurn,
    turnNumber: nextState.turnNumber,
    winnerIdx: nextState.winnerIndex ?? null,
    winReason: nextState.winReason || null,
    barricades: nextState.barricades,
    players: nextState.players,
    turnStartedAtMs: nextState.turnStartedAtMs,
    lastAction: nextState.lastAction || null,
    moveHistory,
    moveCount,
    updatedAtMs: nowMs
  };
}

function advanceBotTurnsIfNeeded(gameType, state, seats, difficulty, nowMs) {
  let cur = state;
  const botMoves = [];
  const maxIterations = Math.max(1, seats.length);
  for (let i = 0; i < maxIterations; i++) {
    if (cur.status !== 'active') break;
    const activeSeat = seats[cur.currentTurn];
    if (!activeSeat || !activeSeat.isBot) break;

    const botAction = chooseStrategyBotAction(cur, cur.currentTurn, difficulty || 'medium');
    if (!botAction) break;
    const stepTime = nowMs + i + 1;
    const actorIdx = cur.currentTurn;
    cur = gameType === 'pathlock'
      ? applyPathlockAction(cur, actorIdx, botAction, stepTime)
      : applyCrownlockAction(cur, actorIdx, botAction, stepTime);
    const notation = formatStrategyNotation(botAction, cur.boardSize || (gameType === 'crownlock' ? 11 : 9));
    if (notation) {
      botMoves.push({
        color: activeSeat.color || cur.players?.[actorIdx]?.color,
        notation
      });
    }
  }
  return { state: cur, moves: botMoves };
}

function finalizeBotOnlyCrownlock(state, seats, nowMs) {
  if (!state || state.status !== 'active' || state.variant !== 'crownlock') return state;
  const activeHumans = seats.some((s) => !s.isBot && !state.players?.[s.index]?.eliminated);
  if (activeHumans) return state;

  // All human players were eliminated/resigned; settle match immediately so tournament results can be recorded
  const activePlayers = (state.players || []).filter((p) => !p.eliminated && p.pos);
  activePlayers.sort((a, b) => {
    const dA = Math.abs((a.pos?.r ?? 0) - 5) + Math.abs((a.pos?.c ?? 0) - 5);
    const dB = Math.abs((b.pos?.r ?? 0) - 5) + Math.abs((b.pos?.c ?? 0) - 5);
    return dA - dB;
  });
  const winnerIdx = activePlayers[0]?.index ?? null;
  return {
    ...state,
    status: 'finished',
    winnerIndex: winnerIdx,
    winReason: state.winReason || 'opponents_eliminated',
    turnStartedAtMs: nowMs
  };
}

export function createStrategyHandlers({ getOrInitAdmin, ApiError, assertActiveAccount, sanitizeDisplayName, clamp }) {
  return {
    async createStrategyMatch({ auth, data }) {
      const { db } = getOrInitAdmin();
      if (!auth) throw new ApiError('unauthenticated', 'Please sign in or enter as a guest first.', 401);

      const uid = auth.uid;
      await enforceRateLimits(
        db,
        [{ bucket: 'strat_create_uid', key: uid, max: 15, windowMs: 5 * 60 * 1000 }],
        ApiError
      );

      const isGuest = auth.token?.isGuest === true;
      const username = auth.token?.username || uid;
      const displayName = sanitizeDisplayName(auth.token?.displayName || username, 'Contestant');
      if (!isGuest && auth.token?.username) {
        await assertActiveAccount(db, auth.token.username);
      }

      const gameType = data?.gameType === 'crownlock' ? 'crownlock' : 'pathlock';
      const mode = ['online', 'bot', 'tournament'].includes(data?.mode) ? data.mode : 'online';
      let fillWithBots = Boolean(data?.fillWithBots) || mode === 'bot';
      let botDifficulty = ['easy', 'medium', 'hard'].includes(data?.botDifficulty) ? data.botDifficulty : 'medium';
      let turnTimeSec = clamp(Math.round(Number(data?.turnTimeSec) || 180), 30, 600);
      const disconnectGraceMs = clamp(Math.round(Number(data?.disconnectGraceMs) || 90000), 30000, 300000);
      const tournamentId = data?.tournamentId ? String(data.tournamentId).trim() : null;

      if (mode === 'tournament' && !tournamentId) {
        throw new ApiError('invalid-argument', 'tournamentId is required for tournament strategy matches.', 400);
      }

      if (tournamentId) {
        const tSnap = await db.collection('tournaments').doc(tournamentId).get();
        if (!tSnap.exists) {
          throw new ApiError('not-found', 'Tournament not found for strategy match.', 404);
        }
        const tData = tSnap.data();
        if ((tData.gameType || 'typing') !== gameType) {
          throw new ApiError('invalid-argument', 'Strategy match gameType does not match tournament gameType.', 400);
        }
        if (['easy', 'medium', 'hard'].includes(tData.strategyDifficulty)) {
          botDifficulty = tData.strategyDifficulty;
        }
        if (tData.turnTimeSec) {
          turnTimeSec = clamp(Math.round(Number(tData.turnTimeSec) || 180), 30, 600);
        }
        if (mode === 'tournament') {
          fillWithBots = true;
        }
      }

      const cfg = gameType === 'crownlock' ? CROWNLOCK_CONFIG : PATHLOCK_CONFIG;
      const nowMs = Date.now();
      const baseState = gameType === 'crownlock'
        ? createCrownlockState({ turnTimeMs: turnTimeSec * 1000, nowMs })
        : createPathlockState({ turnTimeMs: turnTimeSec * 1000, nowMs });

      const seats = Array.from({ length: cfg.playerCount }, (_, idx) => {
        if (idx === 0) {
          return {
            index: 0,
            color: cfg.colors[0],
            label: cfg.labels[0],
            uid,
            studentId: username,
            displayName,
            isGuest,
            isBot: false,
            lastSeenAtMs: nowMs
          };
        }
        if (fillWithBots) {
          return {
            index: idx,
            color: cfg.colors[idx],
            label: cfg.labels[idx],
            uid: `bot:${idx}`,
            studentId: `bot:${idx}`,
            displayName: `Bot ${cfg.colors[idx].toUpperCase()}`,
            isGuest: false,
            isBot: true,
            lastSeenAtMs: nowMs
          };
        }
        return {
          index: idx,
          color: cfg.colors[idx],
          label: cfg.labels[idx],
          uid: null,
          studentId: null,
          displayName: null,
          isGuest: false,
          isBot: false,
          lastSeenAtMs: null
        };
      });

      const docRef = db.collection('strategyMatches').doc();
      const status = fillWithBots ? 'active' : 'waiting';
      const matchDoc = {
        matchId: docRef.id,
        gameType,
        variant: gameType,
        mode,
        status,
        roomCode: generateRoomCode(6),
        participantUids: [uid],
        hostUid: uid,
        hostName: displayName,
        tournamentId,
        maxPlayers: cfg.playerCount,
        boardSize: cfg.boardSize,
        crownPos: cfg.crownPos || null,
        currentTurn: baseState.currentTurn,
        turnNumber: baseState.turnNumber,
        players: baseState.players,
        barricades: baseState.barricades,
        seats,
        moveCount: 0,
        winnerIdx: null,
        winReason: null,
        turnTimeMs: turnTimeSec * 1000,
        disconnectGraceMs,
        botDifficulty,
        turnStartedAtMs: nowMs,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
        lastAction: null
      };

      await docRef.set(matchDoc);
      return matchDoc;
    },

    async joinStrategyMatch({ auth, data }) {
      const { db } = getOrInitAdmin();
      if (!auth) throw new ApiError('unauthenticated', 'Please sign in or enter as a guest first.', 401);

      const uid = auth.uid;
      await enforceRateLimits(
        db,
        [{ bucket: 'strat_join_uid', key: uid, max: 25, windowMs: 5 * 60 * 1000 }],
        ApiError
      );

      const isGuest = auth.token?.isGuest === true;
      const username = auth.token?.username || uid;
      const displayName = sanitizeDisplayName(auth.token?.displayName || username, 'Contestant');
      if (!isGuest && auth.token?.username) {
        await assertActiveAccount(db, auth.token.username);
      }

      let matchId = data?.matchId ? String(data.matchId).trim() : '';
      const roomCode = data?.roomCode ? String(data.roomCode).trim().toUpperCase() : '';
      if (!matchId && !roomCode) {
        throw new ApiError('invalid-argument', 'matchId or roomCode is required.', 400);
      }

      if (!matchId && roomCode) {
        const snap = await db.collection('strategyMatches')
          .where('roomCode', '==', roomCode)
          .limit(2)
          .get();
        const found = snap.docs.find((d) => d.data().status === 'waiting') || snap.docs[0];
        if (!found) {
          throw new ApiError('not-found', `No match room found with code "${roomCode}".`, 404);
        }
        matchId = found.id;
      }

      const docRef = db.collection('strategyMatches').doc(matchId);
      const updated = await db.runTransaction(async (tx) => {
        const snap = await tx.get(docRef);
        if (!snap.exists) {
          throw new ApiError('not-found', 'Match room does not exist.', 404);
        }

        const match = snap.data();
        const seatIdx = (match.seats || []).findIndex((s) => s.uid === uid && !s.isBot);
        if (seatIdx !== -1) {
          if (match.status === 'waiting' || match.status === 'active') {
            const nowMs = Date.now();
            const seats = [...(match.seats || [])];
            seats[seatIdx] = { ...seats[seatIdx], lastSeenAtMs: nowMs };
            const refreshed = { ...match, seats, updatedAtMs: nowMs };
            tx.update(docRef, { seats, updatedAtMs: nowMs });
            return refreshed;
          }
          return match;
        }

        if (match.status !== 'waiting') {
          throw new ApiError('failed-precondition', 'This match has already started or finished.', 412);
        }

        const nowMs = Date.now();
        const seats = [...(match.seats || [])];
        const openIdx = seats.findIndex((s) => !s.uid && !s.isBot);
        if (openIdx === -1) {
          throw new ApiError('resource-exhausted', 'This match room is already full.', 409);
        }

        seats[openIdx] = {
          ...seats[openIdx],
          uid,
          studentId: username,
          displayName,
          isGuest,
          isBot: false,
          lastSeenAtMs: nowMs
        };

        const participantUids = Array.from(new Set([...(match.participantUids || []), uid]));
        const stillOpen = seats.some((s) => !s.uid && !s.isBot);
        const nextStatus = stillOpen ? 'waiting' : 'active';

        const nextDoc = {
          ...match,
          seats,
          participantUids,
          status: nextStatus,
          turnStartedAtMs: nextStatus === 'active' ? nowMs : match.turnStartedAtMs,
          updatedAtMs: nowMs
        };

        tx.set(docRef, nextDoc);
        return nextDoc;
      });

      return updated;
    },

    async startStrategyMatch({ auth, data }) {
      const { db } = getOrInitAdmin();
      if (!auth) throw new ApiError('unauthenticated', 'Authentication required.', 401);
      const matchId = String(data?.matchId || '').trim();
      if (!matchId) throw new ApiError('invalid-argument', 'matchId is required.', 400);

      const docRef = db.collection('strategyMatches').doc(matchId);
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(docRef);
        if (!snap.exists) throw new ApiError('not-found', 'Match not found.', 404);
        const match = snap.data();
        if (match.hostUid !== auth.uid) {
          throw new ApiError('permission-denied', 'Only the room host can start early.', 403);
        }
        if (match.status !== 'waiting') return match;

        const nowMs = Date.now();
        const seats = (match.seats || []).map((s, idx) => {
          if (s.uid || s.isBot) return s;
          return {
            ...s,
            uid: `bot:${idx}`,
            studentId: `bot:${idx}`,
            displayName: `Bot ${String(s.color || idx).toUpperCase()}`,
            isGuest: false,
            isBot: true,
            lastSeenAtMs: nowMs
          };
        });

        const nextDoc = {
          ...match,
          seats,
          status: 'active',
          turnStartedAtMs: nowMs,
          updatedAtMs: nowMs
        };
        tx.set(docRef, nextDoc);
        return nextDoc;
      });
    },

    async submitStrategyMove({ auth, data }) {
      const { db } = getOrInitAdmin();
      if (!auth) throw new ApiError('unauthenticated', 'Authentication required.', 401);

      const uid = auth.uid;
      await enforceRateLimits(
        db,
        [{ bucket: 'strat_move_uid', key: uid, max: 120, windowMs: 60 * 1000 }],
        ApiError
      );

      const matchId = String(data?.matchId || '').trim();
      const action = data?.action;
      if (!matchId || !action || typeof action !== 'object') {
        throw new ApiError('invalid-argument', 'matchId and action are required.', 400);
      }

      const docRef = db.collection('strategyMatches').doc(matchId);
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(docRef);
        if (!snap.exists) throw new ApiError('not-found', 'Match not found.', 404);

        const match = snap.data();
        if (match.status !== 'active') {
          throw new ApiError('failed-precondition', 'Match is not active.', 412);
        }

        const seats = [...(match.seats || [])];
        const callerIdx = seats.findIndex((s) => s.uid === uid && !s.isBot);
        if (callerIdx === -1) {
          throw new ApiError('permission-denied', 'You are not a seated player in this match.', 403);
        }

        const nowMs = Date.now();
        seats[callerIdx] = { ...seats[callerIdx], lastSeenAtMs: nowMs };

        const curState = buildEngineStateFromMatch(match);
        let nextState;
        try {
          nextState = match.gameType === 'pathlock'
            ? applyPathlockAction(curState, callerIdx, action, nowMs)
            : applyCrownlockAction(curState, callerIdx, action, nowMs);
        } catch (ruleErr) {
          throw new ApiError('invalid-argument', ruleErr.message || 'Illegal move.', 400);
        }

        const appendedMoves = [];
        const humanNotation = formatStrategyNotation(action, match.boardSize || (match.gameType === 'crownlock' ? 11 : 9));
        if (humanNotation) {
          appendedMoves.push({
            color: seats[callerIdx]?.color || nextState.players?.[callerIdx]?.color,
            notation: humanNotation
          });
        }

        const botStep = advanceBotTurnsIfNeeded(
          match.gameType,
          nextState,
          seats,
          match.botDifficulty || 'medium',
          nowMs
        );
        nextState = botStep.state;
        appendedMoves.push(...botStep.moves);

        const nextDoc = mergeEngineStateIntoDoc(match, nextState, seats, match.participantUids || [], nowMs, appendedMoves);
        tx.set(docRef, nextDoc);
        return nextDoc;
      });
    },

    async resignStrategyMatch({ auth, data }) {
      const { db } = getOrInitAdmin();
      if (!auth) throw new ApiError('unauthenticated', 'Authentication required.', 401);

      const matchId = String(data?.matchId || '').trim();
      if (!matchId) throw new ApiError('invalid-argument', 'matchId is required.', 400);

      const uid = auth.uid;
      const docRef = db.collection('strategyMatches').doc(matchId);

      return db.runTransaction(async (tx) => {
        const snap = await tx.get(docRef);
        if (!snap.exists) throw new ApiError('not-found', 'Match not found.', 404);
        const match = snap.data();
        if (match.status !== 'active') return match;

        const seats = [...(match.seats || [])];
        const callerIdx = seats.findIndex((s) => s.uid === uid && !s.isBot);
        if (callerIdx === -1) {
          throw new ApiError('permission-denied', 'You are not a seated player in this match.', 403);
        }

        const nowMs = Date.now();
        const curState = buildEngineStateFromMatch(match);
        let nextState = match.gameType === 'pathlock'
          ? resignPathlockPlayer(curState, callerIdx, nowMs)
          : eliminateCrownlockPlayer(curState, callerIdx, 'resigned', nowMs);

        const appendedMoves = [];
        if (nextState.status === 'active') {
          if (match.gameType === 'crownlock') {
            nextState = finalizeBotOnlyCrownlock(nextState, seats, nowMs);
          }
          if (nextState.status === 'active') {
            const botStep = advanceBotTurnsIfNeeded(
              match.gameType,
              nextState,
              seats,
              match.botDifficulty || 'medium',
              nowMs
            );
            nextState = botStep.state;
            appendedMoves.push(...botStep.moves);
          }
        }

        const nextDoc = mergeEngineStateIntoDoc(match, nextState, seats, match.participantUids || [], nowMs, appendedMoves);
        tx.set(docRef, nextDoc);
        return nextDoc;
      });
    },

    async claimStrategyTimeout({ auth, data }) {
      const { db } = getOrInitAdmin();
      if (!auth) throw new ApiError('unauthenticated', 'Authentication required.', 401);

      const matchId = String(data?.matchId || '').trim();
      if (!matchId) throw new ApiError('invalid-argument', 'matchId is required.', 400);

      const uid = auth.uid;
      const docRef = db.collection('strategyMatches').doc(matchId);

      return db.runTransaction(async (tx) => {
        const snap = await tx.get(docRef);
        if (!snap.exists) throw new ApiError('not-found', 'Match not found.', 404);
        const match = snap.data();
        if (match.status !== 'active') return match;

        const seats = [...(match.seats || [])];
        const isParticipant = seats.some((s) => s.uid === uid && !s.isBot);
        if (!isParticipant) {
          throw new ApiError('permission-denied', 'Only seated players can claim turn timeout.', 403);
        }

        const nowMs = Date.now();
        const curState = buildEngineStateFromMatch(match);
        const turnIdx = curState.currentTurn;
        const activePlayer = curState.players[turnIdx];
        const activeSeat = seats[turnIdx];
        const elapsed = Math.max(0, nowMs - (Number(curState.turnStartedAtMs) || nowMs));
        const clockExpired = (activePlayer?.remainingMs ?? 0) - elapsed <= 0;
        const disconnectGrace = Number(match.disconnectGraceMs) || 90000;
        const isDisconnected = Boolean(
          activeSeat &&
          !activeSeat.isBot &&
          activeSeat.lastSeenAtMs &&
          (nowMs - activeSeat.lastSeenAtMs > disconnectGrace) &&
          elapsed >= 30000
        );

        if (!clockExpired && !isDisconnected) {
          return match;
        }

        const reason = isDisconnected && !clockExpired ? 'disconnected' : 'timeout';
        let nextState = match.gameType === 'pathlock'
          ? applyPathlockTimeout(curState, nowMs, reason)
          : eliminateCrownlockPlayer(curState, turnIdx, reason, nowMs);

        const appendedMoves = [];
        if (nextState.status === 'active') {
          if (match.gameType === 'crownlock') {
            nextState = finalizeBotOnlyCrownlock(nextState, seats, nowMs);
          }
          if (nextState.status === 'active') {
            const botStep = advanceBotTurnsIfNeeded(
              match.gameType,
              nextState,
              seats,
              match.botDifficulty || 'medium',
              nowMs
            );
            nextState = botStep.state;
            appendedMoves.push(...botStep.moves);
          }
        }

        const nextDoc = mergeEngineStateIntoDoc(match, nextState, seats, match.participantUids || [], nowMs, appendedMoves);
        tx.set(docRef, nextDoc);
        return nextDoc;
      });
    },

    async heartbeatStrategyMatch({ auth, data }) {
      const { db } = getOrInitAdmin();
      if (!auth) throw new ApiError('unauthenticated', 'Authentication required.', 401);
      const matchId = String(data?.matchId || '').trim();
      if (!matchId) throw new ApiError('invalid-argument', 'matchId is required.', 400);

      const docRef = db.collection('strategyMatches').doc(matchId);
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(docRef);
        if (!snap.exists) return;
        const match = snap.data();
        if (match.status !== 'active' && match.status !== 'waiting') return;
        const seats = [...(match.seats || [])];
        const idx = seats.findIndex((s) => s.uid === auth.uid && !s.isBot);
        if (idx === -1) return;
        const nowMs = Date.now();
        seats[idx] = { ...seats[idx], lastSeenAtMs: nowMs };
        tx.update(docRef, { seats, updatedAtMs: nowMs });
      });
      return { ok: true };
    },

    async listStrategyMatches({ auth, data }) {
      const { db } = getOrInitAdmin();
      if (!auth) throw new ApiError('unauthenticated', 'Authentication required.', 401);

      const gameTypeFilter = data?.gameType && ['pathlock', 'crownlock'].includes(data.gameType)
        ? data.gameType
        : null;

      const [waitingSnap, mineSnap] = await Promise.all([
        db.collection('strategyMatches').where('status', '==', 'waiting').limit(15).get(),
        db.collection('strategyMatches').where('participantUids', 'array-contains', auth.uid).limit(10).get()
      ]);

      const normalize = (snap) => snap.docs
        .map((d) => d.data())
        .filter((m) => !gameTypeFilter || m.gameType === gameTypeFilter)
        .sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));

      return {
        openRooms: normalize(waitingSnap),
        myMatches: normalize(mineSnap)
      };
    }
  };
}
