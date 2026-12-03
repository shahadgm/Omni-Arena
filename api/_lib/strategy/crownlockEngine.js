import {
  getLegalPawnMovesForPlayer,
  isBarricadePreservingAllPaths,
  getAllLegalBarricades,
  findShortestPath
} from './boardCore.js';

export const CROWNLOCK_CONFIG = {
  variant: 'crownlock',
  name: 'CROWNLOCK',
  boardSize: 11,
  playerCount: 4,
  barricadesPerPlayer: 10,
  crownPos: { r: 5, c: 5 },
  colors: ['red', 'blue', 'yellow', 'green'],
  labels: ['Red (North)', 'Blue (East)', 'Yellow (South)', 'Green (West)'],
  startPositions: [
    { r: 0, c: 5 },  // 0: Red — North center
    { r: 5, c: 10 }, // 1: Blue — East center
    { r: 10, c: 5 }, // 2: Yellow — South center
    { r: 5, c: 0 }   // 3: Green — West center
  ]
};

export function isCrownlockGoal(pos) {
  return Boolean(pos && pos.r === CROWNLOCK_CONFIG.crownPos.r && pos.c === CROWNLOCK_CONFIG.crownPos.c);
}

const isCrownGoalForAnyPlayer = (_playerIdx, pos) => isCrownlockGoal(pos);

export function createCrownlockState({ turnTimeMs = 180000, nowMs = Date.now() } = {}) {
  const bankMs = Math.max(15000, Number(turnTimeMs) || 180000);
  return {
    variant: 'crownlock',
    boardSize: CROWNLOCK_CONFIG.boardSize,
    crownPos: { ...CROWNLOCK_CONFIG.crownPos },
    status: 'active',
    currentTurn: 0,
    turnNumber: 1,
    winnerIndex: null,
    winReason: null,
    barricades: [],
    turnStartedAtMs: nowMs,
    players: CROWNLOCK_CONFIG.startPositions.map((pos, idx) => ({
      index: idx,
      color: CROWNLOCK_CONFIG.colors[idx],
      label: CROWNLOCK_CONFIG.labels[idx],
      pos: { r: pos.r, c: pos.c },
      barricadesRemaining: CROWNLOCK_CONFIG.barricadesPerPlayer,
      remainingMs: bankMs,
      eliminated: false,
      eliminateReason: null
    })),
    lastAction: null
  };
}

export function getNextActiveCrownlockTurn(players, fromIndex) {
  for (let offset = 1; offset <= players.length; offset++) {
    const candidate = (fromIndex + offset) % players.length;
    if (!players[candidate].eliminated) return candidate;
  }
  return fromIndex;
}

export function getActiveCrownlockPlayerCount(players) {
  return players.reduce((cnt, p) => cnt + (p.eliminated ? 0 : 1), 0);
}

export function getLegalCrownlockMoves(state, playerIndex = state.currentTurn) {
  if (!state || state.status !== 'active') return [];
  return getLegalPawnMovesForPlayer(state.players, playerIndex, CROWNLOCK_CONFIG.boardSize, state.barricades);
}

export function isLegalCrownlockBarricade(state, candidate, playerIndex = state.currentTurn) {
  if (!state || state.status !== 'active') return false;
  const player = state.players[playerIndex];
  if (!player || player.eliminated || player.barricadesRemaining <= 0) return false;
  return isBarricadePreservingAllPaths(
    state.players,
    CROWNLOCK_CONFIG.boardSize,
    state.barricades,
    candidate,
    isCrownGoalForAnyPlayer
  );
}

export function getLegalCrownlockBarricades(state, playerIndex = state.currentTurn) {
  if (!state || state.status !== 'active') return [];
  return getAllLegalBarricades(
    state.players,
    playerIndex,
    CROWNLOCK_CONFIG.boardSize,
    state.barricades,
    isCrownGoalForAnyPlayer
  );
}

export function getCrownlockShortestDistance(state, playerIndex) {
  const player = state.players[playerIndex];
  if (!player || player.eliminated || !player.pos) return Infinity;
  const res = findShortestPath(
    player.pos,
    isCrownlockGoal,
    CROWNLOCK_CONFIG.boardSize,
    state.barricades
  );
  return res ? res.distance : Infinity;
}

function deductActiveTimer(players, currentTurn, turnStartedAtMs, nowMs) {
  const elapsed = Math.max(0, nowMs - (Number(turnStartedAtMs) || nowMs));
  return players.map((p, idx) => {
    if (idx !== currentTurn) return { ...p, pos: p.pos ? { ...p.pos } : null };
    return {
      ...p,
      pos: p.pos ? { ...p.pos } : null,
      remainingMs: Math.max(0, p.remainingMs - elapsed)
    };
  });
}

/**
 * Advances to the next active player who has at least one legal move or barricade;
 * skips temporarily trapped players with 0 legal actions to prevent deadlocks.
 */
function advanceTurnCleanly(players, barricades, afterIndex) {
  for (let offset = 1; offset <= players.length; offset++) {
    const idx = (afterIndex + offset) % players.length;
    const p = players[idx];
    if (p.eliminated) continue;
    const moves = getLegalPawnMovesForPlayer(players, idx, CROWNLOCK_CONFIG.boardSize, barricades);
    if (moves.length > 0 || p.barricadesRemaining > 0) {
      return idx;
    }
  }
  return getNextActiveCrownlockTurn(players, afterIndex);
}

