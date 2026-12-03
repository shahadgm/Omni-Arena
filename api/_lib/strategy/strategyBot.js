import { findShortestPath, conflictsWithBarricade, hasPathToGoal } from './boardCore.js';
import {
  PATHLOCK_CONFIG,
  isPathlockGoal,
  getLegalPathlockMoves
} from './pathlockEngine.js';
import {
  CROWNLOCK_CONFIG,
  isCrownlockGoal,
  getLegalCrownlockMoves
} from './crownlockEngine.js';

function evalDistance(state, playerIndex) {
  const p = state.players[playerIndex];
  if (!p || p.eliminated || !p.pos) return Infinity;
  const isPathlock = state.variant === 'pathlock';
  const boardSize = state.boardSize || (isPathlock ? PATHLOCK_CONFIG.boardSize : CROWNLOCK_CONFIG.boardSize);
  const isGoal = isPathlock ? (pos) => isPathlockGoal(playerIndex, pos) : isCrownlockGoal;
  const res = findShortestPath(p.pos, isGoal, boardSize, state.barricades);
  return res ? res.distance : Infinity;
}

/**
 * Generates candidate barricades near the shortest paths of leading active opponents
 * so bot search finishes in < 5ms on both 9x9 and 11x11 boards.
 */
function gatherTacticalWallCandidates(state, botIndex) {
  const isPathlock = state.variant === 'pathlock';
  const boardSize = state.boardSize || (isPathlock ? 9 : 11);
  const seen = new Set();
  const candidates = [];

  for (let i = 0; i < state.players.length; i++) {
    if (i === botIndex || state.players[i].eliminated || !state.players[i].pos) continue;
    const isGoal = isPathlock ? (pos) => isPathlockGoal(i, pos) : isCrownlockGoal;
    const sp = findShortestPath(state.players[i].pos, isGoal, boardSize, state.barricades);
    if (!sp || !sp.path) continue;

    // Focus on the next 3-4 steps along this opponent's path
    const limit = Math.min(sp.path.length - 1, 4);
    for (let s = 0; s < limit; s++) {
      const a = sp.path[s];
      const b = sp.path[s + 1];
      if (a.c === b.c) {
        const minR = Math.min(a.r, b.r);
        for (const col of [a.c - 1, a.c]) {
          const key = `H:${minR},${col}`;
          if (!seen.has(key)) {
            seen.add(key);
            candidates.push({ row: minR, col, dir: 'H' });
          }
        }
      } else {
        const minC = Math.min(a.c, b.c);
        for (const row of [a.r - 1, a.r]) {
          const key = `V:${row},${minC}`;
          if (!seen.has(key)) {
            seen.add(key);
            candidates.push({ row, col: minC, dir: 'V' });
          }
        }
      }
    }
  }

  return candidates.filter((w) => !conflictsWithBarricade(w, state.barricades, boardSize));
}

function validateBarricadeQuick(state, cand) {
  const isPathlock = state.variant === 'pathlock';
  const boardSize = state.boardSize || (isPathlock ? 9 : 11);
  const nextWalls = [...state.barricades, cand];
  const dists = [];

  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    if (!p || p.eliminated || !p.pos) {
      dists.push(Infinity);
      continue;
    }
    const isGoal = isPathlock ? (pos) => isPathlockGoal(i, pos) : isCrownlockGoal;
    const sp = findShortestPath(p.pos, isGoal, boardSize, nextWalls);
    if (!sp) return null; // Illegal: seals off player i
    dists.push(sp.distance);
  }
  return dists;
}

/**
 * Selects a legal, responsive move or barricade action for a computer opponent.
 */
export function chooseStrategyBotAction(state, botIndex = state.currentTurn, difficulty = 'medium') {
  if (!state || state.status !== 'active') return null;
  const isPathlock = state.variant === 'pathlock';
  const botPlayer = state.players[botIndex];
  if (!botPlayer || botPlayer.eliminated) return null;

  const legalMoves = isPathlock
    ? getLegalPathlockMoves(state, botIndex)
    : getLegalCrownlockMoves(state, botIndex);

  const isGoal = isPathlock ? (pos) => isPathlockGoal(botIndex, pos) : isCrownlockGoal;

  // 1. Always take an immediate winning move
  for (const m of legalMoves) {
    if (isGoal(m)) {
      return { type: 'move', r: m.r, c: m.c };
    }
  }

  // Evaluate each legal pawn move by resulting distance to goal
  const boardSize = state.boardSize || (isPathlock ? 9 : 11);
  const scoredMoves = legalMoves.map((m) => {
    const sp = findShortestPath(m, isGoal, boardSize, state.barricades);
    const dist = sp ? sp.distance : Infinity;
    return { move: m, dist };
  }).sort((a, b) => a.dist - b.dist);

  if (difficulty === 'easy' && scoredMoves.length > 1 && Math.random() < 0.35) {
    const alt = scoredMoves[Math.min(1, scoredMoves.length - 1)];
    return { type: 'move', r: alt.move.r, c: alt.move.c };
  }

  const bestMove = scoredMoves[0] || null;
  const currentBotDist = evalDistance(state, botIndex);
  const activeOppDists = state.players
    .map((p, idx) => (idx !== botIndex && !p.eliminated ? { idx, dist: evalDistance(state, idx) } : null))
    .filter(Boolean);
  const minOppDist = activeOppDists.length > 0 ? Math.min(...activeOppDists.map((o) => o.dist)) : Infinity;

  // 2. Consider barricade when an opponent is close/ahead and bot still holds barricades
  const shouldConsiderWall =
    botPlayer.barricadesRemaining > 0 &&
    bestMove &&
    (minOppDist <= currentBotDist + 1 || (difficulty === 'hard' && minOppDist <= 6));

  if (shouldConsiderWall && (difficulty !== 'easy' || Math.random() < 0.25)) {
    const candidates = gatherTacticalWallCandidates(state, botIndex);
    let bestWall = null;
    let bestWallGain = 0;

    for (const cand of candidates) {
      const nextDists = validateBarricadeQuick(state, cand);
      if (!nextDists) continue;

      const newBotDist = nextDists[botIndex];
      const newOppMin = Math.min(
        ...activeOppDists.map((o) => nextDists[o.idx])
      );

      // Net advantage: slows closest opponent more than it slows bot
      const oppDelay = newOppMin - minOppDist;
      const selfCost = newBotDist - currentBotDist;
      const netGain = oppDelay * 1.4 - selfCost * 1.25;

      if (oppDelay >= 1 && netGain > bestWallGain) {
        bestWallGain = netGain;
        bestWall = cand;
      }
    }

    if (bestWall && bestWallGain >= (difficulty === 'hard' ? 1.0 : 1.5)) {
      return { type: 'barricade', row: bestWall.row, col: bestWall.col, dir: bestWall.dir };
    }
  }

  // 3. Otherwise take best forward pawn move, or place any valid spare barricade if blocked
  if (bestMove) {
    return { type: 'move', r: bestMove.move.r, c: bestMove.move.c };
  }

  if (botPlayer.barricadesRemaining > 0) {
    const fallbackWalls = gatherTacticalWallCandidates(state, botIndex);
    for (const w of fallbackWalls) {
      if (hasPathToGoal(botPlayer.pos, isGoal, boardSize, [...state.barricades, w])) {
        const res = validateBarricadeQuick(state, w);
        if (res) return { type: 'barricade', row: w.row, col: w.col, dir: w.dir };
      }
    }
  }

  return null;
}
