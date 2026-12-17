import {
  getLegalPawnMovesForPlayer,
  isBarricadePreservingAllPaths,
  getAllLegalBarricades,
  findShortestPath
} from './boardCore.js';

export const PATHLOCK_CONFIG = {
  variant: 'pathlock',
  name: 'PATHLOCK',
  boardSize: 9,
  playerCount: 2,
  barricadesPerPlayer: 10,
  colors: ['indigo', 'rose'],
  labels: ['South (Indigo)', 'North (Rose)'],
  goalRows: [0, 8],
  startPositions: [
    { r: 8, c: 4 },
    { r: 0, c: 4 }
  ]
};

export function isPathlockGoal(playerIndex, pos) {
  if (!pos) return false;
  return pos.r === PATHLOCK_CONFIG.goalRows[playerIndex];
}

export function createPathlockState({ turnTimeMs = 180000, nowMs = Date.now() } = {}) {
  const bankMs = Math.max(15000, Number(turnTimeMs) || 180000);
  return {
    variant: 'pathlock',
    boardSize: PATHLOCK_CONFIG.boardSize,
    status: 'active',
    currentTurn: 0,
    turnNumber: 1,
    winnerIndex: null,
    winReason: null,
    barricades: [],
    turnStartedAtMs: nowMs,
    players: PATHLOCK_CONFIG.startPositions.map((pos, idx) => ({
      index: idx,
      color: PATHLOCK_CONFIG.colors[idx],
      label: PATHLOCK_CONFIG.labels[idx],
      pos: { r: pos.r, c: pos.c },
      goalRow: PATHLOCK_CONFIG.goalRows[idx],
      barricadesRemaining: PATHLOCK_CONFIG.barricadesPerPlayer,
      remainingMs: bankMs,
      eliminated: false,
      eliminateReason: null
    })),
    lastAction: null
  };
}

export function getLegalPathlockMoves(state, playerIndex = state.currentTurn) {
  if (!state || state.status !== 'active') return [];
  return getLegalPawnMovesForPlayer(state.players, playerIndex, PATHLOCK_CONFIG.boardSize, state.barricades);
}

export function isLegalPathlockBarricade(state, candidate, playerIndex = state.currentTurn) {
  if (!state || state.status !== 'active') return false;
  const player = state.players[playerIndex];
  if (!player || player.eliminated || player.barricadesRemaining <= 0) return false;
  return isBarricadePreservingAllPaths(
    state.players,
    PATHLOCK_CONFIG.boardSize,
    state.barricades,
    candidate,
    isPathlockGoal
  );
}

export function getLegalPathlockBarricades(state, playerIndex = state.currentTurn) {
  if (!state || state.status !== 'active') return [];
  return getAllLegalBarricades(
    state.players,
    playerIndex,
    PATHLOCK_CONFIG.boardSize,
    state.barricades,
    isPathlockGoal
  );
}

export function getPathlockShortestDistance(state, playerIndex) {
  const player = state.players[playerIndex];
  if (!player || player.eliminated || !player.pos) return Infinity;
  const res = findShortestPath(
    player.pos,
    (pos) => isPathlockGoal(playerIndex, pos),
    PATHLOCK_CONFIG.boardSize,
    state.barricades
  );
  return res ? res.distance : Infinity;
}

function deductActiveTimer(players, currentTurn, turnStartedAtMs, nowMs) {
  const elapsed = Math.max(0, nowMs - (Number(turnStartedAtMs) || nowMs));
  return players.map((p, idx) => {
    if (idx !== currentTurn) return { ...p, pos: p.pos ? { ...p.pos } : null };
    const nextMs = Math.max(0, p.remainingMs - elapsed);
    return { ...p, pos: p.pos ? { ...p.pos } : null, remainingMs: nextMs };
  });
}