export function applyCrownlockAction(state, playerIndex, action, nowMs = Date.now()) {
  if (!state || state.status !== 'active') {
    throw new Error('Match has already ended.');
  }
  if (playerIndex !== state.currentTurn) {
    throw new Error('It is not this player’s turn.');
  }

  const timedPlayers = deductActiveTimer(state.players, playerIndex, state.turnStartedAtMs, nowMs);
  if (timedPlayers[playerIndex].remainingMs <= 0) {
    return eliminateCrownlockPlayer(state, playerIndex, 'timeout', nowMs);
  }

  if (!action || typeof action !== 'object') {
    throw new Error('Invalid action payload.');
  }

  if (action.type === 'move') {
    const legalMoves = getLegalPawnMovesForPlayer(timedPlayers, playerIndex, CROWNLOCK_CONFIG.boardSize, state.barricades);
    const isLegal = legalMoves.some((m) => m.r === action.r && m.c === action.c);
    if (!isLegal) {
      throw new Error(`Illegal CROWNLOCK move to (${action.r}, ${action.c}).`);
    }

    const nextPlayers = timedPlayers.map((p, idx) =>
      idx === playerIndex ? { ...p, pos: { r: action.r, c: action.c } } : p
    );

    const won = isCrownlockGoal({ r: action.r, c: action.c });
    return {
      ...state,
      players: nextPlayers,
      status: won ? 'finished' : 'active',
      winnerIndex: won ? playerIndex : null,
      winReason: won ? 'reached_crown' : null,
      currentTurn: won ? playerIndex : advanceTurnCleanly(nextPlayers, state.barricades, playerIndex),
      turnNumber: won ? state.turnNumber : state.turnNumber + 1,
      turnStartedAtMs: nowMs,
      lastAction: { type: 'move', playerIndex, r: action.r, c: action.c, atMs: nowMs }
    };
  }

  if (action.type === 'barricade') {
    const candidate = { row: action.row, col: action.col, dir: action.dir };
    if (!isLegalCrownlockBarricade(state, candidate, playerIndex)) {
      throw new Error('Illegal barricade placement: overlaps an existing barricade or cuts off an active player’s path to the Crown.');
    }

    const nextPlayers = timedPlayers.map((p, idx) =>
      idx === playerIndex ? { ...p, barricadesRemaining: p.barricadesRemaining - 1 } : p
    );
    const nextBarricades = [...state.barricades, { ...candidate, ownerIndex: playerIndex }];

    return {
      ...state,
      players: nextPlayers,
      barricades: nextBarricades,
      currentTurn: advanceTurnCleanly(nextPlayers, nextBarricades, playerIndex),
      turnNumber: state.turnNumber + 1,
      turnStartedAtMs: nowMs,
      lastAction: { type: 'barricade', playerIndex, ...candidate, atMs: nowMs }
    };
  }

  throw new Error(`Unsupported CROWNLOCK action type: ${String(action.type)}`);
}

/**
 * Removes a resigned, timed-out, or disconnected player's pawn from the board
 * so their pawn never deadlocks corridors to the Crown, then rotates turn or awards win.
 */
export function eliminateCrownlockPlayer(state, playerIndex, reason = 'resigned', nowMs = Date.now()) {
  if (!state || state.status !== 'active') return state;
  if (playerIndex < 0 || playerIndex >= CROWNLOCK_CONFIG.playerCount) {
    throw new Error('Invalid player seat index.');
  }
  if (state.players[playerIndex].eliminated) return state;

  const basePlayers = reason === 'timeout'
    ? state.players.map((p, idx) => idx === playerIndex ? { ...p, remainingMs: 0 } : p)
    : deductActiveTimer(state.players, state.currentTurn, state.turnStartedAtMs, nowMs);

  const nextPlayers = basePlayers.map((p, idx) =>
    idx === playerIndex
      ? { ...p, eliminated: true, eliminateReason: reason, pos: null }
      : { ...p, pos: p.pos ? { ...p.pos } : null }
  );

  const remaining = nextPlayers.filter((p) => !p.eliminated);
  if (remaining.length <= 1) {
    const winnerIndex = remaining.length === 1 ? remaining[0].index : null;
    return {
      ...state,
      players: nextPlayers,
      status: 'finished',
      winnerIndex,
      winReason: remaining.length === 1 ? 'last_player_standing' : reason,
      currentTurn: winnerIndex ?? state.currentTurn,
      turnStartedAtMs: nowMs,
      lastAction: { type: reason, playerIndex, atMs: nowMs }
    };
  }

  const nextTurn = state.currentTurn === playerIndex
    ? advanceTurnCleanly(nextPlayers, state.barricades, playerIndex)
    : state.currentTurn;

  return {
    ...state,
    players: nextPlayers,
    currentTurn: nextTurn,
    turnNumber: state.currentTurn === playerIndex ? state.turnNumber + 1 : state.turnNumber,
    turnStartedAtMs: state.currentTurn === playerIndex ? nowMs : state.turnStartedAtMs,
    lastAction: { type: reason, playerIndex, atMs: nowMs }
  };
}