export function applyPathlockAction(state, playerIndex, action, nowMs = Date.now()) {
  if (!state || state.status !== 'active') {
    throw new Error('Match has already ended.');
  }
  if (playerIndex !== state.currentTurn) {
    throw new Error('It is not this player’s turn.');
  }

  const timedPlayers = deductActiveTimer(state.players, playerIndex, state.turnStartedAtMs, nowMs);
  if (timedPlayers[playerIndex].remainingMs <= 0) {
    return applyPathlockTimeout(state, nowMs, 'timeout');
  }

  if (!action || typeof action !== 'object') {
    throw new Error('Invalid action payload.');
  }

  if (action.type === 'move') {
    const legalMoves = getLegalPawnMovesForPlayer(timedPlayers, playerIndex, PATHLOCK_CONFIG.boardSize, state.barricades);
    const isLegal = legalMoves.some((m) => m.r === action.r && m.c === action.c);
    if (!isLegal) {
      throw new Error(`Illegal PATHLOCK move to (${action.r}, ${action.c}).`);
    }

    const nextPlayers = timedPlayers.map((p, idx) =>
      idx === playerIndex ? { ...p, pos: { r: action.r, c: action.c } } : p
    );

    const won = isPathlockGoal(playerIndex, { r: action.r, c: action.c });
    return {
      ...state,
      players: nextPlayers,
      status: won ? 'finished' : 'active',
      winnerIndex: won ? playerIndex : null,
      winReason: won ? 'reached_destination' : null,
      currentTurn: won ? playerIndex : 1 - playerIndex,
      turnNumber: won ? state.turnNumber : state.turnNumber + 1,
      turnStartedAtMs: nowMs,
      lastAction: { type: 'move', playerIndex, r: action.r, c: action.c, atMs: nowMs }
    };
  }

  if (action.type === 'barricade') {
    const candidate = { row: action.row, col: action.col, dir: action.dir };
    if (!isLegalPathlockBarricade(state, candidate, playerIndex)) {
      throw new Error('Illegal barricade placement: overlaps an existing barricade or blocks all routes to destination.');
    }

    const nextPlayers = timedPlayers.map((p, idx) =>
      idx === playerIndex ? { ...p, barricadesRemaining: p.barricadesRemaining - 1 } : p
    );
    const nextBarricades = [...state.barricades, { ...candidate, ownerIndex: playerIndex }];

    return {
      ...state,
      players: nextPlayers,
      barricades: nextBarricades,
      currentTurn: 1 - playerIndex,
      turnNumber: state.turnNumber + 1,
      turnStartedAtMs: nowMs,
      lastAction: { type: 'barricade', playerIndex, ...candidate, atMs: nowMs }
    };
  }

  throw new Error(`Unsupported PATHLOCK action type: ${String(action.type)}`);
}

export function resignPathlockPlayer(state, playerIndex, nowMs = Date.now()) {
  if (!state || state.status !== 'active') {
    throw new Error('Match has already ended.');
  }
  if (playerIndex !== 0 && playerIndex !== 1) {
    throw new Error('Invalid player seat.');
  }

  const timedPlayers = deductActiveTimer(state.players, state.currentTurn, state.turnStartedAtMs, nowMs);
  const nextPlayers = timedPlayers.map((p, idx) =>
    idx === playerIndex
      ? { ...p, eliminated: true, eliminateReason: 'resigned' }
      : { ...p, pos: p.pos ? { ...p.pos } : null }
  );

  const winnerIndex = 1 - playerIndex;
  return {
    ...state,
    players: nextPlayers,
    status: 'finished',
    winnerIndex,
    winReason: 'resignation',
    turnStartedAtMs: nowMs,
    lastAction: { type: 'resign', playerIndex, atMs: nowMs }
  };
}

export function applyPathlockTimeout(state, nowMs = Date.now(), reason = 'timeout') {
  if (!state || state.status !== 'active') return state;
  const timedOutIdx = state.currentTurn;
  const winnerIndex = 1 - timedOutIdx;
  const nextPlayers = state.players.map((p, idx) =>
    idx === timedOutIdx
      ? { ...p, remainingMs: 0, eliminated: true, eliminateReason: reason, pos: null }
      : { ...p, pos: p.pos ? { ...p.pos } : null }
  );

  return {
    ...state,
    players: nextPlayers,
    status: 'finished',
    winnerIndex,
    winReason: reason,
    turnStartedAtMs: nowMs,
    lastAction: { type: reason, playerIndex: timedOutIdx, atMs: nowMs }
  };
}
